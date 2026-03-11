from typing import Optional
from fastapi import APIRouter

from ..services.notification_service import NotificationService

router = APIRouter(prefix="/notifications", tags=["Notifications"])
_svc = NotificationService()


@router.get("/")
async def list_notifications(unread_only: bool = False, limit: int = 50):
    items = await _svc.list(unread_only=unread_only, limit=limit)
    count = await _svc.unread_count()
    return {"notifications": items, "unread_count": count}


@router.get("/unread-count")
async def unread_count():
    return {"unread_count": await _svc.unread_count()}


@router.post("/{notification_id}/read")
async def mark_read(notification_id: str):
    ok = await _svc.mark_read(notification_id)
    return {"success": ok}


@router.post("/read-all")
async def mark_all_read():
    count = await _svc.mark_all_read()
    return {"marked": count}


@router.post("/")
async def create_notification(
    title: str,
    body: str,
    category: str = "system",
    severity: str = "info",
    link: Optional[str] = None,
):
    entry = await _svc.create(title=title, body=body, category=category, severity=severity, link=link)
    return entry
