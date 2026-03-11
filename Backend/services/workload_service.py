"""Workload service with DB-first and demo fallback behavior."""

from __future__ import annotations

from copy import deepcopy
from typing import Dict, List, Optional

from .db_manager import get_db


_DEMO_WORKLOAD: List[Dict] = [
    {
        "member_name": "Alice",
        "task_count": 5,
        "blocked_count": 0,
        "pr_count": 3,
        "expertise_score": 0.85,
    },
    {
        "member_name": "Bob",
        "task_count": 6,
        "blocked_count": 1,
        "pr_count": 2,
        "expertise_score": 0.72,
    },
    {
        "member_name": "Charlie",
        "task_count": 7,
        "blocked_count": 1,
        "pr_count": 1,
        "expertise_score": 0.65,
    },
    {
        "member_name": "Dave",
        "task_count": 8,
        "blocked_count": 0,
        "pr_count": 1,
        "expertise_score": 0.58,
    },
]


def _normalize_name(member_name: str) -> str:
    return member_name.strip().lower()


def _find_member_index(member_name: str) -> Optional[int]:
    target = _normalize_name(member_name)
    for index, member in enumerate(_DEMO_WORKLOAD):
        if _normalize_name(member.get("member_name", "")) == target:
            return index
    return None


def sync_demo_member_workload(member_name: str, task_count: int, blocked_count: int) -> None:
    """Synchronize in-memory workload for project/task demo mode."""
    idx = _find_member_index(member_name)
    if idx is None:
        _DEMO_WORKLOAD.append(
            {
                "member_name": member_name,
                "task_count": max(task_count, 0),
                "blocked_count": max(blocked_count, 0),
                "pr_count": 0,
                "expertise_score": 0.0,
            }
        )
        return

    _DEMO_WORKLOAD[idx]["task_count"] = max(task_count, 0)
    _DEMO_WORKLOAD[idx]["blocked_count"] = max(blocked_count, 0)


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
    def __init__(self):
        self.db = _resolve_db()

    async def get_all(self) -> List[Dict]:
        if not self.db:
            return deepcopy(sorted(_DEMO_WORKLOAD, key=lambda item: item["member_name"].lower()))

        try:
            result = self.db.table("team_workload").select("*").order("member_name").execute()
            data = result.data or []
            if not data:
                return deepcopy(_DEMO_WORKLOAD)
            return data
        except Exception:
            return deepcopy(_DEMO_WORKLOAD)

    async def get_member(self, member_name: str) -> Optional[Dict]:
        if not self.db:
            idx = _find_member_index(member_name)
            if idx is None:
                return None
            return deepcopy(_DEMO_WORKLOAD[idx])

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
            if _find_member_index(data.get("member_name", "")) is not None:
                return None
            payload = {
                "member_name": data.get("member_name", "").strip(),
                "task_count": int(data.get("task_count", 0) or 0),
                "blocked_count": int(data.get("blocked_count", 0) or 0),
                "pr_count": int(data.get("pr_count", 0) or 0),
                "expertise_score": float(data.get("expertise_score", 0.0) or 0.0),
            }
            _DEMO_WORKLOAD.append(payload)
            return deepcopy(payload)

        try:
            result = self.db.table("team_workload").insert(data).execute()
            return result.data[0] if result.data else None
        except Exception:
            return None

    async def update_member(self, member_name: str, data: Dict) -> Optional[Dict]:
        update_data = {key: value for key, value in data.items() if value is not None}

        if not self.db:
            idx = _find_member_index(member_name)
            if idx is None:
                return None
            if not update_data:
                return deepcopy(_DEMO_WORKLOAD[idx])
            _DEMO_WORKLOAD[idx].update(update_data)
            return deepcopy(_DEMO_WORKLOAD[idx])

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
            idx = _find_member_index(member_name)
            if idx is None:
                return False
            _DEMO_WORKLOAD.pop(idx)
            return True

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
