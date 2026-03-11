"""Chat persistence and session management service."""

from typing import Any, Dict, List, Optional

from .database import get_db


class ChatService:
    def __init__(self):
        self.db = get_db()

    async def save_message(self, session_id: str, user_email: str, role: str, content: str) -> Optional[Dict[str, Any]]:
        """Persist a single message in chat history."""
        if not self.db:
            return None

        try:
            result = (
                self.db.table("chat_history")
                .insert(
                    {
                        "session_id": session_id,
                        "user_email": user_email,
                        "role": role,
                        "content": content,
                    }
                )
                .execute()
            )
            return result.data[0] if result.data else None
        except Exception as exc:
            print(f"Failed to save message: {exc}")
            return None

    async def get_history(self, session_id: str, user_email: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
        """Fetch session history, optionally scoped to a user."""
        if not self.db:
            return []

        try:
            query = self.db.table("chat_history").select("*").eq("session_id", session_id)
            if user_email:
                query = query.eq("user_email", user_email)

            result = query.order("created_at").limit(limit).execute()
            return result.data or []
        except Exception as exc:
            print(f"Failed to fetch history: {exc}")
            return []

    async def get_sessions(self, user_email: str) -> List[Dict[str, Any]]:
        """Return sessions with message count and preview for a user."""
        if not self.db:
            return []

        try:
            result = (
                self.db.table("chat_history")
                .select("session_id, content, created_at")
                .eq("user_email", user_email)
                .eq("role", "user")
                .order("created_at", desc=True)
                .execute()
            )
        except Exception as exc:
            print(f"Failed to fetch sessions: {exc}")
            return []

        sessions: Dict[str, Dict[str, Any]] = {}
        for msg in result.data or []:
            sid = msg.get("session_id")
            if not sid:
                continue

            if sid not in sessions:
                content = msg.get("content") or ""
                sessions[sid] = {
                    "session_id": sid,
                    "message_count": 0,
                    "last_message_at": msg.get("created_at"),
                    "preview": content[:100],
                }

            sessions[sid]["message_count"] += 1

        return list(sessions.values())

    async def delete_session(self, session_id: str, user_email: str) -> bool:
        """Delete all messages in a user-scoped session."""
        if not self.db:
            return False

        try:
            (
                self.db.table("chat_history")
                .delete()
                .eq("session_id", session_id)
                .eq("user_email", user_email)
                .execute()
            )
            return True
        except Exception as exc:
            print(f"Failed to delete session: {exc}")
            return False
