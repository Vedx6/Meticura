"""Workload & Projects API — owned by USER 4.

Stub router so main.py can import it. USER 4 will implement fully.
"""
from fastapi import APIRouter

router = APIRouter(prefix="/workload", tags=["Workload & Projects"])


@router.get("/")
async def get_workload():
    return []
