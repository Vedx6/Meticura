"""Reallocation Engine — PR-specific reviewer/task reallocation recommendations.

Self-contained module. Does NOT modify any existing files.
Uses the existing LLM client, database, and expertise tables.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

_log = logging.getLogger("pr_analysis.reallocation")


def _get_db():
    try:
        from ..services.db_manager import get_db
        return get_db()
    except Exception:
        pass
    try:
        from ..services.database import get_db
        return get_db()
    except Exception:
        return None


class ReallocationEngine:
    """Checks trigger conditions and produces reallocation suggestions."""

    # ── Public API ───────────────────────────────────────────

    async def check_and_suggest(
        self,
        pr_detail: Dict[str, Any],
        org_id: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        """Evaluate all trigger conditions for a scored PR.

        Returns a ReallocationSuggestion-shaped dict, or None.
        """
        badge = pr_detail.get("priority_badge", "NORMAL")
        features = pr_detail.get("features_snapshot", {})
        reviewers = pr_detail.get("reviewers", [])
        author = pr_detail.get("author")

        suggestion = None

        if badge == "URGENT":
            # Check reviewer overload
            suggestion = await self._check_reviewer_overload(pr_detail, reviewers, org_id)
            if not suggestion:
                # Check stale (no comments after 48h)
                suggestion = self._check_stale_pr(pr_detail, features)
            if not suggestion:
                # Check overly large PR (split candidate)
                suggestion = self._check_split_candidate(pr_detail, features)
        else:
            # Check author overload even for non-urgent
            if author:
                suggestion = await self._check_author_overload(pr_detail, author, org_id)

        if suggestion:
            # Generate AI explanation
            suggestion["ai_explanation"] = await self._generate_explanation(suggestion, pr_detail)
            # Persist
            await self._persist(suggestion, org_id)
            # Broadcast
            await self._broadcast(suggestion)

        return suggestion

    async def get_pending_suggestions(self, org_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """Fetch reallocation suggestions that haven't been accepted or dismissed."""
        db = _get_db()
        if not db:
            return []
        try:
            query = db.table("pr_reallocation_log").select("*").is_("was_accepted", "null").order("created_at", desc=True).limit(50)
            if org_id:
                query = query.eq("org_id", org_id)
            result = query.execute()
            return result.data or []
        except Exception as exc:
            msg = str(exc)
            if "PGRST205" in msg or "42P01" in msg:
                _log.error(
                    "Table 'pr_reallocation_log' not found. "
                    "Run infra/migrate_pr_tables.sql in Supabase SQL Editor."
                )
            else:
                _log.warning("Failed to fetch pending suggestions: %s", exc)
            return []

    async def accept_suggestion(self, suggestion_id: str) -> bool:
        db = _get_db()
        if not db:
            return False
        try:
            db.table("pr_reallocation_log").update({"was_accepted": True}).eq("id", suggestion_id).execute()
            return True
        except Exception as exc:
            _log.warning("Failed to accept suggestion %s: %s", suggestion_id, exc)
            return False

    async def dismiss_suggestion(self, suggestion_id: str) -> bool:
        db = _get_db()
        if not db:
            return False
        try:
            db.table("pr_reallocation_log").update({"was_accepted": False}).eq("id", suggestion_id).execute()
            return True
        except Exception as exc:
            _log.warning("Failed to dismiss suggestion %s: %s", suggestion_id, exc)
            return False

    # ── Trigger checks ───────────────────────────────────────

    async def _check_reviewer_overload(
        self,
        pr_detail: Dict[str, Any],
        reviewers: List[str],
        org_id: Optional[str],
    ) -> Optional[Dict[str, Any]]:
        """Trigger: any assigned reviewer has >5 open PRs."""
        db = _get_db()
        if not db or not reviewers:
            return None

        try:
            wl = db.table("team_workload").select("member_name, pr_count").execute()
            wl_map = {r["member_name"]: r.get("pr_count", 0) for r in (wl.data or [])}
        except Exception:
            return None

        overloaded = None
        overloaded_count = 0
        for rv in reviewers:
            count = wl_map.get(rv, 0)
            if count > 5 and count > overloaded_count:
                overloaded = rv
                overloaded_count = count

        if not overloaded:
            return None

        # Find best alternative via expertise
        best = await self._find_best_reviewer(pr_detail, exclude=reviewers, org_id=org_id)
        suggested = best.get("reviewer") if best else None

        return {
            "pr_number": pr_detail.get("pr_number"),
            "repository": pr_detail.get("repository", ""),
            "reallocation_type": "reviewer_reassign",
            "current_assignee": overloaded,
            "suggested_assignee": suggested,
            "reason": (
                f"Reviewer {overloaded} has {overloaded_count} open PRs. "
                + (f"Suggest reassigning to {suggested} (expertise: {best.get('score', 0):.2f}, "
                   f"load: {best.get('load', 0)} PRs)." if best else
                   "No alternative reviewer found with matching expertise.")
            ),
            "confidence": min(0.5 + (overloaded_count - 5) * 0.1, 0.95) if best else 0.3,
        }

    def _check_stale_pr(self, pr_detail: Dict[str, Any], features: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Trigger: open >48h with 0 review comments."""
        hours = features.get("hours_open", 0) or pr_detail.get("hours_open", 0)
        comments = features.get("review_comment_count", 0) or features.get("review_comments", 0)

        if hours > 48 and comments == 0:
            return {
                "pr_number": pr_detail.get("pr_number"),
                "repository": pr_detail.get("repository", ""),
                "reallocation_type": "escalate",
                "current_assignee": None,
                "suggested_assignee": None,
                "reason": f"PR has been open for {hours:.0f}h with no review comments. Escalate to tech lead.",
                "confidence": min(0.5 + (hours - 48) / 100, 0.9),
            }
        return None

    def _check_split_candidate(self, pr_detail: Dict[str, Any], features: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Trigger: >15 files changed across >3 modules."""
        files = features.get("files_changed", 0) or pr_detail.get("files_changed", 0)
        extensions = features.get("unique_extensions", 0)

        if files > 15 and extensions > 3:
            return {
                "pr_number": pr_detail.get("pr_number"),
                "repository": pr_detail.get("repository", ""),
                "reallocation_type": "split_pr",
                "current_assignee": pr_detail.get("author"),
                "suggested_assignee": None,
                "reason": f"PR touches {files} files across {extensions} file types. Consider splitting into focused PRs.",
                "confidence": min(0.4 + files / 50, 0.85),
            }
        return None

    async def _check_author_overload(
        self,
        pr_detail: Dict[str, Any],
        author: str,
        org_id: Optional[str],
    ) -> Optional[Dict[str, Any]]:
        """Trigger: author has >4 open PRs simultaneously."""
        db = _get_db()
        if not db:
            return None

        try:
            wl = db.table("team_workload").select("pr_count").eq("member_name", author).limit(1).execute()
            if wl.data:
                pr_count = wl.data[0].get("pr_count", 0)
                if pr_count > 4:
                    return {
                        "pr_number": pr_detail.get("pr_number"),
                        "repository": pr_detail.get("repository", ""),
                        "reallocation_type": "task_offload",
                        "current_assignee": author,
                        "suggested_assignee": None,
                        "reason": f"Author {author} has {pr_count} open PRs. Consider reassigning older PRs to reduce context switching.",
                        "confidence": min(0.4 + (pr_count - 4) * 0.1, 0.8),
                    }
        except Exception:
            pass
        return None

    # ── Reviewer matching ────────────────────────────────────

    async def _find_best_reviewer(
        self,
        pr_detail: Dict[str, Any],
        exclude: List[str],
        org_id: Optional[str],
    ) -> Optional[Dict[str, Any]]:
        """Find the best alternative reviewer based on expertise + load."""
        db = _get_db()
        if not db:
            return None

        repo = pr_detail.get("repository", "")

        # Get expertise candidates
        candidates: List[Dict[str, Any]] = []
        try:
            es_result = db.table("expertise_scores").select("contributor, expertise_score, module").order("expertise_score", desc=True).limit(50).execute()
            for row in (es_result.data or []):
                contributor = row.get("contributor", "")
                if contributor and contributor not in exclude:
                    candidates.append({
                        "reviewer": contributor,
                        "expertise": float(row.get("expertise_score", 0)),
                        "module": row.get("module", ""),
                    })
        except Exception:
            pass

        # Also check knowledge_map
        try:
            km_result = db.table("knowledge_map").select("developer, expertise_score").order("expertise_score", desc=True).limit(50).execute()
            existing = {c["reviewer"] for c in candidates}
            for row in (km_result.data or []):
                dev = row.get("developer", "")
                if dev and dev not in exclude and dev not in existing:
                    candidates.append({
                        "reviewer": dev,
                        "expertise": float(row.get("expertise_score", 0)),
                        "module": "",
                    })
        except Exception:
            pass

        if not candidates:
            return None

        # Enrich with workload
        try:
            wl = db.table("team_workload").select("member_name, pr_count").execute()
            wl_map = {r["member_name"]: r.get("pr_count", 0) for r in (wl.data or [])}
        except Exception:
            wl_map = {}

        # Score: 60% expertise + 40% inverse load
        max_load = max(wl_map.values()) if wl_map else 1
        max_load = max(max_load, 1)

        best = None
        best_score = -1.0
        for c in candidates:
            load = wl_map.get(c["reviewer"], 0)
            match_score = 0.6 * c["expertise"] + 0.4 * (1.0 - load / max_load)
            if match_score > best_score:
                best_score = match_score
                best = {"reviewer": c["reviewer"], "score": c["expertise"], "load": load, "match": round(match_score, 3)}

        return best

    # ── LLM explanation ──────────────────────────────────────

    async def _generate_explanation(self, suggestion: Dict[str, Any], pr_detail: Dict[str, Any]) -> Optional[str]:
        """Generate a human-readable explanation via LLM. Falls back to None."""
        try:
            from ..services.llm_client import LLMClient
            llm = LLMClient()
            if not llm.client:
                return None

            realloc_type = suggestion.get("reallocation_type", "")
            current = suggestion.get("current_assignee", "unknown")
            suggested = suggestion.get("suggested_assignee", "")
            reason = suggestion.get("reason", "")
            pr_title = pr_detail.get("pr_title", "")
            pr_number = pr_detail.get("pr_number", "")

            prompt = (
                f"PR #{pr_number} \"{pr_title}\". "
                f"Reallocation type: {realloc_type}. "
                f"Current: {current}. Suggested: {suggested}. "
                f"Context: {reason} "
                "Write a concise 2-sentence explanation of why this improves team throughput."
            )

            response = llm.client.generate_content(prompt)
            text = (response.text or "").strip()
            return text[:500] if text else None
        except Exception:
            return None

    # ── Persistence ──────────────────────────────────────────

    async def _persist(self, suggestion: Dict[str, Any], org_id: Optional[str]) -> None:
        db = _get_db()
        if not db:
            return
        try:
            db.table("pr_reallocation_log").insert({
                "pr_number": suggestion.get("pr_number"),
                "repository": suggestion.get("repository", ""),
                "reallocation_type": suggestion.get("reallocation_type"),
                "current_assignee": suggestion.get("current_assignee"),
                "suggested_assignee": suggestion.get("suggested_assignee"),
                "reason": suggestion.get("reason"),
                "ai_explanation": suggestion.get("ai_explanation"),
                "confidence": suggestion.get("confidence", 0),
                "org_id": org_id,
            }).execute()
        except Exception as exc:
            _log.warning("Failed to persist reallocation: %s", exc)

    async def _broadcast(self, suggestion: Dict[str, Any]) -> None:
        try:
            from ..core.websocket_manager import manager
            await manager.broadcast({
                "type": "pr_reallocation_suggestion",
                "data": suggestion,
            })
        except Exception:
            pass
