# USER 2 — AI Chat & LLM Intelligence

> **Role:** AI Chat System — Enhanced LLM service, chat persistence, proactive AI suggestions  
> **Branch:** `feat/user2-chat-llm`  
> **Merge Order:** After USER 1 (depends on `db_manager`, `auth`, `websocket_manager`)  
> **Priority:** P0 — Core AI feature required for hackathon demo

---

## File Ownership Map (EXCLUSIVE — no other user touches these)

### Backend Files

| File | Action | Description |
|------|--------|-------------|
| `Backend/routers/chat.py` | REWRITE | Enhanced chat with history, sessions, auth |
| `Backend/models/chat_schemas.py` | CREATE | Chat-specific Pydantic models |
| `Backend/services/llm_client.py` | REWRITE | Dynamic context injection, conversation memory |
| `Backend/services/chat_service.py` | CREATE | Chat persistence, session management |
| `Backend/services/suggestion_engine.py` | CREATE | Proactive AI recommendation engine |
| `Backend/tests/test_chat.py` | CREATE | Chat endpoint tests |

### Frontend Files

| File | Action | Description |
|------|--------|-------------|
| `Frontend/src/components/ChatWidget/ChatWidget.jsx` | REWRITE | Multi-turn, typing indicator, session management |
| `Frontend/src/components/ChatWidget/ChatHistory.jsx` | CREATE | Session history sidebar panel |
| `Frontend/src/components/ChatWidget/ProactiveSuggestion.jsx` | CREATE | AI recommendation cards above chat |

### Dependencies from USER 1

| Dependency | Import Path | Purpose |
|------------|-------------|---------|
| `get_db()` | `from ..services.db_manager import get_db` | Persist chat messages |
| `get_current_user` | `from .auth import get_current_user` | Protect chat history endpoint |
| `manager` | `from ..core.websocket_manager import manager` | Broadcast suggestions |
| `settings` | `from ..core.config import settings` | LLM model config |
| `chat_history` table | Supabase | Store messages |
| `ai_suggestions` table | Supabase | Store AI recommendations |

---

## TASK 1: Enhanced LLM Service with Dynamic Context

### Backend Subtask

**File:** `Backend/models/chat_schemas.py`

```python
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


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
    usage_stats: Optional[dict] = None


class ChatHistoryItem(BaseModel):
    id: str
    session_id: str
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
    suggestion_type: str  # "task_reallocation" | "review_reassignment" | "dependency_alert" | "risk_warning"
    title: str
    description: str
    severity: str  # "info" | "warning" | "critical"
    is_dismissed: bool = False
    created_at: Optional[datetime] = None
```

**File:** `Backend/services/llm_client.py` (REWRITE — dynamic context, better prompts)

```python
"""
Enhanced LLM Client with dynamic context injection.
Pulls live data from DB to build system context for the AI assistant.
"""
import os
from typing import List, Dict
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()


class LLMClient:
    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY")
        if not self.api_key:
            print("Warning: GEMINI_API_KEY not found. LLM features disabled.")
            self.client = None
        else:
            genai.configure(api_key=self.api_key)
            self.model_name = os.getenv("LLM_MODEL", "gemini-1.5-flash")
            self.client = genai.GenerativeModel(self.model_name)

    def _build_system_prompt(self, context: str = "", live_data: dict = None) -> str:
        """Build system prompt with live project context from DB."""
        base_prompt = """You are Meticura AI — an Expert Agile Coach and Project Risk Analyst.
You help software teams monitor, analyze, and act on their development activity.

YOUR CAPABILITIES:
- Analyze sprint health and developer workload
- Identify high-risk pull requests and suggest mitigations
- Recommend task reallocations for overloaded developers
- Provide actionable insights on project risks
- Answer questions about codebase activity and team performance

RESPONSE STYLE:
- Be concise, technical, and action-oriented
- Use bullet points for multiple insights
- Reference specific developers, PRs, or metrics when available
- Always suggest concrete next steps
- Format responses in clear sections when appropriate
"""

        if live_data:
            base_prompt += "\n\nCURRENT PROJECT STATE:\n"
            if live_data.get("risk"):
                r = live_data["risk"]
                base_prompt += f"- Risk Level: {r.get('level', 'UNKNOWN')} (Score: {r.get('score', 0)})\n"
                if r.get("reasons"):
                    base_prompt += f"- Risk Reasons: {', '.join(r['reasons'])}\n"

            if live_data.get("workload"):
                base_prompt += "- Team Workload:\n"
                for w in live_data["workload"]:
                    base_prompt += f"  • {w['member_name']}: {w['task_count']} tasks, {w['blocked_count']} blocked, {w['pr_count']} PRs\n"

            if live_data.get("recent_events"):
                base_prompt += f"- Recent Events: {len(live_data['recent_events'])} in last hour\n"

        if context:
            base_prompt += f"\nADDITIONAL CONTEXT:\n{context}\n"

        return base_prompt

    async def get_live_context(self) -> dict:
        """Fetch live project data from DB for context injection."""
        try:
            from .db_manager import get_db
            db = get_db()
            if not db:
                return {}

            live_data = {}

            # Get latest risk
            try:
                risk_result = db.table("risk_log").select("*")\
                    .order("created_at", desc=True).limit(1).execute()
                if risk_result.data:
                    live_data["risk"] = risk_result.data[0]
            except Exception:
                pass

            # Get workload
            try:
                workload_result = db.table("team_workload").select("*").execute()
                if workload_result.data:
                    live_data["workload"] = workload_result.data
            except Exception:
                pass

            # Get recent events count
            try:
                events_result = db.table("github_events").select("id")\
                    .order("created_at", desc=True).limit(10).execute()
                if events_result.data:
                    live_data["recent_events"] = events_result.data
            except Exception:
                pass

            return live_data
        except Exception:
            return {}

    async def chat(self, messages: List[Dict[str, str]], context: str = "") -> str:
        """Send messages to Gemini with dynamic context injection."""
        if not self.client:
            return "AI Assistant is offline. Please configure GEMINI_API_KEY in .env."

        # Fetch live data for context
        live_data = await self.get_live_context()
        system_prompt = self._build_system_prompt(context, live_data)

        try:
            prompt = system_prompt + "\n\nCONVERSATION:\n"
            for msg in messages:
                prompt += f"{msg['role'].upper()}: {msg['content']}\n"
            prompt += "ASSISTANT:"

            response = self.client.generate_content(prompt)
            return response.text
        except Exception as e:
            return f"Error communicating with AI: {str(e)}"

    async def generate_suggestion(self, workload_data: list, risk_data: dict) -> dict:
        """Generate a proactive AI suggestion based on current project state."""
        if not self.client:
            return None

        prompt = f"""Based on the following project data, generate ONE proactive suggestion.

WORKLOAD: {workload_data}
RISK: {risk_data}

Rules:
- If any member has blocked_tasks > 3, suggest task reallocation
- If any member has open_prs > 3, suggest review redistribution
- If risk is HIGH, suggest immediate risk mitigation
- Otherwise, provide a general improvement suggestion

Respond in this JSON format ONLY (no markdown):
{{"suggestion_type": "task_reallocation|review_reassignment|risk_warning|improvement", "title": "Short title", "description": "2-3 sentence actionable recommendation", "severity": "info|warning|critical"}}
"""
        try:
            response = self.client.generate_content(prompt)
            import json
            text = response.text.strip()
            # Remove markdown code fences if present
            if text.startswith("```"):
                text = text.split("\n", 1)[1].rsplit("```", 1)[0].strip()
            return json.loads(text)
        except Exception:
            return None
```

### Frontend Subtask

No frontend changes for Task 1 — this is backend-only LLM enhancement. The ChatWidget will be updated in Task 2.

**Acceptance Criteria:**
- [ ] `LLMClient.chat()` includes live data from DB in system prompt
- [ ] When `risk_log` has HIGH risk, the system prompt mentions it
- [ ] When `team_workload` has blocked members, the system prompt includes their details
- [ ] `generate_suggestion()` returns valid JSON suggestion
- [ ] Graceful fallback when DB is unavailable (still works with basic context)

---

## TASK 2: Chat Persistence & Session Management

### Backend Subtask

**File:** `Backend/services/chat_service.py`

```python
"""
Chat Service — handles message persistence and session management.
"""
from typing import List, Optional
from datetime import datetime


class ChatService:
    def __init__(self):
        from .db_manager import get_db
        self.db = get_db()

    async def save_message(self, session_id: str, user_email: str, role: str, content: str):
        """Save a single chat message to Supabase."""
        if not self.db:
            return None
        try:
            result = self.db.table("chat_history").insert({
                "session_id": session_id,
                "user_email": user_email,
                "role": role,
                "content": content,
            }).execute()
            return result.data[0] if result.data else None
        except Exception as e:
            print(f"Failed to save message: {e}")
            return None

    async def get_history(self, session_id: str, limit: int = 50) -> List[dict]:
        """Retrieve chat history for a session."""
        if not self.db:
            return []
        try:
            result = self.db.table("chat_history").select("*")\
                .eq("session_id", session_id)\
                .order("created_at")\
                .limit(limit)\
                .execute()
            return result.data or []
        except Exception as e:
            print(f"Failed to fetch history: {e}")
            return []

    async def get_sessions(self, user_email: str) -> List[dict]:
        """Get all chat sessions for a user with preview."""
        if not self.db:
            return []
        try:
            result = self.db.table("chat_history").select("session_id, content, created_at")\
                .eq("user_email", user_email)\
                .eq("role", "user")\
                .order("created_at", desc=True)\
                .execute()

            sessions = {}
            for msg in (result.data or []):
                sid = msg["session_id"]
                if sid not in sessions:
                    sessions[sid] = {
                        "session_id": sid,
                        "message_count": 0,
                        "last_message_at": msg["created_at"],
                        "preview": msg["content"][:100],
                    }
                sessions[sid]["message_count"] += 1

            return list(sessions.values())
        except Exception as e:
            print(f"Failed to fetch sessions: {e}")
            return []

    async def delete_session(self, session_id: str, user_email: str) -> bool:
        """Delete all messages in a session."""
        if not self.db:
            return False
        try:
            self.db.table("chat_history")\
                .delete()\
                .eq("session_id", session_id)\
                .eq("user_email", user_email)\
                .execute()
            return True
        except Exception:
            return False
```

**File:** `Backend/routers/chat.py` (REWRITE — full implementation with persistence)

```python
"""
Chat Router — AI assistant with conversation persistence.
POST /chat/           — Send message, get AI response
GET  /chat/history/{session_id} — Get chat history (auth required)
GET  /chat/sessions   — List all chat sessions (auth required)
DELETE /chat/session/{session_id} — Delete a session (auth required)
GET  /chat/suggestions — Get proactive AI suggestions
POST /chat/suggestions/{id}/dismiss — Dismiss a suggestion
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import Optional

from ..models.chat_schemas import (
    ChatRequest, ChatResponse, ChatHistoryResponse,
    ChatSession, SuggestionResponse,
)
from ..services.llm_client import LLMClient
from ..services.chat_service import ChatService
from .auth import get_current_user

router = APIRouter(prefix="/chat", tags=["AI Assistant"])
llm_client = LLMClient()


@router.post("/", response_model=ChatResponse)
async def chat_with_assistant(request: ChatRequest):
    """Send a message to the AI assistant. No auth required for basic chat."""
    try:
        message_history = [
            {"role": m.role, "content": m.content} for m in request.messages
        ]
        response_text = await llm_client.chat(
            messages=message_history,
            context=request.context or "",
        )

        # Persist messages if session_id provided
        if request.session_id:
            chat_service = ChatService()
            # Save the last user message
            if request.messages:
                last_msg = request.messages[-1]
                await chat_service.save_message(
                    session_id=request.session_id,
                    user_email="anonymous",
                    role=last_msg.role,
                    content=last_msg.content,
                )
            # Save assistant response
            await chat_service.save_message(
                session_id=request.session_id,
                user_email="anonymous",
                role="assistant",
                content=response_text,
            )

        return ChatResponse(
            response=response_text,
            session_id=request.session_id or "default",
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/history/{session_id}")
async def get_chat_history(
    session_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Retrieve chat history for a specific session. Requires auth."""
    chat_service = ChatService()
    user_email = current_user.get("email", "anonymous")
    full_session_id = f"{user_email}_{session_id}"
    messages = await chat_service.get_history(full_session_id)
    return {"messages": messages, "session_id": session_id}


@router.get("/sessions", response_model=list)
async def list_sessions(current_user: dict = Depends(get_current_user)):
    """List all chat sessions for the authenticated user."""
    chat_service = ChatService()
    sessions = await chat_service.get_sessions(current_user["email"])
    return sessions


@router.delete("/session/{session_id}")
async def delete_session(
    session_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Delete a chat session and all its messages."""
    chat_service = ChatService()
    user_email = current_user["email"]
    full_session_id = f"{user_email}_{session_id}"
    success = await chat_service.delete_session(full_session_id, user_email)
    if not success:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"message": "Session deleted"}


@router.get("/suggestions", response_model=list)
async def get_suggestions():
    """Get active (non-dismissed) AI suggestions."""
    from ..services.db_manager import get_db
    db = get_db()
    if not db:
        return []
    try:
        result = db.table("ai_suggestions").select("*")\
            .eq("is_dismissed", False)\
            .order("created_at", desc=True)\
            .limit(5)\
            .execute()
        return result.data or []
    except Exception:
        return []


@router.post("/suggestions/{suggestion_id}/dismiss")
async def dismiss_suggestion(suggestion_id: str):
    """Dismiss a proactive AI suggestion."""
    from ..services.db_manager import get_db
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")
    try:
        db.table("ai_suggestions").update({"is_dismissed": True})\
            .eq("id", suggestion_id).execute()
        return {"message": "Suggestion dismissed"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
```

### Frontend Subtask

**File:** `Frontend/src/components/ChatWidget/ChatWidget.jsx` (REWRITE — enhanced)

```jsx
import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, Send, Loader2, History, Plus } from 'lucide-react';
import api from '../../services/api';
import ProactiveSuggestion from './ProactiveSuggestion';

const ChatWidget = () => {
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState(() => `session_${Date.now()}`);
  const [showHistory, setShowHistory] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputMessage.trim() || isLoading) return;

    const userMessage = { role: 'user', content: inputMessage };
    setMessages((prev) => [...prev, userMessage]);
    setInputMessage('');
    setIsLoading(true);

    try {
      const response = await api.post('/api/v1/chat/', {
        messages: [...messages, userMessage].slice(-10),
        context: "The current project is 'Meticura Platform' on GitHub.",
        session_id: sessionId,
      });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: response.data.response },
      ]);
    } catch (error) {
      const errMsg =
        error.response?.status === 500
          ? 'The AI service encountered an error. Please try again.'
          : 'Unable to connect to the AI assistant.';
      setMessages((prev) => [...prev, { role: 'assistant', content: errMsg }]);
    } finally {
      setIsLoading(false);
    }
  };

  const startNewSession = () => {
    setMessages([]);
    setSessionId(`session_${Date.now()}`);
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[700px]">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-indigo-500" />
          Meticura AI Assistant
        </h3>
        <div className="flex gap-1">
          <button onClick={() => setShowHistory(!showHistory)}
            className="p-2 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
            title="Chat History">
            <History className="w-4 h-4" />
          </button>
          <button onClick={startNewSession}
            className="p-2 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
            title="New Chat">
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Proactive Suggestions */}
      <ProactiveSuggestion />

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/20">
        {messages.length === 0 && (
          <div className="text-center py-10 opacity-50">
            <MessageSquare className="w-12 h-12 mx-auto mb-2 text-slate-300" />
            <p className="text-sm">Ask me about sprint health, risks, or developer workload.</p>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
              m.role === 'user'
                ? 'bg-indigo-600 text-white rounded-tr-none'
                : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none shadow-sm'
            }`}>
              {m.content}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white border border-slate-100 p-4 rounded-2xl rounded-tl-none flex gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span className="text-xs text-slate-500 font-medium">Analyzing project data...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-100 bg-white">
        <div className="relative">
          <input
            type="text"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            placeholder="Ask about risks, workload, or project health..."
            className="w-full bg-slate-100 border-none rounded-2xl px-5 py-4 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 pr-12"
            disabled={isLoading}
          />
          <button type="submit" disabled={isLoading || !inputMessage.trim()}
            className="absolute right-2 top-2 p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition-colors">
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};

export default ChatWidget;
```

**File:** `Frontend/src/components/ChatWidget/ChatHistory.jsx`

```jsx
import React, { useState, useEffect } from 'react';
import { Clock, Trash2, MessageSquare } from 'lucide-react';
import api from '../../services/api';

const ChatHistory = ({ onSelectSession, currentSessionId }) => {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSessions = async () => {
      try {
        const response = await api.get('/api/v1/chat/sessions');
        setSessions(response.data || []);
      } catch {
        // Silently fail
      } finally {
        setLoading(false);
      }
    };
    fetchSessions();
  }, []);

  const deleteSession = async (sessionId, e) => {
    e.stopPropagation();
    try {
      await api.delete(`/api/v1/chat/session/${sessionId}`);
      setSessions((prev) => prev.filter((s) => s.session_id !== sessionId));
    } catch {
      // Silently fail
    }
  };

  if (loading) {
    return <div className="p-4 text-center text-sm text-slate-400">Loading sessions...</div>;
  }

  if (sessions.length === 0) {
    return (
      <div className="p-6 text-center text-sm text-slate-400">
        <MessageSquare className="w-8 h-8 mx-auto mb-2 text-slate-300" />
        No previous conversations
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-100 max-h-[300px] overflow-y-auto">
      {sessions.map((session) => (
        <div
          key={session.session_id}
          onClick={() => onSelectSession(session.session_id)}
          className={`px-4 py-3 cursor-pointer hover:bg-slate-50 transition-colors flex items-center justify-between ${
            session.session_id === currentSessionId ? 'bg-indigo-50' : ''
          }`}
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-700 truncate">{session.preview}</p>
            <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
              <Clock className="w-3 h-3" />
              <span>{session.message_count} messages</span>
            </div>
          </div>
          <button
            onClick={(e) => deleteSession(session.session_id, e)}
            className="p-1 hover:bg-red-50 rounded text-slate-300 hover:text-red-500 transition-colors ml-2"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      ))}
    </div>
  );
};

export default ChatHistory;
```

**Acceptance Criteria:**
- [ ] POST `/api/v1/chat/` persists user + assistant messages to `chat_history` table
- [ ] GET `/api/v1/chat/history/{session_id}` returns conversation (auth required)
- [ ] GET `/api/v1/chat/sessions` returns list of user's sessions
- [ ] DELETE `/api/v1/chat/session/{session_id}` removes session's messages
- [ ] ChatWidget has "New Chat" button to start fresh session
- [ ] ChatWidget has "History" button to open session list
- [ ] ChatHistory component loads and displays previous sessions

---

## TASK 3: Proactive AI Suggestions

### Backend Subtask

**File:** `Backend/services/suggestion_engine.py`

```python
"""
Suggestion Engine — Generates proactive AI recommendations
by analyzing workload imbalances, risk levels, and blocked tasks.
"""
from typing import Optional
from ..services.llm_client import LLMClient


class SuggestionEngine:
    def __init__(self):
        self.llm = LLMClient()

    async def analyze_and_suggest(self) -> Optional[dict]:
        """Analyze current project state and generate a suggestion."""
        from .db_manager import get_db
        db = get_db()
        if not db:
            return None

        # Get current data
        workload_data = []
        risk_data = {}

        try:
            wl_result = db.table("team_workload").select("*").execute()
            workload_data = wl_result.data or []
        except Exception:
            pass

        try:
            risk_result = db.table("risk_log").select("*")\
                .order("created_at", desc=True).limit(1).execute()
            risk_data = risk_result.data[0] if risk_result.data else {}
        except Exception:
            pass

        if not workload_data and not risk_data:
            return None

        # Check rule-based triggers first
        suggestion = self._check_rules(workload_data, risk_data)
        if suggestion:
            self._save_suggestion(db, suggestion)
            return suggestion

        # Fall back to LLM-generated suggestion
        llm_suggestion = await self.llm.generate_suggestion(workload_data, risk_data)
        if llm_suggestion:
            self._save_suggestion(db, llm_suggestion)
            return llm_suggestion

        return None

    def _check_rules(self, workload: list, risk: dict) -> Optional[dict]:
        """Rule-based suggestion triggers."""
        # Check for overloaded developers
        for w in workload:
            if w.get("blocked_count", 0) > 3:
                least_loaded = min(workload, key=lambda x: x.get("task_count", 0))
                return {
                    "suggestion_type": "task_reallocation",
                    "title": f"Reallocate tasks from {w['member_name']}",
                    "description": f"{w['member_name']} has {w['blocked_count']} blocked tasks. "
                                   f"Consider moving tasks to {least_loaded['member_name']} "
                                   f"who has only {least_loaded['task_count']} tasks.",
                    "severity": "warning",
                }

            if w.get("pr_count", 0) > 3:
                return {
                    "suggestion_type": "review_reassignment",
                    "title": f"Redistribute reviews for {w['member_name']}",
                    "description": f"{w['member_name']} has {w['pr_count']} open PRs. "
                                   f"Consider redistributing review load to prevent bottleneck.",
                    "severity": "warning",
                }

        # Check risk level
        if risk.get("risk_level") == "HIGH":
            return {
                "suggestion_type": "risk_warning",
                "title": "High Project Risk Detected",
                "description": f"Risk score is {risk.get('risk_score', 0)}. "
                               "Review blocked tasks and open PRs immediately. "
                               "Consider pausing new feature work until blockers are resolved.",
                "severity": "critical",
            }

        return None

    def _save_suggestion(self, db, suggestion: dict):
        """Persist suggestion to DB."""
        try:
            db.table("ai_suggestions").insert({
                "suggestion_type": suggestion["suggestion_type"],
                "title": suggestion["title"],
                "description": suggestion["description"],
                "severity": suggestion.get("severity", "info"),
            }).execute()
        except Exception as e:
            print(f"Failed to save suggestion: {e}")
```

### Frontend Subtask

**File:** `Frontend/src/components/ChatWidget/ProactiveSuggestion.jsx`

```jsx
import React, { useState, useEffect } from 'react';
import { Lightbulb, AlertTriangle, X, Info } from 'lucide-react';
import api from '../../services/api';

const SEVERITY_STYLES = {
  critical: {
    bg: 'bg-red-50',
    border: 'border-red-200',
    text: 'text-red-700',
    icon: AlertTriangle,
    iconColor: 'text-red-500',
  },
  warning: {
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-700',
    icon: AlertTriangle,
    iconColor: 'text-amber-500',
  },
  info: {
    bg: 'bg-blue-50',
    border: 'border-blue-200',
    text: 'text-blue-700',
    icon: Info,
    iconColor: 'text-blue-500',
  },
};

const ProactiveSuggestion = () => {
  const [suggestions, setSuggestions] = useState([]);

  useEffect(() => {
    const fetchSuggestions = async () => {
      try {
        const response = await api.get('/api/v1/chat/suggestions');
        setSuggestions(response.data || []);
      } catch {
        // Silently fail
      }
    };
    fetchSuggestions();
    const interval = setInterval(fetchSuggestions, 30000);
    return () => clearInterval(interval);
  }, []);

  const dismiss = async (id) => {
    try {
      await api.post(`/api/v1/chat/suggestions/${id}/dismiss`);
      setSuggestions((prev) => prev.filter((s) => s.id !== id));
    } catch {
      // Silently fail
    }
  };

  if (suggestions.length === 0) return null;

  const suggestion = suggestions[0]; // Show most recent
  const style = SEVERITY_STYLES[suggestion.severity] || SEVERITY_STYLES.info;
  const Icon = style.icon;

  return (
    <div className={`mx-4 mt-3 p-3 rounded-xl ${style.bg} border ${style.border}`}>
      <div className="flex items-start gap-2">
        <Icon className={`w-4 h-4 mt-0.5 ${style.iconColor} flex-shrink-0`} />
        <div className="flex-1 min-w-0">
          <p className={`text-xs font-bold ${style.text}`}>{suggestion.title}</p>
          <p className={`text-xs ${style.text} opacity-80 mt-0.5`}>{suggestion.description}</p>
        </div>
        <button onClick={() => dismiss(suggestion.id)}
          className="p-1 hover:bg-white/50 rounded text-slate-400 hover:text-slate-600 transition-colors flex-shrink-0">
          <X className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

export default ProactiveSuggestion;
```

**Acceptance Criteria:**
- [ ] SuggestionEngine detects overloaded developers (blocked_tasks > 3)
- [ ] SuggestionEngine detects review bottlenecks (pr_count > 3)
- [ ] SuggestionEngine detects high risk and generates warning
- [ ] GET `/api/v1/chat/suggestions` returns non-dismissed suggestions
- [ ] POST `/api/v1/chat/suggestions/{id}/dismiss` marks suggestion as dismissed
- [ ] ProactiveSuggestion card renders above chat messages
- [ ] Dismiss button removes the card and updates DB

---

## TASK 4: Testing

### Backend Subtask

**File:** `Backend/tests/test_chat.py`

```python
"""Tests for chat endpoints."""
import pytest
from fastapi.testclient import TestClient
from Backend.main import app

client = TestClient(app)


def test_chat_endpoint():
    """POST /api/v1/chat/ returns response."""
    response = client.post("/api/v1/chat/", json={
        "messages": [{"role": "user", "content": "What is Meticura?"}],
        "context": "Test context",
    })
    assert response.status_code == 200
    data = response.json()
    assert "response" in data
    assert len(data["response"]) > 0


def test_chat_empty_messages():
    """POST /api/v1/chat/ with empty messages."""
    response = client.post("/api/v1/chat/", json={
        "messages": [],
    })
    assert response.status_code == 200


def test_suggestions_endpoint():
    """GET /api/v1/chat/suggestions returns list."""
    response = client.get("/api/v1/chat/suggestions")
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_chat_history_requires_auth():
    """GET /api/v1/chat/history requires JWT token."""
    response = client.get("/api/v1/chat/history/test_session")
    assert response.status_code == 401
```

### Frontend Subtask

Manual testing checklist:
- [ ] Open chat, send message → AI responds with context-aware answer
- [ ] Refresh page → previous messages NOT lost (if session persisted)
- [ ] Click "New Chat" → clears messages, new session ID
- [ ] Click "History" → shows previous sessions (if any)
- [ ] AI suggestion card appears when blocked tasks > 3 in workload
- [ ] Dismiss suggestion card → disappears and doesn't reappear

---

## Integration Notes

### Files You MUST NOT Touch
- `Backend/main.py` → USER 1
- `Backend/services/db_manager.py` → USER 1
- `Backend/core/*` → USER 1
- `Backend/routers/auth.py` → USER 1
- `Backend/routers/risk.py` → USER 3
- `Backend/routers/events.py` → USER 3
- `Backend/routers/webhooks.py` → USER 3
- `Backend/routers/workload.py` → USER 4
- `Frontend/src/App.jsx` → USER 1
- `Frontend/src/services/api.js` → USER 1
- `Frontend/src/components/Dashboard/` → USER 1
- All other users' component directories

### How Your Code Integrates
1. USER 1 registers your `chat.router` in `main.py` — you just create the file
2. Your `ChatWidget.jsx` is already imported by Dashboard (USER 1) — no changes needed
3. Your `ProactiveSuggestion.jsx` is imported ONLY by your ChatWidget — no external dependency
4. `db_manager.get_db()` is your database access — never create a new Supabase client
5. `get_current_user` from `auth.py` is your auth dependency — import it for protected endpoints

### WebSocket Integration (Optional Enhancement)
If you want real-time suggestion notifications:
```python
# In suggestion_engine.py after saving a suggestion:
from ..core.websocket_manager import manager
await manager.broadcast({"type": "suggestion", "data": suggestion})
```

```javascript
// In ChatWidget.jsx:
import { onMessage } from '../../services/websocket';
useEffect(() => {
  const unsub = onMessage('suggestion', (data) => {
    // Show notification or refresh suggestions
  });
  return unsub;
}, []);
```
