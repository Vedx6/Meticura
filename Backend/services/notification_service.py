"""Notification service — in-memory store with DB persistence when available."""
from datetime import datetime, timezone
from typing import Optional
import uuid


_notifications = []


class NotificationService:
    def _get_db(self):
        try:
            from .db_manager import get_db
            return get_db()
        except Exception:
            pass
        try:
            from .database import SupabaseService
            svc = SupabaseService()
            return svc.get_client() if svc.client else None
        except Exception:
            return None

    async def create(
        self,
        title: str,
        body: str,
        category: str = "system",
        severity: str = "info",
        link: Optional[str] = None,
    ) -> dict:
        entry = {
            "id": str(uuid.uuid4()),
            "title": title,
            "body": body,
            "category": category,
            "severity": severity,
            "link": link,
            "read": False,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        db = self._get_db()
        if db:
            try:
                db.table("notifications").insert(entry).execute()
            except Exception:
                pass
        _notifications.insert(0, entry)
        # Keep ceiling
        if len(_notifications) > 200:
            _notifications.pop()
        return entry

    async def list(self, unread_only: bool = False, limit: int = 50) -> list:
        db = self._get_db()
        if db:
            try:
                q = db.table("notifications").select("*").order("created_at", desc=True).limit(limit)
                if unread_only:
                    q = q.eq("read", False)
                result = q.execute()
                if result.data:
                    return result.data
            except Exception:
                pass
        items = _notifications
        if unread_only:
            items = [n for n in items if not n["read"]]
        return items[:limit]

    async def mark_read(self, notification_id: str) -> bool:
        db = self._get_db()
        if db:
            try:
                db.table("notifications").update({"read": True}).eq("id", notification_id).execute()
            except Exception:
                pass
        for n in _notifications:
            if n["id"] == notification_id:
                n["read"] = True
                return True
        return False

    async def mark_all_read(self) -> int:
        count = 0
        db = self._get_db()
        if db:
            try:
                db.table("notifications").update({"read": True}).eq("read", False).execute()
            except Exception:
                pass
        for n in _notifications:
            if not n["read"]:
                n["read"] = True
                count += 1
        return count

    async def unread_count(self) -> int:
        db = self._get_db()
        if db:
            try:
                result = db.table("notifications").select("id", count="exact").eq("read", False).execute()
                if result.count is not None:
                    return result.count
            except Exception:
                pass
        return sum(1 for n in _notifications if not n["read"])
