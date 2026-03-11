"""Events Router - dashboard feed with filtering support."""

from typing import Optional

from fastapi import APIRouter

from ..services.event_service import EventService

router = APIRouter(prefix="/events", tags=["Events"])


@router.get("/")
async def get_events(
    event_type: Optional[str] = None,
    repository: Optional[str] = None,
    limit: int = 20,
):
    event_service = EventService()
    events = await event_service.get_events(
        event_type=event_type,
        repository=repository,
        limit=limit,
    )

    feed_items = []
    for event in events:
        feed_items.append(
            {
                "type": event.get("event_type", "unknown"),
                "actor": event.get("author", "system"),
                "repo": event.get("repository", "unknown"),
                "summary": event.get("message", "Event received"),
                "timestamp": event.get("created_at", ""),
                "action": event.get("action", ""),
                "branch": event.get("branch", ""),
                "files_count": len(event.get("files_changed", [])),
                "dependencies_changed": event.get("dependencies_changed", False),
            }
        )

    return feed_items
