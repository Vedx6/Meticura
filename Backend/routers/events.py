"""GitHub Events & Webhook — owned by USER 3.

Stub router so main.py can import it. USER 3 will implement fully.
"""
from fastapi import APIRouter
from .webhooks import get_webhook_events

router = APIRouter(prefix="/events", tags=["Event Feed"])


@router.get("/")
async def get_events():
    """Proxy to webhook events for dashboard feed."""
    data = await get_webhook_events()
    return data.get("events", [])
