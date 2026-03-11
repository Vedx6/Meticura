"""Project service for project/task CRUD with workload synchronization."""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
from typing import Dict, List, Optional
from uuid import uuid4

from .db_manager import get_db
from .workload_service import sync_demo_member_workload


_DEMO_PROJECTS: List[Dict] = [
    {
        "id": "demo-project",
        "name": "Meticura Platform",
        "description": "AI-Driven Project Intelligence",
        "repository_url": None,
        "sprint_number": 1,
        "status": "active",
        "risk_level": "LOW",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
]

_DEMO_TASKS: List[Dict] = [
    {
        "id": "t1",
        "title": "Set up FastAPI backend",
        "description": None,
        "assignee": "Alice",
        "status": "done",
        "is_blocked": False,
        "priority": "high",
        "project_id": "demo-project",
    },
    {
        "id": "t2",
        "title": "Implement JWT auth",
        "description": None,
        "assignee": "Bob",
        "status": "in_progress",
        "is_blocked": False,
        "priority": "high",
        "project_id": "demo-project",
    },
    {
        "id": "t3",
        "title": "Risk engine v1",
        "description": None,
        "assignee": "Charlie",
        "status": "blocked",
        "is_blocked": True,
        "priority": "high",
        "project_id": "demo-project",
    },
]


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _resolve_db():
    try:
        db = get_db()
        if db is not None:
            return db
    except Exception:
        pass

    try:
        from .database import SupabaseService

        service = SupabaseService()
        if service.client is not None:
            return service.get_client()
    except Exception:
        pass

    return None


def _enrich_projects(projects: List[Dict], tasks: List[Dict]) -> List[Dict]:
    counts: Dict[str, Dict[str, int]] = {}
    for task in tasks:
        project_id = task.get("project_id")
        if not project_id:
            continue
        if project_id not in counts:
            counts[project_id] = {"task_count": 0, "blocked_count": 0}
        counts[project_id]["task_count"] += 1
        if task.get("is_blocked"):
            counts[project_id]["blocked_count"] += 1

    enriched = []
    for project in projects:
        project_id = project.get("id")
        aggregate = counts.get(project_id, {"task_count": 0, "blocked_count": 0})
        item = dict(project)
        item["task_count"] = aggregate["task_count"]
        item["blocked_count"] = aggregate["blocked_count"]
        enriched.append(item)
    return enriched


class ProjectService:
    def __init__(self):
        self.db = _resolve_db()

    async def get_projects(self) -> List[Dict]:
        if not self.db:
            return _enrich_projects(deepcopy(_DEMO_PROJECTS), deepcopy(_DEMO_TASKS))

        try:
            projects_result = self.db.table("projects").select("*").order("created_at", desc=True).execute()
            projects = projects_result.data or []
            if not projects:
                return _enrich_projects(deepcopy(_DEMO_PROJECTS), deepcopy(_DEMO_TASKS))

            task_result = self.db.table("tasks").select("id,project_id,is_blocked").execute()
            tasks = task_result.data or []
            return _enrich_projects(projects, tasks)
        except Exception:
            return _enrich_projects(deepcopy(_DEMO_PROJECTS), deepcopy(_DEMO_TASKS))

    async def create_project(self, data: Dict) -> Optional[Dict]:
        payload = {
            "name": data.get("name"),
            "description": data.get("description"),
            "repository_url": data.get("repository_url"),
            "sprint_number": int(data.get("sprint_number", 1) or 1),
            "status": data.get("status", "active"),
            "risk_level": data.get("risk_level", "LOW"),
        }

        if not self.db:
            project = {
                "id": uuid4().hex,
                **payload,
                "created_at": _now_iso(),
                "updated_at": _now_iso(),
                "task_count": 0,
                "blocked_count": 0,
            }
            _DEMO_PROJECTS.append(project)
            return deepcopy(project)

        try:
            result = self.db.table("projects").insert(payload).execute()
            if not result.data:
                return None
            project = dict(result.data[0])
            project["task_count"] = 0
            project["blocked_count"] = 0
            return project
        except Exception:
            return None

    async def update_project(self, project_id: str, data: Dict) -> Optional[Dict]:
        update_data = {key: value for key, value in data.items() if value is not None}

        if not self.db:
            for project in _DEMO_PROJECTS:
                if project.get("id") == project_id:
                    project.update(update_data)
                    project["updated_at"] = _now_iso()
                    projects = _enrich_projects([deepcopy(project)], deepcopy(_DEMO_TASKS))
                    return projects[0]
            return None

        try:
            result = self.db.table("projects").update(update_data).eq("id", project_id).execute()
            if not result.data:
                return None
            project = dict(result.data[0])
            tasks = await self.get_tasks(project_id)
            project["task_count"] = len(tasks)
            project["blocked_count"] = sum(1 for task in tasks if task.get("is_blocked"))
            return project
        except Exception:
            return None

    async def delete_project(self, project_id: str) -> bool:
        if not self.db:
            project_exists = any(project.get("id") == project_id for project in _DEMO_PROJECTS)
            if not project_exists:
                return False

            impacted_assignees = {
                task.get("assignee")
                for task in _DEMO_TASKS
                if task.get("project_id") == project_id and task.get("assignee")
            }

            _DEMO_PROJECTS[:] = [project for project in _DEMO_PROJECTS if project.get("id") != project_id]
            _DEMO_TASKS[:] = [task for task in _DEMO_TASKS if task.get("project_id") != project_id]

            for assignee in impacted_assignees:
                await self._update_assignee_workload(assignee)
            return True

        try:
            task_result = self.db.table("tasks").select("assignee").eq("project_id", project_id).execute()
            impacted_assignees = {
                row.get("assignee") for row in (task_result.data or []) if row.get("assignee")
            }

            self.db.table("tasks").delete().eq("project_id", project_id).execute()
            result = self.db.table("projects").delete().eq("id", project_id).execute()

            for assignee in impacted_assignees:
                await self._update_assignee_workload(assignee)

            return bool(result.data)
        except Exception:
            return False

    async def get_tasks(self, project_id: Optional[str] = None) -> List[Dict]:
        if not self.db:
            if project_id:
                return [deepcopy(task) for task in _DEMO_TASKS if task.get("project_id") == project_id]
            return deepcopy(_DEMO_TASKS)

        try:
            query = self.db.table("tasks").select("*").order("created_at", desc=True)
            if project_id:
                query = query.eq("project_id", project_id)
            result = query.execute()
            data = result.data or []
            if not data and not project_id:
                return deepcopy(_DEMO_TASKS)
            return data
        except Exception:
            return deepcopy(_DEMO_TASKS)

    async def create_task(self, data: Dict) -> Optional[Dict]:
        payload = {
            "title": data.get("title"),
            "description": data.get("description"),
            "assignee": data.get("assignee"),
            "status": data.get("status", "open"),
            "is_blocked": bool(data.get("is_blocked", False)),
            "priority": data.get("priority", "medium"),
            "project_id": data.get("project_id"),
        }

        if not self.db:
            task = {
                "id": uuid4().hex,
                **payload,
                "created_at": _now_iso(),
                "updated_at": _now_iso(),
            }
            _DEMO_TASKS.append(task)
            if task.get("assignee"):
                await self._update_assignee_workload(task["assignee"])
            return deepcopy(task)

        try:
            result = self.db.table("tasks").insert(payload).execute()
            task = result.data[0] if result.data else None
            if task and task.get("assignee"):
                await self._update_assignee_workload(task["assignee"])
            return task
        except Exception:
            return None

    async def update_task(self, task_id: str, data: Dict) -> Optional[Dict]:
        update_data = {key: value for key, value in data.items() if value is not None}

        if not self.db:
            for task in _DEMO_TASKS:
                if task.get("id") != task_id:
                    continue
                old_assignee = task.get("assignee")
                task.update(update_data)
                task["updated_at"] = _now_iso()
                new_assignee = task.get("assignee")

                if old_assignee:
                    await self._update_assignee_workload(old_assignee)
                if new_assignee and new_assignee != old_assignee:
                    await self._update_assignee_workload(new_assignee)
                return deepcopy(task)
            return None

        try:
            previous = self.db.table("tasks").select("assignee").eq("id", task_id).limit(1).execute()
            old_assignee = previous.data[0].get("assignee") if previous.data else None

            result = self.db.table("tasks").update(update_data).eq("id", task_id).execute()
            task = result.data[0] if result.data else None
            if not task:
                return None

            new_assignee = task.get("assignee")
            if old_assignee:
                await self._update_assignee_workload(old_assignee)
            if new_assignee and new_assignee != old_assignee:
                await self._update_assignee_workload(new_assignee)

            return task
        except Exception:
            return None

    async def delete_task(self, task_id: str) -> bool:
        if not self.db:
            for index, task in enumerate(_DEMO_TASKS):
                if task.get("id") == task_id:
                    assignee = task.get("assignee")
                    _DEMO_TASKS.pop(index)
                    if assignee:
                        await self._update_assignee_workload(assignee)
                    return True
            return False

        try:
            task_result = self.db.table("tasks").select("assignee").eq("id", task_id).limit(1).execute()
            assignee = task_result.data[0].get("assignee") if task_result.data else None

            result = self.db.table("tasks").delete().eq("id", task_id).execute()
            if assignee:
                await self._update_assignee_workload(assignee)
            return bool(result.data)
        except Exception:
            return False

    async def _update_assignee_workload(self, assignee: str) -> None:
        assignee = (assignee or "").strip()
        if not assignee:
            return

        if not self.db:
            task_list = [task for task in _DEMO_TASKS if (task.get("assignee") or "").strip() == assignee]
            task_count = len(task_list)
            blocked_count = sum(1 for task in task_list if task.get("is_blocked"))
            sync_demo_member_workload(assignee, task_count, blocked_count)
            return

        try:
            tasks = self.db.table("tasks").select("id,is_blocked").eq("assignee", assignee).execute()
            task_list = tasks.data or []
            task_count = len(task_list)
            blocked_count = sum(1 for task in task_list if task.get("is_blocked"))

            existing = (
                self.db.table("team_workload")
                .select("member_name,pr_count,expertise_score")
                .eq("member_name", assignee)
                .limit(1)
                .execute()
            )
            previous = existing.data[0] if existing.data else {}

            self.db.table("team_workload").upsert(
                {
                    "member_name": assignee,
                    "task_count": task_count,
                    "blocked_count": blocked_count,
                    "pr_count": previous.get("pr_count", 0),
                    "expertise_score": previous.get("expertise_score", 0.0),
                },
                on_conflict="member_name",
            ).execute()
        except Exception:
            return
