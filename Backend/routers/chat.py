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
        raise HTTPException(status_code=500, detail=f"Chat error: {str(e)}")
