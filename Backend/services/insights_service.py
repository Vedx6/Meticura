"""AI Insights service — generates and stores actionable project intelligence."""

from __future__ import annotations

import json
from typing import Any, Dict, List, Optional

from .db_manager import get_db
from .llm_client import LLMClient


class InsightsService:
    def __init__(self):
        self.db = get_db()
        self.llm = LLMClient()

    async def get_insights(self, org_id: Optional[str] = None, limit: int = 20) -> List[Dict[str, Any]]:
        if not self.db:
            return []
        query = self.db.table("ai_insights").select("*").eq("is_read", False).order("created_at", desc=True).limit(limit)
        if org_id:
            query = query.eq("org_id", org_id)
        result = query.execute()
        return result.data or []

    async def mark_read(self, insight_id: str) -> bool:
        if not self.db:
            return False
        self.db.table("ai_insights").update({"is_read": True}).eq("id", insight_id).execute()
        return True

    async def generate_insights(self, org_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """Analyze current project state and generate AI insights."""
        if not self.db or not self.llm.client:
            return []

        # Gather live context
        context = await self._gather_context(org_id)
        if not context:
            # Even with no DB data, generate basic recommendations
            context = {"note": "No project data available yet. Project is in early setup phase."}

        prompt = f"""You are Meticura AI. Analyze this project data and generate 2-4 actionable insights.

PROJECT DATA:
{json.dumps(context, default=str, indent=2)}

For each insight produce a JSON object with these fields:
- insight_type: one of "risk", "workload", "performance", "dependency", "recommendation"
- title: short actionable title (max 60 chars)
- summary: 1-2 sentence explanation
- details: object with supporting data (metrics, names, etc.)
- severity: "info", "warning", or "critical"

RULES:
- If any developer has >5 tasks or >2 blocked: generate workload insight
- If risk_score > 60: generate risk insight
- If any PR has dependency changes: generate dependency insight
- Always include at least one recommendation insight
- Be specific: reference developer names, task counts, risk scores

Respond ONLY with a JSON array (no markdown):
[{{"insight_type":"...","title":"...","summary":"...","details":{{}},"severity":"..."}}]
"""

        try:
            response = self.llm.client.generate_content(prompt)
            raw = (response.text or "").strip()
            if not raw:
                return []
            if raw.startswith("```"):
                raw = raw.split("\n", 1)[1].rsplit("```", 1)[0].strip()

            insights = json.loads(raw)
            if not isinstance(insights, list):
                insights = [insights]

            saved = []
            for insight in insights:
                required = {"insight_type", "title", "summary", "severity"}
                if not required.issubset(insight.keys()):
                    continue
                row = {
                    "org_id": org_id,
                    "insight_type": insight["insight_type"],
                    "title": insight["title"][:120],
                    "summary": insight["summary"][:500],
                    "details": insight.get("details", {}),
                    "severity": insight.get("severity", "info"),
                }
                result = self.db.table("ai_insights").insert(row).execute()
                if result.data:
                    saved.append(result.data[0])
            return saved
        except Exception:
            return []

    async def _gather_context(self, org_id: Optional[str] = None) -> Dict[str, Any]:
        context: Dict[str, Any] = {}
        try:
            risk = self.db.table("risk_log").select("*").order("created_at", desc=True).limit(1).execute()
            if risk.data:
                context["current_risk"] = risk.data[0]
        except Exception:
            pass

        try:
            wl_query = self.db.table("team_workload").select("*")
            if org_id:
                wl_query = wl_query.eq("org_id", org_id)
            workload = wl_query.execute()
            if workload.data:
                context["team_workload"] = workload.data
        except Exception:
            pass

        try:
            events = self.db.table("gitlab_events").select("*").order("created_at", desc=True).limit(10).execute()
            if events.data:
                context["recent_events"] = events.data
        except Exception:
            pass

        try:
            task_query = self.db.table("tasks").select("*")
            if org_id:
                # Filter tasks through org-scoped projects
                projects = self.db.table("projects").select("id").eq("org_id", org_id).execute()
                project_ids = [p["id"] for p in (projects.data or [])]
                if project_ids:
                    task_query = task_query.in_("project_id", project_ids)
                else:
                    task_query = None
            if task_query:
                tasks = task_query.execute()
                if tasks.data:
                    context["all_tasks"] = tasks.data
                    context["total_tasks"] = len(tasks.data)
                    context["blocked_tasks"] = sum(1 for t in tasks.data if t.get("is_blocked"))
                    assignees: Dict[str, Dict] = {}
                    for t in tasks.data:
                        a = t.get("assignee") or "Unassigned"
                        if a not in assignees:
                            assignees[a] = {"tasks": 0, "blocked": 0}
                        assignees[a]["tasks"] += 1
                        if t.get("is_blocked"):
                            assignees[a]["blocked"] += 1
                    context["assignee_breakdown"] = assignees
        except Exception:
            pass

        try:
            pr_risks = self.db.table("pr_risk_scores").select("*").order("created_at", desc=True).limit(5).execute()
            if pr_risks.data:
                context["recent_pr_risks"] = pr_risks.data
        except Exception:
            pass

        return context
