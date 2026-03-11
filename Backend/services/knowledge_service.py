"""Knowledge map service for expertise tracking and reviewer suggestions."""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timedelta, timezone
from pathlib import PurePosixPath
from typing import Dict, List, Optional
from uuid import uuid4

from .db_manager import get_db


_DEMO_KNOWLEDGE: List[Dict] = [
    {
        "id": "k1",
        "developer": "Alice",
        "file_path": "Backend/main.py",
        "commit_count": 15,
        "lines_owned": 1450,
        "tech_stack": ["Python"],
        "expertise_score": 0.85,
        "last_commit_at": datetime.now(timezone.utc).isoformat(),
    },
    {
        "id": "k2",
        "developer": "Alice",
        "file_path": "Backend/routers/auth.py",
        "commit_count": 8,
        "lines_owned": 800,
        "tech_stack": ["Python"],
        "expertise_score": 0.72,
        "last_commit_at": datetime.now(timezone.utc).isoformat(),
    },
    {
        "id": "k3",
        "developer": "Bob",
        "file_path": "Frontend/src/App.jsx",
        "commit_count": 12,
        "lines_owned": 1000,
        "tech_stack": ["React"],
        "expertise_score": 0.78,
        "last_commit_at": datetime.now(timezone.utc).isoformat(),
    },
    {
        "id": "k4",
        "developer": "Charlie",
        "file_path": "Backend/services/risk_engine.py",
        "commit_count": 10,
        "lines_owned": 900,
        "tech_stack": ["Python"],
        "expertise_score": 0.68,
        "last_commit_at": datetime.now(timezone.utc).isoformat(),
    },
]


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


def _normalized_file_name(path: str) -> str:
    return PurePosixPath(path.replace('\\', '/')).name.lower()


def _recency_factor(last_commit_at: Optional[str]) -> float:
    if not last_commit_at:
        return 0.1

    try:
        timestamp = datetime.fromisoformat(last_commit_at.replace("Z", "+00:00"))
    except ValueError:
        return 0.1

    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)

    age = datetime.now(timezone.utc) - timestamp
    if age < timedelta(days=30):
        return 1.0
    if age < timedelta(days=90):
        return 0.5
    return 0.1


def _expertise_score(commit_count: int, lines_owned: int, last_commit_at: Optional[str]) -> float:
    commit_component = min(commit_count / 50.0, 1.0) * 0.4
    line_component = min(lines_owned / 5000.0, 1.0) * 0.3
    recency_component = _recency_factor(last_commit_at) * 0.3
    return round(commit_component + line_component + recency_component, 3)


def _detect_tech(file_path: str) -> Optional[str]:
    mapping = {
        ".py": "Python",
        ".js": "JavaScript",
        ".jsx": "React",
        ".ts": "TypeScript",
        ".tsx": "React/TypeScript",
        ".java": "Java",
        ".go": "Go",
        ".rs": "Rust",
        ".css": "CSS",
        ".html": "HTML",
        ".sql": "SQL",
        ".yml": "YAML",
        ".yaml": "YAML",
        ".json": "JSON",
    }
    suffix = PurePosixPath(file_path.replace('\\', '/')).suffix.lower()
    return mapping.get(suffix)


def _filter_demo_entries(developer: Optional[str]) -> List[Dict]:
    if not developer:
        return sorted(deepcopy(_DEMO_KNOWLEDGE), key=lambda item: item.get("expertise_score", 0), reverse=True)

    needle = developer.strip().lower()
    filtered = [
        deepcopy(item)
        for item in _DEMO_KNOWLEDGE
        if needle in (item.get("developer") or "").lower()
    ]
    return sorted(filtered, key=lambda item: item.get("expertise_score", 0), reverse=True)


def _match_file(file_path: str, changed_files: List[str]) -> bool:
    normalized_path = file_path.replace('\\', '/').lower()
    normalized_name = _normalized_file_name(file_path)

    for candidate in changed_files:
        value = candidate.replace('\\', '/').lower()
        if normalized_path == value:
            return True
        if normalized_name == _normalized_file_name(candidate):
            return True
    return False


class KnowledgeService:
    def __init__(self):
        self.db = _resolve_db()

    async def get_expertise_map(self, developer: Optional[str] = None) -> List[Dict]:
        if not self.db:
            return _filter_demo_entries(developer)

        try:
            query = self.db.table("knowledge_map").select("*").order("expertise_score", desc=True)
            if developer:
                query = query.ilike("developer", f"%{developer}%")
            result = query.limit(200).execute()
            data = result.data or []
            return data if data else _filter_demo_entries(developer)
        except Exception:
            return _filter_demo_entries(developer)

    async def suggest_reviewers(
        self,
        file_paths: List[str],
        exclude_author: Optional[str] = None,
    ) -> List[Dict]:
        if not file_paths:
            return []

        entries = await self.get_expertise_map()
        scores: Dict[str, Dict] = {}

        for entry in entries:
            developer = entry.get("developer")
            if not developer:
                continue
            if exclude_author and developer.lower() == exclude_author.lower():
                continue
            if not _match_file(entry.get("file_path", ""), file_paths):
                continue

            if developer not in scores:
                scores[developer] = {
                    "developer": developer,
                    "expertise_score": 0.0,
                    "commit_count": 0,
                    "files_matched": 0,
                }

            scores[developer]["expertise_score"] += float(entry.get("expertise_score", 0.0) or 0.0)
            scores[developer]["commit_count"] += int(entry.get("commit_count", 0) or 0)
            scores[developer]["files_matched"] += 1

        ranked = sorted(scores.values(), key=lambda item: item["expertise_score"], reverse=True)

        suggestions = []
        for candidate in ranked[:3]:
            suggestions.append(
                {
                    "developer": candidate["developer"],
                    "expertise_score": round(candidate["expertise_score"], 2),
                    "commit_count": candidate["commit_count"],
                    "reason": (
                        f"Expert in {candidate['files_matched']} of {len(file_paths)} changed files"
                    ),
                }
            )

        if suggestions:
            return suggestions

        # Fallback when no file overlap exists.
        fallback = sorted(
            entries,
            key=lambda item: float(item.get("expertise_score", 0.0) or 0.0),
            reverse=True,
        )
        for entry in fallback[:2]:
            suggestions.append(
                {
                    "developer": entry.get("developer", "Unknown"),
                    "expertise_score": round(float(entry.get("expertise_score", 0.0) or 0.0), 2),
                    "commit_count": int(entry.get("commit_count", 0) or 0),
                    "reason": "Top contributor to nearby code",
                }
            )
        return suggestions

    async def update_from_event(
        self,
        author: str,
        files_changed: List[str],
        lines_added: int = 0,
    ) -> None:
        if not author or not files_changed:
            return

        per_file_lines = max(int(lines_added / len(files_changed)), 1) if lines_added else 1
        now = datetime.now(timezone.utc).isoformat()

        if not self.db:
            for file_path in files_changed:
                self._update_demo_entry(author, file_path, per_file_lines, now)
            return

        for file_path in files_changed:
            try:
                existing = (
                    self.db.table("knowledge_map")
                    .select("*")
                    .eq("developer", author)
                    .eq("file_path", file_path)
                    .limit(1)
                    .execute()
                )

                tech = _detect_tech(file_path)
                if existing.data:
                    entry = existing.data[0]
                    commit_count = int(entry.get("commit_count", 0) or 0) + 1
                    lines_owned = int(entry.get("lines_owned", 0) or 0) + per_file_lines
                    current_tech = list(entry.get("tech_stack") or [])
                    if tech and tech not in current_tech:
                        current_tech.append(tech)

                    score = _expertise_score(commit_count, lines_owned, now)
                    self.db.table("knowledge_map").update(
                        {
                            "commit_count": commit_count,
                            "lines_owned": lines_owned,
                            "tech_stack": current_tech,
                            "expertise_score": score,
                            "last_commit_at": now,
                        }
                    ).eq("id", entry["id"]).execute()
                else:
                    initial_score = _expertise_score(1, per_file_lines, now)
                    self.db.table("knowledge_map").insert(
                        {
                            "developer": author,
                            "file_path": file_path,
                            "commit_count": 1,
                            "lines_owned": per_file_lines,
                            "tech_stack": [tech] if tech else [],
                            "expertise_score": initial_score,
                            "last_commit_at": now,
                        }
                    ).execute()
            except Exception:
                continue

    def _update_demo_entry(self, author: str, file_path: str, lines_added: int, now: str) -> None:
        for entry in _DEMO_KNOWLEDGE:
            if entry.get("developer") == author and entry.get("file_path") == file_path:
                entry["commit_count"] = int(entry.get("commit_count", 0) or 0) + 1
                entry["lines_owned"] = int(entry.get("lines_owned", 0) or 0) + lines_added
                tech = _detect_tech(file_path)
                if tech and tech not in (entry.get("tech_stack") or []):
                    entry.setdefault("tech_stack", []).append(tech)
                entry["last_commit_at"] = now
                entry["expertise_score"] = _expertise_score(
                    entry["commit_count"],
                    entry["lines_owned"],
                    now,
                )
                return

        tech = _detect_tech(file_path)
        _DEMO_KNOWLEDGE.append(
            {
                "id": uuid4().hex,
                "developer": author,
                "file_path": file_path,
                "commit_count": 1,
                "lines_owned": lines_added,
                "tech_stack": [tech] if tech else [],
                "expertise_score": _expertise_score(1, lines_added, now),
                "last_commit_at": now,
            }
        )
