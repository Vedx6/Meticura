from fastapi import APIRouter, HTTPException
from ..models.schemas import ChatRequest, ChatResponse
from ..services.llm_client import LLMClient

router = APIRouter(prefix="/chat", tags=["AI Assistant"])
llm_client = LLMClient()


@router.post("/", response_model=ChatResponse)
async def chat_with_assistant(request: ChatRequest):
    """Send a message to the AI assistant and receive an LLM-generated response.

    The system prompt includes current sprint data context.
    Every question triggers a real Gemini API call — no hardcoded responses.
    """
    try:
        message_history = [
            {"role": m.role, "content": m.content} for m in request.messages
        ]
        response_text = await llm_client.chat(
            messages=message_history,
            context=request.context or "",
        )
        return ChatResponse(response=response_text)
    except Exception as e:
<<<<<<< HEAD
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
=======
        raise HTTPException(status_code=500, detail=f"Chat error: {str(e)}")
>>>>>>> 6864d134b27040277318e4fd47e1628b07cdbc5f
