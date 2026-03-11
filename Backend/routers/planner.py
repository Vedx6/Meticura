"""Planner router — team schedule with GitLab MRs/issues and ML risk scoring."""

from typing import List, Optional

from fastapi import APIRouter, Depends

from ..routers.auth import get_current_user
from ..services.db_manager import get_db, get_user_org_id
from ..services.gitlab_integration import GitLabIntegration

router = APIRouter(prefix="/planner", tags=["Planner"])


def _get_org_members(org_id: Optional[str]) -> List[dict]:
    """Return users with gitlab_username for an org."""
    db = get_db()
    if not db or not org_id:
        return []
    try:
        result = (
            db.table("users")
            .select("id, email, full_name, gitlab_username, role")
            .eq("org_id", org_id)
            .execute()
        )
        return result.data or []
    except Exception:
        return []


@router.get("/members-tasks")
async def get_members_tasks(current_user: dict = Depends(get_current_user)):
    """Return all org members with their assigned tasks (including deadlines)."""
    db = get_db()
    org_id = get_user_org_id(current_user["email"])

    # Collect members from team_workload (most reliable source of active assignees)
    workload_members: List[dict] = []
    if db:
        try:
            q = db.table("team_workload").select("member_name, task_count, blocked_count, pr_count")
            if org_id:
                q = q.eq("org_id", org_id)
            res = q.order("member_name").execute()
            workload_members = res.data or []
            # Fallback: if org filter returned nothing, fetch all
            if not workload_members and org_id:
                res2 = db.table("team_workload").select("member_name, task_count, blocked_count, pr_count").order("member_name").execute()
                workload_members = res2.data or []
        except Exception:
            pass

    # Also collect members from users table for name enrichment AND to ensure
    # all org members appear in the grid (even if they have no workload entry)
    org_users: List[dict] = []
    user_map: dict = {}
    if db and org_id:
        try:
            ures = db.table("users").select("email, full_name, gitlab_username").eq("org_id", org_id).execute()
            org_users = ures.data or []
            for u in org_users:
                if u.get("email"):
                    user_map[u["email"].lower()] = u.get("full_name") or u["email"]
        except Exception:
            pass

    # Build member list: prefer full_name from users table if assignee is an email
    def resolve_display_name(member_name: str) -> str:
        return user_map.get(member_name.lower(), member_name)

    # Fetch all tasks and group by assignee.
    # Try with deadline column first; fall back gracefully if migration not applied.
    tasks_by_assignee: dict = {}
    if db:
        raw_tasks = []
        try:
            tres = db.table("tasks").select(
                "id, title, status, is_blocked, priority, assignee, deadline, project_id, created_at"
            ).neq("status", "done").order("created_at", desc=True).execute()
            raw_tasks = tres.data or []
        except Exception:
            # deadline column may not exist — retry without it
            try:
                tres2 = db.table("tasks").select(
                    "id, title, status, is_blocked, priority, assignee, project_id, created_at"
                ).neq("status", "done").order("created_at", desc=True).execute()
                raw_tasks = tres2.data or []
                for t in raw_tasks:
                    t.setdefault("deadline", None)
            except Exception:
                raw_tasks = []

        for task in raw_tasks:
            a = (task.get("assignee") or "").strip()
            if not a:
                continue
            tasks_by_assignee.setdefault(a, []).append(task)

    members_out = []
    for wm in workload_members:
        mn = wm.get("member_name", "").strip()
        if not mn:
            continue
        tasks = tasks_by_assignee.get(mn, [])
        members_out.append({
            "member_name": mn,
            "display_name": resolve_display_name(mn),
            "task_count": wm.get("task_count", len(tasks)),
            "blocked_count": wm.get("blocked_count", 0),
            "pr_count": wm.get("pr_count", 0),
            "tasks": tasks,
        })

    # Include assignees that have tasks but are not in workload table
    known = {m["member_name"] for m in members_out}
    for assignee, tasks in tasks_by_assignee.items():
        if assignee not in known:
            members_out.append({
                "member_name": assignee,
                "display_name": resolve_display_name(assignee),
                "task_count": len(tasks),
                "blocked_count": sum(1 for t in tasks if t.get("is_blocked")),
                "pr_count": 0,
                "tasks": tasks,
            })
            known.add(assignee)

    # Include org users (from users table) who have no workload entry and no tasks
    # These are the members that show up in GitLab Assignments but not the grid
    for u in org_users:
        email = (u.get("email") or "").strip()
        full_name = u.get("full_name") or email
        if not email:
            continue
        # Match by email or by full_name against known member_names
        if email not in known and full_name not in known:
            members_out.append({
                "member_name": email,
                "display_name": full_name,
                "task_count": 0,
                "blocked_count": 0,
                "pr_count": 0,
                "tasks": [],
            })
            known.add(email)

    # Sort alphabetically by display name
    members_out.sort(key=lambda m: m["display_name"].lower())

    return {"members": members_out}


@router.get("/team-schedule")
async def get_team_schedule(current_user: dict = Depends(get_current_user)):
    """Fetch open MRs and issues for all team members from GitLab, with ML risk scores."""
    org_id = get_user_org_id(current_user["email"])
    members = _get_org_members(org_id)

    gitlab_usernames = [m["gitlab_username"] for m in members if m.get("gitlab_username")]
    if not gitlab_usernames:
        return {"members": [], "message": "No team members with GitLab usernames configured"}

    gl = GitLabIntegration()
    team_data = await gl.get_team_schedule(gitlab_usernames)

    # Enrich with full_name from DB
    username_to_name = {m["gitlab_username"]: m.get("full_name", m.get("email", "")) for m in members if m.get("gitlab_username")}
    for entry in team_data:
        entry["full_name"] = username_to_name.get(entry["gitlab_username"], entry["gitlab_username"])

    return {"members": team_data}


@router.get("/member/{gitlab_username}")
async def get_member_schedule(gitlab_username: str, current_user: dict = Depends(get_current_user)):
    """Fetch detailed GitLab schedule for a single team member."""
    gl = GitLabIntegration()
    mrs = await gl.get_member_open_mrs(gitlab_username, limit=20)
    issues = await gl.get_member_assigned_issues(gitlab_username, limit=20)

    risk_scores = [
        mr["ml_risk"]["probability"] for mr in mrs
        if mr.get("ml_risk") and mr["ml_risk"].get("probability") is not None
    ]
    avg_risk = round(sum(risk_scores) / len(risk_scores), 2) if risk_scores else 0.0

    return {
        "gitlab_username": gitlab_username,
        "open_mrs": mrs,
        "assigned_issues": issues,
        "mr_count": len(mrs),
        "issue_count": len(issues),
        "avg_risk_score": avg_risk,
    }

async def get_team_schedule(current_user: dict = Depends(get_current_user)):
    """Fetch open MRs and issues for all team members from GitLab, with ML risk scores."""
    org_id = get_user_org_id(current_user["email"])
    members = _get_org_members(org_id)

    gitlab_usernames = [m["gitlab_username"] for m in members if m.get("gitlab_username")]
    if not gitlab_usernames:
        return {"members": [], "message": "No team members with GitLab usernames configured"}

    gl = GitLabIntegration()
    team_data = await gl.get_team_schedule(gitlab_usernames)

    # Enrich with full_name from DB
    username_to_name = {m["gitlab_username"]: m.get("full_name", m.get("email", "")) for m in members if m.get("gitlab_username")}
    for entry in team_data:
        entry["full_name"] = username_to_name.get(entry["gitlab_username"], entry["gitlab_username"])

    return {"members": team_data}


@router.get("/member/{gitlab_username}")
async def get_member_schedule(gitlab_username: str, current_user: dict = Depends(get_current_user)):
    """Fetch detailed GitLab schedule for a single team member."""
    gl = GitLabIntegration()
    mrs = await gl.get_member_open_mrs(gitlab_username, limit=20)
    issues = await gl.get_member_assigned_issues(gitlab_username, limit=20)

    risk_scores = [
        mr["ml_risk"]["probability"] for mr in mrs
        if mr.get("ml_risk") and mr["ml_risk"].get("probability") is not None
    ]
    avg_risk = round(sum(risk_scores) / len(risk_scores), 2) if risk_scores else 0.0

    return {
        "gitlab_username": gitlab_username,
        "open_mrs": mrs,
        "assigned_issues": issues,
        "mr_count": len(mrs),
        "issue_count": len(issues),
        "avg_risk_score": avg_risk,
    }
