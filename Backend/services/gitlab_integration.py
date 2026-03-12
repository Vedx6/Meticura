"""Unified GitLab integration service — fetches MRs, issues, commits, wiki, contributors
for an organization's projects and team members by their gitlab_username."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx

from ..core.config import settings

_log = logging.getLogger("gitlab")

# Supports self-hosted GitLab via GITLAB_URL env var
GITLAB_API = f"{settings.GITLAB_URL.rstrip('/')}/api/v4"
_TIMEOUT = 15.0


def _headers() -> Dict[str, str]:
    h: Dict[str, str] = {"Accept": "application/json"}
    token = settings.GITLAB_TOKEN
    if token:
        h["PRIVATE-TOKEN"] = token
    return h


def _ml_risk_for_mr(mr: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Run ensemble ML prediction for a single MR. Returns None if model not loaded."""
    try:
        from ..data_collection.ensemble_trainer import predict_risk

        changes = mr.get("changes_count") or mr.get("user_notes_count", 0)
        features = {
            "files_changed": float(changes),
            "lines_added": float(mr.get("lines_added", 0)),
            "lines_deleted": float(mr.get("lines_deleted", 0)),
            "add_delete_ratio": round(
                float(mr.get("lines_added", 0)) / max(float(mr.get("lines_deleted", 1)), 1), 2
            ),
            "deps_updated": 0.0,
            "reviewer_count": float(len(mr.get("reviewers", []))),
            "review_comment_count": float(mr.get("user_notes_count", 0)),
            "hours_open": _hours_since(mr.get("created_at")),
            "unique_extensions": 0.0,
            "has_tests": 0.0,
        }
        result = predict_risk(features)
        return result
    except Exception:
        return None


def _hours_since(iso_str: Optional[str]) -> float:
    if not iso_str:
        return 0.0
    try:
        created = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        delta = datetime.now(timezone.utc) - created
        return round(delta.total_seconds() / 3600, 1)
    except Exception:
        return 0.0


class GitLabIntegration:
    """Fetch GitLab data for team members and projects."""

    def __init__(self, token: Optional[str] = None, base_url: Optional[str] = None):
        self._headers = _headers()
        if token:
            self._headers["PRIVATE-TOKEN"] = token
        # Allow per-instance override (from org.gitlab_url), otherwise use module-level default
        self._api_base = f"{base_url.rstrip('/')}/api/v4" if base_url else GITLAB_API
        _log.info("GitLabIntegration init: api_base=%s token=%s",
                  self._api_base, "set" if self._headers.get("PRIVATE-TOKEN") else "NOT SET")

    # ── User / Member ────────────────────────────────────────

    async def get_user_id(self, username: str) -> Optional[int]:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{self._api_base}/users",
                params={"username": username},
                headers=self._headers,
            )
            if r.status_code == 200 and r.json():
                return int(r.json()[0]["id"])
        return None

    # ── Merge Requests ───────────────────────────────────────

    async def get_member_open_mrs(self, username: str, limit: int = 20) -> List[Dict[str, Any]]:
        """Fetch open MRs authored by a GitLab user."""
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{self._api_base}/merge_requests",
                params={
                    "author_username": username,
                    "state": "opened",
                    "per_page": limit,
                    "order_by": "updated_at",
                    "scope": "all",
                },
                headers=self._headers,
            )
            if r.status_code != 200:
                return []
            mrs = []
            for mr in r.json():
                risk = _ml_risk_for_mr(mr)
                mrs.append({
                    "id": mr["id"],
                    "iid": mr["iid"],
                    "title": mr["title"],
                    "state": mr["state"],
                    "web_url": mr["web_url"],
                    "created_at": mr["created_at"],
                    "updated_at": mr["updated_at"],
                    "author": mr.get("author", {}).get("username", username),
                    "project_id": mr.get("project_id"),
                    "source_branch": mr.get("source_branch"),
                    "target_branch": mr.get("target_branch"),
                    "reviewers": [rv.get("username") for rv in (mr.get("reviewers") or [])],
                    "user_notes_count": mr.get("user_notes_count", 0),
                    "has_conflicts": mr.get("has_conflicts", False),
                    "draft": mr.get("draft", False),
                    "ml_risk": risk,
                })
            return mrs

    async def get_member_assigned_issues(self, username: str, limit: int = 20) -> List[Dict[str, Any]]:
        """Fetch open issues assigned to a GitLab user."""
        user_id = await self.get_user_id(username)
        if not user_id:
            return []
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{self._api_base}/issues",
                params={
                    "assignee_id": user_id,
                    "state": "opened",
                    "per_page": limit,
                    "scope": "all",
                },
                headers=self._headers,
            )
            if r.status_code != 200:
                return []
            return [
                {
                    "id": issue["id"],
                    "iid": issue["iid"],
                    "title": issue["title"],
                    "state": issue["state"],
                    "web_url": issue["web_url"],
                    "created_at": issue["created_at"],
                    "labels": issue.get("labels", []),
                    "assignee": username,
                    "project_id": issue.get("project_id"),
                }
                for issue in r.json()
            ]

    # ── Project-level ────────────────────────────────────────

    async def get_project_mrs(self, project_id: int, state: str = "opened", limit: int = 20) -> List[Dict[str, Any]]:
        """Fetch MRs for a project with ML risk scoring."""
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{self._api_base}/projects/{project_id}/merge_requests",
                params={"state": state, "per_page": limit, "order_by": "updated_at"},
                headers=self._headers,
            )
            if r.status_code != 200:
                return []
            mrs = []
            for mr in r.json():
                risk = _ml_risk_for_mr(mr)
                mrs.append({
                    "id": mr["id"],
                    "iid": mr["iid"],
                    "title": mr["title"],
                    "state": mr["state"],
                    "web_url": mr["web_url"],
                    "created_at": mr["created_at"],
                    "author": mr.get("author", {}).get("username", ""),
                    "reviewers": [rv.get("username") for rv in (mr.get("reviewers") or [])],
                    "user_notes_count": mr.get("user_notes_count", 0),
                    "draft": mr.get("draft", False),
                    "ml_risk": risk,
                })
            return mrs

    async def get_project_contributors(self, project_id: int) -> List[Dict[str, Any]]:
        """Fetch contributor stats for a project."""
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{self._api_base}/projects/{project_id}/repository/contributors",
                params={"order_by": "commits", "sort": "desc"},
                headers=self._headers,
            )
            if r.status_code != 200:
                return []
            return [
                {
                    "name": c.get("name"),
                    "email": c.get("email"),
                    "commits": c.get("commits", 0),
                    "additions": c.get("additions", 0),
                    "deletions": c.get("deletions", 0),
                }
                for c in r.json()
            ]

    async def get_project_languages(self, project_id: int) -> Dict[str, float]:
        """Fetch language breakdown for a project."""
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{self._api_base}/projects/{project_id}/languages",
                headers=self._headers,
            )
            if r.status_code == 200:
                return r.json()
        return {}

    # ── Wiki / README ────────────────────────────────────────

    async def get_project_readme(self, project_id: int) -> Optional[Dict[str, Any]]:
        """Fetch the README file from a project."""
        for filename in ["README.md", "README.rst", "README.txt", "README"]:
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                r = await client.get(
                    f"{self._api_base}/projects/{project_id}/repository/files/{filename.replace('/', '%2F')}",
                    params={"ref": "main"},
                    headers=self._headers,
                )
                if r.status_code == 200:
                    data = r.json()
                    import base64
                    content = base64.b64decode(data.get("content", "")).decode("utf-8", errors="replace")
                    return {
                        "filename": filename,
                        "content": content,
                        "size": data.get("size", 0),
                        "project_id": project_id,
                    }
                # Try default branch as fallback
                r2 = await client.get(
                    f"{self._api_base}/projects/{project_id}/repository/files/{filename.replace('/', '%2F')}",
                    params={"ref": "master"},
                    headers=self._headers,
                )
                if r2.status_code == 200:
                    data = r2.json()
                    import base64
                    content = base64.b64decode(data.get("content", "")).decode("utf-8", errors="replace")
                    return {
                        "filename": filename,
                        "content": content,
                        "size": data.get("size", 0),
                        "project_id": project_id,
                    }
        return None

    async def get_project_wiki_pages(self, project_id: int) -> List[Dict[str, Any]]:
        """Fetch wiki pages for a project."""
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{self._api_base}/projects/{project_id}/wikis",
                headers=self._headers,
            )
            if r.status_code != 200:
                return []
            return [
                {
                    "slug": page.get("slug"),
                    "title": page.get("title"),
                    "content": page.get("content", ""),
                    "format": page.get("format", "markdown"),
                }
                for page in r.json()
            ]

    # ── Recent Events ────────────────────────────────────────

    async def get_project_events(self, project_id: int, limit: int = 30) -> List[Dict[str, Any]]:
        """Fetch recent project events (pushes, MRs, comments, etc.)."""
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{self._api_base}/projects/{project_id}/events",
                params={"per_page": limit},
                headers=self._headers,
            )
            if r.status_code != 200:
                return []
            events = []
            for ev in r.json():
                action = ev.get("action_name", "")
                target = ev.get("target_type", "")
                events.append({
                    "id": ev.get("id"),
                    "action": action,
                    "target_type": target,
                    "target_title": ev.get("target_title", ""),
                    "author": ev.get("author", {}).get("username", ""),
                    "created_at": ev.get("created_at", ""),
                    "push_data": ev.get("push_data"),
                    "project_id": project_id,
                })
            return events

    # ── Org-level: Fetch projects for a GitLab namespace ─────

    async def get_org_projects(self, namespace: str, limit: int = 20,
                               project: Optional[str] = None) -> List[Dict[str, Any]]:
        """Fetch projects belonging to a GitLab group/namespace.

        Works without a token for PUBLIC projects when `project` is given.

        Strategies (in order):
          0. Direct project path — if `project` is provided or `namespace` contains '/':
             GET /projects/{encoded_full_path}   (single public project, no token needed)
          1. GET /groups/{namespace}/projects     (group namespace)
          2. GET /users/{namespace}/projects      (personal namespace)
          3. GET /projects?search={namespace}     (search fallback)
        """
        def _shape(p: dict) -> dict:
            return {
                "id": p["id"],
                "name": p["name"],
                "full_path": p.get("path_with_namespace"),
                "description": p.get("description"),
                "web_url": p.get("web_url"),
                "last_activity_at": p.get("last_activity_at"),
                "star_count": p.get("star_count", 0),
            }

        # 302 → sign_in redirect means no token or token invalid — fail fast with clear message
        def _is_auth_redirect(resp: httpx.Response) -> bool:
            return resp.status_code in (301, 302, 303) or resp.status_code == 401

        # Strategy 0: direct project path (works for public repos without token)
        # Build candidate full paths to try directly
        direct_paths: list[str] = []
        if project:
            proj = project.strip().strip("/")
            direct_paths.append(proj if "/" in proj else f"{namespace}/{proj}")
        if "/" in namespace:
            direct_paths.append(namespace)

        if direct_paths:
            async with httpx.AsyncClient(timeout=_TIMEOUT, follow_redirects=False) as direct_client:
                for full_path in direct_paths:
                    encoded_path = full_path.replace("/", "%2F")
                    url0 = f"{self._api_base}/projects/{encoded_path}"
                    _log.info("GitLab [0] DIRECT url=%s", url0)
                    r0 = await direct_client.get(url0, headers=self._headers)
                    _log.info("GitLab [0] DIRECT status=%s body_preview=%.200s", r0.status_code, r0.text)
                    if r0.status_code == 200:
                        p = r0.json()
                        _log.info("GitLab [0] DIRECT found project id=%s name=%s", p.get("id"), p.get("name"))
                        return [_shape(p)]

        # Normalise namespace for strategies 1-3: strip any repo suffix
        real_ns = namespace.split("/")[0] if "/" in namespace else namespace
        encoded = real_ns.replace("/", "%2F")

        async with httpx.AsyncClient(timeout=_TIMEOUT, follow_redirects=False) as client:
            # ── 1. Group namespace ──────────────────────────
            group_url = f"{self._api_base}/groups/{encoded}/projects"
            _log.info("GitLab [1/3] GROUP url=%s", group_url)
            r = await client.get(
                group_url,
                params={"per_page": limit, "order_by": "last_activity_at", "sort": "desc",
                        "include_subgroups": "true"},
                headers=self._headers,
            )
            _log.info("GitLab [1/3] GROUP status=%s body_preview=%.200s", r.status_code, r.text)
            if _is_auth_redirect(r):
                _log.error(
                    "GitLab auth error (status=%s) for namespace=%s — "
                    "GITLAB_TOKEN is missing or invalid. "
                    "Create a token at https://gitlab.com/-/user_settings/personal_access_tokens "
                    "(scopes: read_api) and set GITLAB_TOKEN in Backend/.env",
                    r.status_code, namespace,
                )
                return []
            if r.status_code == 200 and r.json():
                return [_shape(p) for p in r.json()]

            # ── 2. User namespace ───────────────────────────
            user_url = f"{self._api_base}/users/{encoded}/projects"
            _log.info("GitLab [2/3] USER url=%s", user_url)
            r2 = await client.get(
                user_url,
                params={"per_page": limit, "order_by": "updated_at",
                        "visibility": "public"},
                headers=self._headers,
            )
            _log.info("GitLab [2/3] USER status=%s body_preview=%.200s", r2.status_code, r2.text)
            if r2.status_code == 200 and r2.json():
                return [_shape(p) for p in r2.json()]

            # ── 3. Search fallback ──────────────────────────
            search_url = f"{self._api_base}/projects"
            _log.info("GitLab [3/3] SEARCH url=%s namespace=%s", search_url, namespace)
            r3 = await client.get(
                search_url,
                params={"search": namespace, "per_page": limit,
                        "order_by": "last_activity_at", "visibility": "public"},
                headers=self._headers,
            )
            _log.info("GitLab [3/3] SEARCH status=%s body_preview=%.200s", r3.status_code, r3.text)
            if r3.status_code == 200 and r3.json():
                # Filter to only projects whose namespace matches
                matches = [
                    _shape(p) for p in r3.json()
                    if (p.get("namespace", {}).get("path", "").lower() == namespace.lower()
                        or p.get("namespace", {}).get("name", "").lower() == namespace.lower())
                ]
                if matches:
                    _log.info("GitLab [3/3] SEARCH matched %d projects for namespace=%s", len(matches), namespace)
                    return matches
                # If nothing matched the exact namespace, return all results as best-effort
                _log.info("GitLab [3/3] SEARCH no exact namespace match; returning %d search results", len(r3.json()))
                return [_shape(p) for p in r3.json()]

            _log.warning(
                "GitLab get_org_projects: all 3 strategies failed for namespace=%s "
                "(group=%s user=%s search=%s). "
                "Check: 1) GITLAB_TOKEN is set for private/internal repos, "
                "2) namespace is spelled correctly, 3) GITLAB_URL points to the right instance.",
                namespace, r.status_code, r2.status_code, r3.status_code,
            )
        return []

    # ── Team-level aggregation ───────────────────────────────

    async def get_team_schedule(self, gitlab_usernames: List[str]) -> List[Dict[str, Any]]:
        """Fetch open MRs and issues for all team members. Returns per-member data."""
        team_data = []
        for username in gitlab_usernames:
            if not username:
                continue
            mrs = await self.get_member_open_mrs(username, limit=10)
            issues = await self.get_member_assigned_issues(username, limit=10)
            risk_scores = [
                mr["ml_risk"]["probability"] for mr in mrs
                if mr.get("ml_risk") and mr["ml_risk"].get("probability") is not None
            ]
            avg_risk = round(sum(risk_scores) / len(risk_scores), 2) if risk_scores else 0.0
            team_data.append({
                "gitlab_username": username,
                "open_mrs": mrs,
                "assigned_issues": issues,
                "mr_count": len(mrs),
                "issue_count": len(issues),
                "avg_risk_score": avg_risk,
            })
        return team_data

    async def get_team_knowledge(self, gitlab_usernames: List[str]) -> List[Dict[str, Any]]:
        """Fetch recent MR data and compute ML risk profile for each team member."""
        profiles = []
        for username in gitlab_usernames:
            if not username:
                continue
            mrs = await self.get_member_open_mrs(username, limit=15)
            risk_scores = []
            for mr in mrs:
                if mr.get("ml_risk") and mr["ml_risk"].get("probability") is not None:
                    risk_scores.append(mr["ml_risk"]["probability"])

            avg_risk = round(sum(risk_scores) / len(risk_scores), 2) if risk_scores else 0.0
            max_risk = round(max(risk_scores), 2) if risk_scores else 0.0
            risk_level = "HIGH" if avg_risk > 0.6 else "MEDIUM" if avg_risk > 0.3 else "LOW"

            profiles.append({
                "gitlab_username": username,
                "open_mr_count": len(mrs),
                "avg_risk_score": avg_risk,
                "max_risk_score": max_risk,
                "risk_level": risk_level,
                "recent_mrs": mrs[:5],
            })
        return profiles
