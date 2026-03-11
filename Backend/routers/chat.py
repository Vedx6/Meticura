"""Chat router with persistence, session history, and proactive suggestions."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi import Header
import jwt

from ..models.chat_schemas import (
    ChatHistoryResponse,
    ChatRequest,
    ChatResponse,
    ChatSession,
    ChatSummaryResponse,
    SuggestionResponse,
)
from ..services.chat_service import ChatService
from ..services.database import get_db
from ..services.llm_client import LLMClient
from ..services.suggestion_engine import SuggestionEngine
from ..services.db_manager import get_user_org_id
from .auth import ALGORITHM, SECRET_KEY, get_current_user

router = APIRouter(prefix="/chat", tags=["AI Assistant"])
llm_client = LLMClient()


def _extract_user_email(authorization: Optional[str]) -> str:
    """Best-effort extraction of user email from Bearer token."""
    if not authorization or not authorization.startswith("Bearer "):
        return "anonymous"

    token = authorization.split(" ", 1)[1].strip()
    if not token:
        return "anonymous"

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload.get("sub") or "anonymous"
    except Exception:
        return "anonymous"


@router.post("/", response_model=ChatResponse)
async def chat_with_assistant(
    request: ChatRequest,
    authorization: Optional[str] = Header(default=None),
    current_user: dict = Depends(get_current_user),
):
    """Send a message to the AI assistant and persist the exchange."""
    try:
        message_history = [{"role": m.role, "content": m.content} for m in request.messages]
        response_text = await llm_client.chat(messages=message_history, context=request.context or "")

        session_id = request.session_id or "default"
        user_email = current_user.get("email", _extract_user_email(authorization))
        org_id = get_user_org_id(user_email)
        chat_service = ChatService()

        last_user_message = next((m for m in reversed(request.messages) if m.role == "user"), None)
        if last_user_message:
            await chat_service.save_message(
                session_id=session_id,
                user_email=user_email,
                role="user",
                content=last_user_message.content,
                org_id=org_id,
            )

        await chat_service.save_message(
            session_id=session_id,
            user_email=user_email,
            role="assistant",
            content=response_text,
            org_id=org_id,
        )

        return ChatResponse(response=response_text, session_id=session_id)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/history/{session_id}", response_model=ChatHistoryResponse)
async def get_chat_history(session_id: str, current_user: dict = Depends(get_current_user)):
    """Get chat history for the authenticated user's session, isolated per org."""
    chat_service = ChatService()
    user_email = current_user.get("email", "anonymous")
    org_id = get_user_org_id(user_email)

    messages = await chat_service.get_history(session_id=session_id, org_id=org_id)

    if not messages:
        # Backward compatibility: sessions saved before org isolation
        messages = await chat_service.get_history(session_id=session_id, user_email=user_email)

    return ChatHistoryResponse(messages=messages, session_id=session_id)


@router.get("/sessions", response_model=List[ChatSession])
async def list_sessions(current_user: dict = Depends(get_current_user)):
    """List all chat sessions for the authenticated user's org."""
    chat_service = ChatService()
    user_email = current_user.get("email", "anonymous")
    org_id = get_user_org_id(user_email)
    return await chat_service.get_sessions(user_email, org_id=org_id)


@router.delete("/session/{session_id}")
async def delete_session(session_id: str, current_user: dict = Depends(get_current_user)):
    """Delete all messages in a session for the authenticated user's org."""
    chat_service = ChatService()
    user_email = current_user.get("email", "anonymous")
    org_id = get_user_org_id(user_email)

    success = await chat_service.delete_session(session_id=session_id, user_email=user_email, org_id=org_id)
    if not success:
        raise HTTPException(status_code=404, detail="Session not found")

    return {"message": "Session deleted"}


@router.post("/summary/{session_id}", response_model=ChatSummaryResponse)
async def summarize_session(session_id: str, current_user: dict = Depends(get_current_user)):
    """Generate a Gemini-powered summary of the entire chat session."""
    user_email = current_user.get("email", "anonymous")
    org_id = get_user_org_id(user_email)
    chat_service = ChatService()
    result = await chat_service.generate_summary(session_id=session_id, org_id=org_id)
    return result


@router.get("/suggestions", response_model=List[SuggestionResponse])
async def get_suggestions(refresh: bool = False):
    """Get active, non-dismissed AI suggestions.

    Set refresh=true to generate a fresh suggestion before reading from DB.
    """
    if refresh:
        engine = SuggestionEngine()
        await engine.analyze_and_suggest()

    db = get_db()
    if not db:
        return []

    try:
        result = (
            db.table("ai_suggestions")
            .select("*")
            .eq("is_dismissed", False)
            .order("created_at", desc=True)
            .limit(5)
            .execute()
        )
        return result.data or []
    except Exception:
        return []


@router.post("/suggestions/generate")
async def generate_suggestion(current_user: dict = Depends(get_current_user)):
    """Generate and persist one suggestion on demand.

    This endpoint can be used by an external scheduler/cron to keep
    suggestions fresh without waiting for a manual refresh.
    """
    _ = current_user
    engine = SuggestionEngine()
    suggestion = await engine.analyze_and_suggest()
    if not suggestion:
        return {"message": "No suggestion generated"}
    return suggestion


@router.post("/suggestions/{suggestion_id}/dismiss")
async def dismiss_suggestion(suggestion_id: str):
    """Dismiss a proactive AI suggestion."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")

    try:
        db.table("ai_suggestions").update({"is_dismissed": True}).eq("id", suggestion_id).execute()
        return {"message": "Suggestion dismissed"}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
