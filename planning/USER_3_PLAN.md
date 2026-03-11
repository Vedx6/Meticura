# USER 3 — Risk Engine & GitHub Events

> **Role:** Risk Intelligence — Risk scoring engine, GitHub event processing, ML model, PR priority scoring  
> **Branch:** `feat/user3-risk-events`  
> **Merge Order:** After USER 1 (depends on `db_manager`, `websocket_manager`, DB tables)  
> **Priority:** P0 — Risk badge is most visible demo feature

---

## File Ownership Map (EXCLUSIVE — no other user touches these)

### Backend Files

| File | Action | Description |
|------|--------|-------------|
| `Backend/routers/risk.py` | REWRITE | Risk scoring endpoints (GET + POST) |
| `Backend/routers/events.py` | REWRITE | GitHub events feed with filtering |
| `Backend/routers/webhooks.py` | REWRITE | Enhanced webhook with event routing + risk trigger |
| `Backend/models/risk_schemas.py` | CREATE | Risk & event-specific Pydantic models |
| `Backend/services/risk_engine.py` | REWRITE | Rule engine + ML scoring |
| `Backend/services/event_service.py` | CREATE | Event parsing and processing pipeline |
| `Backend/services/priority_service.py` | CREATE | PR priority score calculation |
| `Backend/ml/__init__.py` | CREATE | ML package marker |
| `Backend/ml/train.py` | CREATE | ML model training script |
| `Backend/ml/seed_data.py` | CREATE | Synthetic training data generator |
| `Backend/tests/test_risk.py` | CREATE | Risk endpoint tests |
| `Backend/tests/test_events.py` | CREATE | Event endpoint tests |

### Frontend Files

| File | Action | Description |
|------|--------|-------------|
| `Frontend/src/components/RiskBadge/RiskBadge.jsx` | REWRITE | Enhanced with history chart, score breakdown |
| `Frontend/src/components/RiskBadge/RiskHistory.jsx` | CREATE | Risk score timeline chart |
| `Frontend/src/components/InsightsFeed/InsightsFeed.jsx` | REWRITE | Enhanced with filtering, event detail |
| `Frontend/src/components/InsightsFeed/EventDetailModal.jsx` | CREATE | Event detail popup |
| `Frontend/src/components/PRList/PRList.jsx` | CREATE | PR list with priority badges |
| `Frontend/src/components/PRList/PRCard.jsx` | CREATE | Individual PR card with risk info |

### Dependencies from USER 1

| Dependency | Import Path | Purpose |
|------------|-------------|---------|
| `get_db()` | `from ..services.db_manager import get_db` | Persist risk logs and events |
| `manager` | `from ..core.websocket_manager import manager` | Broadcast risk updates to frontend |
| `settings` | `from ..core.config import settings` | GitHub webhook secret |
| `github_events` table | Supabase | Store parsed webhook events |
| `risk_log` table | Supabase | Store risk calculations |
| `pr_risk_scores` table | Supabase | Store per-PR risk scores |

---

## TASK 1: Risk Engine Implementation (Rule Engine + ML)

### Backend Subtask

**File:** `Backend/models/risk_schemas.py`

```python
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class RiskResult(BaseModel):
    level: str  # "HIGH" | "MEDIUM" | "LOW"
    color: str  # "RED" | "YELLOW" | "GREEN"
    score: int  # 0-100
    reasons: List[str] = []


class RiskLogEntry(BaseModel):
    id: Optional[str] = None
    pr_count: int = 0
    blocked_count: int = 0
    risk_level: str = "LOW"
    risk_score: int = 0
    ml_score: Optional[float] = None
    reasons: List[str] = []
    triggered_by: str = "manual"
    created_at: Optional[datetime] = None


class RiskHistoryResponse(BaseModel):
    entries: List[RiskLogEntry]
    current: RiskResult


class PRRiskScore(BaseModel):
    pr_number: int
    repository: str
    risk_level: str
    risk_score: int
    priority_score: float
    reasons: List[str] = []
    files_changed: List[str] = []
    author: Optional[str] = None
    created_at: Optional[datetime] = None


class GitHubEventParsed(BaseModel):
    id: Optional[str] = None
    event_type: str
    action: Optional[str] = None
    repository: Optional[str] = None
    author: Optional[str] = None
    branch: Optional[str] = None
    files_changed: List[str] = []
    lines_added: int = 0
    lines_deleted: int = 0
    dependencies_changed: bool = False
    message: Optional[str] = None
    created_at: Optional[datetime] = None


class EventFilterParams(BaseModel):
    event_type: Optional[str] = None
    repository: Optional[str] = None
    author: Optional[str] = None
    limit: int = 50
```

**File:** `Backend/services/risk_engine.py` (REWRITE — full implementation)

```python
"""
Risk Engine — Two-stage risk scoring system.
Stage 1: Rule engine (deterministic, always active)
Stage 2: ML model (trained on historical + seed data)

Formula from PRD:
  IF open_prs > 2 AND blocked_tasks > 3 → HIGH
  ELIF open_prs > 1 OR blocked_tasks > 1 → MEDIUM
  ELSE → LOW

ML Features: files_changed, lines_added, lines_deleted, add_delete_ratio,
             dependencies_updated, reviewer_count, author_experience_score
"""
import os
import pickle
from typing import Optional
import numpy as np


def compute_risk(open_prs: int = 0, blocked_tasks: int = 0, total_tasks: int = 0,
                 recent_events: list = None) -> dict:
    """
    Compute project-level risk score using rule engine + optional ML model.

    Returns: {"level": str, "color": str, "score": int, "reasons": [str]}
    """
    reasons = []
    score = 0

    # ─── Stage 1: Rule Engine ────────────────────────────────
    if open_prs > 2 and blocked_tasks > 3:
        level = "HIGH"
        score = min(85 + (open_prs * 2) + (blocked_tasks * 3), 100)
        reasons.append(f"{open_prs} open PRs with {blocked_tasks} blocked tasks — critical bottleneck")
    elif open_prs > 1 or blocked_tasks > 1:
        level = "MEDIUM"
        score = 35 + (open_prs * 8) + (blocked_tasks * 10)
        score = min(max(score, 35), 64)
        if open_prs > 1:
            reasons.append(f"{open_prs} open PRs require attention")
        if blocked_tasks > 1:
            reasons.append(f"{blocked_tasks} blocked tasks slowing sprint")
    else:
        level = "LOW"
        score = max(5 + (open_prs * 5) + (blocked_tasks * 5), 0)
        score = min(score, 34)

    # Factor in total tasks ratio
    if total_tasks > 0:
        blocked_ratio = blocked_tasks / total_tasks
        if blocked_ratio > 0.3:
            reasons.append(f"{int(blocked_ratio * 100)}% of tasks are blocked")
            score = min(score + 15, 100)

    # Factor in recent activity (if events provided)
    if recent_events:
        dependency_changes = sum(1 for e in recent_events if e.get("dependencies_changed"))
        if dependency_changes > 0:
            reasons.append(f"{dependency_changes} dependency changes detected")
            score = min(score + dependency_changes * 8, 100)

        large_prs = sum(1 for e in recent_events
                       if e.get("lines_added", 0) + e.get("lines_deleted", 0) > 500)
        if large_prs > 0:
            reasons.append(f"{large_prs} large PR(s) with 500+ line changes")
            score = min(score + large_prs * 5, 100)

    # ─── Stage 2: ML Model (optional) ───────────────────────
    ml_score = _get_ml_prediction(open_prs, blocked_tasks, total_tasks, recent_events)
    if ml_score is not None:
        # Blend: 60% rule engine + 40% ML
        score = int(score * 0.6 + ml_score * 100 * 0.4)
        reasons.append(f"ML model confidence: {ml_score:.2f}")

    # Final classification
    if score >= 65:
        level = "HIGH"
    elif score >= 35:
        level = "MEDIUM"

    color = {"HIGH": "RED", "MEDIUM": "YELLOW", "LOW": "GREEN"}[level]

    return {
        "level": level,
        "color": color,
        "score": score,
        "reasons": reasons,
        "ml_score": ml_score,
    }


def compute_pr_risk(files_changed: int = 0, lines_added: int = 0, lines_deleted: int = 0,
                    dependencies_updated: bool = False, reviewer_count: int = 0,
                    author_experience: float = 0.5) -> dict:
    """
    Compute risk for a single PR.
    Output: risk_score (0-100), risk_level, reasons.
    """
    score = 0
    reasons = []

    # File count factor (25%)
    if files_changed > 20:
        score += 25
        reasons.append(f"{files_changed} files changed — very large PR")
    elif files_changed > 10:
        score += 15
        reasons.append(f"{files_changed} files changed — large PR")
    elif files_changed > 5:
        score += 8

    # Line changes factor (25%)
    total_lines = lines_added + lines_deleted
    if total_lines > 1000:
        score += 25
        reasons.append(f"{total_lines} total line changes")
    elif total_lines > 500:
        score += 15
    elif total_lines > 100:
        score += 8

    # Dependency factor (20%)
    if dependencies_updated:
        score += 20
        reasons.append("Dependency files modified — risk of breaking changes")

    # Reviewer count factor (15%)
    if reviewer_count == 0:
        score += 15
        reasons.append("No reviewers assigned")
    elif reviewer_count < 2:
        score += 5

    # Author experience factor (15%)
    if author_experience < 0.3:
        score += 15
        reasons.append("Author has low experience score")
    elif author_experience < 0.6:
        score += 8

    score = min(score, 100)

    if score >= 65:
        level = "HIGH"
    elif score >= 35:
        level = "MEDIUM"
    else:
        level = "LOW"

    color = {"HIGH": "RED", "MEDIUM": "YELLOW", "LOW": "GREEN"}[level]

    return {"level": level, "color": color, "score": score, "reasons": reasons}


def _get_ml_prediction(open_prs, blocked_tasks, total_tasks, recent_events) -> Optional[float]:
    """Load trained ML model and predict risk score. Returns None if model not available."""
    model_path = os.path.join(os.path.dirname(__file__), '..', 'ml', 'model.pkl')
    if not os.path.exists(model_path):
        return None

    try:
        with open(model_path, 'rb') as f:
            model = pickle.load(f)

        # Build feature vector
        avg_files = 0
        avg_lines_added = 0
        avg_lines_deleted = 0
        dep_changes = 0
        if recent_events:
            avg_files = np.mean([len(e.get("files_changed", [])) for e in recent_events]) if recent_events else 0
            avg_lines_added = np.mean([e.get("lines_added", 0) for e in recent_events]) if recent_events else 0
            avg_lines_deleted = np.mean([e.get("lines_deleted", 0) for e in recent_events]) if recent_events else 0
            dep_changes = sum(1 for e in recent_events if e.get("dependencies_changed"))

        features = np.array([[
            open_prs,
            blocked_tasks,
            total_tasks,
            avg_files,
            avg_lines_added,
            avg_lines_deleted,
            avg_lines_added / max(avg_lines_deleted, 1),  # add/delete ratio
            dep_changes,
        ]])

        prediction = model.predict_proba(features)[0][1]  # probability of HIGH risk
        return float(prediction)
    except Exception as e:
        print(f"ML prediction failed: {e}")
        return None
```

**File:** `Backend/routers/risk.py` (REWRITE — full implementation)

```python
"""
Risk Router — Project risk scoring endpoints.
GET  /risk/         — Get current risk level
GET  /risk/history  — Get risk score timeline
POST /risk/recalc   — Force risk recalculation
GET  /risk/pr/{pr_number} — Get risk for a specific PR
"""
from fastapi import APIRouter
from ..services.risk_engine import compute_risk, compute_pr_risk
from ..services.db_manager import get_db

router = APIRouter(prefix="/risk", tags=["Risk Engine"])


@router.get("/")
async def get_current_risk():
    """Get current project risk level based on workload + events."""
    db = get_db()

    open_prs = 0
    blocked_tasks = 0
    total_tasks = 0
    recent_events = []

    if db:
        try:
            # Get workload stats
            wl_result = db.table("team_workload").select("*").execute()
            if wl_result.data:
                open_prs = sum(w.get("pr_count", 0) for w in wl_result.data)
                blocked_tasks = sum(w.get("blocked_count", 0) for w in wl_result.data)
                total_tasks = sum(w.get("task_count", 0) for w in wl_result.data)
        except Exception as e:
            print(f"Workload fetch error: {e}")

        try:
            # Get recent events for context
            events_result = db.table("github_events").select("*")\
                .order("created_at", desc=True).limit(20).execute()
            recent_events = events_result.data or []
        except Exception as e:
            print(f"Events fetch error: {e}")

    risk = compute_risk(open_prs, blocked_tasks, total_tasks, recent_events)

    # Log risk calculation
    if db:
        try:
            db.table("risk_log").insert({
                "pr_count": open_prs,
                "blocked_count": blocked_tasks,
                "risk_level": risk["level"],
                "risk_score": risk["score"],
                "ml_score": risk.get("ml_score"),
                "reasons": risk["reasons"],
                "triggered_by": "api_poll",
            }).execute()
        except Exception as e:
            print(f"Risk log save error: {e}")

    return {
        "level": risk["level"],
        "color": risk["color"],
        "score": risk["score"],
        "reasons": risk["reasons"],
    }


@router.get("/history")
async def get_risk_history(limit: int = 20):
    """Get risk score timeline for charting."""
    db = get_db()
    if not db:
        return {"entries": []}

    try:
        result = db.table("risk_log").select("*")\
            .order("created_at", desc=True)\
            .limit(limit)\
            .execute()
        return {"entries": result.data or []}
    except Exception:
        return {"entries": []}


@router.post("/recalc")
async def force_recalculation():
    """Force an immediate risk recalculation and broadcast update."""
    risk = await get_current_risk()

    # Broadcast via WebSocket
    try:
        from ..core.websocket_manager import manager
        await manager.broadcast({
            "type": "risk_update",
            "data": risk,
        })
    except Exception:
        pass

    return risk


@router.get("/pr/{pr_number}")
async def get_pr_risk(pr_number: int, repository: str = ""):
    """Get risk assessment for a specific PR."""
    db = get_db()

    # Check if we have a cached score
    if db and repository:
        try:
            result = db.table("pr_risk_scores").select("*")\
                .eq("pr_number", pr_number)\
                .eq("repository", repository)\
                .order("created_at", desc=True)\
                .limit(1)\
                .execute()
            if result.data:
                return result.data[0]
        except Exception:
            pass

    # Calculate fresh risk (with minimal data)
    return compute_pr_risk(files_changed=0, lines_added=0, lines_deleted=0)
```

### Frontend Subtask

**File:** `Frontend/src/components/RiskBadge/RiskBadge.jsx` (REWRITE — enhanced)

```jsx
import React, { useState, useEffect } from 'react';
import { AlertCircle, ShieldCheck, ShieldAlert, TrendingUp } from 'lucide-react';
import api from '../../services/api';
import RiskHistory from './RiskHistory';

const RISK_STYLES = {
  RED: {
    bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700',
    badge: 'bg-red-600', icon: ShieldAlert,
  },
  YELLOW: {
    bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700',
    badge: 'bg-amber-500', icon: AlertCircle,
  },
  GREEN: {
    bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700',
    badge: 'bg-green-600', icon: ShieldCheck,
  },
};

const RiskBadge = () => {
  const [risk, setRisk] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showHistory, setShowHistory] = useState(false);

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
    const interval = setInterval(fetchRisk, 10000);
    return () => clearInterval(interval);
  }, []);

  // WebSocket listener for real-time risk updates
  useEffect(() => {
    try {
      const { onMessage } = require('../../services/websocket');
      const unsub = onMessage('risk_update', (data) => {
        setRisk(data);
      });
      return unsub;
    } catch {
      // WebSocket not available yet
    }
  }, []);

  if (loading) {
    return <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-sm animate-pulse h-28" />;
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
    <div>
      <div className={`p-6 rounded-2xl border ${style.border} ${style.bg} shadow-sm`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${style.badge}`}>
              <Icon className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-sm font-bold uppercase tracking-wider opacity-80">Project Risk</span>
              <div className={`text-2xl font-black ${style.text}`}>{risk.level}</div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className={`text-4xl font-black ${style.text} opacity-30`}>{risk.score}</div>
            <button onClick={() => setShowHistory(!showHistory)}
              className={`p-2 rounded-lg hover:bg-white/50 ${style.text} transition-colors`}
              title="View Risk History">
              <TrendingUp className="w-5 h-5" />
            </button>
          </div>
        </div>

        {risk.reasons.length > 0 && (
          <div className="mt-3 space-y-1">
            {risk.reasons.map((reason, i) => (
              <p key={i} className={`text-xs ${style.text} opacity-80`}>• {reason}</p>
            ))}
          </div>
        )}
      </div>

      {showHistory && <RiskHistory />}
    </div>
  );
};

export default RiskBadge;
```

**File:** `Frontend/src/components/RiskBadge/RiskHistory.jsx`

```jsx
import React, { useState, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import api from '../../services/api';

const RiskHistory = () => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const response = await api.get('/api/v1/risk/history?limit=20');
        const entries = (response.data.entries || [])
          .reverse()
          .map((entry) => ({
            ...entry,
            time: new Date(entry.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          }));
        setHistory(entries);
      } catch {
        // Silently fail
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, []);

  if (loading || history.length === 0) {
    return (
      <div className="mt-4 bg-white rounded-2xl border border-slate-200 p-6">
        <p className="text-sm text-slate-400 text-center">
          {loading ? 'Loading history...' : 'No risk history data yet'}
        </p>
      </div>
    );
  }

  return (
    <div className="mt-4 bg-white rounded-2xl border border-slate-200 p-6">
      <h4 className="text-sm font-bold text-slate-700 mb-4">Risk Score Timeline</h4>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={history}>
          <XAxis dataKey="time" tick={{ fontSize: 10 }} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
          <Tooltip
            content={({ payload }) => {
              if (!payload || !payload[0]) return null;
              const data = payload[0].payload;
              return (
                <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-lg text-xs">
                  <p className="font-bold">{data.risk_level} — Score: {data.risk_score}</p>
                  <p className="text-slate-500">{data.time}</p>
                </div>
              );
            }}
          />
          <ReferenceLine y={65} stroke="#ef4444" strokeDasharray="3 3" label="HIGH" />
          <ReferenceLine y={35} stroke="#f59e0b" strokeDasharray="3 3" label="MEDIUM" />
          <Line type="monotone" dataKey="risk_score" stroke="#6366f1" strokeWidth={2}
            dot={{ r: 3 }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export default RiskHistory;
```

**Acceptance Criteria:**
- [ ] GET `/api/v1/risk/` returns real computed risk (not hardcoded)
- [ ] Risk score changes based on `team_workload` data
- [ ] Risk score factors in recent `github_events`
- [ ] `risk_log` table records each calculation
- [ ] RiskBadge shows dynamic score with reasons
- [ ] "View History" button toggles timeline chart
- [ ] RiskHistory chart renders with recharts

---

## TASK 2: GitHub Event Processing Pipeline

### Backend Subtask

**File:** `Backend/services/event_service.py`

```python
"""
Event Service — Parses and processes GitHub webhook events.
Extracts structured data from raw payloads.
"""
from typing import Optional


class EventService:
    def __init__(self):
        from .db_manager import get_db
        self.db = get_db()

    def parse_push_event(self, payload: dict) -> dict:
        """Parse a GitHub push event payload into structured data."""
        commits = payload.get("commits", [])
        files_changed = set()
        lines_added = 0
        lines_deleted = 0
        dependencies_changed = False
        dep_files = {"package.json", "requirements.txt", "pom.xml", "go.mod", "Cargo.toml", "Pipfile"}

        for commit in commits:
            files_changed.update(commit.get("added", []))
            files_changed.update(commit.get("modified", []))
            files_changed.update(commit.get("removed", []))

        for f in files_changed:
            if any(f.endswith(dep) for dep in dep_files):
                dependencies_changed = True
                break

        message = commits[0]["message"] if commits else "No commit message"

        return {
            "event_type": "push",
            "action": "pushed",
            "repository": payload.get("repository", {}).get("full_name", ""),
            "author": payload.get("pusher", {}).get("name") or payload.get("sender", {}).get("login", ""),
            "branch": payload.get("ref", "").replace("refs/heads/", ""),
            "files_changed": list(files_changed),
            "lines_added": lines_added,
            "lines_deleted": lines_deleted,
            "dependencies_changed": dependencies_changed,
            "message": message,
            "raw_payload": payload,
        }

    def parse_pull_request_event(self, payload: dict) -> dict:
        """Parse a GitHub pull_request event payload."""
        pr = payload.get("pull_request", {})

        return {
            "event_type": "pull_request",
            "action": payload.get("action", ""),
            "repository": payload.get("repository", {}).get("full_name", ""),
            "author": pr.get("user", {}).get("login", ""),
            "branch": pr.get("head", {}).get("ref", ""),
            "files_changed": [],
            "lines_added": pr.get("additions", 0),
            "lines_deleted": pr.get("deletions", 0),
            "dependencies_changed": False,
            "message": pr.get("title", ""),
            "raw_payload": payload,
        }

    def parse_event(self, event_type: str, payload: dict) -> dict:
        """Route event to appropriate parser."""
        parsers = {
            "push": self.parse_push_event,
            "pull_request": self.parse_pull_request_event,
        }

        parser = parsers.get(event_type)
        if parser:
            return parser(payload)

        # Default: minimal event
        return {
            "event_type": event_type,
            "action": payload.get("action", ""),
            "repository": payload.get("repository", {}).get("full_name", ""),
            "author": payload.get("sender", {}).get("login", ""),
            "message": f"{event_type} event received",
            "raw_payload": payload,
        }

    async def save_event(self, event_data: dict) -> Optional[dict]:
        """Save parsed event to database."""
        if not self.db:
            return None
        try:
            # Don't save raw_payload in the main insert (it's large)
            insert_data = {k: v for k, v in event_data.items() if k != "raw_payload"}
            insert_data["raw_payload"] = event_data.get("raw_payload", {})
            result = self.db.table("github_events").insert(insert_data).execute()
            return result.data[0] if result.data else None
        except Exception as e:
            print(f"Failed to save event: {e}")
            return None

    async def get_events(self, event_type: str = None, repository: str = None,
                         author: str = None, limit: int = 50) -> list:
        """Retrieve events with optional filtering."""
        if not self.db:
            return _get_mock_events()

        try:
            query = self.db.table("github_events").select(
                "id, event_type, action, repository, author, branch, "
                "files_changed, lines_added, lines_deleted, dependencies_changed, "
                "message, created_at"
            ).order("created_at", desc=True).limit(limit)

            if event_type:
                query = query.eq("event_type", event_type)
            if repository:
                query = query.eq("repository", repository)
            if author:
                query = query.eq("author", author)

            result = query.execute()
            return result.data if result.data else _get_mock_events()
        except Exception as e:
            print(f"Events fetch error: {e}")
            return _get_mock_events()


def _get_mock_events():
    """Fallback mock events for demo."""
    return [
        {
            "event_type": "push",
            "action": "pushed",
            "repository": "meticura/platform",
            "author": "alice",
            "branch": "main",
            "message": "feat: Initial architectural setup",
            "created_at": "2026-03-11T10:00:00Z",
        },
        {
            "event_type": "pull_request",
            "action": "opened",
            "repository": "meticura/backend",
            "author": "bob",
            "branch": "feat/auth",
            "message": "Implement JWT authentication system",
            "created_at": "2026-03-11T09:45:00Z",
        },
    ]
```

**File:** `Backend/routers/webhooks.py` (REWRITE — enhanced with event routing + risk trigger)

```python
"""
Webhook Router — Receives and processes GitHub webhook events.
POST /webhooks/github  — Receive GitHub webhook payload
GET  /webhooks/events  — List recent webhook events
"""
from fastapi import APIRouter, Request, Header, HTTPException
from typing import Optional
import hmac
import hashlib

from ..core.config import settings
from ..services.event_service import EventService
from ..services.risk_engine import compute_risk

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])


@router.get("/events")
async def get_webhook_events(
    event_type: Optional[str] = None,
    repository: Optional[str] = None,
    author: Optional[str] = None,
    limit: int = 50,
):
    """List recent GitHub events with optional filters."""
    event_service = EventService()
    events = await event_service.get_events(
        event_type=event_type,
        repository=repository,
        author=author,
        limit=limit,
    )
    return {"events": events}


@router.post("/github")
async def github_webhook(
    request: Request,
    x_hub_signature_256: Optional[str] = Header(None),
):
    """Receive and process GitHub webhook payload.

    1. Validate HMAC signature
    2. Parse event into structured data
    3. Save to database
    4. Trigger risk recalculation
    5. Broadcast update via WebSocket
    """
    payload_body = await request.body()

    # Verify HMAC signature
    if settings.GITHUB_WEBHOOK_SECRET and x_hub_signature_256:
        expected_sig = 'sha256=' + hmac.new(
            settings.GITHUB_WEBHOOK_SECRET.encode(),
            payload_body,
            hashlib.sha256,
        ).hexdigest()

        if not hmac.compare_digest(expected_sig, x_hub_signature_256):
            raise HTTPException(status_code=401, detail="Invalid signature")

    payload = await request.json()
    event_type = request.headers.get("X-GitHub-Event", "unknown")

    # Parse event
    event_service = EventService()
    parsed = event_service.parse_event(event_type, payload)

    # Save to DB
    saved = await event_service.save_event(parsed)

    # Trigger risk recalculation after event
    try:
        from ..services.db_manager import get_db
        db = get_db()
        if db:
            wl_result = db.table("team_workload").select("*").execute()
            open_prs = sum(w.get("pr_count", 0) for w in (wl_result.data or []))
            blocked = sum(w.get("blocked_count", 0) for w in (wl_result.data or []))
            total = sum(w.get("task_count", 0) for w in (wl_result.data or []))

            risk = compute_risk(open_prs, blocked, total)

            # Broadcast to all WebSocket clients
            from ..core.websocket_manager import manager
            await manager.broadcast({
                "type": "risk_update",
                "data": {
                    "level": risk["level"],
                    "color": risk["color"],
                    "score": risk["score"],
                    "reasons": risk["reasons"],
                },
            })
            await manager.broadcast({
                "type": "event",
                "data": {
                    "event_type": parsed["event_type"],
                    "author": parsed.get("author", ""),
                    "repository": parsed.get("repository", ""),
                    "message": parsed.get("message", ""),
                },
            })
    except Exception as e:
        print(f"Post-webhook processing error: {e}")

    return {
        "status": "success",
        "event": event_type,
        "message": f"{event_type} event processed",
    }
```

**File:** `Backend/routers/events.py` (REWRITE — full event feed)

```python
"""
Events Router — Serves the event feed for the dashboard.
GET /events/ — Returns parsed GitHub events for the InsightsFeed component.
"""
from fastapi import APIRouter
from typing import Optional
from ..services.event_service import EventService

router = APIRouter(prefix="/events", tags=["Events"])


@router.get("/")
async def get_events(
    event_type: Optional[str] = None,
    repository: Optional[str] = None,
    limit: int = 20,
):
    """Return parsed events for the InsightsFeed component.

    Returns a flat list (not wrapped in {"events": []}) for backward compat
    with the InsightsFeed component which expects response.data to be an array.
    """
    event_service = EventService()
    events = await event_service.get_events(
        event_type=event_type,
        repository=repository,
        limit=limit,
    )

    # Transform to InsightsFeed format
    feed_items = []
    for evt in events:
        feed_items.append({
            "type": evt.get("event_type", "unknown"),
            "actor": evt.get("author", "system"),
            "repo": evt.get("repository", "unknown"),
            "summary": evt.get("message", "Event received"),
            "timestamp": evt.get("created_at", ""),
            "action": evt.get("action", ""),
            "branch": evt.get("branch", ""),
            "files_count": len(evt.get("files_changed", [])),
            "dependencies_changed": evt.get("dependencies_changed", False),
        })

    return feed_items
```

### Frontend Subtask

**File:** `Frontend/src/components/InsightsFeed/InsightsFeed.jsx` (REWRITE — enhanced)

```jsx
import React, { useState, useEffect } from 'react';
import { Activity, GitBranch, GitPullRequest, Clock, Filter, Package } from 'lucide-react';
import api from '../../services/api';
import EventDetailModal from './EventDetailModal';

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
  const [filter, setFilter] = useState('all');
  const [selectedEvent, setSelectedEvent] = useState(null);

  const fetchEvents = async () => {
    try {
      const params = filter !== 'all' ? `?event_type=${filter}` : '';
      const response = await api.get(`/api/v1/events/${params}`);
      setEvents(Array.isArray(response.data) ? response.data : []);
    } catch {
      // Silently fail
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
    const interval = setInterval(fetchEvents, 5000);
    return () => clearInterval(interval);
  }, [filter]);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Activity className="w-5 h-5 text-indigo-500" />
          AI Insights Feed
        </h3>
        <div className="flex items-center gap-2">
          <Filter className="w-3 h-3 text-slate-400" />
          <select value={filter} onChange={(e) => setFilter(e.target.value)}
            className="text-xs bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-600">
            <option value="all">All Events</option>
            <option value="push">Pushes</option>
            <option value="pull_request">Pull Requests</option>
          </select>
        </div>
      </div>

      <div className="divide-y divide-slate-100 max-h-[400px] overflow-y-auto">
        {loading && events.length === 0 && (
          <div className="p-6 text-center text-sm text-slate-400">Loading events...</div>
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
            <div key={i} onClick={() => setSelectedEvent(event)}
              className="px-6 py-4 hover:bg-slate-50 transition-colors cursor-pointer">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 p-1.5 rounded-lg bg-indigo-50">
                  <Icon className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-slate-800 truncate">{event.summary}</p>
                    {event.dependencies_changed && (
                      <span className="flex-shrink-0 px-1.5 py-0.5 bg-amber-100 text-amber-700 text-[9px] font-bold uppercase rounded">
                        <Package className="w-3 h-3 inline mr-0.5" />DEP
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                    <span className="font-medium text-slate-500">{event.actor}</span>
                    <span>•</span>
                    <span>{event.repo}</span>
                    {event.branch && (<><span>•</span><span>{event.branch}</span></>)}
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

      {selectedEvent && (
        <EventDetailModal event={selectedEvent} onClose={() => setSelectedEvent(null)} />
      )}
    </div>
  );
};

export default InsightsFeed;
```

**File:** `Frontend/src/components/InsightsFeed/EventDetailModal.jsx`

```jsx
import React from 'react';
import { X, GitBranch, User, Clock, FileCode, Package } from 'lucide-react';

const EventDetailModal = ({ event, onClose }) => {
  if (!event) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
      onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200"
        onClick={(e) => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
          <h3 className="font-bold text-slate-800 capitalize">{event.type.replace('_', ' ')} Event</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl">×</button>
        </div>
        <div className="p-6 space-y-4">
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2 text-slate-600">
              <User className="w-4 h-4 text-slate-400" />
              <span className="font-medium">Author:</span> {event.actor}
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <GitBranch className="w-4 h-4 text-slate-400" />
              <span className="font-medium">Repository:</span> {event.repo}
            </div>
            {event.branch && (
              <div className="flex items-center gap-2 text-slate-600">
                <GitBranch className="w-4 h-4 text-slate-400" />
                <span className="font-medium">Branch:</span> {event.branch}
              </div>
            )}
            <div className="flex items-center gap-2 text-slate-600">
              <Clock className="w-4 h-4 text-slate-400" />
              <span className="font-medium">Time:</span> {new Date(event.timestamp).toLocaleString()}
            </div>
            {event.files_count > 0 && (
              <div className="flex items-center gap-2 text-slate-600">
                <FileCode className="w-4 h-4 text-slate-400" />
                <span className="font-medium">Files Changed:</span> {event.files_count}
              </div>
            )}
            {event.dependencies_changed && (
              <div className="flex items-center gap-2 text-amber-600">
                <Package className="w-4 h-4" />
                <span className="font-bold">Dependencies Modified</span>
              </div>
            )}
          </div>
          <div className="bg-slate-50 rounded-xl p-4">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Summary</p>
            <p className="text-sm text-slate-700">{event.summary}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EventDetailModal;
```

**Acceptance Criteria:**
- [ ] POST `/api/v1/webhooks/github` parses push events (extracts files, deps, author)
- [ ] POST `/api/v1/webhooks/github` parses pull_request events
- [ ] POST `/api/v1/webhooks/github` triggers risk recalculation
- [ ] POST `/api/v1/webhooks/github` broadcasts via WebSocket
- [ ] GET `/api/v1/events/` returns formatted event feed
- [ ] GET `/api/v1/events/?event_type=push` filters by type
- [ ] InsightsFeed shows filter dropdown (All / Push / PR)
- [ ] Clicking an event opens EventDetailModal
- [ ] Dependency changes show "DEP" badge

---

## TASK 3: ML Model & PR Priority Scoring

### Backend Subtask

**File:** `Backend/ml/__init__.py`
```python
# ML package
```

**File:** `Backend/ml/seed_data.py`

```python
"""Generate synthetic training data for the risk prediction model."""
import random
import pandas as pd


def generate_training_data(n_samples: int = 500) -> pd.DataFrame:
    """Generate realistic synthetic PR data for model training."""
    data = []
    for _ in range(n_samples):
        files_changed = random.randint(1, 50)
        lines_added = random.randint(1, 2000)
        lines_deleted = random.randint(0, 1000)
        deps_updated = random.choice([0, 0, 0, 0, 1])  # 20% chance
        reviewer_count = random.randint(0, 5)
        experience = round(random.uniform(0.1, 1.0), 2)

        # Generate label based on realistic rules
        risk_score = 0
        if files_changed > 20:
            risk_score += 25
        elif files_changed > 10:
            risk_score += 15
        if lines_added + lines_deleted > 500:
            risk_score += 20
        if deps_updated:
            risk_score += 20
        if reviewer_count == 0:
            risk_score += 15
        if experience < 0.3:
            risk_score += 10

        # Add noise
        risk_score += random.randint(-10, 10)
        risk_score = max(0, min(100, risk_score))
        is_risky = 1 if risk_score >= 50 else 0

        data.append({
            "files_changed": files_changed,
            "lines_added": lines_added,
            "lines_deleted": lines_deleted,
            "add_delete_ratio": round(lines_added / max(lines_deleted, 1), 2),
            "deps_updated": deps_updated,
            "reviewer_count": reviewer_count,
            "experience_score": experience,
            "test_coverage_delta": round(random.uniform(-10, 10), 1),
            "is_risky": is_risky,
        })

    return pd.DataFrame(data)


if __name__ == "__main__":
    df = generate_training_data()
    df.to_csv("training_data.csv", index=False)
    print(f"Generated {len(df)} samples. Risky: {df['is_risky'].sum()}")
```

**File:** `Backend/ml/train.py`

```python
"""Train the risk prediction ML model."""
import os
import pickle
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report

from .seed_data import generate_training_data


def train_model():
    """Train RandomForest on synthetic data and save model."""
    print("Generating training data...")
    df = generate_training_data(1000)

    features = [
        "files_changed", "lines_added", "lines_deleted",
        "add_delete_ratio", "deps_updated", "reviewer_count",
        "experience_score", "test_coverage_delta",
    ]

    X = df[features]
    y = df["is_risky"]

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    model = RandomForestClassifier(n_estimators=100, random_state=42, max_depth=10)
    model.fit(X_train, y_train)

    # Evaluate
    y_pred = model.predict(X_test)
    print("\nModel Performance:")
    print(classification_report(y_test, y_pred))

    # Save model
    model_path = os.path.join(os.path.dirname(__file__), "model.pkl")
    with open(model_path, "wb") as f:
        pickle.dump(model, f)
    print(f"\nModel saved to {model_path}")

    return model


if __name__ == "__main__":
    train_model()
```

**File:** `Backend/services/priority_service.py`

```python
"""
Priority Service — Computes PR priority scores for review queue.

Formula from PRD:
  priority_score = (risk_score * 0.40) + (staleness_score * 0.30) + (dependency_flag * 0.30)
  staleness_score = hours_since_opened / 72 (capped at 1.0)
  dependency_flag = 1.0 if dependencies_changed else 0.0
"""
from datetime import datetime, timezone


def compute_priority(risk_score: float, hours_since_opened: float,
                     dependencies_changed: bool) -> dict:
    """Compute priority score for a PR."""
    staleness = min(hours_since_opened / 72.0, 1.0)
    dep_flag = 1.0 if dependencies_changed else 0.0

    priority = (risk_score / 100.0 * 0.40) + (staleness * 0.30) + (dep_flag * 0.30)
    priority = round(priority, 3)

    if priority > 0.7:
        badge = "URGENT"
        badge_color = "RED"
    elif priority > 0.4:
        badge = "REVIEW SOON"
        badge_color = "YELLOW"
    else:
        badge = "NORMAL"
        badge_color = "GREEN"

    return {
        "priority_score": priority,
        "badge": badge,
        "badge_color": badge_color,
        "breakdown": {
            "risk_component": round(risk_score / 100.0 * 0.40, 3),
            "staleness_component": round(staleness * 0.30, 3),
            "dependency_component": round(dep_flag * 0.30, 3),
        },
    }
```

### Frontend Subtask

**File:** `Frontend/src/components/PRList/PRList.jsx`

```jsx
import React, { useState, useEffect } from 'react';
import { GitPullRequest, RefreshCw } from 'lucide-react';
import api from '../../services/api';
import PRCard from './PRCard';

const PRList = () => {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchPRs = async () => {
    try {
      const response = await api.get('/api/v1/events/?event_type=pull_request&limit=20');
      const prEvents = Array.isArray(response.data) ? response.data : [];
      setEvents(prEvents);
    } catch {
      // Silently fail
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPRs();
    const interval = setInterval(fetchPRs, 15000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <GitPullRequest className="w-5 h-5 text-indigo-500" />
          Pull Request Tracker
        </h3>
        <button onClick={fetchPRs}
          className="p-1 hover:bg-slate-100 rounded transition-colors text-slate-400">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
        {loading && events.length === 0 && (
          <div className="p-6 text-center text-sm text-slate-400">Loading PRs...</div>
        )}
        {!loading && events.length === 0 && (
          <div className="p-6 text-center text-sm text-slate-400">
            <GitPullRequest className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            No pull request events yet.
          </div>
        )}
        {events.map((event, i) => (
          <PRCard key={i} event={event} />
        ))}
      </div>
    </div>
  );
};

export default PRList;
```

**File:** `Frontend/src/components/PRList/PRCard.jsx`

```jsx
import React from 'react';
import { User, GitBranch, Clock, Package } from 'lucide-react';

const PRIORITY_COLORS = {
  URGENT: 'bg-red-100 text-red-700 border-red-200',
  'REVIEW SOON': 'bg-amber-100 text-amber-700 border-amber-200',
  NORMAL: 'bg-green-100 text-green-700 border-green-200',
};

const PRCard = ({ event }) => {
  const timeAgo = (timestamp) => {
    const seconds = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000);
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  };

  return (
    <div className="px-6 py-4 hover:bg-slate-50 transition-colors">
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-slate-800">{event.summary}</p>
          <div className="flex items-center gap-3 mt-2 text-xs text-slate-400">
            <span className="flex items-center gap-1">
              <User className="w-3 h-3" /> {event.actor}
            </span>
            <span className="flex items-center gap-1">
              <GitBranch className="w-3 h-3" /> {event.branch || 'unknown'}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" /> {timeAgo(event.timestamp)}
            </span>
            {event.dependencies_changed && (
              <span className="flex items-center gap-1 text-amber-500 font-bold">
                <Package className="w-3 h-3" /> DEPS
              </span>
            )}
          </div>
        </div>
        <div className="ml-3 flex-shrink-0">
          <span className="text-[9px] font-bold uppercase px-2 py-1 rounded-full border bg-slate-100 text-slate-500 border-slate-200">
            {event.action || event.type}
          </span>
        </div>
      </div>
    </div>
  );
};

export default PRCard;
```

**Acceptance Criteria:**
- [ ] `python -m Backend.ml.train` trains model and saves `model.pkl`
- [ ] Risk engine uses ML model when `model.pkl` exists
- [ ] Priority score computed correctly per PRD formula
- [ ] PRList component renders PR events with priority badges
- [ ] PRCard shows author, branch, time, dependency flag

---

## TASK 4: Testing

### Backend Subtask

**File:** `Backend/tests/test_risk.py`

```python
"""Tests for risk engine and risk endpoints."""
import pytest
from Backend.services.risk_engine import compute_risk, compute_pr_risk
from fastapi.testclient import TestClient
from Backend.main import app

client = TestClient(app)


def test_compute_risk_low():
    result = compute_risk(open_prs=0, blocked_tasks=0, total_tasks=10)
    assert result["level"] == "LOW"
    assert result["color"] == "GREEN"
    assert result["score"] < 35


def test_compute_risk_medium():
    result = compute_risk(open_prs=2, blocked_tasks=0, total_tasks=10)
    assert result["level"] == "MEDIUM"
    assert result["color"] == "YELLOW"


def test_compute_risk_high():
    result = compute_risk(open_prs=5, blocked_tasks=5, total_tasks=10)
    assert result["level"] == "HIGH"
    assert result["color"] == "RED"
    assert result["score"] >= 65


def test_compute_pr_risk_safe():
    result = compute_pr_risk(files_changed=2, lines_added=50, reviewer_count=2, author_experience=0.8)
    assert result["level"] == "LOW"


def test_compute_pr_risk_dangerous():
    result = compute_pr_risk(files_changed=25, lines_added=2000, dependencies_updated=True,
                             reviewer_count=0, author_experience=0.2)
    assert result["level"] == "HIGH"
    assert len(result["reasons"]) > 0


def test_risk_endpoint():
    response = client.get("/api/v1/risk/")
    assert response.status_code == 200
    data = response.json()
    assert "level" in data
    assert "color" in data
    assert "score" in data


def test_risk_history_endpoint():
    response = client.get("/api/v1/risk/history")
    assert response.status_code == 200
    assert "entries" in response.json()
```

**File:** `Backend/tests/test_events.py`

```python
"""Tests for event processing and event endpoints."""
import pytest
from Backend.services.event_service import EventService
from fastapi.testclient import TestClient
from Backend.main import app

client = TestClient(app)


def test_parse_push_event():
    svc = EventService()
    payload = {
        "ref": "refs/heads/main",
        "pusher": {"name": "alice"},
        "repository": {"full_name": "meticura/platform"},
        "commits": [
            {"message": "feat: add auth", "added": ["auth.py"], "modified": [], "removed": []}
        ],
    }
    result = svc.parse_push_event(payload)
    assert result["event_type"] == "push"
    assert result["author"] == "alice"
    assert "auth.py" in result["files_changed"]


def test_parse_pr_event():
    svc = EventService()
    payload = {
        "action": "opened",
        "repository": {"full_name": "meticura/platform"},
        "pull_request": {
            "title": "Add feature X",
            "user": {"login": "bob"},
            "head": {"ref": "feat/x"},
            "additions": 100,
            "deletions": 20,
        },
    }
    result = svc.parse_pull_request_event(payload)
    assert result["event_type"] == "pull_request"
    assert result["author"] == "bob"
    assert result["lines_added"] == 100


def test_events_endpoint():
    response = client.get("/api/v1/events/")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)


def test_webhook_events_endpoint():
    response = client.get("/api/v1/webhooks/events")
    assert response.status_code == 200
    assert "events" in response.json()
```

### Frontend Subtask

Manual testing checklist:
- [ ] RiskBadge shows computed risk (not hardcoded LOW)
- [ ] Risk score changes when workload data has blocked tasks
- [ ] Risk history chart renders with recharts
- [ ] InsightsFeed shows events with filter dropdown
- [ ] Clicking event opens detail modal
- [ ] Dependency changes show "DEP" badge on events
- [ ] `curl -X POST /api/v1/webhooks/github` with test payload → event appears in feed

---

## Integration Notes

### Files You MUST NOT Touch
- `Backend/main.py` → USER 1
- `Backend/services/db_manager.py` → USER 1
- `Backend/core/*` → USER 1
- `Backend/routers/auth.py` → USER 1
- `Backend/routers/chat.py` → USER 2
- `Backend/services/llm_client.py` → USER 2
- `Backend/routers/workload.py` → USER 4
- `Frontend/src/App.jsx` → USER 1
- `Frontend/src/services/api.js` → USER 1
- `Frontend/src/components/Dashboard/` → USER 1
- `Frontend/src/components/ChatWidget/` → USER 2
- `Frontend/src/components/WorkloadTracker/` → USER 4

### How Your Code Integrates
1. USER 1 registers `risk.router`, `events.router`, `webhooks.router` in `main.py`
2. Your `RiskBadge.jsx` is already imported by Dashboard (USER 1) — no changes needed
3. Your `InsightsFeed.jsx` is already imported by Dashboard (USER 1)
4. `db_manager.get_db()` is your database access — never create a new Supabase client
5. `manager.broadcast()` from `websocket_manager` pushes real-time updates
6. PRList.jsx is a new component — you can import it from Dashboard yourself OR ask USER 1

### Testing Webhook Locally
```powershell
# Simulate a push event
Invoke-RestMethod -Uri "http://localhost:8000/api/v1/webhooks/github" -Method POST `
  -ContentType "application/json" `
  -Headers @{"X-GitHub-Event"="push"} `
  -Body '{"ref":"refs/heads/main","pusher":{"name":"alice"},"repository":{"full_name":"meticura/platform"},"commits":[{"message":"feat: add risk engine","added":["risk.py"],"modified":[],"removed":[]}]}'
```
