import hashlib
import hmac
import json
import os
from typing import Optional

from fastapi import APIRouter, Header, HTTPException, Request

from ..services.event_service import EventService
from ..services.knowledge_service import KnowledgeService
from ..services.risk_engine import compute_risk

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])


def _get_db_client():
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


def _get_webhook_secret() -> str:
    try:
        from ..core.config import settings
        return getattr(settings, "GITLAB_WEBHOOK_SECRET", "") or ""
    except Exception:
        return os.getenv("GITLAB_WEBHOOK_SECRET", "")


def _extract_knowledge_payload(event_type: str, payload: dict):
    author = ""
    files_changed = []
    lines_added = 0

    if event_type == "push":
        author = (
            payload.get("sender", {}).get("login")
            or payload.get("pusher", {}).get("name")
            or payload.get("user_username", "")
            or ""
        )
        for commit in payload.get("commits", []):
            files_changed.extend(commit.get("added", []) or [])
            files_changed.extend(commit.get("modified", []) or [])
            files_changed.extend(commit.get("removed", []) or [])
            lines_added += int(commit.get("added_lines", 0) or 0)

    elif event_type == "pull_request":
        pull_request = payload.get("pull_request", {}) or payload.get("object_attributes", {})
        author = (
            pull_request.get("user", {}).get("login")
            or payload.get("sender", {}).get("login")
            or payload.get("user", {}).get("username", "")
            or ""
        )
        files_changed = payload.get("files_changed", []) or []
        lines_added = int(payload.get("lines_added", 0) or 0)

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


@router.get("/gitlab")
async def gitlab_webhook_verify():
    """Verification endpoint — GitLab and browsers may GET this URL to check it's alive."""
    return {"status": "ok", "message": "GitLab webhook endpoint is active. Use POST to send events."}


@router.post("/gitlab")
async def gitlab_webhook(
    request: Request,
    x_gitlab_token: Optional[str] = Header(default=None),
):
    payload_body = await request.body()

    secret = _get_webhook_secret()
    if secret and x_gitlab_token:
        if x_gitlab_token != secret:
            raise HTTPException(status_code=401, detail="Invalid token")

    payload = await request.json()
    # GitLab sends event type via X-Gitlab-Event header
    event_header = request.headers.get("X-Gitlab-Event", "unknown")
    # Map GitLab event names to our internal types
    event_type_map = {
        "Push Hook": "push",
        "Merge Request Hook": "pull_request",
        "Tag Push Hook": "push",
        "Issue Hook": "issue",
        "Note Hook": "comment",
        "Pipeline Hook": "pipeline",
    }
    event_type = event_type_map.get(event_header, event_header)

    # Parse and save event
    event_service = EventService()
    parsed = event_service.parse_event(event_type, payload)
    await event_service.save_event(parsed)

    # Update knowledge map from webhook events
    try:
        from ..services.knowledge_service import KnowledgeService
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

    # Create notification for the event
    try:
        from ..services.notification_service import NotificationService
        ns = NotificationService()
        repo = parsed.get("repository", "unknown")
        evt_author = parsed.get("author", "unknown")
        if event_type == "push":
            msg = parsed.get("message", "New commits pushed")
            await ns.create(title=f"Push to {repo}", body=f"{evt_author}: {msg}", category="event", severity="info")
        elif event_type == "pull_request":
            msg = parsed.get("message", "Merge request activity")
            await ns.create(title=f"MR in {repo}", body=f"{evt_author}: {msg}", category="event", severity="warning")
    except Exception:
        pass

    # Compute risk and broadcast via WebSocket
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
                from ..core.websocket_manager import manager
                await manager.broadcast({
                    "type": "risk_update",
                    "data": {"level": risk["level"], "color": risk["color"], "score": risk["score"], "reasons": risk["reasons"]},
                })
                await manager.broadcast({
                    "type": "event",
                    "data": {"event_type": parsed.get("event_type", ""), "author": parsed.get("author", ""), "repository": parsed.get("repository", ""), "message": parsed.get("message", "")},
                })
            except Exception:
                pass
    except Exception as exc:
        print(f"Post-webhook processing error: {exc}")

    # CI/CD failure forecasting — triggered by Pipeline Hook and Push Hook
    if event_type in ("pipeline", "push"):
        try:
            await _run_cicd_forecast(event_type, payload)
        except Exception as exc:
            print(f"CI/CD forecast error: {exc}")

    return {"status": "success", "event": event_type, "message": f"{event_type} event processed"}


async def _run_cicd_forecast(event_type: str, payload: dict) -> None:
    """
    Extract the GitLab project ID and branch from the webhook payload, then
    run a CI/CD failure forecast.  Emits a notification if the probability
    crosses the warning/critical threshold.
    """
    from ..services.cicd_forecaster import CICDForecaster

    project_id: Optional[str] = None
    ref: str = "main"

    if event_type == "pipeline":
        # GitLab Pipeline Hook payload
        obj = payload.get("object_attributes", {})
        project = payload.get("project", {})
        project_id = str(project.get("id") or payload.get("project_id", ""))
        ref = obj.get("ref") or project.get("default_branch", "main")

    elif event_type == "push":
        # GitLab Push Hook payload
        project_id = str(payload.get("project_id") or payload.get("project", {}).get("id", ""))
        raw_ref = payload.get("ref", "refs/heads/main")
        # Strip "refs/heads/" prefix
        ref = raw_ref.replace("refs/heads/", "").replace("refs/tags/", "") or "main"

    if not project_id or project_id == "0":
        return

    forecaster = CICDForecaster()
    forecast = await forecaster.forecast_next_build(project_id=project_id, ref=ref)

    # Enrich with project name if available
    try:
        project_info = await forecaster.fetch_project_info(project_id)
        forecast["project_name"] = (
            project_info.get("path_with_namespace")
            or project_info.get("name")
            or project_id
        )
    except Exception:
        forecast["project_name"] = project_id

    # Persist and notify
    await forecaster._persist_prediction(forecast, {})
    await forecaster.maybe_notify(forecast)

    # Broadcast forecast via WebSocket
    try:
        from ..core.websocket_manager import manager
        await manager.broadcast({
            "type": "cicd_forecast",
            "data": {
                "project_id": project_id,
                "project_name": forecast.get("project_name", project_id),
                "ref": ref,
                "failure_probability": forecast.get("failure_probability", 0.0),
                "risk_level": forecast.get("risk_level", "low"),
                "prediction_method": forecast.get("prediction_method", "heuristic"),
            },
        })
    except Exception:
        pass
