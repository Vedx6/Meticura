"""Event Service - parse, persist, and query GitLab events."""

from typing import Any, Dict, List, Optional


class EventService:
    def __init__(self):
        self.db = self._get_db_client()

    @staticmethod
    def _get_db_client():
        try:
            from .db_manager import get_db  # type: ignore

            return get_db()
        except Exception:
            pass

        try:
            from .database import SupabaseService

            svc = SupabaseService()
            return svc.get_client() if svc.client else None
        except Exception:
            return None

    def parse_push_event(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        commits = payload.get("commits", [])
        files_changed = set()
        lines_added = 0
        lines_deleted = 0
        dependencies_changed = False
        dep_files = {
            "package.json",
            "requirements.txt",
            "pom.xml",
            "go.mod",
            "Cargo.toml",
            "Pipfile",
            "poetry.lock",
            "pyproject.toml",
        }

        for commit in commits:
            added = commit.get("added", [])
            modified = commit.get("modified", [])
            removed = commit.get("removed", [])
            files_changed.update(added)
            files_changed.update(modified)
            files_changed.update(removed)

        for changed in files_changed:
            if any(changed.endswith(dep) for dep in dep_files):
                dependencies_changed = True
                break

        message = commits[0].get("message", "No commit message") if commits else "No commit message"

        return {
            "event_type": "push",
            "action": "pushed",
            "repository": payload.get("repository", {}).get("full_name", ""),
            "author": payload.get("pusher", {}).get("name")
            or payload.get("sender", {}).get("login", ""),
            "branch": payload.get("ref", "").replace("refs/heads/", ""),
            "files_changed": list(files_changed),
            "lines_added": lines_added,
            "lines_deleted": lines_deleted,
            "dependencies_changed": dependencies_changed,
            "message": message,
            "raw_payload": payload,
        }

    def parse_pull_request_event(self, payload: Dict[str, Any]) -> Dict[str, Any]:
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

    def parse_event(self, event_type: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        parsers = {
            "push": self.parse_push_event,
            "pull_request": self.parse_pull_request_event,
        }
        parser = parsers.get(event_type)
        if parser:
            return parser(payload)

        return {
            "event_type": event_type,
            "action": payload.get("action", ""),
            "repository": payload.get("repository", {}).get("full_name", ""),
            "author": payload.get("sender", {}).get("login", ""),
            "branch": "",
            "files_changed": [],
            "lines_added": 0,
            "lines_deleted": 0,
            "dependencies_changed": False,
            "message": f"{event_type} event received",
            "raw_payload": payload,
        }

    async def save_event(self, event_data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        if not self.db:
            return None
        try:
            result = self.db.table("gitlab_events").insert(event_data).execute()
            return result.data[0] if result.data else None
        except Exception as exc:
            print(f"Failed to save event: {exc}")
            return None

    async def get_events(
        self,
        event_type: Optional[str] = None,
        repository: Optional[str] = None,
        author: Optional[str] = None,
        limit: int = 50,
    ) -> List[Dict[str, Any]]:
        if not self.db:
            return []

        try:
            query = self.db.table("gitlab_events").select("*").order("created_at", desc=True).limit(limit)

            if event_type:
                query = query.eq("event_type", event_type)
            if repository:
                query = query.eq("repository", repository)
            if author:
                query = query.eq("author", author)

            result = query.execute()
            return result.data or []
        except Exception as exc:
            print(f"DB Error fetching events: {exc}")
            return []
