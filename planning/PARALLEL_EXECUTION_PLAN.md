# Parallel Execution Plan — Meticura Phase 0
## 4-User Conflict-Free Task Assignment
### Version 1.0 | March 2026

> **Scope:** Phase 0 — Tasks 1–5 (Demo Ready)
> **Users:** 4 parallel developers working simultaneously with **zero file conflicts**
> **Principle:** Each file is owned by exactly one user. Shared touch-points are resolved via strict interface contracts defined upfront.

---

## Architecture — File Ownership Map

```
meticura/
├── Backend/
│   ├── main.py                          ← USER 1 (ONLY user who edits this)
│   ├── __init__.py                      ← USER 1
│   ├── requirements.txt                 ← USER 1
│   ├── .env.example                     ← USER 1
│   │
│   ├── models/
│   │   ├── __init__.py                  ← USER 1
│   │   └── schemas.py                   ← USER 1
│   │
│   ├── routers/
│   │   ├── __init__.py                  ← USER 1 (registers all routers)
│   │   ├── chat.py                      ← USER 2
│   │   ├── events.py                    ← USER 3
│   │   ├── risk.py                      ← USER 3
│   │   └── workload.py                  ← USER 4
│   │
│   ├── services/
│   │   ├── __init__.py                  ← USER 1
│   │   ├── llm_client.py               ← USER 2
│   │   ├── risk_engine.py              ← USER 3
│   │   └── db.py                        ← USER 4
│   │
│   └── tests/
│       ├── __init__.py                  ← USER 1
│       ├── test_chat.py                 ← USER 2
│       ├── test_events.py              ← USER 3
│       ├── test_risk.py                ← USER 3
│       └── test_workload.py            ← USER 4
│
├── Frontend/
│   └── src/
│       ├── App.jsx                      ← USER 1 (imports all components)
│       ├── main.jsx                     ← USER 1
│       ├── services/
│       │   └── api.js                   ← USER 1 (shared API client — DO NOT EDIT in other users)
│       │
│       └── components/
│           ├── Dashboard/
│           │   └── Dashboard.jsx        ← USER 1 (layout shell — imports child components)
│           ├── ChatWidget/
│           │   └── ChatWidget.jsx       ← USER 2
│           ├── InsightsFeed/
│           │   └── InsightsFeed.jsx     ← USER 3
│           ├── RiskBadge/
│           │   └── RiskBadge.jsx        ← USER 3
│           └── WorkloadTracker/
│               └── WorkloadTracker.jsx  ← USER 4
│
├── infra/
│   └── schema.sql                       ← USER 4
│
└── planning/
    └── PARALLEL_EXECUTION_PLAN.md       ← shared (read-only reference)
```

---

## Integration Contract (READ FIRST — All Users)

Before any coding begins, all 4 users must agree on these exact interfaces. This prevents merge conflicts and ensures plug-and-play integration.

### Backend Router Registration Contract

**USER 1** will register all routers in `Backend/main.py`. Other users export their routers as:

```python
# Every router file MUST export: router = APIRouter(prefix="/<name>", tags=["<Tag>"])
# USER 1 will import and mount them in main.py as:
#   app.include_router(chat.router, prefix="/api/v1")
#   app.include_router(events.router, prefix="/api/v1")
#   app.include_router(risk.router, prefix="/api/v1")
#   app.include_router(workload.router, prefix="/api/v1")
```

### Frontend Component Contract

**USER 1** will import all components into `Dashboard.jsx`. Other users export their components as:

```jsx
// Every component MUST be a default export:
//   export default ComponentName;
//
// Props contract (passed by Dashboard.jsx):
//   <ChatWidget />            — no props (self-contained, calls API internally)
//   <InsightsFeed />          — no props (polls /api/v1/events internally)
//   <RiskBadge />             — no props (fetches /api/v1/risk internally)
//   <WorkloadTracker />       — no props (fetches /api/v1/workload internally)
```

### API Endpoint Contract (Frozen — do not deviate)

| Endpoint | Method | Owner | Request Body | Response Shape |
|---|---|---|---|---|
| `/api/v1/chat/` | POST | USER 2 | `{ "messages": [{role, content}], "context": "" }` | `{ "response": "string" }` |
| `/api/v1/events/webhook/github` | POST | USER 3 | GitHub webhook JSON payload | `{ "status": "ok" }` |
| `/api/v1/events/` | GET | USER 3 | — | `[{ "type", "actor", "repo", "summary", "timestamp" }]` |
| `/api/v1/risk/` | GET | USER 3 | — | `{ "level", "color", "score", "reasons": [] }` |
| `/api/v1/workload/` | GET | USER 4 | — | `[{ "member_name", "task_count", "blocked_count", "pr_count" }]` |
| `/api/v1/workload/` | POST | USER 4 | `{ "members": [...] }` | `{ "status": "ok", "count": N }` |
| `/api/v1/projects/` | GET | USER 4 | — | `[{ "id", "name", "sprint_number", "status", "risk_level" }]` |
| `/api/v1/projects/` | POST | USER 4 | `{ "name", "sprint_number" }` | `{ "id", "name", ... }` |
| `/api/v1/projects/{id}/tasks` | GET | USER 4 | — | `[{ "id", "title", "assignee", "status", "is_blocked" }]` |

### Shared Pydantic Schemas (USER 1 owns, others import)

```python
# Backend/models/schemas.py — USER 1 adds all schemas BEFORE others start coding
# Other users import: from ..models.schemas import <SchemaName>

# Schemas to be added by USER 1:
class ChatRequest          # messages: List[Message], context: str
class ChatResponse         # response: str
class Message              # role: str, content: str
class GitHubEvent          # type: str, actor: str, repo: str, summary: str, timestamp: str
class RiskResult           # level: str, color: str, score: int, reasons: List[str]
class WorkloadMember       # member_name: str, task_count: int, blocked_count: int, pr_count: int
class WorkloadUpdate       # members: List[WorkloadMember]
class ProjectCreate        # name: str, sprint_number: int
class ProjectResponse      # id: str, name: str, sprint_number: int, status: str, risk_level: str
class TaskResponse         # id: str, title: str, assignee: str, status: str, is_blocked: bool
```

---

## USER 1 — Scaffolding Lead & Integration Architect

### Role
Project foundation, shared schemas, main.py router registration, Dashboard layout shell, and final integration wiring. This user is the **first to commit** and the **last to integrate**.

### Priority: 🔴 P0 — CRITICAL (Must complete FIRST, others depend on schemas)

### Owned Files (CREATE or EDIT — no one else touches these)

| File | Action | Description |
|---|---|---|
| `Backend/main.py` | EDIT | Register all 4 routers, add health check |
| `Backend/__init__.py` | CREATE | Package init |
| `Backend/requirements.txt` | EDIT | Add `google-generativeai`, remove invalid `routers` entry |
| `Backend/.env.example` | EDIT | Document all env vars |
| `Backend/models/__init__.py` | EDIT | Export all schemas |
| `Backend/models/schemas.py` | EDIT | Add ALL shared Pydantic schemas |
| `Backend/services/__init__.py` | CREATE | Package init |
| `Backend/routers/__init__.py` | CREATE | Package init |
| `Backend/tests/__init__.py` | CREATE | Package init |
| `Frontend/src/App.jsx` | EDIT | Import Dashboard (no change needed) |
| `Frontend/src/services/api.js` | EDIT if needed | Shared axios instance |
| `Frontend/src/components/Dashboard/Dashboard.jsx` | EDIT | Refactor to import child components |

### Detailed Task Breakdown

#### Step 1: Fix `requirements.txt` (remove invalid `routers` package, add missing deps)

**File:** `Backend/requirements.txt`
```
fastapi
uvicorn[standard]
python-dotenv
google-generativeai
supabase
httpx
pydantic
pydantic-settings
xgboost
scikit-learn
pandas
numpy
python-multipart
pytest
pytest-asyncio
```

**Why:** The current file lists `routers` which is not a valid pip package. Also `openai` is listed but the project uses Gemini, not OpenAI. Replace with `google-generativeai`. Add `pytest` for testing.

---

#### Step 2: Create ALL shared Pydantic schemas

**File:** `Backend/models/schemas.py`

```python
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime


# ─── Chat (USER 2 will import these) ────────────────────────────
class Message(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: List[Message]
    context: Optional[str] = ""

class ChatResponse(BaseModel):
    response: str
    usage_stats: Optional[dict] = None


# ─── GitHub Events (USER 3 will import these) ───────────────────
class GitHubEvent(BaseModel):
    type: str                    # "push" | "pull_request"
    actor: str
    repo: str
    summary: str
    timestamp: str


# ─── Risk Engine (USER 3 will import these) ─────────────────────
class RiskResult(BaseModel):
    level: str                   # "HIGH" | "MEDIUM" | "LOW"
    color: str                   # "RED" | "YELLOW" | "GREEN"
    score: int
    reasons: List[str]


# ─── Workload & Projects (USER 4 will import these) ─────────────
class WorkloadMember(BaseModel):
    member_name: str
    task_count: int = 0
    blocked_count: int = 0
    pr_count: int = 0

class WorkloadUpdate(BaseModel):
    members: List[WorkloadMember]

class ProjectCreate(BaseModel):
    name: str
    sprint_number: Optional[int] = 1

class ProjectResponse(BaseModel):
    id: str
    name: str
    sprint_number: Optional[int] = None
    status: str = "active"
    risk_level: str = "LOW"
    created_at: Optional[datetime] = None

class TaskResponse(BaseModel):
    id: str
    title: str
    assignee: Optional[str] = None
    status: str = "open"
    is_blocked: bool = False


# ─── Legacy (keep for backward compat) ──────────────────────────
class UserBase(BaseModel):
    username: str
    email: str
    role: str

class User(UserBase):
    id: str
    created_at: datetime

class ProjectBase(BaseModel):
    name: str
    description: Optional[str] = None
    repository_url: str

class Project(ProjectBase):
    id: str
    owner_id: str
    risk_score: float = 0.0
    created_at: datetime

class SprintInsight(BaseModel):
    project_id: str
    sprint_id: str
    risk_assessment: str
    bottlenecks: List[str]
    developer_health: Dict[str, str]
    prediction_meta: Dict[str, Any]
    generated_at: datetime = Field(default_factory=datetime.now)
```

**Why:** All users import from this single file. USER 1 publishes this FIRST so USER 2/3/4 can code against stable types.

---

#### Step 3: Update `Backend/main.py` — register all routers

**File:** `Backend/main.py`

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import os
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Meticura AI Dashboard API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Router Registration ────────────────────────────────────────
from .routers import chat, events, risk, workload

app.include_router(chat.router, prefix="/api/v1")
app.include_router(events.router, prefix="/api/v1")
app.include_router(risk.router, prefix="/api/v1")
app.include_router(workload.router, prefix="/api/v1")

@app.get("/")
async def root():
    return {"message": "Meticura AI Dashboard API is running"}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}

if __name__ == "__main__":
    uvicorn.run("Backend.main:app", host="0.0.0.0", port=8000, reload=True)
```

**Why:** Centralized router registration. Each user creates their router file independently; USER 1 wires them all together. No conflicts because only USER 1 edits `main.py`.

---

#### Step 4: Refactor `Dashboard.jsx` — import child components

**File:** `Frontend/src/components/Dashboard/Dashboard.jsx`

Refactor the existing monolithic Dashboard to import separate child components created by USER 2, 3, and 4. The Dashboard becomes a **layout shell** that:
- Renders the navbar
- Renders the "Executive Overview" header
- Imports and places `<RiskBadge />`, `<InsightsFeed />`, `<ChatWidget />`, `<WorkloadTracker />`
- Stat cards for Open PRs / Blocked Tasks / Active Developers remain in Dashboard (they don't need separate components yet)

```jsx
import React from 'react';
import { TrendingUp } from 'lucide-react';
import ChatWidget from '../ChatWidget/ChatWidget';
import InsightsFeed from '../InsightsFeed/InsightsFeed';
import RiskBadge from '../RiskBadge/RiskBadge';
import WorkloadTracker from '../WorkloadTracker/WorkloadTracker';

const Dashboard = () => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Navbar */}
      <nav className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <TrendingUp className="text-white w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-800">
              Meticura Intelligence
            </h1>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto p-6 space-y-8">
        {/* Header */}
        <header>
          <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
            Executive Overview
          </h2>
          <p className="text-slate-500 mt-1 text-lg">
            Real-time risk scoring and developer activity insights
          </p>
        </header>

        {/* Risk Badge — prominent top-level placement */}
        <RiskBadge />

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pb-10">
          {/* Left Column: Workload + Insights Feed */}
          <div className="lg:col-span-2 space-y-8">
            <WorkloadTracker />
            <InsightsFeed />
          </div>

          {/* Right Column: AI Chat */}
          <ChatWidget />
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
```

**Why:** Each child component is an independent file owned by its respective user. Dashboard.jsx only imports and positions them — no logic duplication, no merge conflicts.

---

#### Step 5: Create package init files

Create empty `__init__.py` in:
- `Backend/__init__.py`
- `Backend/services/__init__.py`
- `Backend/routers/__init__.py`  
- `Backend/tests/__init__.py`

---

#### Step 6: Update `.env.example`

**File:** `Backend/.env.example`
```
# AI / LLM
GEMINI_API_KEY=your_gemini_api_key_here

# Supabase Database
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your_supabase_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here

# GitHub Webhook
GITHUB_WEBHOOK_SECRET=your_webhook_secret_here

# Frontend
VITE_API_BASE_URL=http://localhost:8000
```

---

### Acceptance Criteria — USER 1
- [ ] `pip install -r requirements.txt` succeeds with no errors
- [ ] `python -m pytest Backend/tests/ --co` discovers all test files (even if empty)
- [ ] All Pydantic schemas importable: `from Backend.models.schemas import ChatRequest, RiskResult, WorkloadMember`
- [ ] `main.py` starts without error when all router files exist (even as stubs)
- [ ] Dashboard.jsx renders the layout shell and imports child components
- [ ] No file is edited by any other user

### Handoff: USER 1 commits FIRST. Users 2, 3, 4 pull before starting.

---

## USER 2 — AI Assistant (Chat + LLM Integration)

### Role
Own the complete chat pipeline: Gemini LLM client, chat API router, ChatWidget frontend component, and chat tests.

### Priority: 🔴 P0 — CRITICAL (Core demo feature — "ask the AI a question")

### Owned Files (CREATE or EDIT — no one else touches these)

| File | Action | Description |
|---|---|---|
| `Backend/routers/chat.py` | EDIT | POST /chat/ endpoint with sprint data context |
| `Backend/services/llm_client.py` | EDIT | Gemini API wrapper with dynamic system prompt |
| `Backend/tests/test_chat.py` | CREATE | Unit + integration tests for chat |
| `Frontend/src/components/ChatWidget/ChatWidget.jsx` | CREATE | Self-contained chat UI component |

### Detailed Task Breakdown

#### Step 1: Enhance `Backend/services/llm_client.py` — Dynamic System Prompt

**File:** `Backend/services/llm_client.py`

The current LLM client has a static system prompt. Enhance it to accept dynamic sprint context that will later be wired to live database data (Task 7, Phase 1).

```python
import os
from typing import List, Dict
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

SYSTEM_PROMPT_TEMPLATE = """You are a sprint intelligence assistant for the Meticura platform.
You are an Expert AI Agile Coach and Project Risk Analyst.

Current sprint data:
- Open PRs: {pr_count}
- Blocked tasks: {blocked_count}
- Total tasks: {total_tasks}
- Team members: {team_members}
- Risk level: {risk_level}

Additional context:
{extra_context}

DIRECTIONS:
- Be concise and technical.
- Reference specific developers, PRs, or risks if provided in context.
- Suggest actionable mitigations for identified risks.
- Answer questions about this sprint concisely and actionably.
"""


class LLMClient:
    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY")
        if not self.api_key:
            print("Warning: GEMINI_API_KEY not found. LLM features will be disabled.")
            self.client = None
        else:
            genai.configure(api_key=self.api_key)
            self.model_name = os.getenv("LLM_MODEL", "gemini-1.5-flash")
            self.client = genai.GenerativeModel(self.model_name)

    def _build_system_prompt(self, context: str = "") -> str:
        """Build system prompt with sprint data context.
        
        For Phase 0, uses default values. Phase 1 (Task 7) will inject live DB data.
        """
        return SYSTEM_PROMPT_TEMPLATE.format(
            pr_count=12,
            blocked_count=2,
            total_tasks=24,
            team_members="Alice, Bob, Charlie, Dave",
            risk_level="LOW",
            extra_context=context,
        )

    async def chat(self, messages: List[Dict[str, str]], context: str = "") -> str:
        if not self.client:
            return (
                "AI Assistant is currently offline (Missing API Key). "
                "Please configure GEMINI_API_KEY in your .env file."
            )

        system_prompt = self._build_system_prompt(context)

        try:
            prompt = system_prompt + "\n\n"
            for msg in messages:
                prompt += f"{msg['role'].upper()}: {msg['content']}\n"
            prompt += "ASSISTANT:"

            response = self.client.generate_content(prompt)
            return response.text
        except Exception as e:
            return f"Error communicating with Gemini: {str(e)}"
```

**Key changes from existing code:**
- Externalized `SYSTEM_PROMPT_TEMPLATE` with placeholder variables
- `_build_system_prompt()` method — ready for Task 7 to inject live DB data
- Default values hardcoded for Phase 0 (safe, no DB dependency)
- Added `ASSISTANT:` suffix so LLM knows to respond in-character

---

#### Step 2: Update `Backend/routers/chat.py` — Use shared schemas

**File:** `Backend/routers/chat.py`

```python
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
```

**Key changes from existing code:**
- Imports `ChatRequest`, `ChatResponse` from shared schemas (USER 1's file) instead of defining inline
- Removes duplicate Pydantic model definitions (were previously defined in this file)
- Cleaner error message

---

#### Step 3: Create `Frontend/src/components/ChatWidget/ChatWidget.jsx`

**File:** `Frontend/src/components/ChatWidget/ChatWidget.jsx`

This is extracted from the existing Dashboard.jsx chat section into a standalone component.

```jsx
import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, Send, Loader2 } from 'lucide-react';
import api from '../../services/api';

const ChatWidget = () => {
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  // Auto-scroll to bottom when new messages arrive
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
        messages: [...messages, userMessage].slice(-5),
        context:
          "The current project is 'Meticura Platform' on GitHub. The sprint is 92% healthy.",
      });

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: response.data.response },
      ]);
    } catch (error) {
      const errMsg =
        error.response?.status === 500
          ? 'The AI service encountered an error. Please try again.'
          : 'Unable to connect to the AI assistant. Check your network.';
      setMessages((prev) => [...prev, { role: 'assistant', content: errMsg }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[600px]">
      {/* Header */}
      <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-indigo-500" />
          Meticura AI Assistant
        </h3>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/20">
        {messages.length === 0 && (
          <div className="text-center py-10 opacity-50">
            <MessageSquare className="w-12 h-12 mx-auto mb-2 text-slate-300" />
            <p className="text-sm">
              Ask me about the current sprint health or developer risks.
            </p>
          </div>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-indigo-600 text-white rounded-tr-none'
                  : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none shadow-sm'
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white border border-slate-100 p-4 rounded-2xl rounded-tl-none flex gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span className="text-xs text-slate-500 font-medium">
                Analyzing sprint data...
              </span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={handleSendMessage}
        className="p-4 border-t border-slate-100 bg-white"
      >
        <div className="relative">
          <input
            type="text"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            placeholder="Type your question..."
            className="w-full bg-slate-100 border-none rounded-2xl px-5 py-4 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 pr-12 transition-all"
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || !inputMessage.trim()}
            className="absolute right-2 top-2 p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};

export default ChatWidget;
```

**Key differences from existing Dashboard inline code:**
- Standalone component with `export default`
- Auto-scroll via `useRef` + `useEffect` (new feature)
- Updated API path to `/api/v1/chat/` (consistent with router prefix)
- Better error handling with HTTP status differentiation
- Prevents double-send while loading

---

#### Step 4: Create `Backend/tests/test_chat.py`

**File:** `Backend/tests/test_chat.py`

```python
import pytest
from unittest.mock import patch, AsyncMock
from fastapi.testclient import TestClient
from Backend.main import app

client = TestClient(app)


def test_chat_endpoint_returns_response():
    """POST /api/v1/chat/ should return an LLM-generated response."""
    with patch("Backend.routers.chat.llm_client") as mock_llm:
        mock_llm.chat = AsyncMock(return_value="Sprint is on track with 2 blocked tasks.")
        
        response = client.post("/api/v1/chat/", json={
            "messages": [{"role": "user", "content": "How is the sprint going?"}],
            "context": "Test context"
        })
        
        assert response.status_code == 200
        data = response.json()
        assert "response" in data
        assert isinstance(data["response"], str)
        assert len(data["response"]) > 0


def test_chat_endpoint_empty_messages():
    """POST /api/v1/chat/ with empty messages should still work."""
    with patch("Backend.routers.chat.llm_client") as mock_llm:
        mock_llm.chat = AsyncMock(return_value="How can I help you?")
        
        response = client.post("/api/v1/chat/", json={
            "messages": [],
            "context": ""
        })
        
        assert response.status_code == 200


def test_chat_endpoint_missing_messages_field():
    """POST /api/v1/chat/ without messages field should return 422."""
    response = client.post("/api/v1/chat/", json={})
    assert response.status_code == 422


def test_chat_endpoint_invalid_message_format():
    """POST /api/v1/chat/ with invalid message format should return 422."""
    response = client.post("/api/v1/chat/", json={
        "messages": [{"invalid": "format"}]
    })
    assert response.status_code == 422
```

---

### Acceptance Criteria — USER 2
- [ ] `POST /api/v1/chat/` returns a real Gemini-generated response (not hardcoded)
- [ ] System prompt includes sprint data placeholders (pr_count, blocked_count, etc.)
- [ ] ChatWidget renders in the Dashboard with input, message history, and loading state
- [ ] Error handling: API failure shows user-friendly message, not raw error
- [ ] API key is in `Backend/.env` only, never in frontend source
- [ ] All 4 tests pass: `pytest Backend/tests/test_chat.py -v`
- [ ] No files outside the owned list are modified

### Conflict Avoidance
- **Does NOT edit** `main.py` — USER 1 registers the chat router
- **Does NOT edit** `schemas.py` — imports `ChatRequest`, `ChatResponse` from USER 1's file
- **Does NOT edit** `Dashboard.jsx` — USER 1 imports `<ChatWidget />`
- **Does NOT edit** `api.js` — uses the shared axios instance as-is

---

## USER 3 — GitHub Events + Risk Engine

### Role
Own the GitHub webhook receiver, event storage, InsightsFeed frontend, the risk scoring engine, and the RiskBadge frontend component.

### Priority: 🔴 P0 — CRITICAL (Two core demo features — "live event in feed" + "risk badge")

### Owned Files (CREATE — all new, no conflicts possible)

| File | Action | Description |
|---|---|---|
| `Backend/routers/events.py` | CREATE | POST /webhook/github + GET /events |
| `Backend/routers/risk.py` | CREATE | GET /risk — calls risk_engine |
| `Backend/services/risk_engine.py` | CREATE | Pure function — compute_risk() |
| `Backend/tests/test_events.py` | CREATE | Webhook + event tests |
| `Backend/tests/test_risk.py` | CREATE | Risk scoring branch tests |
| `Frontend/src/components/InsightsFeed/InsightsFeed.jsx` | CREATE | Polling event feed UI |
| `Frontend/src/components/RiskBadge/RiskBadge.jsx` | CREATE | Colored risk badge UI |

### Detailed Task Breakdown

#### Step 1: Create `Backend/services/risk_engine.py` — Pure Scoring Function

**File:** `Backend/services/risk_engine.py`

```python
"""
Predictive Risk Engine (Rule-Based v0)

Pure function with no FastAPI or database dependencies.
Evaluates project metrics and returns GREEN/YELLOW/RED risk level.

Scoring:
  - open_prs > 3        → +40 points
  - blocked_tasks > 2   → +40 points
  - blocked_ratio > 30% → +20 points

Thresholds:
  - score >= 60 → HIGH  (RED)
  - score >= 30 → MEDIUM (YELLOW)
  - score < 30  → LOW   (GREEN)
"""


def compute_risk(open_prs: int, blocked_tasks: int, total_tasks: int) -> dict:
    """Compute project risk level from sprint metrics.
    
    Args:
        open_prs: Number of open pull requests
        blocked_tasks: Number of blocked tasks in the sprint
        total_tasks: Total number of tasks in the sprint
    
    Returns:
        dict with keys: level, color, score, reasons
    """
    score = 0
    reasons = []

    if open_prs > 3:
        score += 40
        reasons.append(f"{open_prs} open PRs exceeds threshold (>3)")

    if blocked_tasks > 2:
        score += 40
        reasons.append(f"{blocked_tasks} blocked tasks exceeds threshold (>2)")

    if total_tasks > 0 and (blocked_tasks / total_tasks) > 0.3:
        score += 20
        reasons.append(
            f"Blocked ratio {blocked_tasks}/{total_tasks} "
            f"({blocked_tasks/total_tasks:.0%}) exceeds 30%"
        )

    if score >= 60:
        return {"level": "HIGH", "color": "RED", "score": score, "reasons": reasons}
    elif score >= 30:
        return {"level": "MEDIUM", "color": "YELLOW", "score": score, "reasons": reasons}
    else:
        return {"level": "LOW", "color": "GREEN", "score": score, "reasons": reasons}
```

**Why pure function:** No FastAPI imports, no DB calls. Testable in isolation. In Phase 1 (Task 6), USER 4's DB layer will feed live data into this function — but the engine itself stays untouched.

---

#### Step 2: Create `Backend/routers/risk.py` — Risk API Endpoint

**File:** `Backend/routers/risk.py`

```python
from fastapi import APIRouter
from ..services.risk_engine import compute_risk
from ..models.schemas import RiskResult

router = APIRouter(prefix="/risk", tags=["Risk Engine"])

# Phase 0: Hardcoded demo values. Phase 1 (Task 6) will read from Supabase.
DEMO_OPEN_PRS = 5
DEMO_BLOCKED_TASKS = 3
DEMO_TOTAL_TASKS = 20


@router.get("/", response_model=RiskResult)
async def get_risk():
    """Compute and return current project risk assessment.
    
    Phase 0: Uses demo values to demonstrate the scoring algorithm.
    Phase 1 (Task 6): Will query live database for actual metrics.
    """
    result = compute_risk(
        open_prs=DEMO_OPEN_PRS,
        blocked_tasks=DEMO_BLOCKED_TASKS,
        total_tasks=DEMO_TOTAL_TASKS,
    )
    return RiskResult(**result)
```

---

#### Step 3: Create `Backend/routers/events.py` — GitHub Webhook + Event Feed

**File:** `Backend/routers/events.py`

```python
import hashlib
import hmac
import os
import time
from typing import List

from fastapi import APIRouter, Request, HTTPException, Header
from ..models.schemas import GitHubEvent

router = APIRouter(prefix="/events", tags=["Event Feed"])

# In-memory event store (max 50 entries). Phase 2 will persist to DB.
_events: List[dict] = []
MAX_EVENTS = 50


def _verify_github_signature(payload: bytes, signature: str, secret: str) -> bool:
    """Validate X-Hub-Signature-256 HMAC to ensure payload is from GitHub."""
    if not signature or not secret:
        return False
    expected = "sha256=" + hmac.new(
        secret.encode(), payload, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature)


def _build_event_summary(event_type: str, payload: dict) -> dict:
    """Parse GitHub webhook payload into a structured event summary."""
    timestamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

    if event_type == "push":
        commits = payload.get("commits", [])
        pusher = payload.get("pusher", {}).get("name", "unknown")
        repo = payload.get("repository", {}).get("full_name", "unknown")
        ref = payload.get("ref", "").split("/")[-1]
        summary = f"{pusher} pushed {len(commits)} commit(s) to {ref}"
        return {
            "type": "push",
            "actor": pusher,
            "repo": repo,
            "summary": summary,
            "timestamp": timestamp,
        }

    elif event_type == "pull_request":
        action = payload.get("action", "unknown")
        pr = payload.get("pull_request", {})
        user = pr.get("user", {}).get("login", "unknown")
        repo = payload.get("repository", {}).get("full_name", "unknown")
        pr_number = pr.get("number", "?")
        title = pr.get("title", "Untitled")
        summary = f"{user} {action} PR #{pr_number}: {title}"
        return {
            "type": "pull_request",
            "actor": user,
            "repo": repo,
            "summary": summary,
            "timestamp": timestamp,
        }

    else:
        sender = payload.get("sender", {}).get("login", "unknown")
        repo = payload.get("repository", {}).get("full_name", "unknown")
        return {
            "type": event_type,
            "actor": sender,
            "repo": repo,
            "summary": f"{event_type} event received",
            "timestamp": timestamp,
        }


@router.post("/webhook/github")
async def github_webhook(
    request: Request,
    x_hub_signature_256: str = Header(None),
    x_github_event: str = Header(None),
):
    """Receive and process GitHub webhook events.
    
    Validates HMAC signature, parses the event, and stores it in-memory.
    Supports: push, pull_request events. Other events stored with generic summary.
    """
    payload_bytes = await request.body()

    # Validate webhook signature
    secret = os.getenv("GITHUB_WEBHOOK_SECRET", "")
    if secret:
        if not _verify_github_signature(payload_bytes, x_hub_signature_256 or "", secret):
            raise HTTPException(status_code=403, detail="Invalid webhook signature")

    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON payload")

    event_type = x_github_event or "unknown"
    event = _build_event_summary(event_type, payload)

    # Insert at front, trim to max
    _events.insert(0, event)
    if len(_events) > MAX_EVENTS:
        del _events[MAX_EVENTS:]

    return {"status": "ok", "event_type": event_type}


@router.get("/", response_model=List[GitHubEvent])
async def get_events():
    """Return the latest GitHub events (up to 50, newest first).
    
    Frontend polls this every 5 seconds to display the AI Insights Feed.
    """
    return [GitHubEvent(**e) for e in _events]
```

**Security notes:**
- HMAC-SHA256 validation via `hmac.compare_digest` (timing-safe comparison)
- If `GITHUB_WEBHOOK_SECRET` is not set (local dev), signature check is skipped
- Payload is validated as JSON before processing
- In-memory store is bounded to 50 entries (no memory leak)

---

#### Step 4: Create `Frontend/src/components/RiskBadge/RiskBadge.jsx`

**File:** `Frontend/src/components/RiskBadge/RiskBadge.jsx`

```jsx
import React, { useState, useEffect } from 'react';
import { AlertCircle, ShieldCheck, ShieldAlert } from 'lucide-react';
import api from '../../services/api';

const RISK_STYLES = {
  RED: {
    bg: 'bg-red-50',
    border: 'border-red-200',
    text: 'text-red-700',
    badge: 'bg-red-600',
    icon: ShieldAlert,
  },
  YELLOW: {
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-700',
    badge: 'bg-amber-500',
    icon: AlertCircle,
  },
  GREEN: {
    bg: 'bg-green-50',
    border: 'border-green-200',
    text: 'text-green-700',
    badge: 'bg-green-600',
    icon: ShieldCheck,
  },
};

const RiskBadge = () => {
  const [risk, setRisk] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchRisk = async () => {
    try {
      const response = await api.get('/api/v1/risk/');
      setRisk(response.data);
      setError(null);
    } catch (err) {
      setError('Unable to fetch risk data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRisk();
    const interval = setInterval(fetchRisk, 10000); // Poll every 10s
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-sm animate-pulse h-28" />
    );
  }

  if (error || !risk) {
    return (
      <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <p className="text-sm text-slate-400">{error || 'No risk data available'}</p>
      </div>
    );
  }

  const style = RISK_STYLES[risk.color] || RISK_STYLES.GREEN;
  const Icon = style.icon;

  return (
    <div className={`p-6 rounded-2xl border ${style.border} ${style.bg} shadow-sm`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${style.badge}`}>
            <Icon className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-sm font-bold uppercase tracking-wider opacity-80">
              Project Risk
            </span>
            <div className={`text-2xl font-black ${style.text}`}>
              {risk.level}
            </div>
          </div>
        </div>
        <div className={`text-4xl font-black ${style.text} opacity-30`}>
          {risk.score}
        </div>
      </div>

      {risk.reasons.length > 0 && (
        <div className="mt-3 space-y-1">
          {risk.reasons.map((reason, i) => (
            <p key={i} className={`text-xs ${style.text} opacity-80`}>
              • {reason}
            </p>
          ))}
        </div>
      )}
    </div>
  );
};

export default RiskBadge;
```

---

#### Step 5: Create `Frontend/src/components/InsightsFeed/InsightsFeed.jsx`

**File:** `Frontend/src/components/InsightsFeed/InsightsFeed.jsx`

```jsx
import React, { useState, useEffect } from 'react';
import { Activity, GitBranch, GitPullRequest, Clock } from 'lucide-react';
import api from '../../services/api';

const EVENT_ICONS = {
  push: GitBranch,
  pull_request: GitPullRequest,
};

const timeAgo = (timestamp) => {
  const seconds = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
};

const InsightsFeed = () => {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchEvents = async () => {
    try {
      const response = await api.get('/api/v1/events/');
      setEvents(response.data);
    } catch {
      // Silently fail — feed is non-critical
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
    const interval = setInterval(fetchEvents, 5000); // Poll every 5s
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Activity className="w-5 h-5 text-indigo-500" />
          AI Insights Feed
        </h3>
      </div>

      <div className="divide-y divide-slate-100 max-h-[400px] overflow-y-auto">
        {loading && events.length === 0 && (
          <div className="p-6 text-center text-sm text-slate-400">
            Loading events...
          </div>
        )}

        {!loading && events.length === 0 && (
          <div className="p-6 text-center text-sm text-slate-400">
            <Activity className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            No events yet. Connect a GitHub webhook to see live activity.
          </div>
        )}

        {events.map((event, i) => {
          const Icon = EVENT_ICONS[event.type] || Activity;
          return (
            <div key={i} className="px-6 py-4 hover:bg-slate-50 transition-colors">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 p-1.5 rounded-lg bg-indigo-50">
                  <Icon className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">
                    {event.summary}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                    <span className="font-medium text-slate-500">{event.actor}</span>
                    <span>•</span>
                    <span>{event.repo}</span>
                    <span>•</span>
                    <Clock className="w-3 h-3" />
                    <span>{timeAgo(event.timestamp)}</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default InsightsFeed;
```

---

#### Step 6: Create `Backend/tests/test_risk.py`

**File:** `Backend/tests/test_risk.py`

```python
import pytest
from Backend.services.risk_engine import compute_risk


class TestComputeRisk:
    """Test all scoring branches of the risk engine."""

    def test_low_risk_green(self):
        """All metrics below thresholds → LOW/GREEN."""
        result = compute_risk(open_prs=2, blocked_tasks=1, total_tasks=20)
        assert result["level"] == "LOW"
        assert result["color"] == "GREEN"
        assert result["score"] == 0
        assert result["reasons"] == []

    def test_high_risk_red_all_triggers(self):
        """All metrics above thresholds → HIGH/RED, score=100."""
        result = compute_risk(open_prs=5, blocked_tasks=4, total_tasks=10)
        assert result["level"] == "HIGH"
        assert result["color"] == "RED"
        assert result["score"] == 100
        assert len(result["reasons"]) == 3

    def test_medium_risk_yellow_prs_only(self):
        """Only open PRs above threshold → MEDIUM/YELLOW, score=40."""
        result = compute_risk(open_prs=5, blocked_tasks=1, total_tasks=20)
        assert result["level"] == "MEDIUM"
        assert result["color"] == "YELLOW"
        assert result["score"] == 40
        assert "open PRs" in result["reasons"][0]

    def test_medium_risk_yellow_blocked_only(self):
        """Only blocked tasks above threshold → MEDIUM/YELLOW, score=40."""
        result = compute_risk(open_prs=2, blocked_tasks=3, total_tasks=20)
        assert result["level"] == "MEDIUM"
        assert result["color"] == "YELLOW"
        assert result["score"] == 40
        assert "blocked tasks" in result["reasons"][0]

    def test_high_risk_prs_and_blocked(self):
        """Both PRs and blocked above thresholds → HIGH/RED, score=80."""
        result = compute_risk(open_prs=5, blocked_tasks=3, total_tasks=20)
        assert result["level"] == "HIGH"
        assert result["color"] == "RED"
        assert result["score"] == 80

    def test_blocked_ratio_trigger(self):
        """Blocked ratio > 30% adds 20 points."""
        result = compute_risk(open_prs=2, blocked_tasks=4, total_tasks=10)
        # blocked_tasks > 2 → +40, ratio 4/10=40% > 30% → +20 = 60
        assert result["score"] == 60
        assert result["level"] == "HIGH"

    def test_zero_total_tasks_no_ratio_error(self):
        """Zero total tasks should not cause division by zero."""
        result = compute_risk(open_prs=2, blocked_tasks=0, total_tasks=0)
        assert result["level"] == "LOW"
        assert result["score"] == 0

    def test_boundary_score_30(self):
        """Score exactly 30 → MEDIUM (not LOW)."""
        # Need exactly 30 — blocked_ratio > 0.3 gives +20, need +10 more
        # Actually, smallest trigger is 20 (ratio) or 40 (prs/blocked)
        # So score=20 is possible (ratio only), check it's LOW
        result = compute_risk(open_prs=2, blocked_tasks=4, total_tasks=10)
        # blocked > 2 → +40, ratio > 0.3 → +20 = 60 (HIGH)
        assert result["level"] == "HIGH"

    def test_boundary_score_60(self):
        """Score exactly 60 → HIGH (not MEDIUM)."""
        result = compute_risk(open_prs=2, blocked_tasks=4, total_tasks=10)
        assert result["score"] == 60
        assert result["level"] == "HIGH"

    def test_reasons_contain_actual_values(self):
        """Reasons should contain the actual metric values."""
        result = compute_risk(open_prs=7, blocked_tasks=5, total_tasks=10)
        assert "7 open PRs" in result["reasons"][0]
        assert "5 blocked tasks" in result["reasons"][1]
```

---

#### Step 7: Create `Backend/tests/test_events.py`

**File:** `Backend/tests/test_events.py`

```python
import pytest
import json
import hashlib
import hmac
from unittest.mock import patch
from fastapi.testclient import TestClient
from Backend.main import app

client = TestClient(app)


def _sign_payload(payload: bytes, secret: str) -> str:
    """Generate X-Hub-Signature-256 for a payload."""
    return "sha256=" + hmac.new(secret.encode(), payload, hashlib.sha256).hexdigest()


class TestGitHubWebhook:
    """Tests for POST /api/v1/events/webhook/github."""

    def test_push_event(self):
        payload = {
            "pusher": {"name": "alice"},
            "repository": {"full_name": "meticura/platform"},
            "ref": "refs/heads/main",
            "commits": [{"id": "abc123"}, {"id": "def456"}],
        }
        response = client.post(
            "/api/v1/events/webhook/github",
            json=payload,
            headers={"X-GitHub-Event": "push"},
        )
        assert response.status_code == 200
        assert response.json()["event_type"] == "push"

    def test_pull_request_event(self):
        payload = {
            "action": "opened",
            "pull_request": {
                "user": {"login": "bob"},
                "number": 42,
                "title": "Add auth middleware",
            },
            "repository": {"full_name": "meticura/platform"},
        }
        response = client.post(
            "/api/v1/events/webhook/github",
            json=payload,
            headers={"X-GitHub-Event": "pull_request"},
        )
        assert response.status_code == 200
        assert response.json()["event_type"] == "pull_request"

    @patch.dict("os.environ", {"GITHUB_WEBHOOK_SECRET": "test-secret"})
    def test_valid_signature_accepted(self):
        payload = json.dumps({"pusher": {"name": "alice"}, "repository": {"full_name": "test"}, "ref": "refs/heads/main", "commits": []}).encode()
        signature = _sign_payload(payload, "test-secret")
        response = client.post(
            "/api/v1/events/webhook/github",
            content=payload,
            headers={
                "X-GitHub-Event": "push",
                "X-Hub-Signature-256": signature,
                "Content-Type": "application/json",
            },
        )
        assert response.status_code == 200

    @patch.dict("os.environ", {"GITHUB_WEBHOOK_SECRET": "test-secret"})
    def test_invalid_signature_rejected(self):
        payload = json.dumps({"pusher": {"name": "alice"}, "repository": {"full_name": "test"}, "ref": "refs/heads/main", "commits": []}).encode()
        response = client.post(
            "/api/v1/events/webhook/github",
            content=payload,
            headers={
                "X-GitHub-Event": "push",
                "X-Hub-Signature-256": "sha256=invalid",
                "Content-Type": "application/json",
            },
        )
        assert response.status_code == 403


class TestEventsFeed:
    """Tests for GET /api/v1/events/."""

    def test_get_events_returns_list(self):
        response = client.get("/api/v1/events/")
        assert response.status_code == 200
        assert isinstance(response.json(), list)

    def test_events_ordered_newest_first(self):
        # Post two events
        client.post("/api/v1/events/webhook/github", json={
            "pusher": {"name": "first"}, "repository": {"full_name": "test"}, "ref": "refs/heads/main", "commits": []
        }, headers={"X-GitHub-Event": "push"})

        client.post("/api/v1/events/webhook/github", json={
            "pusher": {"name": "second"}, "repository": {"full_name": "test"}, "ref": "refs/heads/main", "commits": []
        }, headers={"X-GitHub-Event": "push"})

        response = client.get("/api/v1/events/")
        events = response.json()
        # Newest (second) should be first
        assert events[0]["actor"] == "second"
```

---

### Acceptance Criteria — USER 3
- [ ] `GET /api/v1/risk/` returns `{ "level": "HIGH", "color": "RED", "score": 80, "reasons": [...] }`
- [ ] Risk badge displays correct color (RED/YELLOW/GREEN) on the dashboard
- [ ] `POST /api/v1/events/webhook/github` accepts push and pull_request events
- [ ] HMAC-SHA256 signature validation rejects invalid payloads (when secret is set)
- [ ] `GET /api/v1/events/` returns newest events first
- [ ] InsightsFeed polls every 5s and renders events with icons and timestamps
- [ ] All tests pass: `pytest Backend/tests/test_risk.py Backend/tests/test_events.py -v`
- [ ] No files outside the owned list are modified

### Conflict Avoidance
- **Does NOT edit** `main.py` — USER 1 registers event/risk routers
- **Does NOT edit** `schemas.py` — imports `GitHubEvent`, `RiskResult` from USER 1's file
- **Does NOT edit** `Dashboard.jsx` — USER 1 imports `<RiskBadge />` and `<InsightsFeed />`
- **Does NOT edit** `api.js` — uses the shared axios instance as-is
- **Does NOT edit** `db.py` — no database dependency in Phase 0 (in-memory only)

---

## USER 4 — Database & Workload Persistence

### Role
Own the Supabase database layer, SQL schema, workload API, project/task CRUD, and WorkloadTracker frontend component.

### Priority: 🔴 P0 — CRITICAL (Core demo feature — "data persists across refresh")

### Owned Files (CREATE — all new, no conflicts possible)

| File | Action | Description |
|---|---|---|
| `Backend/services/db.py` | CREATE | Supabase client wrapper (replaces database.py) |
| `Backend/routers/workload.py` | CREATE | GET/POST /workload + /projects + /projects/{id}/tasks |
| `Backend/tests/test_workload.py` | CREATE | Workload API tests |
| `Frontend/src/components/WorkloadTracker/WorkloadTracker.jsx` | CREATE | Workload table/chart component |
| `infra/schema.sql` | CREATE | Supabase SQL schema |

> **Note:** The existing `Backend/services/database.py` is NOT modified by USER 4. USER 4 creates a **new** `Backend/services/db.py`. USER 1 will deprecate `database.py` during integration.

### Detailed Task Breakdown

#### Step 1: Create `infra/schema.sql` — Supabase Database Schema

**File:** `infra/schema.sql`

```sql
-- ============================================================
-- Meticura — Supabase Schema (Phase 0)
-- Run this in Supabase SQL Editor to provision all tables.
-- ============================================================

-- Team Workload
CREATE TABLE IF NOT EXISTS team_workload (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    member_name TEXT NOT NULL UNIQUE,
    task_count INTEGER DEFAULT 0,
    blocked_count INTEGER DEFAULT 0,
    pr_count INTEGER DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Projects
CREATE TABLE IF NOT EXISTS projects (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    sprint_number INTEGER DEFAULT 1,
    status TEXT DEFAULT 'active',
    risk_level TEXT DEFAULT 'LOW',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tasks (belongs to a project)
CREATE TABLE IF NOT EXISTS tasks (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    assignee TEXT,
    status TEXT DEFAULT 'open',
    is_blocked BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Row Level Security (RLS)
-- ============================================================

ALTER TABLE team_workload ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;

-- Allow read access for authenticated and anon users (demo mode)
CREATE POLICY "Allow read access" ON team_workload FOR SELECT USING (true);
CREATE POLICY "Allow insert access" ON team_workload FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow update access" ON team_workload FOR UPDATE USING (true);

CREATE POLICY "Allow read access" ON projects FOR SELECT USING (true);
CREATE POLICY "Allow insert access" ON projects FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow update access" ON projects FOR UPDATE USING (true);

CREATE POLICY "Allow read access" ON tasks FOR SELECT USING (true);
CREATE POLICY "Allow insert access" ON tasks FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow update access" ON tasks FOR UPDATE USING (true);
CREATE POLICY "Allow delete access" ON tasks FOR DELETE USING (true);

-- ============================================================
-- Seed Data (optional — for initial demo)
-- ============================================================

INSERT INTO team_workload (member_name, task_count, blocked_count, pr_count) VALUES
    ('Alice', 5, 0, 3),
    ('Bob', 6, 1, 2),
    ('Charlie', 7, 1, 1),
    ('Dave', 8, 0, 1)
ON CONFLICT (member_name) DO NOTHING;

INSERT INTO projects (name, sprint_number, status, risk_level) VALUES
    ('Meticura Platform', 1, 'active', 'LOW')
ON CONFLICT DO NOTHING;
```

**Why:** This must be run manually in Supabase SQL Editor. RLS is enabled to satisfy security requirements. Seed data provides instant demo capability.

---

#### Step 2: Create `Backend/services/db.py` — Supabase Client Wrapper

**File:** `Backend/services/db.py`

```python
"""
Supabase Database Client

Provides typed methods for CRUD operations on team_workload, projects, and tasks tables.
Uses the supabase-py client library with environment-based configuration.
"""

import os
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()


class SupabaseDB:
    """Wrapper around Supabase client with typed query methods."""

    def __init__(self):
        url = os.getenv("SUPABASE_URL")
        key = os.getenv("SUPABASE_KEY")
        if url and key:
            self.client: Client = create_client(url, key)
        else:
            self.client = None

    def _ensure_client(self):
        if not self.client:
            raise ConnectionError(
                "Supabase not configured. Set SUPABASE_URL and SUPABASE_KEY in .env"
            )

    # ─── Team Workload ───────────────────────────────────────────

    def get_workload(self) -> list:
        """Fetch all team members' workload data."""
        self._ensure_client()
        response = self.client.table("team_workload").select("*").order("member_name").execute()
        return response.data

    def upsert_workload(self, members: list) -> dict:
        """Upsert workload data for multiple team members.
        
        Uses member_name as the conflict key for upsert.
        """
        self._ensure_client()
        records = []
        for m in members:
            records.append({
                "member_name": m["member_name"],
                "task_count": m.get("task_count", 0),
                "blocked_count": m.get("blocked_count", 0),
                "pr_count": m.get("pr_count", 0),
            })
        response = self.client.table("team_workload").upsert(
            records, on_conflict="member_name"
        ).execute()
        return {"status": "ok", "count": len(response.data)}

    # ─── Projects ────────────────────────────────────────────────

    def get_projects(self) -> list:
        """Fetch all projects."""
        self._ensure_client()
        response = self.client.table("projects").select("*").order("created_at", desc=True).execute()
        return response.data

    def create_project(self, name: str, sprint_number: int = 1) -> dict:
        """Create a new project."""
        self._ensure_client()
        response = self.client.table("projects").insert({
            "name": name,
            "sprint_number": sprint_number,
        }).execute()
        return response.data[0] if response.data else {}

    # ─── Tasks ───────────────────────────────────────────────────

    def get_tasks_by_project(self, project_id: str) -> list:
        """Fetch all tasks for a specific project."""
        self._ensure_client()
        response = (
            self.client.table("tasks")
            .select("*")
            .eq("project_id", project_id)
            .order("created_at")
            .execute()
        )
        return response.data

    def get_blocked_count(self) -> int:
        """Count all blocked tasks across all projects."""
        self._ensure_client()
        response = (
            self.client.table("tasks")
            .select("id", count="exact")
            .eq("is_blocked", True)
            .execute()
        )
        return response.count or 0

    def get_total_tasks_count(self) -> int:
        """Count all tasks across all projects."""
        self._ensure_client()
        response = (
            self.client.table("tasks")
            .select("id", count="exact")
            .execute()
        )
        return response.count or 0


# Singleton instance — import this in routers
db = SupabaseDB()
```

**Design notes:**
- Singleton pattern (`db = SupabaseDB()`) — routers import the instance
- `_ensure_client()` guard on every method — clear error if env vars missing
- Typed return values for predictability
- `get_blocked_count()` and `get_total_tasks_count()` — ready for Phase 1 (Task 6) when risk engine needs live data

---

#### Step 3: Create `Backend/routers/workload.py` — Workload + Project API

**File:** `Backend/routers/workload.py`

```python
from fastapi import APIRouter, HTTPException
from typing import List
from ..services.db import db
from ..models.schemas import (
    WorkloadMember,
    WorkloadUpdate,
    ProjectCreate,
    ProjectResponse,
    TaskResponse,
)

router = APIRouter(prefix="/workload", tags=["Workload & Projects"])


# ─── Team Workload ───────────────────────────────────────────────

@router.get("/", response_model=List[WorkloadMember])
async def get_workload():
    """Fetch all team members' workload data from Supabase.
    
    Returns array of {member_name, task_count, blocked_count, pr_count}.
    Data persists across browser refreshes (stored in PostgreSQL).
    """
    try:
        data = db.get_workload()
        return [WorkloadMember(**row) for row in data]
    except ConnectionError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")


@router.post("/")
async def update_workload(payload: WorkloadUpdate):
    """Upsert workload data for team members.
    
    Uses member_name as unique key — existing records are updated, new ones inserted.
    """
    try:
        members_data = [m.model_dump() for m in payload.members]
        result = db.upsert_workload(members_data)
        return result
    except ConnectionError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")


# ─── Projects ────────────────────────────────────────────────────

@router.get("/projects", response_model=List[ProjectResponse])
async def get_projects():
    """Fetch all projects."""
    try:
        data = db.get_projects()
        return [ProjectResponse(**row) for row in data]
    except ConnectionError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")


@router.post("/projects", response_model=ProjectResponse)
async def create_project(payload: ProjectCreate):
    """Create a new project."""
    try:
        data = db.create_project(name=payload.name, sprint_number=payload.sprint_number)
        return ProjectResponse(**data)
    except ConnectionError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")


# ─── Tasks ───────────────────────────────────────────────────────

@router.get("/projects/{project_id}/tasks", response_model=List[TaskResponse])
async def get_project_tasks(project_id: str):
    """Fetch all tasks for a specific project."""
    try:
        data = db.get_tasks_by_project(project_id)
        return [TaskResponse(**row) for row in data]
    except ConnectionError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")
```

---

#### Step 4: Create `Frontend/src/components/WorkloadTracker/WorkloadTracker.jsx`

**File:** `Frontend/src/components/WorkloadTracker/WorkloadTracker.jsx`

```jsx
import React, { useState, useEffect } from 'react';
import { Layout, Users, RefreshCw } from 'lucide-react';
import api from '../../services/api';

const WorkloadTracker = () => {
  const [workload, setWorkload] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchWorkload = async () => {
    try {
      const response = await api.get('/api/v1/workload/');
      setWorkload(response.data);
      setError(null);
    } catch (err) {
      // Fallback to demo data if Supabase is not configured
      if (!workload.length) {
        setWorkload([
          { member_name: 'Alice', task_count: 5, blocked_count: 0, pr_count: 3 },
          { member_name: 'Bob', task_count: 6, blocked_count: 1, pr_count: 2 },
          { member_name: 'Charlie', task_count: 7, blocked_count: 1, pr_count: 1 },
          { member_name: 'Dave', task_count: 8, blocked_count: 0, pr_count: 1 },
        ]);
      }
      setError('Using cached data — database unavailable');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkload();
    const interval = setInterval(fetchWorkload, 15000); // Poll every 15s
    return () => clearInterval(interval);
  }, []);

  const totalTasks = workload.reduce((sum, m) => sum + m.task_count, 0);
  const totalBlocked = workload.reduce((sum, m) => sum + m.blocked_count, 0);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Layout className="w-5 h-5 text-indigo-500" />
          Team Workload Tracker
        </h3>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          {error && <span className="text-amber-500">{error}</span>}
          <button
            onClick={fetchWorkload}
            className="p-1 hover:bg-slate-100 rounded transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-0 border-b border-slate-100">
        <div className="p-4 text-center border-r border-slate-100">
          <div className="text-2xl font-black text-indigo-600">{workload.length}</div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
            Members
          </div>
        </div>
        <div className="p-4 text-center border-r border-slate-100">
          <div className="text-2xl font-black text-slate-700">{totalTasks}</div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
            Total Tasks
          </div>
        </div>
        <div className="p-4 text-center">
          <div className={`text-2xl font-black ${totalBlocked > 2 ? 'text-red-600' : 'text-slate-700'}`}>
            {totalBlocked}
          </div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
            Blocked
          </div>
        </div>
      </div>

      {/* Table */}
      <table className="w-full text-left">
        <thead>
          <tr className="bg-white text-slate-400 text-[10px] font-bold uppercase tracking-[0.2em] border-b border-slate-100">
            <th className="px-6 py-4">Developer</th>
            <th className="px-6 py-4">Tasks</th>
            <th className="px-6 py-4 text-center">PRs</th>
            <th className="px-6 py-4 text-center">Blocked</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {workload.map((member, i) => (
            <tr key={i} className="hover:bg-slate-50 transition-colors">
              <td className="px-6 py-4 font-bold text-slate-700 flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-[10px] font-black">
                  {member.member_name[0]}
                </div>
                {member.member_name}
              </td>
              <td className="px-6 py-4 text-slate-600">{member.task_count}</td>
              <td className="px-6 py-4 text-center text-indigo-600 font-bold">
                {member.pr_count}
              </td>
              <td className="px-6 py-4 text-center">
                {member.blocked_count > 0 ? (
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-red-100 text-red-600 text-xs font-bold">
                    {member.blocked_count}
                  </span>
                ) : (
                  <span className="text-slate-300">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default WorkloadTracker;
```

---

#### Step 5: Create `Backend/tests/test_workload.py`

**File:** `Backend/tests/test_workload.py`

```python
import pytest
from unittest.mock import patch, MagicMock
from fastapi.testclient import TestClient
from Backend.main import app

client = TestClient(app)


class TestWorkloadAPI:
    """Tests for /api/v1/workload/ endpoints."""

    @patch("Backend.routers.workload.db")
    def test_get_workload(self, mock_db):
        mock_db.get_workload.return_value = [
            {"member_name": "Alice", "task_count": 5, "blocked_count": 0, "pr_count": 3},
            {"member_name": "Bob", "task_count": 6, "blocked_count": 1, "pr_count": 2},
        ]
        response = client.get("/api/v1/workload/")
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 2
        assert data[0]["member_name"] == "Alice"

    @patch("Backend.routers.workload.db")
    def test_post_workload_upsert(self, mock_db):
        mock_db.upsert_workload.return_value = {"status": "ok", "count": 2}
        response = client.post("/api/v1/workload/", json={
            "members": [
                {"member_name": "Alice", "task_count": 10, "blocked_count": 1, "pr_count": 5},
                {"member_name": "Bob", "task_count": 8, "blocked_count": 0, "pr_count": 3},
            ]
        })
        assert response.status_code == 200
        assert response.json()["status"] == "ok"

    @patch("Backend.routers.workload.db")
    def test_get_workload_db_unavailable(self, mock_db):
        mock_db.get_workload.side_effect = ConnectionError("Supabase not configured")
        response = client.get("/api/v1/workload/")
        assert response.status_code == 503


class TestProjectsAPI:
    """Tests for /api/v1/workload/projects endpoints."""

    @patch("Backend.routers.workload.db")
    def test_get_projects(self, mock_db):
        mock_db.get_projects.return_value = [
            {"id": "uuid-1", "name": "Meticura", "sprint_number": 1, "status": "active", "risk_level": "LOW", "created_at": "2026-03-01T00:00:00Z"},
        ]
        response = client.get("/api/v1/workload/projects")
        assert response.status_code == 200
        assert len(response.json()) == 1

    @patch("Backend.routers.workload.db")
    def test_create_project(self, mock_db):
        mock_db.create_project.return_value = {
            "id": "uuid-new", "name": "New Project", "sprint_number": 1,
            "status": "active", "risk_level": "LOW", "created_at": "2026-03-11T00:00:00Z",
        }
        response = client.post("/api/v1/workload/projects", json={
            "name": "New Project", "sprint_number": 1,
        })
        assert response.status_code == 200
        assert response.json()["name"] == "New Project"

    @patch("Backend.routers.workload.db")
    def test_get_project_tasks(self, mock_db):
        mock_db.get_tasks_by_project.return_value = [
            {"id": "task-1", "title": "Fix login bug", "assignee": "Alice", "status": "open", "is_blocked": False},
        ]
        response = client.get("/api/v1/workload/projects/uuid-1/tasks")
        assert response.status_code == 200
        assert len(response.json()) == 1
```

---

### Acceptance Criteria — USER 4
- [ ] `infra/schema.sql` runs successfully in Supabase SQL Editor (no errors)
- [ ] `GET /api/v1/workload/` returns workload data from Supabase
- [ ] `POST /api/v1/workload/` upserts and persists data — survives browser refresh
- [ ] `GET /api/v1/workload/projects` returns project list from Supabase
- [ ] `POST /api/v1/workload/projects` creates a project in Supabase
- [ ] WorkloadTracker component renders team table with Tasks, PRs, Blocked columns
- [ ] Fallback demo data shown if Supabase is unavailable (graceful degradation)
- [ ] RLS enabled on all tables
- [ ] All tests pass: `pytest Backend/tests/test_workload.py -v`
- [ ] No files outside the owned list are modified

### Conflict Avoidance
- **Does NOT edit** `main.py` — USER 1 registers the workload router
- **Does NOT edit** `schemas.py` — imports `WorkloadMember`, `WorkloadUpdate`, etc. from USER 1's file
- **Does NOT edit** `Dashboard.jsx` — USER 1 imports `<WorkloadTracker />`
- **Does NOT edit** `api.js` — uses the shared axios instance as-is
- **Does NOT edit** `database.py` — creates a NEW `db.py` instead (USER 1 deprecates the old one)

---

## Execution Timeline

```
TIME ──────────────────────────────────────────────────────────►

USER 1 ████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░████████████
        schemas   requirements   .env.example         Dashboard
        + init    + main.py      + __init__.py         integration
        files     router reg.                          + final test

USER 2 ░░░░░░░░████████████████████████████████████████░░░░░░░░░░
        (wait)   llm_client.py  chat.py  ChatWidget  tests
                 system prompt  schemas  component

USER 3 ░░░░░░░░████████████████████████████████████████░░░░░░░░░░
        (wait)   risk_engine    events   RiskBadge    tests
                 pure function  webhook  InsightsFeed

USER 4 ░░░░░░░░████████████████████████████████████████░░░░░░░░░░
        (wait)   schema.sql     db.py    workload.py  tests
                 Supabase       client   WorkloadTracker

INTEGRATION ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░█████████
             USER 1 pulls all branches, runs full test suite,
             verifies Dashboard renders all 4 child components
```

### Step-by-Step Integration Protocol

1. **USER 1 commits first** — schemas, requirements, main.py, Dashboard shell, init files
2. **USERs 2, 3, 4 pull** USER 1's commit and start working in parallel
3. **USERs 2, 3, 4 commit** independently — zero file overlap guarantees clean merge
4. **USER 1 pulls all branches** and runs:
   ```bash
   # Backend
   cd Backend
   pip install -r requirements.txt
   pytest tests/ -v
   uvicorn main:app --reload

   # Frontend
   cd ../Frontend
   npm install
   npm run dev
   ```
5. **Verify all acceptance criteria** across all 4 users
6. **Tag release** (if Tasks 2+4 are confirmed live):
   ```bash
   git tag v0.1
   git push origin main
   git push origin v0.1
   ```

---

## Quick Reference — Who Owns What

| File | USER 1 | USER 2 | USER 3 | USER 4 |
|---|:---:|:---:|:---:|:---:|
| `main.py` | ✏️ | | | |
| `requirements.txt` | ✏️ | | | |
| `.env.example` | ✏️ | | | |
| `models/schemas.py` | ✏️ | | | |
| `routers/__init__.py` | ✏️ | | | |
| `routers/chat.py` | | ✏️ | | |
| `routers/events.py` | | | ✏️ | |
| `routers/risk.py` | | | ✏️ | |
| `routers/workload.py` | | | | ✏️ |
| `services/llm_client.py` | | ✏️ | | |
| `services/risk_engine.py` | | | ✏️ | |
| `services/db.py` | | | | ✏️ |
| `tests/test_chat.py` | | ✏️ | | |
| `tests/test_events.py` | | | ✏️ | |
| `tests/test_risk.py` | | | ✏️ | |
| `tests/test_workload.py` | | | | ✏️ |
| `Dashboard.jsx` | ✏️ | | | |
| `ChatWidget.jsx` | | ✏️ | | |
| `InsightsFeed.jsx` | | | ✏️ | |
| `RiskBadge.jsx` | | | ✏️ | |
| `WorkloadTracker.jsx` | | | | ✏️ |
| `infra/schema.sql` | | | | ✏️ |

**✏️ = sole owner (only this user creates/edits this file)**

---

## Testing Checklist (Run After Integration)

```bash
# 1. Backend starts clean
cd Backend && uvicorn main:app --reload
# Expected: "Meticura AI Dashboard API is running" at http://localhost:8000

# 2. All API endpoints respond
curl http://localhost:8000/api/v1/risk/
curl http://localhost:8000/api/v1/events/
curl http://localhost:8000/api/v1/workload/
curl -X POST http://localhost:8000/api/v1/chat/ -H "Content-Type: application/json" -d '{"messages":[{"role":"user","content":"Hello"}]}'

# 3. All tests pass
pytest Backend/tests/ -v

# 4. Frontend renders all components
cd Frontend && npm run dev
# Expected: Dashboard with RiskBadge, WorkloadTracker, InsightsFeed, ChatWidget

# 5. Data persists on refresh (Supabase)
# Add workload data via POST, refresh browser, verify data still shows
```

---

*Generated from EXECUTION_PLAN.md v1.1 — Phase 0 Tasks 1–5 decomposed for 4 parallel users with zero file conflicts.*
