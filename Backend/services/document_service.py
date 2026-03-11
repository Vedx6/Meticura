"""Document service — team notes/docs with in-memory fallback."""
from datetime import datetime, timezone
from typing import Optional
import uuid

_documents = [
    {
        "id": "doc-1",
        "title": "Sprint 1 Retro Notes",
        "content": "## What went well\n- Risk engine MVP shipped on time\n- Webhook integration smooth\n\n## What to improve\n- Need better test coverage\n- Dashboard polling interval too aggressive",
        "author": "Alice",
        "tags": ["sprint", "retro"],
        "updated_at": "2026-03-10T14:00:00Z",
        "created_at": "2026-03-10T14:00:00Z",
    },
    {
        "id": "doc-2",
        "title": "Architecture Decision: Risk Scoring",
        "content": "## Context\nWe need a two-stage risk scoring system.\n\n## Decision\nStage 1: Rule engine (deterministic)\nStage 2: ML model (RandomForest)\n\nBlend: 60% rules + 40% ML when model is available.",
        "author": "Bob",
        "tags": ["architecture", "risk"],
        "updated_at": "2026-03-09T10:00:00Z",
        "created_at": "2026-03-09T10:00:00Z",
    },
    {
        "id": "doc-3",
        "title": "Onboarding Checklist",
        "content": "1. Clone repository\n2. Install Python deps: `pip install -r requirements.txt`\n3. Install frontend deps: `bun install`\n4. Setup `.env` with Supabase credentials\n5. Run backend: `python -m Backend.main`\n6. Run frontend: `bun run dev`",
        "author": "Charlie",
        "tags": ["onboarding", "setup"],
        "updated_at": "2026-03-08T09:00:00Z",
        "created_at": "2026-03-08T09:00:00Z",
    },
]


class DocumentService:
    def _get_db(self):
        try:
            from .db_manager import get_db
            return get_db()
        except Exception:
            pass
        try:
            from .database import SupabaseService
            svc = SupabaseService()
            return svc.get_client() if svc.client else None
        except Exception:
            return None

    async def list(self, tag: Optional[str] = None, search: Optional[str] = None, limit: int = 50) -> list:
        db = self._get_db()
        if db:
            try:
                q = db.table("documents").select("*").order("updated_at", desc=True).limit(limit)
                result = q.execute()
                if result.data:
                    items = result.data
                    if tag:
                        items = [d for d in items if tag in (d.get("tags") or [])]
                    if search:
                        s = search.lower()
                        items = [d for d in items if s in d.get("title", "").lower() or s in d.get("content", "").lower()]
                    return items
            except Exception:
                pass
        items = list(_documents)
        if tag:
            items = [d for d in items if tag in (d.get("tags") or [])]
        if search:
            s = search.lower()
            items = [d for d in items if s in d.get("title", "").lower() or s in d.get("content", "").lower()]
        return items[:limit]

    async def get(self, doc_id: str) -> Optional[dict]:
        db = self._get_db()
        if db:
            try:
                result = db.table("documents").select("*").eq("id", doc_id).single().execute()
                if result.data:
                    return result.data
            except Exception:
                pass
        for d in _documents:
            if d["id"] == doc_id:
                return d
        return None

    async def create(self, title: str, content: str, author: str = "Anonymous", tags: list = None) -> dict:
        now = datetime.now(timezone.utc).isoformat()
        doc = {
            "id": str(uuid.uuid4()),
            "title": title,
            "content": content,
            "author": author,
            "tags": tags or [],
            "updated_at": now,
            "created_at": now,
        }
        db = self._get_db()
        if db:
            try:
                db.table("documents").insert(doc).execute()
            except Exception:
                pass
        _documents.insert(0, doc)
        return doc

    async def update(self, doc_id: str, title: Optional[str] = None, content: Optional[str] = None, tags: Optional[list] = None) -> Optional[dict]:
        now = datetime.now(timezone.utc).isoformat()
        updates = {"updated_at": now}
        if title is not None:
            updates["title"] = title
        if content is not None:
            updates["content"] = content
        if tags is not None:
            updates["tags"] = tags

        db = self._get_db()
        if db:
            try:
                db.table("documents").update(updates).eq("id", doc_id).execute()
            except Exception:
                pass

        for d in _documents:
            if d["id"] == doc_id:
                d.update(updates)
                return d
        return None

    async def delete(self, doc_id: str) -> bool:
        db = self._get_db()
        if db:
            try:
                db.table("documents").delete().eq("id", doc_id).execute()
            except Exception:
                pass
        for i, d in enumerate(_documents):
            if d["id"] == doc_id:
                _documents.pop(i)
                return True
        return False
