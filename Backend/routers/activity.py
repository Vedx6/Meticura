"""Unified activity timeline — aggregates events, risk changes, workload updates, and docs."""
from typing import Optional
from fastapi import APIRouter

router = APIRouter(prefix="/activity", tags=["Activity"])


def _get_db():
    try:
        from ..services.db_manager import get_db
        return get_db()
    except Exception:
        pass
    try:
        from ..services.database import SupabaseService
        svc = SupabaseService()
        return svc.get_client() if svc.client else None
    except Exception:
        return None


_DEMO_ACTIVITIES = [
    {"id": "a1", "type": "event", "icon": "git-commit", "title": "Push to meticura/platform", "description": "Alice pushed 3 commits to main", "timestamp": "2026-03-11T09:30:00Z", "actor": "Alice"},
    {"id": "a2", "type": "risk", "icon": "shield-alert", "title": "Risk level changed to MEDIUM", "description": "2 open PRs with dependency changes detected", "timestamp": "2026-03-11T09:25:00Z", "actor": "System"},
    {"id": "a3", "type": "task", "icon": "check-square", "title": "Task completed: Implement risk engine", "description": "Bob marked task as done in Sprint 1", "timestamp": "2026-03-11T09:00:00Z", "actor": "Bob"},
    {"id": "a4", "type": "pr", "icon": "git-pull-request", "title": "PR #42 opened: Add knowledge map", "description": "Charlie opened a pull request with 8 files changed", "timestamp": "2026-03-11T08:45:00Z", "actor": "Charlie"},
    {"id": "a5", "type": "doc", "icon": "file-text", "title": "Document updated: Sprint 1 Retro", "description": "Alice updated the retrospective notes", "timestamp": "2026-03-11T08:30:00Z", "actor": "Alice"},
    {"id": "a6", "type": "member", "icon": "user-plus", "title": "New team member added", "description": "Diana joined the team as frontend developer", "timestamp": "2026-03-10T16:00:00Z", "actor": "Admin"},
    {"id": "a7", "type": "event", "icon": "git-commit", "title": "Push to meticura/platform", "description": "Bob pushed 1 commit to feat/dashboard", "timestamp": "2026-03-10T15:00:00Z", "actor": "Bob"},
    {"id": "a8", "type": "risk", "icon": "shield-check", "title": "Risk level changed to LOW", "description": "All blockers resolved, no open high-risk PRs", "timestamp": "2026-03-10T14:30:00Z", "actor": "System"},
]


@router.get("/")
async def get_activity_timeline(
    activity_type: Optional[str] = None,
    actor: Optional[str] = None,
    limit: int = 50,
):
    # Try fetching from multiple sources and merging
    activities = []

    db = _get_db()
    if db:
        try:
            result = db.table("github_events").select("*").order("created_at", desc=True).limit(limit).execute()
            if result.data:
                for row in result.data:
                    activities.append({
                        "id": str(row.get("id", "")),
                        "type": "event",
                        "icon": "git-commit",
                        "title": f"{row.get('event_type', 'event')} — {row.get('repository', '')}",
                        "description": str(row.get("payload", {}).get("commits", [{}])[0].get("message", "")) if row.get("payload") else "",
                        "timestamp": row.get("created_at", ""),
                        "actor": row.get("payload", {}).get("sender", {}).get("login", "unknown") if row.get("payload") else "unknown",
                    })
        except Exception:
            pass

    if not activities:
        activities = list(_DEMO_ACTIVITIES)

    if activity_type:
        activities = [a for a in activities if a["type"] == activity_type]
    if actor:
        al = actor.lower()
        activities = [a for a in activities if al in a.get("actor", "").lower()]

    activities.sort(key=lambda x: x.get("timestamp", ""), reverse=True)
    return {"activities": activities[:limit]}
