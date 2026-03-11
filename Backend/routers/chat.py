from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional
from ..services.llm_client import LLMClient

router = APIRouter(prefix="/chat", tags=["AI Assistant"])
llm_client = LLMClient()

class Message(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: List[Message]
    context: Optional[str] = ""

class ChatResponse(BaseModel):
    response: str
    usage_stats: Optional[dict] = None

@router.post("/", response_model=ChatResponse)
async def chat_with_assistant(request: ChatRequest):
    try:
        # Convert Pydantic models to dicts for LLM client
        message_history = [{"role": m.role, "content": m.content} for m in request.messages]
        
        response_text = await llm_client.chat(
            messages=message_history, 
            context=request.context
        )
        
        return ChatResponse(response=response_text)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
