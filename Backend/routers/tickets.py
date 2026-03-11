"""Tickets / complaint system router."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..routers.auth import get_current_user
from ..services.db_manager import get_db

router = APIRouter(prefix="/tickets", tags=["Tickets"])


class TicketCreate(BaseModel):
    title: str
    description: Optional[str] = None
    category: str = "complaint"  # bug | feature | complaint | other
    priority: str = "medium"     # low | medium | high | critical


class TicketUpdate(BaseModel):
    status: Optional[str] = None          # open | in_progress | resolved | closed
    priority: Optional[str] = None
    assigned_to: Optional[str] = None
    title: Optional[str] = None
    description: Optional[str] = None


async def _get_org_id(email: str) -> Optional[str]:
    db = get_db()
    if not db:
        return None
    result = db.table("users").select("org_id").eq("email", email).limit(1).execute()
    if result.data:
        return result.data[0].get("org_id")
    return None


async def _is_admin_or_manager(email: str) -> bool:
    db = get_db()
    if not db:
        return False
    result = db.table("users").select("role").eq("email", email).limit(1).execute()
    if result.data:
        return result.data[0].get("role") in ("admin", "manager")
    return False


@router.post("/")
async def create_ticket(body: TicketCreate, current_user: dict = Depends(get_current_user)):
    """Submit a new ticket/complaint."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")

    org_id = await _get_org_id(current_user["email"])
    if not org_id:
        raise HTTPException(status_code=400, detail="You must be part of an organization to submit tickets")

    if body.category not in ("bug", "feature", "complaint", "other"):
        raise HTTPException(status_code=422, detail="category must be one of: bug, feature, complaint, other")
    if body.priority not in ("low", "medium", "high", "critical"):
        raise HTTPException(status_code=422, detail="priority must be one of: low, medium, high, critical")

    result = db.table("tickets").insert({
        "org_id": org_id,
        "title": body.title,
        "description": body.description,
        "category": body.category,
        "priority": body.priority,
        "status": "open",
        "submitted_by": current_user["email"],
    }).execute()

    # supabase-py v2 may return empty data on insert — re-fetch if needed
    if not result.data:
        verify = (
            db.table("tickets")
            .select("*")
            .eq("submitted_by", current_user["email"])
            .eq("org_id", org_id)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        if not verify.data:
            raise HTTPException(status_code=500, detail="Failed to create ticket")
        return verify.data[0]
    return result.data[0]


@router.get("/")
async def list_tickets(
    status: Optional[str] = None,
    category: Optional[str] = None,
    current_user: dict = Depends(get_current_user),
):
    """List tickets for the user's organization."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")

    org_id = await _get_org_id(current_user["email"])
    if not org_id:
        raise HTTPException(status_code=400, detail="You must be part of an organization")

    is_admin = await _is_admin_or_manager(current_user["email"])

    query = db.table("tickets").select("*").eq("org_id", org_id)

    # Non-admins only see their own tickets
    if not is_admin:
        query = query.eq("submitted_by", current_user["email"])

    if status:
        query = query.eq("status", status)
    if category:
        query = query.eq("category", category)

    result = query.order("created_at", desc=True).execute()
    return result.data or []


@router.get("/{ticket_id}")
async def get_ticket(ticket_id: str, current_user: dict = Depends(get_current_user)):
    """Get a single ticket by ID."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")

    org_id = await _get_org_id(current_user["email"])
    result = db.table("tickets").select("*").eq("id", ticket_id).eq("org_id", org_id).limit(1).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Ticket not found")

    ticket = result.data[0]
    is_admin = await _is_admin_or_manager(current_user["email"])
    if not is_admin and ticket["submitted_by"] != current_user["email"]:
        raise HTTPException(status_code=403, detail="Access denied")

    return ticket


@router.put("/{ticket_id}")
async def update_ticket(ticket_id: str, body: TicketUpdate, current_user: dict = Depends(get_current_user)):
    """Update a ticket. Admins/managers can update any field; others can only update their own."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")

    org_id = await _get_org_id(current_user["email"])
    result = db.table("tickets").select("*").eq("id", ticket_id).eq("org_id", org_id).limit(1).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Ticket not found")

    ticket = result.data[0]
    is_admin = await _is_admin_or_manager(current_user["email"])

    if not is_admin and ticket["submitted_by"] != current_user["email"]:
        raise HTTPException(status_code=403, detail="Access denied")

    # Regular users can only update title/description, not status
    updates = body.model_dump(exclude_none=True)
    if not is_admin:
        updates = {k: v for k, v in updates.items() if k in ("title", "description")}

    if body.status and body.status not in ("open", "in_progress", "resolved", "closed"):
        raise HTTPException(status_code=422, detail="status must be: open, in_progress, resolved, closed")

    updates["updated_at"] = "now()"
    updated = db.table("tickets").update(updates).eq("id", ticket_id).execute()
    return updated.data[0] if updated.data else {"message": "Updated"}


@router.delete("/{ticket_id}")
async def delete_ticket(ticket_id: str, current_user: dict = Depends(get_current_user)):
    """Delete a ticket. Admins can delete any; users can delete their own open tickets."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")

    org_id = await _get_org_id(current_user["email"])
    result = db.table("tickets").select("*").eq("id", ticket_id).eq("org_id", org_id).limit(1).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Ticket not found")

    ticket = result.data[0]
    is_admin = await _is_admin_or_manager(current_user["email"])

    if not is_admin:
        if ticket["submitted_by"] != current_user["email"]:
            raise HTTPException(status_code=403, detail="Access denied")
        if ticket["status"] != "open":
            raise HTTPException(status_code=400, detail="Only open tickets can be deleted by their submitter")

    db.table("tickets").delete().eq("id", ticket_id).execute()
    return {"message": "Ticket deleted"}
