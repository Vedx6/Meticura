"""Risk Engine API — owned by USER 3.

Stub router so main.py can import it. USER 3 will implement fully.
"""
from fastapi import APIRouter

router = APIRouter(prefix="/risk", tags=["Risk Engine"])


@router.get("/")
async def get_risk():
    return {"level": "LOW", "color": "GREEN", "score": 0, "reasons": []}
