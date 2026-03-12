"""Unified activity timeline — aggregates GitLab events, risk changes, workload updates, and docs."""
from typing import List, Optional
from fastapi import APIRouter, Depends

from ..core.config import settings
from ..routers.auth import get_current_user
from ..services.db_manager import get_db, get_user_org_id
from ..services.gitlab_integration import GitLabIntegration

router = APIRouter(prefix="/activity", tags=["Activity"])


def _get_org_gitlab_usernames(org_id: Optional[str]) -> List[str]:
    """Return gitlab_usernames for all members of an org."""
    db = get_db()
    if not db or not org_id:
        return []
    try:
        result = db.table("users").select("gitlab_username").eq("org_id", org_id).execute()
        return [r["gitlab_username"] for r in (result.data or []) if r.get("gitlab_username")]
    except Exception:
        return []


def _get_org_gitlab_org(org_id: Optional[str]) -> Optional[str]:
    db = get_db()
    if db and org_id:
        try:
            result = db.table("organizations").select("gitlab_org").eq("id", org_id).limit(1).execute()
            if result.data and result.data[0].get("gitlab_org"):
                return result.data[0]["gitlab_org"]
        except Exception:
            pass
    # Fall back to the env-configured GITLAB_ORG so activity works without DB setup
    return settings.GITLAB_ORG or None


def _get_org_gitlab_url(org_id: Optional[str]) -> Optional[str]:
    db = get_db()
    if db and org_id:
        try:
            result = db.table("organizations").select("gitlab_url").eq("id", org_id).limit(1).execute()
            if result.data and result.data[0].get("gitlab_url"):
                return result.data[0]["gitlab_url"]
        except Exception:
            pass
    return None


def _get_org_gitlab_project(org_id: Optional[str]) -> Optional[str]:
    db = get_db()
    if db and org_id:
        try:
            result = db.table("organizations").select("gitlab_project").eq("id", org_id).limit(1).execute()
            if result.data and result.data[0].get("gitlab_project"):
                return result.data[0]["gitlab_project"]
        except Exception:
            pass
    return None


@router.get("/")
async def get_activity_timeline(
    activity_type: Optional[str] = None,
    actor: Optional[str] = None,
    limit: int = 50,
    current_user: dict = Depends(get_current_user),
):
    activities = []
    org_id = get_user_org_id(current_user["email"])

    # 1. Fetch from DB gitlab_events table
    db = get_db()
    if db:
        try:
            result = db.table("gitlab_events").select("*").order("created_at", desc=True).limit(limit).execute()
            if result.data:
                for row in result.data:
                    evt_type = row.get("event_type", "event")
                    payload = row.get("payload") or {}
                    a_type = "pr" if evt_type == "pull_request" else "event"
                    actor_name = (
                        payload.get("user_username")
                        or payload.get("sender", {}).get("login")
                        or payload.get("user", {}).get("username", "unknown")
                    )
                    description = ""
                    if evt_type == "push":
                        commits = payload.get("commits", [])
                        description = commits[0].get("message", "") if commits else ""
                    elif evt_type == "pull_request":
                        oa = payload.get("object_attributes", {})
                        description = oa.get("title", "")

                    activities.append({
                        "id": str(row.get("id", "")),
                        "type": a_type,
                        "icon": "git-pull-request" if a_type == "pr" else "git-commit",
                        "title": f"{evt_type} — {row.get('repository', '')}",
                        "description": description,
                        "timestamp": row.get("created_at", ""),
                        "actor": actor_name,
                    })
        except Exception:
            pass

    # 2. Fetch risk log entries as risk activities
    if db:
        try:
            risk_result = db.table("risk_log").select("*").order("created_at", desc=True).limit(10).execute()
            for row in (risk_result.data or []):
                level = row.get("risk_level", "LOW")
                activities.append({
                    "id": f"risk-{row.get('id', '')}",
                    "type": "risk",
                    "icon": "shield-alert" if level == "HIGH" else "shield-check",
                    "title": f"Risk level: {level} (score {row.get('risk_score', 0)})",
                    "description": ", ".join(row.get("reasons", [])[:2]) if row.get("reasons") else "",
                    "timestamp": row.get("created_at", ""),
                    "actor": "System",
                })
        except Exception:
            pass

    # 3. Fetch live GitLab events for org projects
    gitlab_org = _get_org_gitlab_org(org_id)
    if gitlab_org:
        try:
            gl = GitLabIntegration(base_url=_get_org_gitlab_url(org_id))
            projects = await gl.get_org_projects(
                gitlab_org, limit=3,
                project=_get_org_gitlab_project(org_id),
            )
            for proj in projects[:3]:
                events = await gl.get_project_events(proj["id"], limit=10)
                for ev in events:
                    a_type = "pr" if "merge" in (ev.get("action", "") + ev.get("target_type", "")).lower() else "event"
                    title = ev.get("target_title") or ev.get("action", "")
                    activities.append({
                        "id": f"gl-{ev.get('id', '')}",
                        "type": a_type,
                        "icon": "git-pull-request" if a_type == "pr" else "git-commit",
                        "title": f"{ev.get('action', '')} — {proj['name']}",
                        "description": title,
                        "timestamp": ev.get("created_at", ""),
                        "actor": ev.get("author", ""),
                        "ml_risk": None,
                    })
        except Exception:
            pass

    # 4. For MR activities, attach ML risk scores
    if activities:
        usernames = _get_org_gitlab_usernames(org_id)
        if usernames:
            try:
                gl = GitLabIntegration(base_url=_get_org_gitlab_url(org_id))
                for username in usernames[:5]:
                    mrs = await gl.get_member_open_mrs(username, limit=5)
                    for mr in mrs:
                        activities.append({
                            "id": f"mr-{mr['id']}",
                            "type": "pr",
                            "icon": "git-pull-request",
                            "title": f"MR !{mr['iid']}: {mr['title']}",
                            "description": f"by {mr['author']} → {mr.get('target_branch', 'main')}",
                            "timestamp": mr.get("updated_at") or mr.get("created_at", ""),
                            "actor": mr["author"],
                            "ml_risk": mr.get("ml_risk"),
                        })
            except Exception:
                pass

    # Deduplicate by id
    seen = set()
    unique = []
    for a in activities:
        aid = a.get("id", "")
        if aid and aid in seen:
            continue
        seen.add(aid)
        unique.append(a)
    activities = unique

    if activity_type:
        activities = [a for a in activities if a["type"] == activity_type]
    if actor:
        al = actor.lower()
        activities = [a for a in activities if al in a.get("actor", "").lower()]

    activities.sort(key=lambda x: x.get("timestamp", ""), reverse=True)
    return {"activities": activities[:limit]}


@router.get("/user/{username}")
async def get_user_activity(
    username: str,
    limit: int = 10,
    current_user: dict = Depends(get_current_user),
):
    """Return recent commits, merge requests, and issues for a specific user."""
    org_id = get_user_org_id(current_user["email"])
    commits: list = []
    merge_requests: list = []
    issues: list = []

    # 1. Commits / events from DB filtered by actor
    db = get_db()
    if db:
        try:
            result = (
                db.table("gitlab_events")
                .select("*")
                .order("created_at", desc=True)
                .limit(limit * 3)
                .execute()
            )
            for row in (result.data or []):
                payload = row.get("payload") or {}
                actor_name = (
                    payload.get("user_username")
                    or payload.get("sender", {}).get("login")
                    or payload.get("user", {}).get("username", "")
                )
                if username.lower() not in actor_name.lower():
                    continue
                evt_type = row.get("event_type", "event")
                if evt_type == "push":
                    for c in (payload.get("commits") or []):
                        commits.append({
                            "id": c.get("id", "")[:8],
                            "message": c.get("message", ""),
                            "timestamp": c.get("timestamp") or row.get("created_at", ""),
                            "url": c.get("url", ""),
                            "repo": row.get("repository", ""),
                        })
                elif evt_type == "pull_request":
                    oa = payload.get("object_attributes", {})
                    merge_requests.append({
                        "id": row.get("id"),
                        "iid": oa.get("iid"),
                        "title": oa.get("title", ""),
                        "state": oa.get("state", ""),
                        "url": oa.get("url", ""),
                        "timestamp": oa.get("updated_at") or row.get("created_at", ""),
                        "repo": row.get("repository", ""),
                    })
        except Exception:
            pass

    # 2. Live GitLab MRs and issues
    gitlab_org = _get_org_gitlab_org(org_id)
    if gitlab_org:
        try:
            gl = GitLabIntegration(base_url=_get_org_gitlab_url(org_id))
            mrs = await gl.get_member_open_mrs(username, limit=limit)
            for mr in mrs:
                merge_requests.append({
                    "id": mr["id"],
                    "iid": mr.get("iid"),
                    "title": mr["title"],
                    "state": mr["state"],
                    "url": mr.get("web_url", ""),
                    "timestamp": mr.get("updated_at") or mr.get("created_at", ""),
                    "repo": "",
                    "ml_risk": mr.get("ml_risk"),
                })
            user_issues = await gl.get_member_assigned_issues(username, limit=limit)
            for issue in user_issues:
                issues.append({
                    "id": issue["id"],
                    "iid": issue.get("iid"),
                    "title": issue["title"],
                    "state": issue["state"],
                    "url": issue.get("web_url", ""),
                    "timestamp": issue.get("created_at", ""),
                    "labels": issue.get("labels", []),
                })
        except Exception:
            pass

    # Deduplicate MRs by id
    seen_mr = set()
    unique_mrs = []
    for mr in merge_requests:
        if mr["id"] not in seen_mr:
            seen_mr.add(mr["id"])
            unique_mrs.append(mr)
    merge_requests = unique_mrs

    commits.sort(key=lambda x: x.get("timestamp", ""), reverse=True)
    merge_requests.sort(key=lambda x: x.get("timestamp", ""), reverse=True)
    issues.sort(key=lambda x: x.get("timestamp", ""), reverse=True)

    return {
        "username": username,
        "commits": commits[:limit],
        "merge_requests": merge_requests[:limit],
        "issues": issues[:limit],
    }
