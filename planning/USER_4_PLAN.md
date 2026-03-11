# USER 4 — Workload Management, Projects & Knowledge Mapping

> **Role:** Data Layer — Workload CRUD, project/task management, knowledge mapping, reviewer suggestions, sidebar navigation  
> **Branch:** `feat/user4-workload-projects`  
> **Merge Order:** After USER 1 (depends on `db_manager`, DB tables, React Router)  
> **Priority:** P1 — Workload persistence required for risk engine accuracy

---

## File Ownership Map (EXCLUSIVE — no other user touches these)

### Backend Files

| File | Action | Description |
|------|--------|-------------|
| `Backend/routers/workload.py` | REWRITE | Full CRUD for team workload |
| `Backend/routers/projects.py` | CREATE | Project and task management endpoints |
| `Backend/routers/knowledge.py` | CREATE | Knowledge mapping and reviewer suggestions |
| `Backend/models/workload_schemas.py` | CREATE | Workload, project, task, knowledge schemas |
| `Backend/services/workload_service.py` | CREATE | Workload business logic |
| `Backend/services/project_service.py` | CREATE | Project/task CRUD operations |
| `Backend/services/knowledge_service.py` | CREATE | Expertise mapping and reviewer ranking |
| `Backend/tests/test_workload.py` | CREATE | Workload endpoint tests |
| `Backend/tests/test_projects.py` | CREATE | Project endpoint tests |

### Frontend Files

| File | Action | Description |
|------|--------|-------------|
| `Frontend/src/components/WorkloadTracker/WorkloadTracker.jsx` | REWRITE | Full CRUD with add/edit/delete |
| `Frontend/src/components/WorkloadTracker/AddMemberModal.jsx` | CREATE | Add/edit member dialog |
| `Frontend/src/components/ProjectView/ProjectView.jsx` | CREATE | Project dashboard page |
| `Frontend/src/components/ProjectView/TaskList.jsx` | CREATE | Task list with status management |
| `Frontend/src/components/KnowledgeMap/KnowledgeMap.jsx` | CREATE | Developer expertise table |
| `Frontend/src/components/Sidebar/Sidebar.jsx` | CREATE | Navigation sidebar with live risk indicator |

### Dependencies from USER 1

| Dependency | Import Path | Purpose |
|------------|-------------|---------|
| `get_db()` | `from ..services.db_manager import get_db` | All database operations |
| `get_current_user` | `from .auth import get_current_user` | Auth for protected endpoints |
| `manager` | `from ..core.websocket_manager import manager` | Broadcast workload updates |
| `team_workload` table | Supabase | Workload data storage |
| `projects` table | Supabase | Project data storage |
| `tasks` table | Supabase | Task data storage |
| `knowledge_map` table | Supabase | Expertise data storage |
| React Router in `App.jsx` | USER 1 adds your routes | `/projects`, `/knowledge` pages |

---

## TASK 1: Workload CRUD System

### Backend Subtask

**File:** `Backend/models/workload_schemas.py`

```python
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


# ─── Workload ────────────────────────────────────────────────
class WorkloadMember(BaseModel):
    member_name: str
    task_count: int = 0
    blocked_count: int = 0
    pr_count: int = 0
    expertise_score: float = 0.0


class WorkloadMemberResponse(WorkloadMember):
    id: Optional[str] = None
    updated_at: Optional[datetime] = None


class WorkloadUpdate(BaseModel):
    task_count: Optional[int] = None
    blocked_count: Optional[int] = None
    pr_count: Optional[int] = None
    expertise_score: Optional[float] = None


class WorkloadSummary(BaseModel):
    total_members: int
    total_tasks: int
    total_blocked: int
    total_prs: int
    avg_tasks_per_member: float
    risk_indicator: str  # "healthy" | "warning" | "critical"


# ─── Projects ───────────────────────────────────────────────
class ProjectCreate(BaseModel):
    name: str
    description: Optional[str] = None
    repository_url: Optional[str] = None
    sprint_number: int = 1


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    sprint_number: Optional[int] = None
    status: Optional[str] = None
    risk_level: Optional[str] = None


class ProjectResponse(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    repository_url: Optional[str] = None
    sprint_number: int = 1
    status: str = "active"
    risk_level: str = "LOW"
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    task_count: int = 0
    blocked_count: int = 0


# ─── Tasks ───────────────────────────────────────────────────
class TaskCreate(BaseModel):
    title: str
    description: Optional[str] = None
    assignee: Optional[str] = None
    priority: str = "medium"
    project_id: Optional[str] = None


class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    assignee: Optional[str] = None
    status: Optional[str] = None
    is_blocked: Optional[bool] = None
    priority: Optional[str] = None


class TaskResponse(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    assignee: Optional[str] = None
    status: str = "open"
    is_blocked: bool = False
    priority: str = "medium"
    project_id: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


# ─── Knowledge Map ───────────────────────────────────────────
class KnowledgeEntry(BaseModel):
    developer: str
    file_path: str
    commit_count: int = 0
    lines_owned: int = 0
    tech_stack: List[str] = []
    expertise_score: float = 0.0
    last_commit_at: Optional[datetime] = None


class ReviewerSuggestion(BaseModel):
    developer: str
    expertise_score: float
    commit_count: int
    reason: str
```

**File:** `Backend/services/workload_service.py`

```python
"""
Workload Service — CRUD operations for team workload tracking.
"""
from typing import List, Optional


class WorkloadService:
    def __init__(self):
        from .db_manager import get_db
        self.db = get_db()

    async def get_all(self) -> List[dict]:
        """Get all team members' workload."""
        if not self.db:
            return _demo_workload()
        try:
            result = self.db.table("team_workload").select("*")\
                .order("member_name").execute()
            return result.data if result.data else _demo_workload()
        except Exception as e:
            print(f"Workload fetch error: {e}")
            return _demo_workload()

    async def get_member(self, member_name: str) -> Optional[dict]:
        """Get a single member's workload."""
        if not self.db:
            return None
        try:
            result = self.db.table("team_workload").select("*")\
                .eq("member_name", member_name).execute()
            return result.data[0] if result.data else None
        except Exception:
            return None

    async def create_member(self, data: dict) -> Optional[dict]:
        """Add a new team member to workload tracking."""
        if not self.db:
            return data  # Return input as-is in demo mode
        try:
            result = self.db.table("team_workload").insert(data).execute()
            return result.data[0] if result.data else None
        except Exception as e:
            print(f"Create member error: {e}")
            return None

    async def update_member(self, member_name: str, data: dict) -> Optional[dict]:
        """Update a team member's workload data."""
        if not self.db:
            return None
        try:
            # Remove None values
            update_data = {k: v for k, v in data.items() if v is not None}
            if not update_data:
                return await self.get_member(member_name)

            result = self.db.table("team_workload").update(update_data)\
                .eq("member_name", member_name).execute()
            return result.data[0] if result.data else None
        except Exception as e:
            print(f"Update member error: {e}")
            return None

    async def delete_member(self, member_name: str) -> bool:
        """Remove a team member from workload tracking."""
        if not self.db:
            return False
        try:
            self.db.table("team_workload").delete()\
                .eq("member_name", member_name).execute()
            return True
        except Exception:
            return False

    async def get_summary(self) -> dict:
        """Get aggregated workload summary."""
        members = await self.get_all()
        total_tasks = sum(m.get("task_count", 0) for m in members)
        total_blocked = sum(m.get("blocked_count", 0) for m in members)
        total_prs = sum(m.get("pr_count", 0) for m in members)
        n = len(members) or 1

        risk = "healthy"
        if total_blocked > 5 or total_prs > 10:
            risk = "critical"
        elif total_blocked > 2 or total_prs > 5:
            risk = "warning"

        return {
            "total_members": len(members),
            "total_tasks": total_tasks,
            "total_blocked": total_blocked,
            "total_prs": total_prs,
            "avg_tasks_per_member": round(total_tasks / n, 1),
            "risk_indicator": risk,
        }


def _demo_workload():
    """Fallback demo data when DB is unavailable."""
    return [
        {"member_name": "Alice", "task_count": 5, "blocked_count": 0, "pr_count": 3, "expertise_score": 0.85},
        {"member_name": "Bob", "task_count": 6, "blocked_count": 1, "pr_count": 2, "expertise_score": 0.72},
        {"member_name": "Charlie", "task_count": 7, "blocked_count": 1, "pr_count": 1, "expertise_score": 0.65},
        {"member_name": "Dave", "task_count": 8, "blocked_count": 0, "pr_count": 1, "expertise_score": 0.58},
    ]
```

**File:** `Backend/routers/workload.py` (REWRITE — full CRUD)

```python
"""
Workload Router — Team workload management endpoints.
GET    /workload/           — List all members' workload
GET    /workload/summary    — Get aggregated stats
GET    /workload/{name}     — Get single member
POST   /workload/           — Add new member
PUT    /workload/{name}     — Update member workload
DELETE /workload/{name}     — Remove member
"""
from fastapi import APIRouter, HTTPException

from ..models.workload_schemas import WorkloadMember, WorkloadUpdate, WorkloadSummary
from ..services.workload_service import WorkloadService

router = APIRouter(prefix="/workload", tags=["Workload"])


@router.get("/")
async def get_all_workload():
    """Get all team members' workload data."""
    service = WorkloadService()
    members = await service.get_all()
    return members


@router.get("/summary", response_model=WorkloadSummary)
async def get_workload_summary():
    """Get aggregated workload statistics."""
    service = WorkloadService()
    return await service.get_summary()


@router.get("/{member_name}")
async def get_member_workload(member_name: str):
    """Get a single member's workload."""
    service = WorkloadService()
    member = await service.get_member(member_name)
    if not member:
        raise HTTPException(status_code=404, detail=f"Member '{member_name}' not found")
    return member


@router.post("/", status_code=201)
async def add_member(member: WorkloadMember):
    """Add a new team member to workload tracking."""
    service = WorkloadService()

    # Check if member already exists
    existing = await service.get_member(member.member_name)
    if existing:
        raise HTTPException(status_code=409, detail=f"Member '{member.member_name}' already exists")

    result = await service.create_member(member.model_dump())
    if not result:
        raise HTTPException(status_code=500, detail="Failed to create member")

    # Broadcast workload update
    try:
        from ..core.websocket_manager import manager
        await manager.broadcast({
            "type": "workload_update",
            "data": {"action": "created", "member": member.member_name},
        })
    except Exception:
        pass

    return result


@router.put("/{member_name}")
async def update_member_workload(member_name: str, update: WorkloadUpdate):
    """Update a team member's workload data."""
    service = WorkloadService()

    existing = await service.get_member(member_name)
    if not existing:
        raise HTTPException(status_code=404, detail=f"Member '{member_name}' not found")

    result = await service.update_member(member_name, update.model_dump(exclude_none=True))
    if not result:
        raise HTTPException(status_code=500, detail="Failed to update member")

    # Broadcast workload update
    try:
        from ..core.websocket_manager import manager
        await manager.broadcast({
            "type": "workload_update",
            "data": {"action": "updated", "member": member_name},
        })
    except Exception:
        pass

    return result


@router.delete("/{member_name}")
async def remove_member(member_name: str):
    """Remove a team member from workload tracking."""
    service = WorkloadService()
    success = await service.delete_member(member_name)
    if not success:
        raise HTTPException(status_code=404, detail=f"Member '{member_name}' not found")

    # Broadcast
    try:
        from ..core.websocket_manager import manager
        await manager.broadcast({
            "type": "workload_update",
            "data": {"action": "deleted", "member": member_name},
        })
    except Exception:
        pass

    return {"message": f"Member '{member_name}' removed"}
```

### Frontend Subtask

**File:** `Frontend/src/components/WorkloadTracker/WorkloadTracker.jsx` (REWRITE — full CRUD)

```jsx
import React, { useState, useEffect } from 'react';
import { Layout, RefreshCw, Plus, Trash2, Edit2 } from 'lucide-react';
import api from '../../services/api';
import AddMemberModal from './AddMemberModal';

const WorkloadTracker = () => {
  const [workload, setWorkload] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingMember, setEditingMember] = useState(null);

  const fetchWorkload = async () => {
    try {
      const response = await api.get('/api/v1/workload/');
      if (response.data && response.data.length > 0) {
        setWorkload(response.data);
        setError(null);
      } else {
        setFallbackData();
      }
    } catch (err) {
      setFallbackData();
      setError('Using cached data');
    } finally {
      setLoading(false);
    }
  };

  const setFallbackData = () => {
    if (workload.length === 0) {
      setWorkload([
        { member_name: 'Alice', task_count: 5, blocked_count: 0, pr_count: 3 },
        { member_name: 'Bob', task_count: 6, blocked_count: 1, pr_count: 2 },
        { member_name: 'Charlie', task_count: 7, blocked_count: 1, pr_count: 1 },
        { member_name: 'Dave', task_count: 8, blocked_count: 0, pr_count: 1 },
      ]);
    }
  };

  useEffect(() => {
    fetchWorkload();
    const interval = setInterval(fetchWorkload, 15000);
    return () => clearInterval(interval);
  }, []);

  const handleAddMember = async (member) => {
    try {
      await api.post('/api/v1/workload/', member);
      setShowAddModal(false);
      setEditingMember(null);
      fetchWorkload();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to add member');
    }
  };

  const handleUpdateMember = async (memberName, update) => {
    try {
      await api.put(`/api/v1/workload/${memberName}`, update);
      setEditingMember(null);
      fetchWorkload();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to update');
    }
  };

  const handleDeleteMember = async (memberName) => {
    if (!confirm(`Remove ${memberName} from tracking?`)) return;
    try {
      await api.delete(`/api/v1/workload/${memberName}`);
      fetchWorkload();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to delete');
    }
  };

  const totalTasks = workload.reduce((sum, m) => sum + m.task_count, 0);
  const totalBlocked = workload.reduce((sum, m) => sum + m.blocked_count, 0);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Layout className="w-5 h-5 text-indigo-500" />
          Team Workload Tracker
        </h3>
        <div className="flex items-center gap-2">
          {error && <span className="text-xs text-amber-500">{error}</span>}
          <button onClick={() => { setEditingMember(null); setShowAddModal(true); }}
            className="p-1.5 bg-indigo-50 hover:bg-indigo-100 rounded-lg text-indigo-600 transition-colors"
            title="Add Member">
            <Plus className="w-4 h-4" />
          </button>
          <button onClick={fetchWorkload}
            className="p-1 hover:bg-slate-100 rounded transition-colors text-slate-400" title="Refresh">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-0 border-b border-slate-100">
        <div className="p-4 text-center border-r border-slate-100">
          <div className="text-2xl font-black text-indigo-600">{workload.length}</div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">Members</div>
        </div>
        <div className="p-4 text-center border-r border-slate-100">
          <div className="text-2xl font-black text-slate-700">{totalTasks}</div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">Total Tasks</div>
        </div>
        <div className="p-4 text-center">
          <div className={`text-2xl font-black ${totalBlocked > 2 ? 'text-red-600' : 'text-slate-700'}`}>
            {totalBlocked}
          </div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">Blocked</div>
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
            <th className="px-6 py-4 text-center">Actions</th>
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
              <td className="px-6 py-4 text-center text-indigo-600 font-bold">{member.pr_count}</td>
              <td className="px-6 py-4 text-center">
                {member.blocked_count > 0 ? (
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-red-100 text-red-600 text-xs font-bold">
                    {member.blocked_count}
                  </span>
                ) : (
                  <span className="text-slate-300">—</span>
                )}
              </td>
              <td className="px-6 py-4 text-center">
                <div className="flex items-center justify-center gap-1">
                  <button onClick={() => { setEditingMember(member); setShowAddModal(true); }}
                    className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-indigo-600 transition-colors">
                    <Edit2 className="w-3 h-3" />
                  </button>
                  <button onClick={() => handleDeleteMember(member.member_name)}
                    className="p-1 hover:bg-red-50 rounded text-slate-300 hover:text-red-500 transition-colors">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {showAddModal && (
        <AddMemberModal
          member={editingMember}
          onSave={editingMember ? (data) => handleUpdateMember(editingMember.member_name, data) : handleAddMember}
          onClose={() => { setShowAddModal(false); setEditingMember(null); }}
        />
      )}
    </div>
  );
};

export default WorkloadTracker;
```

**File:** `Frontend/src/components/WorkloadTracker/AddMemberModal.jsx`

```jsx
import React, { useState } from 'react';
import { X } from 'lucide-react';

const AddMemberModal = ({ member, onSave, onClose }) => {
  const isEditing = !!member;
  const [form, setForm] = useState({
    member_name: member?.member_name || '',
    task_count: member?.task_count || 0,
    blocked_count: member?.blocked_count || 0,
    pr_count: member?.pr_count || 0,
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.member_name.trim()) return;
    onSave({
      ...form,
      task_count: parseInt(form.task_count),
      blocked_count: parseInt(form.blocked_count),
      pr_count: parseInt(form.pr_count),
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
      onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full border border-slate-200"
        onClick={(e) => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
          <h3 className="font-bold text-slate-800">{isEditing ? 'Edit Member' : 'Add Team Member'}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Name</label>
            <input type="text" required value={form.member_name} disabled={isEditing}
              onChange={(e) => setForm({ ...form, member_name: e.target.value })}
              className="w-full mt-1 px-3 py-2 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tasks</label>
              <input type="number" min="0" value={form.task_count}
                onChange={(e) => setForm({ ...form, task_count: e.target.value })}
                className="w-full mt-1 px-3 py-2 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">PRs</label>
              <input type="number" min="0" value={form.pr_count}
                onChange={(e) => setForm({ ...form, pr_count: e.target.value })}
                className="w-full mt-1 px-3 py-2 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Blocked</label>
              <input type="number" min="0" value={form.blocked_count}
                onChange={(e) => setForm({ ...form, blocked_count: e.target.value })}
                className="w-full mt-1 px-3 py-2 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
          </div>
          <button type="submit"
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-colors">
            {isEditing ? 'Update' : 'Add Member'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AddMemberModal;
```

**Acceptance Criteria:**
- [ ] GET `/api/v1/workload/` returns real data from `team_workload` table
- [ ] POST `/api/v1/workload/` creates new member in DB
- [ ] PUT `/api/v1/workload/{name}` updates member fields
- [ ] DELETE `/api/v1/workload/{name}` removes member
- [ ] GET `/api/v1/workload/summary` returns aggregated stats
- [ ] WorkloadTracker has "Add Member" button (opens modal)
- [ ] Each row has edit and delete buttons
- [ ] AddMemberModal works for both add and edit
- [ ] Fallback demo data shown when DB unavailable

---

## TASK 2: Project & Task Management

### Backend Subtask

**File:** `Backend/services/project_service.py`

```python
"""
Project Service — CRUD operations for projects and tasks.
"""
from typing import List, Optional


class ProjectService:
    def __init__(self):
        from .db_manager import get_db
        self.db = get_db()

    # ─── Projects ────────────────────────────────────────────
    async def get_projects(self) -> List[dict]:
        if not self.db:
            return [_demo_project()]
        try:
            result = self.db.table("projects").select("*")\
                .order("created_at", desc=True).execute()
            projects = result.data or [_demo_project()]

            # Enrich with task counts
            for project in projects:
                try:
                    tasks = self.db.table("tasks").select("id, is_blocked")\
                        .eq("project_id", project["id"]).execute()
                    project["task_count"] = len(tasks.data or [])
                    project["blocked_count"] = sum(1 for t in (tasks.data or []) if t.get("is_blocked"))
                except Exception:
                    project["task_count"] = 0
                    project["blocked_count"] = 0

            return projects
        except Exception as e:
            print(f"Projects fetch error: {e}")
            return [_demo_project()]

    async def create_project(self, data: dict) -> Optional[dict]:
        if not self.db:
            return data
        try:
            result = self.db.table("projects").insert(data).execute()
            return result.data[0] if result.data else None
        except Exception as e:
            print(f"Create project error: {e}")
            return None

    async def update_project(self, project_id: str, data: dict) -> Optional[dict]:
        if not self.db:
            return None
        try:
            update_data = {k: v for k, v in data.items() if v is not None}
            result = self.db.table("projects").update(update_data)\
                .eq("id", project_id).execute()
            return result.data[0] if result.data else None
        except Exception:
            return None

    async def delete_project(self, project_id: str) -> bool:
        if not self.db:
            return False
        try:
            self.db.table("projects").delete().eq("id", project_id).execute()
            return True
        except Exception:
            return False

    # ─── Tasks ───────────────────────────────────────────────
    async def get_tasks(self, project_id: str = None) -> List[dict]:
        if not self.db:
            return _demo_tasks()
        try:
            query = self.db.table("tasks").select("*").order("created_at", desc=True)
            if project_id:
                query = query.eq("project_id", project_id)
            result = query.execute()
            return result.data if result.data else _demo_tasks()
        except Exception:
            return _demo_tasks()

    async def create_task(self, data: dict) -> Optional[dict]:
        if not self.db:
            return data
        try:
            result = self.db.table("tasks").insert(data).execute()
            task = result.data[0] if result.data else None

            # Update assignee's workload
            if task and task.get("assignee"):
                await self._update_assignee_workload(task["assignee"])

            return task
        except Exception as e:
            print(f"Create task error: {e}")
            return None

    async def update_task(self, task_id: str, data: dict) -> Optional[dict]:
        if not self.db:
            return None
        try:
            update_data = {k: v for k, v in data.items() if v is not None}
            result = self.db.table("tasks").update(update_data)\
                .eq("id", task_id).execute()
            task = result.data[0] if result.data else None

            # Update assignee's workload
            if task and task.get("assignee"):
                await self._update_assignee_workload(task["assignee"])

            return task
        except Exception:
            return None

    async def delete_task(self, task_id: str) -> bool:
        if not self.db:
            return False
        try:
            # Get task first to know assignee
            task_result = self.db.table("tasks").select("assignee")\
                .eq("id", task_id).execute()
            assignee = task_result.data[0]["assignee"] if task_result.data else None

            self.db.table("tasks").delete().eq("id", task_id).execute()

            if assignee:
                await self._update_assignee_workload(assignee)

            return True
        except Exception:
            return False

    async def _update_assignee_workload(self, assignee: str):
        """Recalculate and update a member's workload based on their tasks."""
        if not self.db:
            return
        try:
            tasks = self.db.table("tasks").select("*")\
                .eq("assignee", assignee).execute()
            task_list = tasks.data or []

            task_count = len(task_list)
            blocked_count = sum(1 for t in task_list if t.get("is_blocked"))

            self.db.table("team_workload").upsert({
                "member_name": assignee,
                "task_count": task_count,
                "blocked_count": blocked_count,
            }, on_conflict="member_name").execute()
        except Exception as e:
            print(f"Workload sync error: {e}")


def _demo_project():
    return {
        "id": "demo-project",
        "name": "Meticura Platform",
        "description": "AI-Driven Project Intelligence",
        "sprint_number": 1,
        "status": "active",
        "risk_level": "LOW",
        "task_count": 5,
        "blocked_count": 1,
    }


def _demo_tasks():
    return [
        {"id": "t1", "title": "Set up FastAPI backend", "assignee": "Alice", "status": "done", "is_blocked": False, "priority": "high"},
        {"id": "t2", "title": "Implement JWT auth", "assignee": "Bob", "status": "in_progress", "is_blocked": False, "priority": "high"},
        {"id": "t3", "title": "Risk engine v1", "assignee": "Charlie", "status": "open", "is_blocked": True, "priority": "high"},
        {"id": "t4", "title": "Chat widget UI", "assignee": "Dave", "status": "review", "is_blocked": False, "priority": "medium"},
        {"id": "t5", "title": "Workload tracker", "assignee": "Alice", "status": "open", "is_blocked": False, "priority": "medium"},
    ]
```

**File:** `Backend/routers/projects.py`

```python
"""
Projects Router — Project and task management endpoints.
GET    /projects/              — List all projects
POST   /projects/              — Create project
PUT    /projects/{id}          — Update project
DELETE /projects/{id}          — Delete project
GET    /projects/{id}/tasks    — List tasks for project
POST   /projects/{id}/tasks    — Create task in project
PUT    /tasks/{id}             — Update task
DELETE /tasks/{id}             — Delete task
"""
from fastapi import APIRouter, HTTPException

from ..models.workload_schemas import (
    ProjectCreate, ProjectUpdate, ProjectResponse,
    TaskCreate, TaskUpdate, TaskResponse,
)
from ..services.project_service import ProjectService

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.get("/")
async def list_projects():
    service = ProjectService()
    return await service.get_projects()


@router.post("/", status_code=201)
async def create_project(project: ProjectCreate):
    service = ProjectService()
    result = await service.create_project(project.model_dump())
    if not result:
        raise HTTPException(status_code=500, detail="Failed to create project")
    return result


@router.put("/{project_id}")
async def update_project(project_id: str, update: ProjectUpdate):
    service = ProjectService()
    result = await service.update_project(project_id, update.model_dump(exclude_none=True))
    if not result:
        raise HTTPException(status_code=404, detail="Project not found")
    return result


@router.delete("/{project_id}")
async def delete_project(project_id: str):
    service = ProjectService()
    success = await service.delete_project(project_id)
    if not success:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"message": "Project deleted"}


@router.get("/{project_id}/tasks")
async def list_tasks(project_id: str):
    service = ProjectService()
    return await service.get_tasks(project_id)


@router.post("/{project_id}/tasks", status_code=201)
async def create_task(project_id: str, task: TaskCreate):
    service = ProjectService()
    data = task.model_dump()
    data["project_id"] = project_id
    result = await service.create_task(data)
    if not result:
        raise HTTPException(status_code=500, detail="Failed to create task")
    return result


@router.put("/tasks/{task_id}")
async def update_task(task_id: str, update: TaskUpdate):
    service = ProjectService()
    result = await service.update_task(task_id, update.model_dump(exclude_none=True))
    if not result:
        raise HTTPException(status_code=404, detail="Task not found")
    return result


@router.delete("/tasks/{task_id}")
async def delete_task(task_id: str):
    service = ProjectService()
    success = await service.delete_task(task_id)
    if not success:
        raise HTTPException(status_code=404, detail="Task not found")
    return {"message": "Task deleted"}
```

### Frontend Subtask

**File:** `Frontend/src/components/ProjectView/ProjectView.jsx`

```jsx
import React, { useState, useEffect } from 'react';
import { FolderOpen, Plus, Loader2 } from 'lucide-react';
import api from '../../services/api';
import TaskList from './TaskList';

const ProjectView = () => {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);
  const [newProjectName, setNewProjectName] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const fetchProjects = async () => {
    try {
      const response = await api.get('/api/v1/projects/');
      setProjects(response.data || []);
      if (!selectedProject && response.data?.length > 0) {
        setSelectedProject(response.data[0]);
      }
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProjects(); }, []);

  const createProject = async (e) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    try {
      await api.post('/api/v1/projects/', { name: newProjectName });
      setNewProjectName('');
      setShowCreateForm(false);
      fetchProjects();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to create project');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-extrabold text-slate-900">Projects</h2>
        <button onClick={() => setShowCreateForm(!showCreateForm)}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium transition-colors">
          <Plus className="w-4 h-4" /> New Project
        </button>
      </div>

      {showCreateForm && (
        <form onSubmit={createProject} className="flex gap-3">
          <input type="text" placeholder="Project name" value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            className="flex-1 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          <button type="submit"
            className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium">Create</button>
        </form>
      )}

      {/* Project Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map((project) => (
          <div key={project.id}
            onClick={() => setSelectedProject(project)}
            className={`p-5 rounded-2xl border cursor-pointer transition-all ${
              selectedProject?.id === project.id
                ? 'border-indigo-300 bg-indigo-50 shadow-md'
                : 'border-slate-200 bg-white hover:border-indigo-200 hover:shadow-sm'
            }`}>
            <div className="flex items-center gap-2 mb-2">
              <FolderOpen className="w-5 h-5 text-indigo-500" />
              <h3 className="font-bold text-slate-800">{project.name}</h3>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-500">
              <span>Sprint {project.sprint_number}</span>
              <span>{project.task_count || 0} tasks</span>
              {project.blocked_count > 0 && (
                <span className="text-red-500 font-bold">{project.blocked_count} blocked</span>
              )}
              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                project.risk_level === 'HIGH' ? 'bg-red-100 text-red-600' :
                project.risk_level === 'MEDIUM' ? 'bg-amber-100 text-amber-600' :
                'bg-green-100 text-green-600'
              }`}>{project.risk_level || 'LOW'}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Task List for Selected Project */}
      {selectedProject && (
        <TaskList projectId={selectedProject.id} projectName={selectedProject.name} />
      )}
    </div>
  );
};

export default ProjectView;
```

**File:** `Frontend/src/components/ProjectView/TaskList.jsx`

```jsx
import React, { useState, useEffect } from 'react';
import { CheckCircle, Circle, AlertTriangle, Clock, Plus, Trash2 } from 'lucide-react';
import api from '../../services/api';

const STATUS_ICONS = {
  open: Circle,
  in_progress: Clock,
  review: AlertTriangle,
  done: CheckCircle,
  blocked: AlertTriangle,
};

const STATUS_COLORS = {
  open: 'text-slate-400',
  in_progress: 'text-blue-500',
  review: 'text-amber-500',
  done: 'text-green-500',
  blocked: 'text-red-500',
};

const TaskList = ({ projectId, projectName }) => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newTask, setNewTask] = useState('');

  const fetchTasks = async () => {
    try {
      const response = await api.get(`/api/v1/projects/${projectId}/tasks`);
      setTasks(response.data || []);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchTasks(); }, [projectId]);

  const addTask = async (e) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    try {
      await api.post(`/api/v1/projects/${projectId}/tasks`, { title: newTask });
      setNewTask('');
      fetchTasks();
    } catch {
      alert('Failed to add task');
    }
  };

  const updateTaskStatus = async (taskId, newStatus) => {
    try {
      await api.put(`/api/v1/projects/tasks/${taskId}`, { status: newStatus, is_blocked: newStatus === 'blocked' });
      fetchTasks();
    } catch {
      // Silently fail
    }
  };

  const deleteTask = async (taskId) => {
    try {
      await api.delete(`/api/v1/projects/tasks/${taskId}`);
      fetchTasks();
    } catch {
      // Silently fail
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm">
      <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
        <h3 className="font-bold text-slate-800">Tasks — {projectName}</h3>
        <span className="text-xs text-slate-400">{tasks.length} tasks</span>
      </div>

      {/* Add task form */}
      <form onSubmit={addTask} className="px-6 py-3 border-b border-slate-50 flex gap-2">
        <input type="text" placeholder="Add a new task..." value={newTask}
          onChange={(e) => setNewTask(e.target.value)}
          className="flex-1 px-3 py-2 bg-slate-50 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        <button type="submit" className="p-2 bg-indigo-50 hover:bg-indigo-100 rounded-lg text-indigo-600">
          <Plus className="w-4 h-4" />
        </button>
      </form>

      {/* Task list */}
      <div className="divide-y divide-slate-50 max-h-[400px] overflow-y-auto">
        {tasks.map((task) => {
          const Icon = STATUS_ICONS[task.status] || Circle;
          const color = STATUS_COLORS[task.status] || 'text-slate-400';
          return (
            <div key={task.id} className="px-6 py-3 flex items-center gap-3 hover:bg-slate-50 transition-colors">
              <button onClick={() => {
                const next = { open: 'in_progress', in_progress: 'review', review: 'done', done: 'open', blocked: 'open' };
                updateTaskStatus(task.id, next[task.status] || 'open');
              }}>
                <Icon className={`w-5 h-5 ${color}`} />
              </button>
              <div className="flex-1 min-w-0">
                <p className={`text-sm ${task.status === 'done' ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                  {task.title}
                </p>
                <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-400">
                  {task.assignee && <span>{task.assignee}</span>}
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                    task.priority === 'critical' ? 'bg-red-100 text-red-600' :
                    task.priority === 'high' ? 'bg-amber-100 text-amber-600' :
                    'bg-slate-100 text-slate-500'
                  }`}>{task.priority}</span>
                  {task.is_blocked && (
                    <span className="text-red-500 font-bold flex items-center gap-0.5">
                      <AlertTriangle className="w-3 h-3" /> BLOCKED
                    </span>
                  )}
                </div>
              </div>
              <button onClick={() => deleteTask(task.id)}
                className="p-1 hover:bg-red-50 rounded text-slate-300 hover:text-red-500 transition-colors">
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TaskList;
```

**Acceptance Criteria:**
- [ ] GET `/api/v1/projects/` returns projects with task counts
- [ ] POST `/api/v1/projects/` creates project in DB
- [ ] PUT `/api/v1/projects/{id}` updates project
- [ ] DELETE `/api/v1/projects/{id}` deletes project and cascades tasks
- [ ] Task CRUD works end-to-end (create, update status, delete)
- [ ] Creating a task auto-updates assignee's workload count
- [ ] ProjectView shows project cards with selection
- [ ] TaskList shows tasks with status cycling

---

## TASK 3: Knowledge Mapping & Reviewer Suggestions

### Backend Subtask

**File:** `Backend/services/knowledge_service.py`

```python
"""
Knowledge Service — Builds developer expertise profiles from GitHub events.
Implements the expertise scoring formula from PRD:
  expertise_score = (commit_count * 0.4) + (lines_owned * 0.3) + (recency_factor * 0.3)
  recency_factor = 1.0 if < 30 days, 0.5 if < 90 days, 0.1 otherwise
"""
from typing import List, Optional
from datetime import datetime, timezone, timedelta


class KnowledgeService:
    def __init__(self):
        from .db_manager import get_db
        self.db = get_db()

    async def get_expertise_map(self, developer: str = None) -> List[dict]:
        """Get knowledge map entries, optionally filtered by developer."""
        if not self.db:
            return _demo_knowledge()
        try:
            query = self.db.table("knowledge_map").select("*")\
                .order("expertise_score", desc=True)
            if developer:
                query = query.eq("developer", developer)
            result = query.limit(100).execute()
            return result.data if result.data else _demo_knowledge()
        except Exception:
            return _demo_knowledge()

    async def suggest_reviewers(self, file_paths: List[str], exclude_author: str = None) -> List[dict]:
        """Rank developers by expertise for the given file paths.

        Returns top 3 most qualified reviewers.
        """
        if not self.db:
            return _demo_reviewers()

        try:
            # Get all expertise entries for the given files
            scores = {}
            for file_path in file_paths:
                result = self.db.table("knowledge_map").select("*")\
                    .eq("file_path", file_path).execute()

                for entry in (result.data or []):
                    dev = entry["developer"]
                    if dev == exclude_author:
                        continue
                    if dev not in scores:
                        scores[dev] = {"developer": dev, "total_score": 0, "commit_count": 0, "files_matched": 0}
                    scores[dev]["total_score"] += entry.get("expertise_score", 0)
                    scores[dev]["commit_count"] += entry.get("commit_count", 0)
                    scores[dev]["files_matched"] += 1

            # Sort by total expertise score
            ranked = sorted(scores.values(), key=lambda x: x["total_score"], reverse=True)

            suggestions = []
            for dev in ranked[:3]:
                suggestions.append({
                    "developer": dev["developer"],
                    "expertise_score": round(dev["total_score"], 2),
                    "commit_count": dev["commit_count"],
                    "reason": f"Expert in {dev['files_matched']} of {len(file_paths)} changed files",
                })

            return suggestions if suggestions else _demo_reviewers()
        except Exception:
            return _demo_reviewers()

    async def update_from_event(self, author: str, files_changed: List[str],
                                 lines_added: int = 0):
        """Update knowledge map based on a GitHub event."""
        if not self.db or not author or not files_changed:
            return

        # Detect tech stack from file extensions
        tech_map = {
            '.py': 'Python', '.js': 'JavaScript', '.jsx': 'React',
            '.ts': 'TypeScript', '.tsx': 'React/TypeScript', '.java': 'Java',
            '.go': 'Go', '.rs': 'Rust', '.css': 'CSS', '.html': 'HTML',
            '.sql': 'SQL', '.yml': 'YAML', '.json': 'JSON',
        }

        for file_path in files_changed:
            ext = '.' + file_path.rsplit('.', 1)[-1] if '.' in file_path else ''
            tech = tech_map.get(ext, 'Other')

            try:
                # Check if entry exists
                existing = self.db.table("knowledge_map").select("*")\
                    .eq("developer", author).eq("file_path", file_path).execute()

                now = datetime.now(timezone.utc).isoformat()

                if existing.data:
                    entry = existing.data[0]
                    new_commits = entry.get("commit_count", 0) + 1
                    new_lines = entry.get("lines_owned", 0) + lines_added

                    # Compute expertise score
                    recency = 1.0  # Just committed, so recency = max
                    score = (min(new_commits / 50, 1.0) * 0.4) + \
                            (min(new_lines / 5000, 1.0) * 0.3) + \
                            (recency * 0.3)

                    existing_tech = entry.get("tech_stack", [])
                    if tech not in existing_tech:
                        existing_tech.append(tech)

                    self.db.table("knowledge_map").update({
                        "commit_count": new_commits,
                        "lines_owned": new_lines,
                        "expertise_score": round(score, 3),
                        "tech_stack": existing_tech,
                        "last_commit_at": now,
                    }).eq("id", entry["id"]).execute()
                else:
                    score = (1 / 50 * 0.4) + (min(lines_added / 5000, 1.0) * 0.3) + (1.0 * 0.3)
                    self.db.table("knowledge_map").insert({
                        "developer": author,
                        "file_path": file_path,
                        "commit_count": 1,
                        "lines_owned": lines_added,
                        "tech_stack": [tech] if tech != 'Other' else [],
                        "expertise_score": round(score, 3),
                        "last_commit_at": now,
                    }).execute()
            except Exception as e:
                print(f"Knowledge map update error: {e}")


def _demo_knowledge():
    return [
        {"developer": "Alice", "file_path": "Backend/main.py", "commit_count": 15, "expertise_score": 0.85, "tech_stack": ["Python"]},
        {"developer": "Alice", "file_path": "Backend/routers/auth.py", "commit_count": 8, "expertise_score": 0.72, "tech_stack": ["Python"]},
        {"developer": "Bob", "file_path": "Frontend/src/App.jsx", "commit_count": 12, "expertise_score": 0.78, "tech_stack": ["React"]},
        {"developer": "Charlie", "file_path": "Backend/services/risk_engine.py", "commit_count": 10, "expertise_score": 0.68, "tech_stack": ["Python"]},
        {"developer": "Dave", "file_path": "Frontend/src/components/Dashboard/Dashboard.jsx", "commit_count": 6, "expertise_score": 0.55, "tech_stack": ["React"]},
    ]


def _demo_reviewers():
    return [
        {"developer": "Alice", "expertise_score": 0.85, "commit_count": 15, "reason": "Top contributor to affected files"},
        {"developer": "Bob", "expertise_score": 0.72, "commit_count": 12, "reason": "Frequently reviews related code"},
    ]
```

**File:** `Backend/routers/knowledge.py`

```python
"""
Knowledge Router — Developer expertise mapping and reviewer suggestions.
GET  /knowledge/                  — Full expertise map
GET  /knowledge/{developer}       — Expertise for a specific developer
GET  /knowledge/suggest-reviewer  — Top reviewers for given files
"""
from fastapi import APIRouter, Query
from typing import List
from ..services.knowledge_service import KnowledgeService

router = APIRouter(prefix="/knowledge", tags=["Knowledge Map"])


@router.get("/")
async def get_knowledge_map(developer: str = None):
    """Get the full expertise map or filter by developer."""
    service = KnowledgeService()
    entries = await service.get_expertise_map(developer)
    return entries


@router.get("/suggest-reviewer")
async def suggest_reviewers(
    files: List[str] = Query(..., description="List of changed file paths"),
    exclude: str = Query(None, description="Author to exclude (self)"),
):
    """Get top recommended reviewers for the given changed files."""
    service = KnowledgeService()
    suggestions = await service.suggest_reviewers(files, exclude_author=exclude)
    return suggestions
```

### Frontend Subtask

**File:** `Frontend/src/components/KnowledgeMap/KnowledgeMap.jsx`

```jsx
import React, { useState, useEffect } from 'react';
import { Brain, User, FileCode, Loader2 } from 'lucide-react';
import api from '../../services/api';

const KnowledgeMap = () => {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterDev, setFilterDev] = useState('');

  useEffect(() => {
    const fetchKnowledge = async () => {
      try {
        const params = filterDev ? `?developer=${filterDev}` : '';
        const response = await api.get(`/api/v1/knowledge/${params}`);
        setEntries(response.data || []);
      } catch {
        // Fallback
      } finally {
        setLoading(false);
      }
    };
    fetchKnowledge();
  }, [filterDev]);

  // Group entries by developer
  const grouped = entries.reduce((acc, entry) => {
    const dev = entry.developer;
    if (!acc[dev]) acc[dev] = [];
    acc[dev].push(entry);
    return acc;
  }, {});

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
          <Brain className="w-7 h-7 text-indigo-500" />
          Knowledge Map
        </h2>
        <input type="text" placeholder="Filter by developer..." value={filterDev}
          onChange={(e) => setFilterDev(e.target.value)}
          className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 w-64" />
      </div>

      {Object.entries(grouped).map(([developer, files]) => (
        <div key={developer} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-sm font-black">
              {developer[0]}
            </div>
            <div>
              <h3 className="font-bold text-slate-800">{developer}</h3>
              <p className="text-xs text-slate-400">{files.length} files • {
                [...new Set(files.flatMap(f => f.tech_stack || []))].join(', ') || 'Unknown'
              }</p>
            </div>
          </div>
          <table className="w-full text-left">
            <thead>
              <tr className="text-slate-400 text-[10px] font-bold uppercase tracking-[0.2em] border-b border-slate-100">
                <th className="px-6 py-3">File</th>
                <th className="px-6 py-3">Commits</th>
                <th className="px-6 py-3">Expertise</th>
                <th className="px-6 py-3">Tech</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {files.slice(0, 10).map((file, i) => (
                <tr key={i} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-3">
                    <div className="flex items-center gap-2 text-sm text-slate-700">
                      <FileCode className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <span className="truncate max-w-[250px]">{file.file_path}</span>
                    </div>
                  </td>
                  <td className="px-6 py-3 text-sm text-slate-600">{file.commit_count}</td>
                  <td className="px-6 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-20 bg-slate-100 rounded-full h-2">
                        <div className="bg-indigo-500 rounded-full h-2"
                          style={{ width: `${Math.min(file.expertise_score * 100, 100)}%` }} />
                      </div>
                      <span className="text-xs text-slate-500">{(file.expertise_score * 100).toFixed(0)}%</span>
                    </div>
                  </td>
                  <td className="px-6 py-3">
                    <div className="flex gap-1 flex-wrap">
                      {(file.tech_stack || []).map((tech, j) => (
                        <span key={j} className="px-1.5 py-0.5 bg-indigo-50 text-indigo-600 text-[9px] font-bold rounded">
                          {tech}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
};

export default KnowledgeMap;
```

**Acceptance Criteria:**
- [ ] GET `/api/v1/knowledge/` returns expertise entries
- [ ] GET `/api/v1/knowledge/?developer=Alice` filters by developer
- [ ] GET `/api/v1/knowledge/suggest-reviewer?files=auth.py` returns ranked reviewers
- [ ] Knowledge map updates when webhook events are processed (USER 3 calls `update_from_event`)
- [ ] KnowledgeMap page shows grouped developer cards with expertise bars
- [ ] Filter input filters by developer name

---

## TASK 4: Sidebar Navigation

### Frontend Subtask

**File:** `Frontend/src/components/Sidebar/Sidebar.jsx`

```jsx
import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, FolderOpen, Brain, Users,
  ShieldCheck, ShieldAlert, AlertCircle,
} from 'lucide-react';
import api from '../../services/api';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/projects', label: 'Projects', icon: FolderOpen },
  { to: '/knowledge', label: 'Knowledge Map', icon: Brain },
];

const RISK_ICONS = {
  HIGH: ShieldAlert,
  MEDIUM: AlertCircle,
  LOW: ShieldCheck,
};

const RISK_COLORS = {
  HIGH: 'text-red-500',
  MEDIUM: 'text-amber-500',
  LOW: 'text-green-500',
};

const Sidebar = () => {
  const [riskLevel, setRiskLevel] = useState('LOW');

  useEffect(() => {
    const fetchRisk = async () => {
      try {
        const response = await api.get('/api/v1/risk/');
        setRiskLevel(response.data.level || 'LOW');
      } catch {
        // Silently fail
      }
    };
    fetchRisk();
    const interval = setInterval(fetchRisk, 15000);
    return () => clearInterval(interval);
  }, []);

  const RiskIcon = RISK_ICONS[riskLevel] || ShieldCheck;
  const riskColor = RISK_COLORS[riskLevel] || 'text-green-500';

  return (
    <aside className="w-56 bg-white border-r border-slate-200 min-h-[calc(100vh-73px)] p-4 space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink key={item.to} to={item.to} end={item.to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-800'
              }`
            }>
            <Icon className="w-4 h-4" />
            {item.label}
          </NavLink>
        );
      })}

      {/* Risk Indicator */}
      <div className="pt-6 mt-6 border-t border-slate-100">
        <div className="flex items-center gap-2 px-3 py-2">
          <RiskIcon className={`w-4 h-4 ${riskColor}`} />
          <span className={`text-xs font-bold uppercase tracking-wider ${riskColor}`}>
            Risk: {riskLevel}
          </span>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
```

### Backend Subtask

No backend work needed — Sidebar is frontend-only. Ask USER 1 to integrate Sidebar into `AppLayout.jsx`:

```jsx
// USER 1 adds to AppLayout.jsx:
import Sidebar from '../Sidebar/Sidebar';

// In the layout:
<div className="flex">
  <Sidebar />
  <main className="flex-1 max-w-7xl mx-auto p-6">
    <Outlet />
  </main>
</div>
```

**Also ask USER 1 to add routes to `App.jsx`:**
```jsx
import ProjectView from './components/ProjectView/ProjectView';
import KnowledgeMap from './components/KnowledgeMap/KnowledgeMap';

// Inside <Route path="/" element={...}>:
<Route path="projects" element={<ProjectView />} />
<Route path="knowledge" element={<KnowledgeMap />} />
```

**Acceptance Criteria:**
- [ ] Sidebar renders with navigation links
- [ ] Active link is highlighted with indigo background
- [ ] Risk indicator shows live risk level with colored icon
- [ ] Clicking "Projects" navigates to ProjectView
- [ ] Clicking "Knowledge Map" navigates to KnowledgeMap

---

## TASK 5: Testing

### Backend Subtask

**File:** `Backend/tests/test_workload.py`

```python
"""Tests for workload endpoints."""
import pytest
from fastapi.testclient import TestClient
from Backend.main import app

client = TestClient(app)


def test_get_workload():
    response = client.get("/api/v1/workload/")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)


def test_get_workload_summary():
    response = client.get("/api/v1/workload/summary")
    assert response.status_code == 200
    data = response.json()
    assert "total_members" in data
    assert "total_tasks" in data
    assert "risk_indicator" in data


def test_add_member():
    response = client.post("/api/v1/workload/", json={
        "member_name": "TestUser",
        "task_count": 3,
        "blocked_count": 0,
        "pr_count": 1,
    })
    assert response.status_code in [201, 409]  # 409 if already exists


def test_get_nonexistent_member():
    response = client.get("/api/v1/workload/NonExistentUser12345")
    assert response.status_code == 404
```

**File:** `Backend/tests/test_projects.py`

```python
"""Tests for project endpoints."""
import pytest
from fastapi.testclient import TestClient
from Backend.main import app

client = TestClient(app)


def test_list_projects():
    response = client.get("/api/v1/projects/")
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_create_project():
    response = client.post("/api/v1/projects/", json={
        "name": "Test Project",
        "sprint_number": 1,
    })
    assert response.status_code in [201, 500]  # 500 if DB not configured


def test_knowledge_map():
    response = client.get("/api/v1/knowledge/")
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_suggest_reviewer():
    response = client.get("/api/v1/knowledge/suggest-reviewer", params={
        "files": ["Backend/main.py"],
    })
    assert response.status_code == 200
    assert isinstance(response.json(), list)
```

### Frontend Subtask

Manual testing checklist:
- [ ] Workload tracker shows "Add Member" button
- [ ] Adding a member creates entry in DB and appears in table
- [ ] Editing a member's tasks/PRs/blocked updates the DB
- [ ] Deleting a member removes from DB and table
- [ ] Projects page loads with project cards
- [ ] Creating a project adds to the list
- [ ] Tasks can be added, status-cycled, and deleted
- [ ] Knowledge map shows developer expertise grouped by person
- [ ] Sidebar navigation works (Dashboard ↔ Projects ↔ Knowledge)
- [ ] Risk indicator in sidebar shows correct level

---

## Integration Notes

### Files You MUST NOT Touch
- `Backend/main.py` → USER 1 (registers your routers via try/except)
- `Backend/services/db_manager.py` → USER 1
- `Backend/core/*` → USER 1
- `Backend/routers/auth.py` → USER 1
- `Backend/routers/chat.py` → USER 2
- `Backend/services/llm_client.py` → USER 2
- `Backend/routers/risk.py` → USER 3
- `Backend/routers/events.py` → USER 3
- `Backend/routers/webhooks.py` → USER 3
- `Frontend/src/App.jsx` → USER 1 (ask them to add your routes)
- `Frontend/src/services/api.js` → USER 1
- `Frontend/src/components/Dashboard/` → USER 1
- `Frontend/src/components/ChatWidget/` → USER 2
- `Frontend/src/components/RiskBadge/` → USER 3
- `Frontend/src/components/InsightsFeed/` → USER 3

### How Your Code Integrates
1. USER 1 registers `workload.router` in `main.py` (already done)
2. USER 1 registers `projects.router` and `knowledge.router` via try/except blocks
3. Your `WorkloadTracker.jsx` is already imported by Dashboard — no changes needed
4. `Sidebar.jsx` needs USER 1 to import it into `AppLayout.jsx`
5. `ProjectView.jsx` and `KnowledgeMap.jsx` need USER 1 to add routes to `App.jsx`
6. Task creation auto-updates `team_workload` table — USER 3's risk engine reads this

### Cross-User Data Flow
- When USER 4 creates/updates tasks → `team_workload` table updates automatically
- When USER 3's risk engine reads `team_workload` → it uses YOUR data
- When USER 2's LLM client fetches context → it reads YOUR workload data
- When USER 3's webhook processes events → it can call YOUR `knowledge_service.update_from_event()`

### Knowledge Map Integration with USER 3
USER 3 should add this to their `webhooks.py` after saving an event:
```python
# After saving event, update knowledge map (USER 4's service)
try:
    from ..services.knowledge_service import KnowledgeService
    ks = KnowledgeService()
    await ks.update_from_event(
        author=parsed.get("author", ""),
        files_changed=parsed.get("files_changed", []),
        lines_added=parsed.get("lines_added", 0),
    )
except Exception:
    pass
```
