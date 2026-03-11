"""Workload service — DB-only, no demo fallback."""

from __future__ import annotations

from typing import Dict, List, Optional

from .db_manager import get_db


def _resolve_db():
    try:
        db = get_db()
        if db is not None:
            return db
    except Exception:
        pass

    try:
        from .database import SupabaseService

        service = SupabaseService()
        if service.client is not None:
            return service.get_client()
    except Exception:
        pass

    return None


class WorkloadService:
    def __init__(self, org_id: str = None):
        self.db = _resolve_db()
        self.org_id = org_id

    async def get_all(self) -> List[Dict]:
        if not self.db:
            return []

        try:
            query = self.db.table("team_workload").select("*").order("member_name")
            if self.org_id:
                query = query.eq("org_id", self.org_id)
            result = query.execute()
            data = result.data or []
            # Fallback: workload records created via task assignment lack org_id;
            # if filtered result is empty, return all members so the tracker is usable.
            if not data and self.org_id:
                fallback = self.db.table("team_workload").select("*").order("member_name").execute()
                data = fallback.data or []
            return data
        except Exception:
            return []

    async def get_member(self, member_name: str) -> Optional[Dict]:
        if not self.db:
            return None

        try:
            result = (
                self.db.table("team_workload")
                .select("*")
                .eq("member_name", member_name)
                .limit(1)
                .execute()
            )
            return result.data[0] if result.data else None
        except Exception:
            return None

    async def create_member(self, data: Dict) -> Optional[Dict]:
        if not self.db:
            return None

        try:
            if self.org_id:
                data["org_id"] = self.org_id
            result = self.db.table("team_workload").insert(data).execute()
            return result.data[0] if result.data else None
        except Exception:
            return None

    async def update_member(self, member_name: str, data: Dict) -> Optional[Dict]:
        update_data = {key: value for key, value in data.items() if value is not None}

        if not self.db:
            return None

        if not update_data:
            return await self.get_member(member_name)

        try:
            result = (
                self.db.table("team_workload")
                .update(update_data)
                .eq("member_name", member_name)
                .execute()
            )
            return result.data[0] if result.data else None
        except Exception:
            return None

    async def delete_member(self, member_name: str) -> bool:
        if not self.db:
            return False

        try:
            result = (
                self.db.table("team_workload")
                .delete()
                .eq("member_name", member_name)
                .execute()
            )
            return bool(result.data)
        except Exception:
            return False

    async def get_summary(self) -> Dict:
        members = await self.get_all()
        total_tasks = sum(member.get("task_count", 0) for member in members)
        total_blocked = sum(member.get("blocked_count", 0) for member in members)
        total_prs = sum(member.get("pr_count", 0) for member in members)

        member_count = len(members)
        divisor = member_count if member_count > 0 else 1
        avg_tasks = round(total_tasks / divisor, 1)

        risk = "healthy"
        if total_blocked > 5 or total_prs > 10:
            risk = "critical"
        elif total_blocked > 2 or total_prs > 5:
            risk = "warning"

        return {
            "total_members": member_count,
            "total_tasks": total_tasks,
            "total_blocked": total_blocked,
            "total_prs": total_prs,
            "avg_tasks_per_member": avg_tasks,
            "risk_indicator": risk,
        }
