"""GitHub Events & Webhook — owned by USER 3.

Stub router so main.py can import it. USER 3 will implement fully.
"""
from fastapi import APIRouter

router = APIRouter(prefix="/events", tags=["Event Feed"])


@router.get("/")
async def get_events():
    return []
