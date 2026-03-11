"""Knowledge map service for expertise tracking and reviewer suggestions."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import PurePosixPath
from typing import Dict, List, Optional

from .db_manager import get_db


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
            return []

        try:
            query = self.db.table("knowledge_map").select("*").order("expertise_score", desc=True)
            if developer:
                query = query.ilike("developer", f"%{developer}%")
            result = query.limit(200).execute()
            return result.data or []
        except Exception:
            return []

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
