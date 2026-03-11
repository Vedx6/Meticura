from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel


class Message(BaseModel):
    role: str  # "user" | "assistant" | "system"
    content: str


class ChatRequest(BaseModel):
    messages: List[Message]
    context: Optional[str] = ""
    session_id: Optional[str] = "default"


class ChatResponse(BaseModel):
    response: str
    session_id: str = "default"
    usage_stats: Optional[Dict] = None


class ChatHistoryItem(BaseModel):
    id: str
    session_id: str
    org_id: Optional[str] = None
    role: str
    content: str
    created_at: datetime


class ChatHistoryResponse(BaseModel):
    messages: List[ChatHistoryItem]
    session_id: str


class ChatSession(BaseModel):
    session_id: str
    message_count: int
    last_message_at: Optional[datetime] = None
    preview: str = ""


class SuggestionResponse(BaseModel):
    id: str
    suggestion_type: str
    title: str
    description: str
    severity: str
    is_dismissed: bool = False
    created_at: Optional[datetime] = None


class ChatSummaryResponse(BaseModel):
    session_id: str
    summary: str
    message_count: int
