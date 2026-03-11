from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Optional
from ..services.llm_client import LLMClient
from .auth import get_current_user

router = APIRouter(prefix="/chat", tags=["AI Assistant"])
llm_client = LLMClient()

class Message(BaseModel):
    role: str
    content: str
    timestamp: Optional[str] = None

class ChatRequest(BaseModel):
    messages: List[Message]
    context: Optional[str] = ""
    session_id: Optional[str] = "default"

class ChatResponse(BaseModel):
    response: str
    usage_stats: Optional[dict] = None
    session_id: Optional[str] = "default"

@router.post("/", response_model=ChatResponse)
async def chat_with_assistant(
    request: ChatRequest,
    current_user: dict = Depends(get_current_user)
):
    try:
        user_email = current_user.get("email")
        # Unique session for this user
        db_session_id = f"{user_email}_{request.session_id}"

        # Convert Pydantic models to dicts for LLM client
        message_history = [{"role": m.role, "content": m.content} for m in request.messages]
        
        response_text = await llm_client.chat(
            messages=message_history, 
            context=request.context
        )
        
        # Save to database if configured
        try:
            from ..services.database import SupabaseService
            db = SupabaseService()
            if db.client:
                # Save user message
                last_user_message = next((m for m in reversed(request.messages) if m.role == "user"), None)
                if last_user_message:
                    db.get_client().table("chat_history").insert({
                        "session_id": db_session_id,
                        "user_email": user_email,
                        "role": "user",
                        "content": last_user_message.content
                    }).execute()
                
                # Save AI response
                db.get_client().table("chat_history").insert({
                    "session_id": db_session_id,
                    "user_email": user_email,
                    "role": "assistant",
                    "content": response_text
                }).execute()
        except Exception as db_err:
            print(f"Failed to persist chat: {db_err}")

        return ChatResponse(response=response_text, session_id=request.session_id)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/history/{session_id}")
async def get_chat_history(
    session_id: str,
    current_user: dict = Depends(get_current_user)
):
    try:
        from ..services.database import SupabaseService
        db = SupabaseService()
        if not db.client:
            return {"messages": []}
            
        user_email = current_user.get("email")
        db_session_id = f"{user_email}_{session_id}"

        try:
            result = db.get_client().table("chat_history")\
                .select("*")\
                .eq("session_id", db_session_id)\
                .order("created_at")\
                .execute()
            return {"messages": result.data}
        except Exception as table_err:
            print(f"Table error: {table_err}")
            return {"messages": []}
            
    except Exception as e:
        return {"messages": [], "error": str(e)}
