# USER 1 — Authentication, Infrastructure & App Shell

> **Role:** Foundation Layer — Database schema, JWT authentication, WebSocket manager, routing, app shell  
> **Branch:** `feat/user1-auth-infra`  
> **Merge Order:** FIRST (all other users depend on this)  
> **Priority:** P0 — Must complete before others can integrate

---

## File Ownership Map (EXCLUSIVE — no other user touches these)

### Backend Files

| File | Action | Description |
|------|--------|-------------|
| `Backend/core/__init__.py` | CREATE | Package marker |
| `Backend/core/config.py` | CREATE | Centralized settings (Pydantic BaseSettings) |
| `Backend/core/websocket_manager.py` | CREATE | WebSocket connection broadcast manager |
| `Backend/routers/auth.py` | REWRITE | Full JWT auth with DB persistence |
| `Backend/models/auth_schemas.py` | CREATE | Auth-specific Pydantic models |
| `Backend/services/db_manager.py` | CREATE | Centralized Supabase DB wrapper (all users import this) |
| `Backend/main.py` | REWRITE | All routers, middleware, startup events, WebSocket |
| `Backend/requirements.txt` | MODIFY | Add passlib[bcrypt], python-jose[cryptography], websockets |
| `Backend/.env.example` | MODIFY | Add JWT_SECRET, JWT_ALGORITHM, JWT_EXPIRE_MINUTES |
| `infra/schema.sql` | CREATE | ALL database tables (every user's tables) |
| `infra/seed_data.py` | CREATE | Demo data seeder script |

### Frontend Files

| File | Action | Description |
|------|--------|-------------|
| `Frontend/src/App.jsx` | REWRITE | React Router, auth guards, lazy routes |
| `Frontend/src/components/Auth/LoginPage.jsx` | CREATE | Login form with JWT flow |
| `Frontend/src/components/Auth/RegisterPage.jsx` | CREATE | Registration form |
| `Frontend/src/components/Auth/AuthProvider.jsx` | CREATE | React Context for auth state |
| `Frontend/src/components/Layout/AppLayout.jsx` | CREATE | Main layout shell (sidebar + content) |
| `Frontend/src/components/Layout/Navbar.jsx` | CREATE | Top navbar extracted from Dashboard |
| `Frontend/src/components/Layout/ProtectedRoute.jsx` | CREATE | Auth guard wrapper |
| `Frontend/src/components/Dashboard/Dashboard.jsx` | MODIFY | Simplify to layout-only (remove auth logic, move to AuthProvider) |
| `Frontend/src/services/api.js` | MODIFY | Add 401 interceptor, token refresh, logout redirect |
| `Frontend/src/services/websocket.js` | CREATE | WebSocket client with auto-reconnect |

### NPM Dependencies to Add

```bash
npm install react-router-dom@6
```

---

## TASK 1: Database Schema & Seed Data

### Backend Subtask

**File:** `infra/schema.sql`

Create ALL tables for the entire project. This is the single source of truth for database structure. All users depend on these tables existing.

```sql
-- ============================================================
-- METICURA DATABASE SCHEMA
-- Run once in Supabase SQL Editor
-- ============================================================

-- ─── Users (USER 1) ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT,
    hashed_password TEXT NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Chat History (USER 2) ─────────────────────────────────
CREATE TABLE IF NOT EXISTS chat_history (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    session_id TEXT NOT NULL,
    user_email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chat_session ON chat_history(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_user ON chat_history(user_email);

-- ─── AI Suggestions (USER 2) ───────────────────────────────
CREATE TABLE IF NOT EXISTS ai_suggestions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    suggestion_type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    severity TEXT DEFAULT 'info',
    is_dismissed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── GitHub Events (USER 3) ────────────────────────────────
CREATE TABLE IF NOT EXISTS github_events (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    event_type TEXT NOT NULL,
    action TEXT,
    repository TEXT,
    author TEXT,
    branch TEXT,
    files_changed JSONB DEFAULT '[]',
    lines_added INT DEFAULT 0,
    lines_deleted INT DEFAULT 0,
    dependencies_changed BOOLEAN DEFAULT FALSE,
    message TEXT,
    raw_payload JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_events_type ON github_events(event_type);
CREATE INDEX IF NOT EXISTS idx_events_repo ON github_events(repository);

-- ─── Risk Log (USER 3) ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS risk_log (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pr_count INT DEFAULT 0,
    blocked_count INT DEFAULT 0,
    risk_level TEXT NOT NULL,
    risk_score INT DEFAULT 0,
    ml_score FLOAT,
    reasons JSONB DEFAULT '[]',
    triggered_by TEXT DEFAULT 'manual',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── PR Risk Scores (USER 3) ───────────────────────────────
CREATE TABLE IF NOT EXISTS pr_risk_scores (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pr_number INT NOT NULL,
    repository TEXT NOT NULL,
    risk_level TEXT NOT NULL,
    risk_score INT DEFAULT 0,
    priority_score FLOAT DEFAULT 0.0,
    reasons JSONB DEFAULT '[]',
    files_changed JSONB DEFAULT '[]',
    author TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pr_risk ON pr_risk_scores(pr_number, repository);

-- ─── Team Workload (USER 4) ────────────────────────────────
CREATE TABLE IF NOT EXISTS team_workload (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    member_name TEXT UNIQUE NOT NULL,
    task_count INT DEFAULT 0,
    blocked_count INT DEFAULT 0,
    pr_count INT DEFAULT 0,
    expertise_score FLOAT DEFAULT 0.0,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Projects (USER 4) ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS projects (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    repository_url TEXT,
    sprint_number INT DEFAULT 1,
    status TEXT DEFAULT 'active',
    risk_level TEXT DEFAULT 'LOW',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Tasks (USER 4) ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tasks (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    assignee TEXT,
    status TEXT DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'review', 'done', 'blocked')),
    is_blocked BOOLEAN DEFAULT FALSE,
    priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee);

-- ─── Knowledge Map (USER 4) ────────────────────────────────
CREATE TABLE IF NOT EXISTS knowledge_map (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    developer TEXT NOT NULL,
    file_path TEXT NOT NULL,
    commit_count INT DEFAULT 0,
    lines_owned INT DEFAULT 0,
    tech_stack TEXT[] DEFAULT '{}',
    expertise_score FLOAT DEFAULT 0.0,
    last_commit_at TIMESTAMPTZ,
    UNIQUE(developer, file_path)
);
CREATE INDEX IF NOT EXISTS idx_knowledge_dev ON knowledge_map(developer);

-- ─── Sprint Insights (shared) ──────────────────────────────
CREATE TABLE IF NOT EXISTS sprint_insights (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    project_id UUID REFERENCES projects(id),
    sprint_id TEXT,
    risk_assessment TEXT,
    bottlenecks JSONB DEFAULT '[]',
    developer_health JSONB DEFAULT '{}',
    prediction_meta JSONB DEFAULT '{}',
    generated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Enable Row Level Security (optional, for production) ──
-- ALTER TABLE users ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE chat_history ENABLE ROW LEVEL SECURITY;
```

**File:** `infra/seed_data.py`

```python
"""
Seed script — run with: python -m infra.seed_data
Populates demo data for hackathon presentation.
"""
import os
import sys
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), '..', 'Backend', '.env'))

from supabase import create_client

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

def seed():
    if not SUPABASE_URL or not SUPABASE_KEY or not SUPABASE_URL.startswith("http"):
        print("ERROR: Set SUPABASE_URL and SUPABASE_KEY in Backend/.env")
        sys.exit(1)

    db = create_client(SUPABASE_URL, SUPABASE_KEY)

    # Seed team_workload
    workload_data = [
        {"member_name": "Alice", "task_count": 5, "blocked_count": 0, "pr_count": 3, "expertise_score": 0.85},
        {"member_name": "Bob", "task_count": 6, "blocked_count": 1, "pr_count": 2, "expertise_score": 0.72},
        {"member_name": "Charlie", "task_count": 7, "blocked_count": 1, "pr_count": 1, "expertise_score": 0.65},
        {"member_name": "Dave", "task_count": 8, "blocked_count": 0, "pr_count": 1, "expertise_score": 0.58},
    ]
    for w in workload_data:
        db.table("team_workload").upsert(w, on_conflict="member_name").execute()

    # Seed projects
    project = {
        "name": "Meticura Platform",
        "description": "AI-Driven Project Intelligence Platform",
        "repository_url": "https://github.com/meticura/platform",
        "sprint_number": 1,
        "status": "active",
        "risk_level": "LOW"
    }
    result = db.table("projects").upsert(project, on_conflict="name").execute()

    print("Seed data inserted successfully!")

if __name__ == "__main__":
    seed()
```

**File:** `Backend/services/db_manager.py`

This is the **centralized database service** that ALL users import. It wraps Supabase and provides typed helper methods.

```python
"""
Centralized Database Manager — single Supabase client for the entire app.
All users import: from Backend.services.db_manager import get_db
"""
import os
from typing import Optional
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()

_supabase_client: Optional[Client] = None

def get_db() -> Optional[Client]:
    """Get the shared Supabase client. Returns None if not configured."""
    global _supabase_client
    if _supabase_client is not None:
        return _supabase_client

    url = os.getenv("SUPABASE_URL", "")
    key = os.getenv("SUPABASE_KEY", "")

    if not url or not key or not url.startswith("http"):
        print("Warning: Supabase not configured. DB features disabled.")
        return None

    try:
        _supabase_client = create_client(url, key)
        return _supabase_client
    except Exception as e:
        print(f"Supabase init error: {e}")
        return None
```

**File:** `Backend/core/__init__.py`
```python
# Core package
```

**File:** `Backend/core/config.py`
```python
"""Centralized application settings."""
import os
from dotenv import load_dotenv

load_dotenv()

class Settings:
    PROJECT_NAME: str = "Meticura AI Dashboard API"
    API_V1_PREFIX: str = "/api/v1"

    # JWT
    JWT_SECRET: str = os.getenv("JWT_SECRET", "meticura-secret-change-in-production")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "10080"))  # 7 days

    # Supabase
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
    SUPABASE_KEY: str = os.getenv("SUPABASE_KEY", "")

    # LLM
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    LLM_MODEL: str = os.getenv("LLM_MODEL", "gemini-1.5-flash")

    # GitHub
    GITHUB_WEBHOOK_SECRET: str = os.getenv("GITHUB_WEBHOOK_SECRET", "")

settings = Settings()
```

### Frontend Subtask

No frontend work for Task 1 — this is pure infrastructure. The schema and seed data enable all downstream features.

**Acceptance Criteria:**
- [ ] `infra/schema.sql` runs without errors in Supabase SQL Editor
- [ ] `infra/seed_data.py` populates demo data
- [ ] `Backend/services/db_manager.py` returns working Supabase client
- [ ] `Backend/core/config.py` loads all env vars correctly

---

## TASK 2: Authentication System (JWT + Database)

### Backend Subtask

**File:** `Backend/models/auth_schemas.py`

```python
from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime

class UserRegister(BaseModel):
    email: EmailStr
    password: str
    full_name: Optional[str] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_email: str

class TokenPayload(BaseModel):
    sub: str
    exp: int

class UserResponse(BaseModel):
    id: str
    email: str
    full_name: Optional[str] = None
    is_active: bool = True
    created_at: Optional[datetime] = None
```

**File:** `Backend/routers/auth.py` (REWRITE — full implementation with DB persistence)

```python
from fastapi import APIRouter, HTTPException, Depends, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from datetime import datetime, timedelta, timezone
from typing import Optional
from jose import jwt, JWTError
from passlib.context import CryptContext

from ..core.config import settings
from ..models.auth_schemas import UserRegister, Token, UserResponse
from ..services.db_manager import get_db

router = APIRouter(prefix="/auth", tags=["Authentication"])

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=settings.JWT_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


async def get_current_user(token: str = Depends(oauth2_scheme)) -> dict:
    """JWT token validation dependency. Returns user dict or raises 401."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
        return {"email": email}
    except JWTError:
        raise credentials_exception


@router.post("/register", response_model=dict)
async def register(user: UserRegister):
    """Register a new user. Persists to Supabase users table."""
    db = get_db()
    if not db:
        # Fallback: demo mode without DB
        return {"message": "User registered (demo mode)", "email": user.email}

    # Check if user exists
    existing = db.table("users").select("id").eq("email", user.email).execute()
    if existing.data:
        raise HTTPException(status_code=400, detail="Email already registered")

    hashed_password = pwd_context.hash(user.password)
    db.table("users").insert({
        "email": user.email,
        "full_name": user.full_name,
        "hashed_password": hashed_password,
    }).execute()

    return {"message": "User registered successfully", "email": user.email}


@router.post("/login", response_model=Token)
async def login(form_data: OAuth2PasswordRequestForm = Depends()):
    """Authenticate user and return JWT token."""
    db = get_db()

    if db:
        result = db.table("users").select("*").eq("email", form_data.username).execute()
        if result.data:
            user = result.data[0]
            if not pwd_context.verify(form_data.password, user["hashed_password"]):
                raise HTTPException(status_code=401, detail="Invalid credentials")
            access_token = create_access_token(data={"sub": user["email"]})
            return Token(access_token=access_token, user_email=user["email"])

    # Demo fallback: accept any credentials
    access_token = create_access_token(data={"sub": form_data.username})
    return Token(access_token=access_token, user_email=form_data.username)


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    """Get current authenticated user profile."""
    db = get_db()
    if db:
        result = db.table("users").select("id, email, full_name, is_active, created_at")\
            .eq("email", current_user["email"]).execute()
        if result.data:
            return result.data[0]

    return UserResponse(
        id="demo", email=current_user["email"],
        full_name="Demo User", is_active=True
    )
```

### Frontend Subtask

**File:** `Frontend/src/components/Auth/AuthProvider.jsx`

```jsx
import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../../services/api';

const AuthContext = createContext(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const email = localStorage.getItem('user_email');
    if (token && email) {
      setUser({ email, token });
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    const formData = new FormData();
    formData.append('username', email);
    formData.append('password', password);
    const res = await api.post('/api/v1/auth/login', formData);
    localStorage.setItem('token', res.data.access_token);
    localStorage.setItem('user_email', res.data.user_email);
    setUser({ email: res.data.user_email, token: res.data.access_token });
    return res.data;
  };

  const register = async (email, password, fullName) => {
    await api.post('/api/v1/auth/register', {
      email, password, full_name: fullName,
    });
    return login(email, password);
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user_email');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
```

**File:** `Frontend/src/components/Auth/LoginPage.jsx`

```jsx
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { TrendingUp, Loader2 } from 'lucide-react';

const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.detail || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-lg border border-slate-200 w-full max-w-md p-8">
        <div className="flex items-center gap-2 mb-8 justify-center">
          <div className="bg-indigo-600 p-2 rounded-lg">
            <TrendingUp className="text-white w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">Meticura</h1>
        </div>

        <h2 className="text-xl font-bold text-slate-800 mb-6 text-center">Sign In</h2>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email" placeholder="Email" required value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-3 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <input
            type="password" placeholder="Password" required value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-3 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button type="submit" disabled={loading}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-colors disabled:opacity-50">
            {loading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : 'Sign In'}
          </button>
        </form>

        <p className="text-center text-sm text-slate-500 mt-6">
          Don't have an account?{' '}
          <Link to="/register" className="text-indigo-600 font-medium hover:underline">Sign Up</Link>
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
```

**File:** `Frontend/src/components/Auth/RegisterPage.jsx`

```jsx
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { TrendingUp, Loader2 } from 'lucide-react';

const RegisterPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register(email, password, fullName);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.detail || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-lg border border-slate-200 w-full max-w-md p-8">
        <div className="flex items-center gap-2 mb-8 justify-center">
          <div className="bg-indigo-600 p-2 rounded-lg">
            <TrendingUp className="text-white w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">Meticura</h1>
        </div>

        <h2 className="text-xl font-bold text-slate-800 mb-6 text-center">Create Account</h2>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <input type="text" placeholder="Full Name" value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-4 py-3 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          <input type="email" placeholder="Email" required value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-3 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          <input type="password" placeholder="Password (min 6 chars)" required minLength={6}
            value={password} onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-3 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          <button type="submit" disabled={loading}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-colors disabled:opacity-50">
            {loading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : 'Create Account'}
          </button>
        </form>

        <p className="text-center text-sm text-slate-500 mt-6">
          Already have an account?{' '}
          <Link to="/login" className="text-indigo-600 font-medium hover:underline">Sign In</Link>
        </p>
      </div>
    </div>
  );
};

export default RegisterPage;
```

**Acceptance Criteria:**
- [ ] POST `/api/v1/auth/register` creates user in Supabase `users` table
- [ ] POST `/api/v1/auth/login` returns valid JWT token
- [ ] GET `/api/v1/auth/me` returns user profile (requires token)
- [ ] Frontend LoginPage submits form and stores token in localStorage
- [ ] Frontend RegisterPage creates user and auto-logs in
- [ ] AuthProvider exposes `user`, `login`, `register`, `logout` via React Context

---

## TASK 3: WebSocket Manager & Real-Time Updates

### Backend Subtask

**File:** `Backend/core/websocket_manager.py`

```python
"""
WebSocket connection manager for real-time broadcasts.
Supports: risk_update, workload_update, event, suggestion events.

Usage in any router:
    from ..core.websocket_manager import manager
    await manager.broadcast({"type": "risk_update", "data": {...}})
"""
from typing import List
from fastapi import WebSocket
import json


class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: dict):
        """Broadcast a JSON message to all connected WebSocket clients."""
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception:
                disconnected.append(connection)
        for conn in disconnected:
            self.disconnect(conn)


manager = ConnectionManager()
```

Add WebSocket endpoint to `Backend/main.py` (see Task 5 for full main.py).

### Frontend Subtask

**File:** `Frontend/src/services/websocket.js`

```javascript
/**
 * WebSocket client with auto-reconnect.
 * Usage:
 *   import { connectWebSocket, onMessage } from '../services/websocket';
 *   connectWebSocket();
 *   onMessage('risk_update', (data) => { ... });
 */

const WS_URL = `ws://${window.location.hostname}:8000/ws`;
let ws = null;
let reconnectTimer = null;
const listeners = {};

export function connectWebSocket() {
  if (ws && ws.readyState === WebSocket.OPEN) return;

  ws = new WebSocket(WS_URL);

  ws.onopen = () => {
    console.log('[WS] Connected');
    if (reconnectTimer) clearTimeout(reconnectTimer);
  };

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      const handlers = listeners[msg.type] || [];
      handlers.forEach((fn) => fn(msg.data));
    } catch (e) {
      console.error('[WS] Parse error:', e);
    }
  };

  ws.onclose = () => {
    console.log('[WS] Disconnected — reconnecting in 3s...');
    reconnectTimer = setTimeout(connectWebSocket, 3000);
  };

  ws.onerror = () => {
    ws.close();
  };
}

export function onMessage(type, callback) {
  if (!listeners[type]) listeners[type] = [];
  listeners[type].push(callback);
  return () => {
    listeners[type] = listeners[type].filter((fn) => fn !== callback);
  };
}

export function disconnectWebSocket() {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  if (ws) ws.close();
}
```

**Acceptance Criteria:**
- [ ] WebSocket endpoint at `/ws` accepts connections
- [ ] `manager.broadcast()` sends JSON to all connected clients
- [ ] Frontend auto-reconnects on disconnect
- [ ] `onMessage('risk_update', cb)` fires callback when risk event received

---

## TASK 4: App Shell, Routing & Navigation

### Backend Subtask

**File:** `Backend/main.py` (FULL REWRITE — final version with all routers pre-registered)

```python
"""
Meticura API — Main application entry point.
All routers are pre-registered. Other users create their router files.
"""
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
from dotenv import load_dotenv

load_dotenv()

from .core.config import settings
from .core.websocket_manager import manager

app = FastAPI(title=settings.PROJECT_NAME)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Router Registration ────────────────────────────────────
# All routers are imported here. Stub files exist so imports never fail.
from .routers import auth, chat, events, risk, workload, webhooks

app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(chat.router, prefix=settings.API_V1_PREFIX)
app.include_router(events.router, prefix=settings.API_V1_PREFIX)
app.include_router(risk.router, prefix=settings.API_V1_PREFIX)
app.include_router(workload.router, prefix=settings.API_V1_PREFIX)
app.include_router(webhooks.router, prefix=settings.API_V1_PREFIX)

# Legacy compat routes (some frontend code uses root prefix)
app.include_router(auth.router)
app.include_router(chat.router)
app.include_router(webhooks.router)

# ─── Try optional routers (USER 4 creates these) ────────────
try:
    from .routers import projects
    app.include_router(projects.router, prefix=settings.API_V1_PREFIX)
except ImportError:
    pass

try:
    from .routers import knowledge
    app.include_router(knowledge.router, prefix=settings.API_V1_PREFIX)
except ImportError:
    pass


# ─── WebSocket ───────────────────────────────────────────────
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)


# ─── Health ──────────────────────────────────────────────────
@app.get("/")
async def root():
    return {"message": "Meticura AI Dashboard API is running"}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}


if __name__ == "__main__":
    uvicorn.run("Backend.main:app", host="0.0.0.0", port=8000, reload=True)
```

**File:** `Backend/requirements.txt` (MODIFY — add new dependencies)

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
passlib[bcrypt]
python-jose[cryptography]
websockets
pytest
pytest-asyncio
```

### Frontend Subtask

**File:** `Frontend/src/services/api.js` (MODIFY — add 401 interceptor)

```javascript
import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000',
});

// Request interceptor — attach auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — handle 401 (expired/invalid token)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user_email');
      // Redirect to login if not already there
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
```

**File:** `Frontend/src/components/Layout/ProtectedRoute.jsx`

```jsx
import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../Auth/AuthProvider';
import { Loader2 } from 'lucide-react';

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

export default ProtectedRoute;
```

**File:** `Frontend/src/components/Layout/Navbar.jsx`

```jsx
import React from 'react';
import { TrendingUp, Github, LogOut } from 'lucide-react';
import { useAuth } from '../Auth/AuthProvider';
import { useNavigate } from 'react-router-dom';

const Navbar = ({ onConnectGithub }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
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
        <div className="flex items-center gap-4">
          <button onClick={onConnectGithub}
            className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-medium transition-colors">
            <Github className="w-4 h-4" />
            Connect GitHub
          </button>
          {user && (
            <span className="text-sm font-medium text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
              {user.email}
            </span>
          )}
          <button onClick={handleLogout}
            className="p-2 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500 transition-colors"
            title="Logout">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
```

**File:** `Frontend/src/components/Layout/AppLayout.jsx`

```jsx
import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';

const AppLayout = () => {
  const [showWebhookModal, setShowWebhookModal] = useState(false);
  const WEBHOOK_URL = `${window.location.protocol}//${window.location.hostname}:8000/api/v1/webhooks/github`;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <Navbar onConnectGithub={() => setShowWebhookModal(true)} />

      {/* Webhook Modal */}
      {showWebhookModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-xl font-bold text-slate-800">Connect GitHub Webhook</h3>
              <button onClick={() => setShowWebhookModal(false)} className="text-slate-400 hover:text-slate-600 text-2xl">×</button>
            </div>
            <div className="p-8 space-y-6">
              <p className="text-slate-600">Add this Payload URL to your GitHub repo Settings → Webhooks.</p>
              <div className="bg-slate-900 rounded-2xl p-5">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Payload URL</p>
                <code className="text-indigo-400 text-sm break-all font-mono">{WEBHOOK_URL}</code>
              </div>
              <button onClick={() => setShowWebhookModal(false)}
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-lg transition-all">
                Got it!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Page Content — rendered by React Router */}
      <main className="max-w-7xl mx-auto p-6">
        <Outlet />
      </main>
    </div>
  );
};

export default AppLayout;
```

**File:** `Frontend/src/App.jsx` (REWRITE — React Router with auth guards)

```jsx
import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './components/Auth/AuthProvider';
import ProtectedRoute from './components/Layout/ProtectedRoute';
import AppLayout from './components/Layout/AppLayout';
import LoginPage from './components/Auth/LoginPage';
import RegisterPage from './components/Auth/RegisterPage';
import Dashboard from './components/Dashboard/Dashboard';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Protected routes — wrapped in AppLayout */}
          <Route path="/" element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }>
            <Route index element={<Dashboard />} />
            {/* USER 4 adds: <Route path="projects" element={<ProjectView />} /> */}
            {/* USER 4 adds: <Route path="knowledge" element={<KnowledgeMap />} /> */}
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
```

**File:** `Frontend/src/components/Dashboard/Dashboard.jsx` (MODIFY — simplify, remove auth logic)

The Dashboard should be simplified to ONLY be the dashboard content. Auth + navbar are handled by AppLayout and AuthProvider.

```jsx
import React from 'react';
import { Github, MessageSquare } from 'lucide-react';
import ChatWidget from '../ChatWidget/ChatWidget';
import InsightsFeed from '../InsightsFeed/InsightsFeed';
import RiskBadge from '../RiskBadge/RiskBadge';
import WorkloadTracker from '../WorkloadTracker/WorkloadTracker';

const Dashboard = () => {
  return (
    <div className="space-y-8">
      {/* Header */}
      <header>
        <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">Executive Overview</h2>
        <p className="text-slate-500 mt-1 text-lg">Real-time risk scoring and developer activity insights</p>
      </header>

      {/* Risk Badge */}
      <RiskBadge />

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pb-10">
        {/* Left Column */}
        <div className="lg:col-span-2 space-y-8">
          <WorkloadTracker />
          <InsightsFeed />
        </div>

        {/* Right Column — Chat */}
        <div>
          <ChatWidget />
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
```

**Acceptance Criteria:**
- [ ] `npm run dev` starts with React Router — no blank screen
- [ ] `/login` shows LoginPage, `/register` shows RegisterPage
- [ ] After login, user is redirected to `/` (Dashboard)
- [ ] Unauthenticated users are redirected to `/login`
- [ ] Navbar shows user email and logout button
- [ ] Dashboard renders all 4 child components (ChatWidget, RiskBadge, InsightsFeed, WorkloadTracker)
- [ ] Backend starts cleanly with all routers registered

---

## TASK 5: Verification & Integration Test

### Backend Subtask

Run the following verification:

```bash
cd Backend
pip install -r requirements.txt
cd ..
python -m uvicorn Backend.main:app --host 0.0.0.0 --port 8000
```

Test all endpoints:
```
GET  /                       → {"message": "Meticura AI Dashboard API is running"}
GET  /health                 → {"status": "healthy"}
POST /api/v1/auth/register   → {"message": "User registered successfully"}
POST /api/v1/auth/login      → {"access_token": "...", "token_type": "bearer"}
GET  /api/v1/auth/me         → {"id": "...", "email": "..."}
GET  /api/v1/risk/           → {"level": "LOW", ...}
GET  /api/v1/events/         → [...]
GET  /api/v1/workload/       → [...]
POST /api/v1/chat/           → {"response": "..."}
WS   /ws                     → WebSocket connects
```

### Frontend Subtask

```bash
cd Frontend
npm install react-router-dom@6
npm run build
npm run dev
```

Verify:
- [ ] Login page loads at `/login`
- [ ] Registration page loads at `/register`  
- [ ] Dashboard loads after auth
- [ ] All components render without console errors
- [ ] Logout redirects to `/login`

---

## Integration Notes for Other Users

### What USER 2 depends on from USER 1:
- `db_manager.get_db()` for chat history persistence
- `auth.get_current_user` for protected chat history endpoint
- `manager.broadcast()` for real-time suggestion notifications

### What USER 3 depends on from USER 1:
- `db_manager.get_db()` for risk log and event persistence
- `manager.broadcast()` for real-time risk update broadcasts
- `github_events` table in Supabase
- `risk_log` and `pr_risk_scores` tables

### What USER 4 depends on from USER 1:
- `db_manager.get_db()` for workload/project/task persistence
- All workload tables (`team_workload`, `projects`, `tasks`, `knowledge_map`)
- React Router structure in `App.jsx` for adding new routes

### DO NOT TOUCH (other users' files):
- `Backend/routers/chat.py` → USER 2
- `Backend/services/llm_client.py` → USER 2
- `Backend/routers/risk.py` → USER 3
- `Backend/routers/events.py` → USER 3
- `Backend/routers/webhooks.py` → USER 3
- `Backend/services/risk_engine.py` → USER 3
- `Backend/routers/workload.py` → USER 4
- `Frontend/src/components/ChatWidget/` → USER 2
- `Frontend/src/components/RiskBadge/` → USER 3
- `Frontend/src/components/InsightsFeed/` → USER 3
- `Frontend/src/components/WorkloadTracker/` → USER 4
