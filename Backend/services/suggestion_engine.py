"""Suggestion engine for proactive AI recommendations."""

from typing import Any, Dict, List, Optional

from .database import get_db
from .llm_client import LLMClient


class SuggestionEngine:
    def __init__(self):
        self.llm = LLMClient()

    async def analyze_and_suggest(self) -> Optional[Dict[str, Any]]:
        """Analyze live state and persist one suggestion if generated."""
        db = get_db()
        if not db:
            return None

        workload_data: List[Dict[str, Any]] = []
        risk_data: Dict[str, Any] = {}

        try:
            wl_result = db.table("team_workload").select("*").execute()
            workload_data = wl_result.data or []
        except Exception:
            pass

        try:
            risk_result = db.table("risk_log").select("*").order("created_at", desc=True).limit(1).execute()
            risk_data = risk_result.data[0] if risk_result.data else {}
        except Exception:
            pass

        if not workload_data and not risk_data:
            return None

        suggestion = self._check_rules(workload_data, risk_data)
        if not suggestion:
            suggestion = await self.llm.generate_suggestion(workload_data, risk_data)

        if suggestion:
            self._save_suggestion(db, suggestion)

        return suggestion

    def _check_rules(self, workload: List[Dict[str, Any]], risk: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Apply deterministic rules before calling LLM."""
        for member in workload:
            blocked = member.get("blocked_count", 0)
            if blocked > 3:
                least_loaded = min(workload, key=lambda row: row.get("task_count", 0))
                member_name = member.get("member_name", "A team member")
                least_loaded_name = least_loaded.get("member_name", "another member")
                least_loaded_tasks = least_loaded.get("task_count", 0)
                return {
                    "suggestion_type": "task_reallocation",
                    "title": f"Reallocate tasks from {member_name}",
                    "description": (
                        f"{member_name} has {blocked} blocked tasks. "
                        f"Consider moving tasks to {least_loaded_name}, who currently has {least_loaded_tasks} tasks."
                    ),
                    "severity": "warning",
                }

            prs = member.get("pr_count", 0)
            if prs > 3:
                member_name = member.get("member_name", "A team member")
                return {
                    "suggestion_type": "review_reassignment",
                    "title": f"Redistribute review load for {member_name}",
                    "description": (
                        f"{member_name} has {prs} open PRs. "
                        "Redistribute review work to avoid a merge bottleneck."
                    ),
                    "severity": "warning",
                }

        risk_level = risk.get("risk_level") or risk.get("level")
        if risk_level == "HIGH":
            risk_score = risk.get("risk_score") or risk.get("score") or 0
            return {
                "suggestion_type": "risk_warning",
                "title": "High project risk detected",
                "description": (
                    f"Current risk score is {risk_score}. "
                    "Review blocked tasks and open PRs immediately, and reduce feature scope until blockers are addressed."
                ),
                "severity": "critical",
            }

        return None

    def _save_suggestion(self, db, suggestion: Dict[str, Any]) -> None:
        """Persist a generated suggestion with safe error handling."""
        try:
            (
                db.table("ai_suggestions")
                .insert(
                    {
                        "suggestion_type": suggestion["suggestion_type"],
                        "title": suggestion["title"],
                        "description": suggestion["description"],
                        "severity": suggestion.get("severity", "info"),
                    }
                )
                .execute()
            )
        except Exception as exc:
            print(f"Failed to save suggestion: {exc}")
