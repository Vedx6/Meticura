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
