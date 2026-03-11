import hashlib
import hmac
import os
<<<<<<< HEAD
import json
from ..services.database import SupabaseService
from ..services.knowledge_service import KnowledgeService
=======
from typing import Optional

from fastapi import APIRouter, Header, HTTPException, Request

from ..services.event_service import EventService
from ..services.risk_engine import compute_risk
>>>>>>> ad4794a70c4dfb50b8eee83899fd587589a7662a

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])


def _get_db_client():
    try:
        from ..services.db_manager import get_db  # type: ignore

        return get_db()
    except Exception:
        pass

    try:
        from ..services.database import SupabaseService

        svc = SupabaseService()
        return svc.get_client() if svc.client else None
    except Exception:
        return None


def _get_webhook_secret() -> str:
    try:
        from ..core.config import settings  # type: ignore

        return getattr(settings, "GITHUB_WEBHOOK_SECRET", "") or ""
    except Exception:
        return os.getenv("GITHUB_WEBHOOK_SECRET", "")



def _extract_knowledge_payload(event_type: str, payload: dict):
    author = ""
    files_changed = []
    lines_added = 0

    if event_type == "push":
        author = (
            payload.get("sender", {}).get("login")
            or payload.get("pusher", {}).get("name")
            or ""
        )
        for commit in payload.get("commits", []):
            files_changed.extend(commit.get("added", []) or [])
            files_changed.extend(commit.get("modified", []) or [])
            files_changed.extend(commit.get("removed", []) or [])
            lines_added += int(commit.get("added_lines", 0) or 0)

    elif event_type == "pull_request":
        pull_request = payload.get("pull_request", {})
        author = pull_request.get("user", {}).get("login") or payload.get("sender", {}).get("login") or ""
        files_changed = payload.get("files_changed", []) or []
        lines_added = int(payload.get("lines_added", 0) or 0)

    # Keep order stable while removing duplicates.
    deduped = list(dict.fromkeys([path for path in files_changed if path]))
    return author, deduped, lines_added

@router.get("/events")
async def get_webhook_events(
    event_type: Optional[str] = None,
    repository: Optional[str] = None,
    author: Optional[str] = None,
    limit: int = 50,
):
    event_service = EventService()
    events = await event_service.get_events(
        event_type=event_type,
        repository=repository,
        author=author,
        limit=limit,
    )
    return {"events": events}


@router.post("/github")
async def github_webhook(
    request: Request,
    x_hub_signature_256: Optional[str] = Header(default=None),
):
    payload_body = await request.body()

    secret = _get_webhook_secret()
    if secret and x_hub_signature_256:
        expected_sig = "sha256=" + hmac.new(secret.encode(), payload_body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected_sig, x_hub_signature_256):
            raise HTTPException(status_code=401, detail="Invalid signature")

    payload = await request.json()
    event_type = request.headers.get("X-GitHub-Event", "unknown")

<<<<<<< HEAD
    # Process specific events
    try:
        author, files_changed, lines_added = _extract_knowledge_payload(event_type, payload)
        if author and files_changed:
            knowledge_service = KnowledgeService()
            await knowledge_service.update_from_event(
                author=author,
                files_changed=files_changed,
                lines_added=lines_added,
            )
    except Exception:
        pass

    if event_type == "push":
        # Example: Trigger AI analysis on code change
        return {"status": "success", "message": "Push event received and logged"}
    
    if event_type == "pull_request":
        # Example: Analyze PR risk
        return {"status": "success", "message": "PR event received and logged"}
=======
    event_service = EventService()
    parsed = event_service.parse_event(event_type, payload)
    await event_service.save_event(parsed)
>>>>>>> ad4794a70c4dfb50b8eee83899fd587589a7662a

    try:
        db = _get_db_client()
        if db:
            wl_result = db.table("team_workload").select("*").execute()
            workload = wl_result.data or []
            open_prs = sum(item.get("pr_count", 0) for item in workload)
            blocked = sum(item.get("blocked_count", 0) for item in workload)
            total = sum(item.get("task_count", 0) for item in workload)

            risk = compute_risk(open_prs, blocked, total, [parsed])

            try:
                from ..core.websocket_manager import manager  # type: ignore

                await manager.broadcast(
                    {
                        "type": "risk_update",
                        "data": {
                            "level": risk["level"],
                            "color": risk["color"],
                            "score": risk["score"],
                            "reasons": risk["reasons"],
                        },
                    }
                )
                await manager.broadcast(
                    {
                        "type": "event",
                        "data": {
                            "event_type": parsed.get("event_type", ""),
                            "author": parsed.get("author", ""),
                            "repository": parsed.get("repository", ""),
                            "message": parsed.get("message", ""),
                        },
                    }
                )
            except Exception:
                pass
    except Exception as exc:
        print(f"Post-webhook processing error: {exc}")

    return {
        "status": "success",
        "event": event_type,
        "message": f"{event_type} event processed",
    }
