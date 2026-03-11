"""Analytics router — commit stats, MR analysis, developer velocity & code churn."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query

from ..routers.auth import get_current_user
from ..services.db_manager import get_db, get_user_org_id
from ..services.gitlab_integration import GitLabIntegration
from ..core.config import settings

router = APIRouter(prefix="/analytics", tags=["Analytics"])


# ── helpers ──────────────────────────────────────────────────

def _org_gitlab_org(org_id: Optional[str]) -> Optional[str]:
    db = get_db()
    if db and org_id:
        try:
            result = db.table("organizations").select("gitlab_org").eq("id", org_id).limit(1).execute()
            if result.data and result.data[0].get("gitlab_org"):
                return result.data[0]["gitlab_org"]
        except Exception:
            pass
    return settings.GITLAB_ORG or None


def _org_gitlab_url(org_id: Optional[str]) -> Optional[str]:
    """Return the custom GitLab base URL stored on the org, or None (uses env/default)."""
    db = get_db()
    if db and org_id:
        try:
            result = db.table("organizations").select("gitlab_url").eq("id", org_id).limit(1).execute()
            if result.data and result.data[0].get("gitlab_url"):
                return result.data[0]["gitlab_url"]
        except Exception:
            pass
    return None


def _org_members(org_id: Optional[str]) -> List[Dict]:
    db = get_db()
    if not db or not org_id:
        return []
    try:
        result = (
            db.table("users")
            .select("id, email, full_name, gitlab_username")
            .eq("org_id", org_id)
            .execute()
        )
        return result.data or []
    except Exception:
        return []


async def _fetch_project_events(gl: GitLabIntegration, gitlab_org: str, days: int = 30) -> List[Dict]:
    """Fetch recent events for organisation projects from GitLab."""
    import httpx

    events: List[Dict] = []
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            # Get org projects
            r = await client.get(
                f"{gl._api_base}/groups/{gitlab_org}/projects",
                params={"per_page": 20, "order_by": "last_activity_at"},
                headers=gl._headers,
            )
            if r.status_code != 200:
                return events
            projects = r.json()

            # Get events for top 5 active projects
            for proj in projects[:5]:
                pid = proj["id"]
                er = await client.get(
                    f"{gl._api_base}/projects/{pid}/events",
                    params={"per_page": 100},
                    headers=gl._headers,
                )
                if er.status_code == 200:
                    for ev in er.json():
                        ev["_project_name"] = proj.get("name", "")
                        events.append(ev)
    except Exception:
        pass
    return events


# ── Overview ─────────────────────────────────────────────────

@router.get("/overview")
async def analytics_overview(current_user: dict = Depends(get_current_user)):
    """High-level stats: commits, MRs, active devs, files changed (last 30 days)."""
    org_id = get_user_org_id(current_user["email"])
    gitlab_org = _org_gitlab_org(org_id)
    members = _org_members(org_id)

    overview = {
        "commits_30d": 0,
        "merge_requests_30d": 0,
        "active_developers": len(members),
        "files_changed_30d": 0,
    }

    if not gitlab_org:
        return overview

    gl = GitLabIntegration(base_url=_org_gitlab_url(org_id))
    import httpx

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            # Fetch org projects
            r = await client.get(
                f"{gl._api_base}/groups/{gitlab_org}/projects",
                params={"per_page": 20, "order_by": "last_activity_at"},
                headers=gl._headers,
            )
            if r.status_code != 200:
                return overview
            projects = r.json()

            total_commits = 0
            total_mrs = 0
            contributors = set()
            files_changed = set()

            for proj in projects[:5]:
                pid = proj["id"]

                # Commits
                cr = await client.get(
                    f"{gl._api_base}/projects/{pid}/repository/commits",
                    params={"per_page": 100, "since": _days_ago_iso(30)},
                    headers=gl._headers,
                )
                if cr.status_code == 200:
                    commits = cr.json()
                    total_commits += len(commits)
                    for c in commits:
                        contributors.add(c.get("author_name", ""))

                # MRs
                mr = await client.get(
                    f"{gl._api_base}/projects/{pid}/merge_requests",
                    params={"per_page": 100, "created_after": _days_ago_iso(30)},
                    headers=gl._headers,
                )
                if mr.status_code == 200:
                    total_mrs += len(mr.json())

            overview["commits_30d"] = total_commits
            overview["merge_requests_30d"] = total_mrs
            overview["active_developers"] = len(contributors) or len(members)
    except Exception:
        pass

    return overview


# ── Commit Stats ─────────────────────────────────────────────

@router.get("/commits")
async def commit_stats(
    days: int = Query(30, ge=1, le=365),
    current_user: dict = Depends(get_current_user),
):
    """Commit trend, top contributors, and hotspot files."""
    org_id = get_user_org_id(current_user["email"])
    gitlab_org = _org_gitlab_org(org_id)

    result = {
        "daily_trend": [],
        "top_contributors": [],
        "hotspot_files": [],
        "total": 0,
    }

    if not gitlab_org:
        return result

    gl = GitLabIntegration(base_url=_org_gitlab_url(org_id))
    import httpx

    all_commits: List[Dict] = []
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            r = await client.get(
                f"{gl._api_base}/groups/{gitlab_org}/projects",
                params={"per_page": 10, "order_by": "last_activity_at"},
                headers=gl._headers,
            )
            if r.status_code != 200:
                return result
            projects = r.json()

            for proj in projects[:5]:
                pid = proj["id"]
                cr = await client.get(
                    f"{gl._api_base}/projects/{pid}/repository/commits",
                    params={"per_page": 100, "since": _days_ago_iso(days)},
                    headers=gl._headers,
                )
                if cr.status_code == 200:
                    for c in cr.json():
                        c["_project_id"] = pid
                        c["_project_name"] = proj.get("name", "")
                        all_commits.append(c)
    except Exception:
        pass

    if not all_commits:
        return result

    result["total"] = len(all_commits)

    # Daily trend
    daily: Dict[str, int] = defaultdict(int)
    for c in all_commits:
        date_str = c.get("created_at", "")[:10]
        if date_str:
            daily[date_str] += 1
    result["daily_trend"] = [
        {"date": d, "commits": n} for d, n in sorted(daily.items())
    ]

    # Top contributors
    author_counts: Dict[str, int] = defaultdict(int)
    for c in all_commits:
        author_counts[c.get("author_name", "Unknown")] += 1
    result["top_contributors"] = sorted(
        [{"author": a, "commits": n} for a, n in author_counts.items()],
        key=lambda x: x["commits"],
        reverse=True,
    )[:10]

    # Hotspot files — look at diffs of recent commits (sample)
    file_counts: Dict[str, int] = defaultdict(int)
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            for c in all_commits[:20]:
                pid = c.get("_project_id")
                sha = c.get("id")
                if not pid or not sha:
                    continue
                dr = await client.get(
                    f"{gl._api_base}/projects/{pid}/repository/commits/{sha}/diff",
                    params={"per_page": 50},
                    headers=gl._headers,
                )
                if dr.status_code == 200:
                    for diff in dr.json():
                        path = diff.get("new_path") or diff.get("old_path", "")
                        if path:
                            file_counts[path] += 1
    except Exception:
        pass

    result["hotspot_files"] = sorted(
        [{"file": f, "changes": n} for f, n in file_counts.items()],
        key=lambda x: x["changes"],
        reverse=True,
    )[:15]

    return result


# ── Merge Request Stats ──────────────────────────────────────

@router.get("/merge-requests")
async def merge_request_stats(
    days: int = Query(30, ge=1, le=365),
    current_user: dict = Depends(get_current_user),
):
    """MR trend and action breakdown."""
    org_id = get_user_org_id(current_user["email"])
    gitlab_org = _org_gitlab_org(org_id)

    result = {
        "daily_trend": [],
        "by_action": {},
        "total": 0,
    }

    if not gitlab_org:
        return result

    gl = GitLabIntegration(base_url=_org_gitlab_url(org_id))
    import httpx

    all_mrs: List[Dict] = []
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            r = await client.get(
                f"{gl._api_base}/groups/{gitlab_org}/projects",
                params={"per_page": 10, "order_by": "last_activity_at"},
                headers=gl._headers,
            )
            if r.status_code != 200:
                return result
            projects = r.json()

            for proj in projects[:5]:
                pid = proj["id"]
                mr = await client.get(
                    f"{gl._api_base}/projects/{pid}/merge_requests",
                    params={"per_page": 100, "created_after": _days_ago_iso(days)},
                    headers=gl._headers,
                )
                if mr.status_code == 200:
                    all_mrs.extend(mr.json())
    except Exception:
        pass

    if not all_mrs:
        return result

    result["total"] = len(all_mrs)

    # Daily trend
    daily: Dict[str, int] = defaultdict(int)
    for mr in all_mrs:
        date_str = mr.get("created_at", "")[:10]
        if date_str:
            daily[date_str] += 1
    result["daily_trend"] = [
        {"date": d, "merge_requests": n} for d, n in sorted(daily.items())
    ]

    # Breakdown by state
    action_counts: Dict[str, int] = defaultdict(int)
    for mr in all_mrs:
        state = mr.get("state", "unknown")
        action_counts[state] += 1
    result["by_action"] = dict(action_counts)

    return result


# ── Developer Velocity ───────────────────────────────────────

@router.get("/velocity")
async def developer_velocity(
    days: int = Query(30, ge=1, le=365),
    current_user: dict = Depends(get_current_user),
):
    """Per-developer commit velocity scores."""
    org_id = get_user_org_id(current_user["email"])
    gitlab_org = _org_gitlab_org(org_id)

    if not gitlab_org:
        return {"developers": []}

    gl = GitLabIntegration(base_url=_org_gitlab_url(org_id))
    import httpx

    author_commits: Dict[str, int] = defaultdict(int)
    author_mrs: Dict[str, int] = defaultdict(int)

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            r = await client.get(
                f"{gl._api_base}/groups/{gitlab_org}/projects",
                params={"per_page": 10, "order_by": "last_activity_at"},
                headers=gl._headers,
            )
            if r.status_code != 200:
                return {"developers": []}
            projects = r.json()

            for proj in projects[:5]:
                pid = proj["id"]

                cr = await client.get(
                    f"{gl._api_base}/projects/{pid}/repository/commits",
                    params={"per_page": 100, "since": _days_ago_iso(days)},
                    headers=gl._headers,
                )
                if cr.status_code == 200:
                    for c in cr.json():
                        author_commits[c.get("author_name", "Unknown")] += 1

                mr = await client.get(
                    f"{gl._api_base}/projects/{pid}/merge_requests",
                    params={"per_page": 100, "created_after": _days_ago_iso(days)},
                    headers=gl._headers,
                )
                if mr.status_code == 200:
                    for m in mr.json():
                        author = m.get("author", {}).get("name", "Unknown")
                        author_mrs[author] += 1
    except Exception:
        pass

    developers = []
    for dev, commits in author_commits.items():
        cpd = commits / max(days, 1)
        mrs = author_mrs.get(dev, 0)
        velocity_score = (commits * 1.0 + mrs * 3.0) / max(days / 7, 1)
        developers.append({
            "developer": dev,
            "commits": commits,
            "merge_requests": mrs,
            "commits_per_day": round(cpd, 2),
            "velocity_score": round(velocity_score, 1),
        })

    developers.sort(key=lambda x: x["velocity_score"], reverse=True)
    return {"developers": developers[:15]}


# ── Code Churn ───────────────────────────────────────────────

@router.get("/churn")
async def code_churn(
    days: int = Query(30, ge=1, le=365),
    current_user: dict = Depends(get_current_user),
):
    """Daily additions/deletions (code churn)."""
    org_id = get_user_org_id(current_user["email"])
    gitlab_org = _org_gitlab_org(org_id)

    if not gitlab_org:
        return {"daily": [], "total_added": 0, "total_deleted": 0}

    gl = GitLabIntegration(base_url=_org_gitlab_url(org_id))
    import httpx

    daily_churn: Dict[str, Dict[str, int]] = defaultdict(lambda: {"additions": 0, "deletions": 0})

    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            r = await client.get(
                f"{gl._api_base}/groups/{gitlab_org}/projects",
                params={"per_page": 10, "order_by": "last_activity_at"},
                headers=gl._headers,
            )
            if r.status_code != 200:
                return {"daily": [], "total_added": 0, "total_deleted": 0}
            projects = r.json()

            for proj in projects[:3]:
                pid = proj["id"]
                cr = await client.get(
                    f"{gl._api_base}/projects/{pid}/repository/commits",
                    params={"per_page": 50, "since": _days_ago_iso(days), "with_stats": "true"},
                    headers=gl._headers,
                )
                if cr.status_code == 200:
                    for c in cr.json():
                        date_str = c.get("created_at", "")[:10]
                        stats = c.get("stats") or {}
                        if date_str:
                            daily_churn[date_str]["additions"] += stats.get("additions", 0)
                            daily_churn[date_str]["deletions"] += stats.get("deletions", 0)
    except Exception:
        pass

    daily_list = sorted(
        [{"date": d, "additions": v["additions"], "deletions": v["deletions"]} for d, v in daily_churn.items()]
    )

    total_added = sum(d["additions"] for d in daily_list)
    total_deleted = sum(d["deletions"] for d in daily_list)

    return {"daily": daily_list, "total_added": total_added, "total_deleted": total_deleted}


# ── Utility ──────────────────────────────────────────────────

def _days_ago_iso(days: int) -> str:
    from datetime import timedelta
    dt = datetime.now(timezone.utc) - timedelta(days=days)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")
