import hashlib
import hmac
import os
from typing import Optional

from fastapi import APIRouter, Header, HTTPException, Request

from ..services.event_service import EventService
from ..services.risk_engine import compute_risk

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

    event_service = EventService()
    parsed = event_service.parse_event(event_type, payload)
    await event_service.save_event(parsed)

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
