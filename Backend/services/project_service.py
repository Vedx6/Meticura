"""Project service for project/task CRUD with workload synchronization."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Dict, List, Optional

from .db_manager import get_db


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
    def __init__(self, org_id: str = None):
        self.db = _resolve_db()
        self.org_id = org_id

    async def get_projects(self) -> List[Dict]:
        if not self.db:
            return []

        try:
            query = self.db.table("projects").select("*").order("created_at", desc=True)
            if self.org_id:
                query = query.eq("org_id", self.org_id)
            projects_result = query.execute()
            projects = projects_result.data or []

            # Fetch tasks only for the retrieved projects
            project_ids = [p["id"] for p in projects if p.get("id")]
            tasks = []
            if project_ids:
                task_result = self.db.table("tasks").select("id,project_id,is_blocked").in_("project_id", project_ids).execute()
                tasks = task_result.data or []
            return _enrich_projects(projects, tasks)
        except Exception:
            return []

    async def create_project(self, data: Dict) -> Optional[Dict]:
        payload = {
            "name": data.get("name"),
            "description": data.get("description"),
            "repository_url": data.get("repository_url"),
            "sprint_number": int(data.get("sprint_number", 1) or 1),
            "status": data.get("status", "active"),
            "risk_level": data.get("risk_level", "LOW"),
        }
        if self.org_id:
            payload["org_id"] = self.org_id

        if not self.db:
            return None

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
            return False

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
            return []

        try:
            query = self.db.table("tasks").select("*").order("created_at", desc=True)
            if project_id:
                query = query.eq("project_id", project_id)
            result = query.execute()
            return result.data or []
        except Exception:
            return []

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
            return None

        try:
            result = self.db.table("tasks").insert(payload).execute()
            task = result.data[0] if result.data else None
            if task and task.get("assignee"):
                await self._update_assignee_workload(task["assignee"])
            return task
        except Exception:
            return None

    async def update_task(self, task_id: str, data: Dict) -> Optional[Dict]:
        # Filter out None values but keep False/0/empty string
        update_data = {key: value for key, value in data.items() if value is not None}

        if not self.db:
            return None

        # Nothing to update — re-fetch and return current state
        if not update_data:
            try:
                result = self.db.table("tasks").select("*").eq("id", task_id).limit(1).execute()
                return result.data[0] if result.data else None
            except Exception:
                return None

        try:
            # Check existence and get current assignee before updating
            previous = self.db.table("tasks").select("assignee").eq("id", task_id).limit(1).execute()
            if not previous.data:
                print(f"update_task: task {task_id} not found in DB")
                return None
            old_assignee = previous.data[0].get("assignee")

            # Perform update (supabase-py v2 may return empty data, so we re-fetch)
            try:
                self.db.table("tasks").update(update_data).eq("id", task_id).execute()
            except Exception as e:
                err_str = str(e).lower()
                # If deadline column doesn't exist (migration not applied), retry without it
                if "deadline" in err_str and "deadline" in update_data:
                    print(f"update_task: deadline column missing, retrying without it: {e}")
                    update_data_no_dl = {k: v for k, v in update_data.items() if k != "deadline"}
                    if update_data_no_dl:
                        self.db.table("tasks").update(update_data_no_dl).eq("id", task_id).execute()
                    # else nothing left to update, continue to re-fetch
                else:
                    raise

            result = self.db.table("tasks").select("*").eq("id", task_id).limit(1).execute()
            task = result.data[0] if result.data else None
            if not task:
                return None

            new_assignee = task.get("assignee")
            if old_assignee:
                await self._update_assignee_workload(old_assignee)
            if new_assignee and new_assignee != old_assignee:
                await self._update_assignee_workload(new_assignee)

            return task
        except Exception as e:
            print(f"update_task error for {task_id}: {type(e).__name__}: {e}")
            return None

    async def delete_task(self, task_id: str) -> bool:
        if not self.db:
            return False

        try:
            task_result = self.db.table("tasks").select("assignee").eq("id", task_id).limit(1).execute()
            if not task_result.data:
                return False
            assignee = task_result.data[0].get("assignee")

            self.db.table("tasks").delete().eq("id", task_id).execute()
            if assignee:
                await self._update_assignee_workload(assignee)
            return True
        except Exception:
            return False

    async def _update_assignee_workload(self, assignee: str) -> None:
        assignee = (assignee or "").strip()
        if not assignee:
            return

        if not self.db:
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
