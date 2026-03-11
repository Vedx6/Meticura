import os
import json
from typing import Any, Dict, List, Optional

import google.generativeai as genai
from dotenv import load_dotenv

from .database import get_db

load_dotenv()


class LLMClient:
    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY")
        if not self.api_key:
            print("Warning: GEMINI_API_KEY not found. LLM features will be disabled.")
            self.client = None
            self.model_name = os.getenv("LLM_MODEL", "gemini-3-flash-preview")
        else:
            genai.configure(api_key=self.api_key)
            self.model_name = os.getenv("LLM_MODEL", "gemini-3-flash-preview")
            self.client = genai.GenerativeModel(self.model_name)

    def _build_system_prompt(self, context: str = "", live_data: Optional[Dict[str, Any]] = None) -> str:
        """Build the system prompt with optional live project context."""
        prompt = """You are Meticura AI, an expert Agile coach and project risk analyst.
You help software teams monitor, analyze, and act on development activity.

Capabilities:
- Analyze sprint health and developer workload
- Identify high-risk pull requests and suggest mitigations
- Recommend task reallocations for overloaded developers
- Provide actionable insights on project risks

Response style:
- Be concise, technical, and action-oriented
- Use bullet points for multiple insights
- Reference specific developers, PRs, or metrics when available
- Suggest concrete next steps
"""

        if live_data:
            prompt += "\nLive project state:\n"
            risk = live_data.get("risk") or {}
            if risk:
                risk_level = risk.get("level") or risk.get("risk_level") or "UNKNOWN"
                risk_score = risk.get("score") or risk.get("risk_score") or 0
                prompt += f"- Risk level: {risk_level} (score: {risk_score})\n"
                reasons = risk.get("reasons")
                if isinstance(reasons, list) and reasons:
                    prompt += f"- Risk reasons: {', '.join(str(r) for r in reasons)}\n"

            workload_rows = live_data.get("workload") or []
            if workload_rows:
                prompt += "- Team workload:\n"
                for row in workload_rows:
                    member = row.get("member_name", "unknown")
                    tasks = row.get("task_count", 0)
                    blocked = row.get("blocked_count", 0)
                    prs = row.get("pr_count", 0)
                    prompt += f"  - {member}: {tasks} tasks, {blocked} blocked, {prs} PRs\n"

            recent_events = live_data.get("recent_events") or []
            if recent_events:
                prompt += f"- Recent events tracked: {len(recent_events)}\n"

        if context:
            prompt += f"\nAdditional context:\n{context}\n"

        return prompt

    async def get_live_context(self) -> Dict[str, Any]:
        """Fetch lightweight live context from DB; fail soft on any DB errors."""
        db = get_db()
        if not db:
            return {}

        data: Dict[str, Any] = {}

        try:
            risk_result = db.table("risk_log").select("*").order("created_at", desc=True).limit(1).execute()
            if risk_result.data:
                data["risk"] = risk_result.data[0]
        except Exception:
            pass

        try:
            workload_result = db.table("team_workload").select("*").execute()
            if workload_result.data:
                data["workload"] = workload_result.data
        except Exception:
            pass

        try:
            events_result = db.table("gitlab_events").select("id").order("created_at", desc=True).limit(10).execute()
            if events_result.data:
                data["recent_events"] = events_result.data
        except Exception:
            pass

        return data

    async def chat(self, messages: List[Dict[str, str]], context: str = "") -> str:
        if not self.client:
            return "AI Assistant is currently offline (Missing API Key). Please configure GEMINI_API_KEY in your .env file."

        live_data = await self.get_live_context()
        system_prompt = self._build_system_prompt(context=context, live_data=live_data)

        try:
            prompt = system_prompt + "\nConversation:\n"
            for msg in messages:
                role = msg.get("role", "user").upper()
                content = msg.get("content", "")
                prompt += f"{role}: {content}\n"
            prompt += "ASSISTANT:"

            response = self.client.generate_content(prompt)
            return (response.text or "").strip() or "I could not generate a response right now."
        except Exception as e:
            return f"Error communicating with Gemini: {str(e)}"

    async def generate_suggestion(self, workload_data: List[Dict[str, Any]], risk_data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Generate a single proactive suggestion in JSON format."""
        if not self.client:
            return None

        prompt = f"""Based on project data, generate ONE proactive suggestion.

WORKLOAD: {workload_data}
RISK: {risk_data}

Rules:
- If any member has blocked_count > 3, suggest task reallocation.
- If any member has pr_count > 3, suggest review redistribution.
- If risk level is HIGH, suggest immediate mitigation.
- Otherwise provide a general improvement suggestion.

Respond ONLY with valid JSON (no markdown):
{{"suggestion_type":"task_reallocation|review_reassignment|risk_warning|improvement","title":"Short title","description":"2-3 sentence recommendation","severity":"info|warning|critical"}}
"""

        try:
            response = self.client.generate_content(prompt)
            raw = (response.text or "").strip()
            if not raw:
                return None

            if raw.startswith("```"):
                raw = raw.split("\n", 1)[1].rsplit("```", 1)[0].strip()

            parsed = json.loads(raw)
            required = {"suggestion_type", "title", "description", "severity"}
            if not required.issubset(parsed.keys()):
                return None
            return parsed
        except Exception:
            return None
