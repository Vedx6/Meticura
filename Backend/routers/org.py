"""Organization management router — org CRUD, member management, GitLab sync, AI insights."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..models.org_schemas import (
    AddMemberRequest,
    AssignmentHistoryEntry,
    InsightGenerateRequest,
    InsightResponse,
    MemberResponse,
    OrgCreate,
    OrgResponse,
    TaskAssignRequest,
    TaskReassignRequest,
    UpdateMemberRequest,
)
from ..routers.auth import get_current_user, hash_password
from ..services.gitlab_service import GitLabService
from ..services.insights_service import InsightsService
from ..services.org_service import OrgService
from ..services.db_manager import get_db

router = APIRouter(prefix="/org", tags=["Organization"])


class JoinOrgRequest(BaseModel):
    slug: str


# ── helpers ──────────────────────────────────────────────────

async def _require_admin(current_user: dict) -> dict:
    db = get_db()
    if not db:
        return current_user
    result = db.table("users").select("role, org_id").eq("email", current_user["email"]).limit(1).execute()
    if not result.data:
        raise HTTPException(status_code=403, detail="User not found")
    user = result.data[0]
    if user.get("role") not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="Admin or manager role required")
    current_user["role"] = user["role"]
    current_user["org_id"] = user.get("org_id")
    return current_user


async def _get_user_org_id(email: str) -> str | None:
    db = get_db()
    if not db:
        return None
    result = db.table("users").select("org_id").eq("email", email).limit(1).execute()
    if result.data:
        return result.data[0].get("org_id")
    return None


# ── Organization ─────────────────────────────────────────────

@router.post("/create", response_model=OrgResponse)
async def create_org(body: OrgCreate, current_user: dict = Depends(get_current_user)):
    service = OrgService()
    org = await service.create_org(body.name, current_user["email"], body.gitlab_org, body.gitlab_url)
    if not org:
        raise HTTPException(status_code=500, detail="Failed to create organization")
    return org


@router.get("/current", response_model=OrgResponse)
async def get_current_org(current_user: dict = Depends(get_current_user)):
    service = OrgService()
    org = await service.get_org_for_user(current_user["email"])
    if not org:
        raise HTTPException(status_code=404, detail="No organization found")
    return org


@router.get("/profile")
async def get_profile(current_user: dict = Depends(get_current_user)):
    service = OrgService()
    return await service.get_user_profile(current_user["email"])


@router.post("/join")
async def join_org(body: JoinOrgRequest, current_user: dict = Depends(get_current_user)):
    """Join an existing org by slug. Only succeeds if user is already a member."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")
    org_result = db.table("organizations").select("id, name, slug").eq("slug", body.slug).limit(1).execute()
    if not org_result.data:
        raise HTTPException(status_code=404, detail="Organization not found")
    org = org_result.data[0]
    user_result = db.table("users").select("id, org_id").eq("email", current_user["email"]).limit(1).execute()
    if not user_result.data:
        raise HTTPException(status_code=404, detail="User not found")
    user = user_result.data[0]
    if user.get("org_id") and str(user["org_id"]) != str(org["id"]):
        raise HTTPException(status_code=403, detail="You are already in a different organization")
    member_check = (
        db.table("users")
        .select("id, role")
        .eq("org_id", org["id"])
        .eq("email", current_user["email"])
        .limit(1)
        .execute()
    )
    if not member_check.data:
        raise HTTPException(
            status_code=403,
            detail="You are not a member of this organization. Ask an admin to add you.",
        )
    return {"org": org, "role": member_check.data[0].get("role", "member"), "message": "Access granted"}


class UpdateGitlabGroupRequest(BaseModel):
    gitlab_org: str
    gitlab_url: Optional[str] = None  # Self-hosted GitLab base URL
    gitlab_project: Optional[str] = None  # Specific repo name, e.g. "my-repo" or leave blank to list all


@router.patch("/gitlab-group")
async def update_gitlab_group(body: UpdateGitlabGroupRequest, current_user: dict = Depends(get_current_user)):
    """Update (or set) the GitLab group namespace and optional custom URL for the org. Admin only."""
    current_user = await _require_admin(current_user)
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")
    org_id = current_user.get("org_id")
    if not org_id:
        raise HTTPException(status_code=404, detail="No organization found")
    update_payload: dict = {"gitlab_org": body.gitlab_org.strip()}
    if body.gitlab_url is not None:
        update_payload["gitlab_url"] = body.gitlab_url.strip().rstrip("/") if body.gitlab_url.strip() else None
    if body.gitlab_project is not None:
        update_payload["gitlab_project"] = body.gitlab_project.strip() or None
    result = db.table("organizations").update(update_payload).eq("id", org_id).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="Failed to update GitLab group")
    return {"gitlab_org": body.gitlab_org.strip(), "gitlab_url": update_payload.get("gitlab_url"), "gitlab_project": update_payload.get("gitlab_project"), "message": "GitLab settings updated"}


@router.get("/check-access")
async def check_access(current_user: dict = Depends(get_current_user)):
    """Check if the current user has org access."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")
    result = db.table("users").select("org_id, role").eq("email", current_user["email"]).limit(1).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="User not found")
    user = result.data[0]
    return {
        "has_org": bool(user.get("org_id")),
        "role": user.get("role", "member"),
        "org_id": user.get("org_id"),
    }


# ── Members ──────────────────────────────────────────────────

@router.get("/members", response_model=List[MemberResponse])
async def list_members(current_user: dict = Depends(get_current_user)):
    user = await _require_admin(current_user)
    org_id = user.get("org_id")
    if not org_id:
        raise HTTPException(status_code=400, detail="You are not part of an organization")
    service = OrgService()
    return await service.get_members(org_id)


@router.post("/members", response_model=MemberResponse)
async def add_member(body: AddMemberRequest, current_user: dict = Depends(get_current_user)):
    user = await _require_admin(current_user)
    org_id = user.get("org_id")
    if not org_id:
        raise HTTPException(status_code=400, detail="You are not part of an organization")

    hashed = hash_password(body.password)
    service = OrgService()
    try:
        member = await service.add_member(org_id, body.model_dump(), hashed)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return member


@router.put("/members/{member_id}", response_model=MemberResponse)
async def update_member(member_id: str, body: UpdateMemberRequest, current_user: dict = Depends(get_current_user)):
    await _require_admin(current_user)
    service = OrgService()
    result = await service.update_member(member_id, body.model_dump(exclude_none=True))
    if not result:
        raise HTTPException(status_code=404, detail="Member not found")
    return result


@router.delete("/members/{member_id}")
async def remove_member(member_id: str, current_user: dict = Depends(get_current_user)):
    await _require_admin(current_user)
    service = OrgService()
    success = await service.remove_member(member_id)
    if not success:
        raise HTTPException(status_code=404, detail="Member not found")
    return {"message": "Member removed from organization"}


@router.post("/members/{member_id}/sync-gitlab")
async def sync_member_gitlab(member_id: str, current_user: dict = Depends(get_current_user)):
    await _require_admin(current_user)
    service = OrgService()
    data = await service.sync_gitlab_data(member_id)
    if not data:
        raise HTTPException(status_code=404, detail="Could not sync GitLab data")
    return data


# ── GitLab lookup ────────────────────────────────────────────

@router.get("/gitlab/{username}")
async def lookup_gitlab_user(username: str, current_user: dict = Depends(get_current_user)):
    # Reject email addresses — the GitLab username, not an email, is required
    if "@" in username:
        raise HTTPException(status_code=400, detail="Provide a GitLab username, not an email address")
    gl = GitLabService()
    profile = await gl.get_full_profile(username)
    if not profile or not profile.get("avatar_url"):
        raise HTTPException(status_code=404, detail="GitLab user not found")
    return profile


# ── Task Assignment ──────────────────────────────────────────

@router.post("/tasks/{task_id}/assign")
async def assign_task(task_id: str, body: TaskAssignRequest, current_user: dict = Depends(get_current_user)):
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database not available")

    # Get current task state
    task = db.table("tasks").select("assignee").eq("id", task_id).limit(1).execute()
    if not task.data:
        raise HTTPException(status_code=404, detail="Task not found")

    previous = task.data[0].get("assignee")

    # Update task
    db.table("tasks").update({"assignee": body.assignee, "updated_at": "now()"}).eq("id", task_id).execute()

    # Log assignment
    db.table("task_assignments").insert({
        "task_id": task_id,
        "previous_assignee": previous,
        "new_assignee": body.assignee,
        "reason": body.reason,
        "assigned_by": current_user["email"],
    }).execute()

    return {"message": f"Task assigned to {body.assignee}"}


@router.post("/tasks/{task_id}/reassign")
async def reassign_task(task_id: str, body: TaskReassignRequest, current_user: dict = Depends(get_current_user)):
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database not available")

    task = db.table("tasks").select("assignee").eq("id", task_id).limit(1).execute()
    if not task.data:
        raise HTTPException(status_code=404, detail="Task not found")

    previous = task.data[0].get("assignee")

    db.table("tasks").update({"assignee": body.new_assignee, "updated_at": "now()"}).eq("id", task_id).execute()

    db.table("task_assignments").insert({
        "task_id": task_id,
        "previous_assignee": previous,
        "new_assignee": body.new_assignee,
        "reason": body.reason or f"Reassigned from {previous}",
        "assigned_by": current_user["email"],
    }).execute()

    return {"message": f"Task reassigned from {previous} to {body.new_assignee}"}


@router.get("/tasks/{task_id}/history", response_model=List[AssignmentHistoryEntry])
async def get_assignment_history(task_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    if not db:
        return []
    result = (
        db.table("task_assignments")
        .select("*")
        .eq("task_id", task_id)
        .order("created_at", desc=True)
        .execute()
    )
    return result.data or []


# ── AI Insights ──────────────────────────────────────────────

@router.get("/insights", response_model=List[InsightResponse])
async def get_insights(current_user: dict = Depends(get_current_user)):
    org_id = await _get_user_org_id(current_user["email"])
    service = InsightsService()
    insights = await service.get_insights(org_id)
    # Auto-generate on first visit when the table is empty
    if not insights:
        insights = await service.generate_insights(org_id)
    return insights


@router.post("/insights/generate", response_model=List[InsightResponse])
async def generate_insights(body: InsightGenerateRequest, current_user: dict = Depends(get_current_user)):
    org_id = await _get_user_org_id(current_user["email"])
    service = InsightsService()
    return await service.generate_insights(org_id)


@router.post("/insights/{insight_id}/read")
async def mark_insight_read(insight_id: str, current_user: dict = Depends(get_current_user)):
    service = InsightsService()
    success = await service.mark_read(insight_id)
    if not success:
        raise HTTPException(status_code=404, detail="Insight not found")
    return {"message": "Insight marked as read"}
