"""Team Chat router — org-scoped real-time messaging with Gemini summarization."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from ..routers.auth import get_current_user
from ..services.db_manager import get_db, get_user_org_id

router = APIRouter(prefix="/team-chat", tags=["Team Chat"])


# ── Schemas ──────────────────────────────────────────────────

class SendMessageRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


class TeamChatMessage(BaseModel):
    id: str
    org_id: str
    user_email: str
    full_name: Optional[str] = None
    content: str
    created_at: datetime


class TeamChatSummaryResponse(BaseModel):
    summary: str
    message_count: int
    generated_at: datetime


# ── Helpers ──────────────────────────────────────────────────

def _get_user_full_name(email: str, org_id: Optional[str]) -> Optional[str]:
    db = get_db()
    if not db:
        return None
    try:
        q = db.table("users").select("full_name").eq("email", email)
        if org_id:
            q = q.eq("org_id", org_id)
        result = q.limit(1).execute()
        if result.data:
            return result.data[0].get("full_name")
    except Exception:
        pass
    return None


# ── Endpoints ─────────────────────────────────────────────────

@router.post("/", response_model=TeamChatMessage, status_code=201)
async def send_message(
    body: SendMessageRequest,
    current_user: dict = Depends(get_current_user),
):
    """Post a message to the org's team chat."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")

    user_email = current_user["email"]
    org_id = get_user_org_id(user_email)
    if not org_id:
        raise HTTPException(status_code=403, detail="You must belong to an organization to use team chat")

    full_name = _get_user_full_name(user_email, org_id)

    try:
        result = db.table("team_chat_messages").insert({
            "org_id": org_id,
            "user_email": user_email,
            "full_name": full_name,
            "content": body.content.strip(),
        }).execute()
        if not result.data:
            raise HTTPException(status_code=500, detail="Failed to save message")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/", response_model=List[TeamChatMessage])
async def get_messages(
    limit: int = Query(50, ge=1, le=200),
    before: Optional[str] = Query(None, description="ISO timestamp — fetch messages before this time"),
    current_user: dict = Depends(get_current_user),
):
    """Get the latest team chat messages for the org (newest last)."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")

    org_id = get_user_org_id(current_user["email"])
    if not org_id:
        raise HTTPException(status_code=403, detail="You must belong to an organization to use team chat")

    try:
        query = (
            db.table("team_chat_messages")
            .select("*")
            .eq("org_id", org_id)
            .order("created_at", desc=True)
            .limit(limit)
        )
        if before:
            query = query.lt("created_at", before)

        result = query.execute()
        # Return in chronological order (oldest first)
        return list(reversed(result.data or []))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/summary", response_model=TeamChatSummaryResponse)
async def summarize_team_chat(
    limit: int = Query(100, ge=5, le=200, description="Number of recent messages to summarize"),
    current_user: dict = Depends(get_current_user),
):
    """Generate a Gemini-powered summary of recent team chat messages."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")

    org_id = get_user_org_id(current_user["email"])
    if not org_id:
        raise HTTPException(status_code=403, detail="Must belong to an org")

    try:
        result = (
            db.table("team_chat_messages")
            .select("*")
            .eq("org_id", org_id)
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )
        messages: List[Dict[str, Any]] = list(reversed(result.data or []))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))

    if not messages:
        return TeamChatSummaryResponse(
            summary="No messages to summarize yet.",
            message_count=0,
            generated_at=datetime.now(timezone.utc),
        )

    transcript_lines = []
    for m in messages:
        sender = m.get("full_name") or m.get("user_email", "Unknown")
        timestamp = (m.get("created_at") or "")[:16].replace("T", " ")
        transcript_lines.append(f"[{timestamp}] {sender}: {m['content']}")

    transcript = "\n".join(transcript_lines)

    prompt = (
        "You are summarizing a team chat for an engineering/project management team. "
        "Read the conversation below and produce a concise summary covering:\n"
        "- Key topics discussed\n"
        "- Decisions made\n"
        "- Action items or follow-ups mentioned\n"
        "- Any blockers or risks raised\n\n"
        "Keep the summary to 4-6 bullet points.\n\n"
        f"--- CHAT TRANSCRIPT ---\n{transcript}\n--- END ---"
    )

    try:
        from ..services.llm_client import LLMClient
        llm = LLMClient()
        summary_text = await llm.chat(
            messages=[{"role": "user", "content": prompt}],
            context="You are a concise meeting summarizer for an engineering team's chat channel.",
        )
    except Exception as exc:
        summary_text = f"Summary generation failed: {exc}"

    return TeamChatSummaryResponse(
        summary=summary_text,
        message_count=len(messages),
        generated_at=datetime.now(timezone.utc),
    )
