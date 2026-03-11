"""Chat persistence and session management service."""

from typing import Any, Dict, List, Optional

from .database import get_db


class ChatService:
    def __init__(self):
        self.db = get_db()

    async def save_message(
        self,
        session_id: str,
        user_email: str,
        role: str,
        content: str,
        org_id: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        """Persist a single message in chat history."""
        if not self.db:
            return None

        payload: Dict[str, Any] = {
            "session_id": session_id,
            "user_email": user_email,
            "role": role,
            "content": content,
        }
        if org_id:
            payload["org_id"] = org_id

        try:
            result = self.db.table("chat_history").insert(payload).execute()
            return result.data[0] if result.data else None
        except Exception as exc:
            print(f"Failed to save message: {exc}")
            return None

    async def get_history(
        self,
        session_id: str,
        user_email: Optional[str] = None,
        org_id: Optional[str] = None,
        limit: int = 50,
    ) -> List[Dict[str, Any]]:
        """Fetch session history scoped to org (or user as fallback)."""
        if not self.db:
            return []

        try:
            query = self.db.table("chat_history").select("*").eq("session_id", session_id)
            if org_id:
                query = query.eq("org_id", org_id)
            elif user_email:
                query = query.eq("user_email", user_email)

            result = query.order("created_at").limit(limit).execute()
            return result.data or []
        except Exception as exc:
            print(f"Failed to fetch history: {exc}")
            return []

    async def get_sessions(
        self,
        user_email: str,
        org_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Return sessions with message count and preview, scoped to org."""
        if not self.db:
            return []

        try:
            query = (
                self.db.table("chat_history")
                .select("session_id, content, created_at, org_id")
                .eq("role", "user")
                .order("created_at", desc=True)
            )
            if org_id:
                query = query.eq("org_id", org_id)
            else:
                query = query.eq("user_email", user_email)

            result = query.execute()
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

    async def delete_session(self, session_id: str, user_email: str, org_id: Optional[str] = None) -> bool:
        """Delete all messages in a session scoped to the org (or user)."""
        if not self.db:
            return False

        try:
            query = self.db.table("chat_history").delete().eq("session_id", session_id)
            if org_id:
                query = query.eq("org_id", org_id)
            else:
                query = query.eq("user_email", user_email)
            query.execute()
            return True
        except Exception as exc:
            print(f"Failed to delete session: {exc}")
            return False

    async def generate_summary(self, session_id: str, org_id: Optional[str] = None) -> Dict[str, Any]:
        """Use Gemini to produce a concise summary of an entire chat session."""
        messages = await self.get_history(session_id=session_id, org_id=org_id, limit=100)
        if not messages:
            return {"session_id": session_id, "summary": "No messages found for this session.", "message_count": 0}

        transcript_lines = []
        for m in messages:
            role = "User" if m.get("role") == "user" else "Assistant"
            transcript_lines.append(f"{role}: {m.get('content', '')}")
        transcript = "\n".join(transcript_lines)

        prompt = (
            "Summarize the following conversation between a user and an AI assistant for a software project management tool. "
            "Focus on key decisions, action items, risks discussed, and any unresolved questions. "
            "Keep the summary to 3-5 concise bullet points.\n\n"
            f"{transcript}"
        )

        try:
            from .llm_client import LLMClient
            llm = LLMClient()
            summary_text = await llm.chat(
                messages=[{"role": "user", "content": prompt}],
                context="You are a meeting summarizer for engineering teams.",
            )
        except Exception as exc:
            summary_text = f"Summary generation failed: {exc}"

        return {
            "session_id": session_id,
            "summary": summary_text,
            "message_count": len(messages),
        }
