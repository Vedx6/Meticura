"""GitLab API polling sync — replaces webhooks by pulling data on demand."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException

from ..routers.auth import get_current_user
from ..services.db_manager import get_db, get_user_org_id
from ..services.gitlab_integration import GITLAB_API, GitLabIntegration, _headers
from ..services.knowledge_service import KnowledgeService
from ..services.risk_engine import compute_risk

router = APIRouter(prefix="/gitlab", tags=["GitLab Sync"])


def _get_org_info(org_id: str) -> Optional[Dict[str, Any]]:
    db = get_db()
    if not db or not org_id:
        return None
    try:
        r = db.table("organizations").select("gitlab_org, gitlab_url, gitlab_project").eq("id", org_id).limit(1).execute()
        return r.data[0] if r.data else None
    except Exception:
        return None


def _get_org_members(org_id: str) -> List[Dict[str, Any]]:
    db = get_db()
    if not db or not org_id:
        return []
    try:
        r = db.table("users").select("email, gitlab_username, full_name").eq("org_id", org_id).execute()
        return [m for m in (r.data or []) if m.get("gitlab_username")]
    except Exception:
        return []


def _upsert_gitlab_event(db, event_type: str, repo: str, payload: dict, author: str = "") -> bool:
    """Insert a GitLab event into gitlab_events table if not already present."""
    try:
        event_id = str(payload.get("id") or payload.get("iid") or "")
        if event_id:
            existing = (
                db.table("gitlab_events")
                .select("id")
                .eq("event_type", event_type)
                .eq("repository", repo)
                .execute()
            )
            existing_ids = {
                str(r.get("payload", {}).get("id") or r.get("payload", {}).get("iid") or "")
                for r in (existing.data or [])
                if r.get("payload")
            }
            if event_id in existing_ids:
                return False  # already stored

        db.table("gitlab_events").insert({
            "event_type": event_type,
            "repository": repo,
            "author": author,
            "payload": payload,
        }).execute()
        return True
    except Exception:
        return False


@router.post("/sync")
async def sync_gitlab_data(current_user: dict = Depends(get_current_user)):
    """
    Poll the GitLab API and ingest commits, pipelines, and MRs into the
    local database — no webhooks required.
    """
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")

    org_id = get_user_org_id(current_user["email"])
    org_info = _get_org_info(org_id) if org_id else None
    gitlab_org = org_info.get("gitlab_org") if org_info else None
    members = _get_org_members(org_id) if org_id else []

    if not gitlab_org and not members:
        raise HTTPException(
            status_code=400,
            detail="No GitLab group or member usernames configured. Set a GitLab group in your org settings.",
        )

    gl = GitLabIntegration(base_url=org_info.get("gitlab_url") if org_info else None)
    summary = {"commits": 0, "pipelines": 0, "merge_requests": 0, "projects": 0}

    # ── 1. Org-level: fetch projects from the GitLab group ───
    projects: List[Dict[str, Any]] = []
    if gitlab_org:
        projects = await gl.get_org_projects(
            gitlab_org, limit=20,
            project=org_info.get("gitlab_project") if org_info else None,
        )
        summary["projects"] = len(projects)

    # ── 2. Per-project: commits + pipelines ─────────────────
    for proj in projects:
        proj_id = proj["id"]
        full_path = proj.get("full_path") or proj.get("name", str(proj_id))

        # Commits (recent 30)
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                r = await client.get(
                    f"{GITLAB_API}/projects/{proj_id}/repository/commits",
                    params={"per_page": 30, "order": "default"},
                    headers=_headers(),
                )
                if r.status_code == 200:
                    for commit in r.json():
                        payload = {
                            "id": commit.get("id"),
                            "short_id": commit.get("short_id"),
                            "title": commit.get("title") or commit.get("message", ""),
                            "author_name": commit.get("author_name"),
                            "author_email": commit.get("author_email"),
                            "created_at": commit.get("created_at"),
                            "web_url": commit.get("web_url"),
                            "project_id": proj_id,
                            "commits": [{"message": commit.get("title") or commit.get("message", "")}],
                            "user_username": commit.get("author_name", ""),
                        }
                        stored = _upsert_gitlab_event(db, "push", full_path, payload, author=commit.get("author_name", ""))
                        if stored:
                            summary["commits"] += 1
        except Exception:
            pass

        # Pipelines (recent 20)
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                r = await client.get(
                    f"{GITLAB_API}/projects/{proj_id}/pipelines",
                    params={"per_page": 20, "order_by": "updated_at", "sort": "desc"},
                    headers=_headers(),
                )
                if r.status_code == 200:
                    for pipeline in r.json():
                        payload = {
                            "id": pipeline.get("id"),
                            "status": pipeline.get("status"),
                            "ref": pipeline.get("ref"),
                            "sha": pipeline.get("sha"),
                            "created_at": pipeline.get("created_at"),
                            "updated_at": pipeline.get("updated_at"),
                            "web_url": pipeline.get("web_url"),
                            "project_id": proj_id,
                            "object_attributes": {
                                "id": pipeline.get("id"),
                                "status": pipeline.get("status"),
                                "ref": pipeline.get("ref"),
                                "sha": pipeline.get("sha"),
                            },
                        }
                        stored = _upsert_gitlab_event(db, "pipeline", full_path, payload)
                        if stored:
                            summary["pipelines"] += 1

                        # Trigger CI/CD forecasting for pipeline events
                        if stored:
                            try:
                                from ..services.cicd_forecaster import CICDForecaster
                                forecaster = CICDForecaster()
                                await forecaster.forecast_next_build(
                                    project_id=proj_id,
                                    ref=pipeline.get("ref", "main"),
                                )
                            except Exception:
                                pass
        except Exception:
            pass

    # ── 3. Member-level: MRs ────────────────────────────────
    for member in members:
        username = member["gitlab_username"]
        try:
            mrs = await gl.get_member_open_mrs(username, limit=20)
            for mr in mrs:
                full_path_mr = str(mr.get("project_id", ""))
                payload = {
                    "id": mr["id"],
                    "iid": mr["iid"],
                    "title": mr["title"],
                    "state": mr["state"],
                    "web_url": mr["web_url"],
                    "created_at": mr["created_at"],
                    "author": {"username": mr["author"]},
                    "source_branch": mr.get("source_branch"),
                    "target_branch": mr.get("target_branch"),
                    "project_id": mr.get("project_id"),
                    "object_attributes": {
                        "id": mr["id"],
                        "iid": mr["iid"],
                        "title": mr["title"],
                        "state": mr["state"],
                    },
                }
                stored = _upsert_gitlab_event(db, "pull_request", full_path_mr, payload, author=mr["author"])
                if stored:
                    summary["merge_requests"] += 1
        except Exception:
            pass

    # ── 4. Trigger knowledge + risk updates ──────────────────
    if summary["commits"] > 0 or summary["merge_requests"] > 0:
        try:
            ks = KnowledgeService()
            for member in members[:10]:
                username = member["gitlab_username"]
                # pass an empty file list to register activity for this author
                await ks.update_from_event(username, [], 0)
        except Exception:
            pass

        try:
            compute_risk(open_prs=summary["merge_requests"])
        except Exception:
            pass

    return {
        "ok": True,
        "synced": summary,
        "gitlab_group": gitlab_org,
        "members_synced": len(members),
        "message": f"Synced {summary['commits']} commits, {summary['pipelines']} pipelines, {summary['merge_requests']} MRs from {summary['projects']} projects",
    }


@router.get("/debug")
async def gitlab_debug(current_user: dict = Depends(get_current_user)):
    """Diagnostic endpoint — shows GitLab config and tests each API strategy."""
    import httpx as _httpx
    from ..core.config import settings as _settings
    from ..services.gitlab_integration import _headers as _gl_headers

    org_id = get_user_org_id(current_user["email"])
    org_info = _get_org_info(org_id) if org_id else {}
    gitlab_org = (org_info or {}).get("gitlab_org") or _settings.GITLAB_ORG or None
    gitlab_url = ((org_info or {}).get("gitlab_url") or _settings.GITLAB_URL or "https://gitlab.com").rstrip("/")
    api_base = f"{gitlab_url}/api/v4"
    token_set = bool(_settings.GITLAB_TOKEN)
    hdrs = _gl_headers()

    result = {
        "configured_namespace": gitlab_org,
        "gitlab_base_url": gitlab_url,
        "api_base": api_base,
        "token_configured": token_set,
        "namespace_source": "db" if (org_info or {}).get("gitlab_org") else ("env" if _settings.GITLAB_ORG else "none"),
        "strategies": {},
        "projects_found": 0,
        "sample_projects": [],
    }

    if not gitlab_org:
        result["error"] = "No GitLab namespace configured. Set it in Org Settings (gitlab_org)."
        return result

    encoded = gitlab_org.replace("/", "%2F")

    async with _httpx.AsyncClient(timeout=15.0, follow_redirects=False) as client:
        # 1. Group
        url1 = f"{api_base}/groups/{encoded}/projects"
        r1 = await client.get(url1, params={"per_page": 5}, headers=hdrs)
        is_auth_error = r1.status_code in (301, 302, 303, 401, 403)
        data1 = r1.json() if (not is_auth_error and r1.headers.get("content-type", "").startswith("application/json")) else r1.text
        result["strategies"]["1_group"] = {
            "url": url1, "status": r1.status_code,
            "count": len(data1) if isinstance(data1, list) else None,
            "error": data1 if not isinstance(data1, list) else None,
        }
        if is_auth_error:
            result["error"] = (
                f"GitLab returned {r1.status_code} (redirected to sign-in). "
                "GITLAB_TOKEN is missing or invalid. "
                "Create one at https://gitlab.com/-/user_settings/personal_access_tokens "
                "(scopes: read_api) and add GITLAB_TOKEN=glpat-xxxx to Backend/.env"
            )
            return result
        if r1.status_code == 200 and isinstance(data1, list) and data1:
            result["projects_found"] = len(data1)
            result["sample_projects"] = [{"id": p["id"], "name": p["name"], "path": p.get("path_with_namespace")} for p in data1[:3]]
            return result

        # 2. User
        url2 = f"{api_base}/users/{encoded}/projects"
        r2 = await client.get(url2, params={"per_page": 5, "visibility": "public"}, headers=hdrs)
        data2 = r2.json() if r2.headers.get("content-type", "").startswith("application/json") else r2.text
        result["strategies"]["2_user"] = {
            "url": url2, "status": r2.status_code,
            "count": len(data2) if isinstance(data2, list) else None,
            "error": data2 if not isinstance(data2, list) else None,
        }
        if r2.status_code == 200 and isinstance(data2, list) and data2:
            result["projects_found"] = len(data2)
            result["sample_projects"] = [{"id": p["id"], "name": p["name"], "path": p.get("path_with_namespace")} for p in data2[:3]]
            return result

        # 3. Search
        url3 = f"{api_base}/projects"
        r3 = await client.get(url3, params={"search": gitlab_org, "per_page": 5, "visibility": "public"}, headers=hdrs)
        data3 = r3.json() if r3.headers.get("content-type", "").startswith("application/json") else r3.text
        result["strategies"]["3_search"] = {
            "url": url3, "status": r3.status_code,
            "count": len(data3) if isinstance(data3, list) else None,
            "error": data3 if not isinstance(data3, list) else None,
        }
        if r3.status_code == 200 and isinstance(data3, list) and data3:
            result["projects_found"] = len(data3)
            result["sample_projects"] = [{"id": p["id"], "name": p["name"], "path": p.get("path_with_namespace")} for p in data3[:3]]

    return result


@router.get("/projects")
async def list_org_projects(current_user: dict = Depends(get_current_user)):
    """Return projects from the org's GitLab group."""
    org_id = get_user_org_id(current_user["email"])
    org_info = _get_org_info(org_id) if org_id else None
    gitlab_org = org_info.get("gitlab_org") if org_info else None
    if not gitlab_org:
        return {"projects": []}
    gl = GitLabIntegration(base_url=org_info.get("gitlab_url") if org_info else None)
    projects = await gl.get_org_projects(
        gitlab_org, limit=30,
        project=org_info.get("gitlab_project") if org_info else None,
    )
    return {"projects": projects}


@router.get("/commits/{project_id}")
async def get_project_commits(project_id: int, limit: int = 30, current_user: dict = Depends(get_current_user)):
    """Fetch recent commits for a specific project directly from GitLab."""
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.get(
                f"{GITLAB_API}/projects/{project_id}/repository/commits",
                params={"per_page": min(limit, 100)},
                headers=_headers(),
            )
            if r.status_code != 200:
                raise HTTPException(status_code=r.status_code, detail="GitLab API error")
            return {"commits": r.json()}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/pipelines/{project_id}")
async def get_project_pipelines(project_id: int, limit: int = 20, current_user: dict = Depends(get_current_user)):
    """Fetch recent pipelines for a project directly from GitLab."""
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.get(
                f"{GITLAB_API}/projects/{project_id}/pipelines",
                params={"per_page": min(limit, 100), "order_by": "updated_at", "sort": "desc"},
                headers=_headers(),
            )
            if r.status_code != 200:
                raise HTTPException(status_code=r.status_code, detail="GitLab API error")
            return {"pipelines": r.json()}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/members/activity")
async def get_member_activity(current_user: dict = Depends(get_current_user)):
    """Fetch MRs and commits for all org members directly from GitLab."""
    org_id = get_user_org_id(current_user["email"])
    members = _get_org_members(org_id) if org_id else []
    if not members:
        return {"members": []}

    org_info = _get_org_info(org_id) if org_id else None
    gl = GitLabIntegration(base_url=(org_info.get("gitlab_url") if org_info else None))
    result = []
    for member in members[:10]:
        username = member["gitlab_username"]
        try:
            mrs = await gl.get_member_open_mrs(username, limit=10)
        except Exception:
            mrs = []
        result.append({
            "gitlab_username": username,
            "full_name": member.get("full_name"),
            "email": member.get("email"),
            "open_mrs": mrs,
            "mr_count": len(mrs),
        })
    return {"members": result}
