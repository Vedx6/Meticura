"""Workload Router - Team workload CRUD endpoints."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException

from ..models.workload_schemas import (
    WorkloadMember,
    WorkloadMemberResponse,
    WorkloadSummary,
    WorkloadUpdate,
)
from ..routers.auth import get_current_user
from ..services.db_manager import get_user_org_id
from ..services.workload_service import WorkloadService

router = APIRouter(prefix="/workload", tags=["Workload"])


def _to_model_dict(model, exclude_none: bool = False) -> dict:
    if hasattr(model, "model_dump"):
        return model.model_dump(mode="json", exclude_none=exclude_none)
    return model.dict(exclude_none=exclude_none)


async def _broadcast_workload_event(action: str, member_name: str) -> None:
    """Broadcast workload updates when websocket manager is available."""
    try:
        from ..core.websocket_manager import manager

        await manager.broadcast(
            {
                "type": "workload_update",
                "data": {"action": action, "member": member_name},
            }
        )
    except Exception:
        return


@router.get("/", response_model=List[WorkloadMemberResponse])
async def get_all_workload(current_user: dict = Depends(get_current_user)):
    org_id = get_user_org_id(current_user["email"])
    service = WorkloadService(org_id=org_id)
    return await service.get_all()


@router.get("/summary", response_model=WorkloadSummary)
async def get_workload_summary(current_user: dict = Depends(get_current_user)):
    org_id = get_user_org_id(current_user["email"])
    service = WorkloadService(org_id=org_id)
    return await service.get_summary()


@router.get("/{member_name}", response_model=WorkloadMemberResponse)
async def get_member_workload(member_name: str, current_user: dict = Depends(get_current_user)):
    org_id = get_user_org_id(current_user["email"])
    service = WorkloadService(org_id=org_id)
    member = await service.get_member(member_name)
    if not member:
        raise HTTPException(status_code=404, detail=f"Member '{member_name}' not found")
    return member


@router.post("/", response_model=WorkloadMemberResponse, status_code=201)
async def add_member(member: WorkloadMember, current_user: dict = Depends(get_current_user)):
    org_id = get_user_org_id(current_user["email"])
    service = WorkloadService(org_id=org_id)
    existing = await service.get_member(member.member_name)
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f"Member '{member.member_name}' already exists",
        )

    result = await service.create_member(_to_model_dict(member))
    if not result:
        raise HTTPException(status_code=500, detail="Failed to create member")

    await _broadcast_workload_event("created", member.member_name)
    return result


@router.put("/{member_name}", response_model=WorkloadMemberResponse)
async def update_member_workload(member_name: str, update: WorkloadUpdate, current_user: dict = Depends(get_current_user)):
    org_id = get_user_org_id(current_user["email"])
    service = WorkloadService(org_id=org_id)
    existing = await service.get_member(member_name)
    if not existing:
        raise HTTPException(status_code=404, detail=f"Member '{member_name}' not found")

    result = await service.update_member(member_name, _to_model_dict(update, exclude_none=True))
    if not result:
        raise HTTPException(status_code=500, detail="Failed to update member")

    await _broadcast_workload_event("updated", member_name)
    return result


@router.delete("/{member_name}")
async def remove_member(member_name: str, current_user: dict = Depends(get_current_user)):
    org_id = get_user_org_id(current_user["email"])
    service = WorkloadService(org_id=org_id)
    success = await service.delete_member(member_name)
    if not success:
        raise HTTPException(status_code=404, detail=f"Member '{member_name}' not found")

    await _broadcast_workload_event("deleted", member_name)
    return {"message": f"Member '{member_name}' removed"}
