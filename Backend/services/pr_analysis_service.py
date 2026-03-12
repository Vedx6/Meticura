"""PR Analysis Service — orchestrates priority scoring, feature enrichment, and persistence.

Self-contained service that does NOT modify any existing files.
Uses the existing risk_engine, priority_service, and database modules.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from ..ml.pr_priority_predictor import predict_priority, is_model_available
from ..services.risk_engine import compute_pr_risk
from ..services.reallocation_engine import ReallocationEngine

_log = logging.getLogger("pr_analysis")

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_URGENT_LABELS = {"urgent", "critical", "hotfix", "p0", "p1", "blocker"}
_MAIN_BRANCHES = {"main", "master", "production", "release", "develop"}


def _get_db():
    """Import DB client without hard-wiring to a single module."""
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


def _badge_for(score: float) -> str:
    if score > 0.7:
        return "URGENT"
    if score > 0.4:
        return "REVIEW SOON"
    return "NORMAL"


# ---------------------------------------------------------------------------
# Core class
# ---------------------------------------------------------------------------


_DB_TABLE_MISSING_CODES = {"PGRST205", "42P01"}


def _is_missing_table(exc: Exception) -> bool:
    """Return True when the exception is a Supabase 'table not found' error."""
    msg = str(exc)
    return any(code in msg for code in _DB_TABLE_MISSING_CODES)


class PRAnalysisService:
    """Stateless orchestrator — instantiable from any router / webhook."""

    # ── Score a single PR ────────────────────────────────────

    async def score_pr(self, pr_data: Dict[str, Any], org_id: Optional[str] = None) -> Dict[str, Any]:
        """Full scoring pipeline for one PR.

        ``pr_data`` should include keys matching ScorePRRequest fields.
        Returns a dict matching PRPriorityDetail shape.
        """
        enriched = await self._enrich_features(pr_data, org_id)

        # 1) Risk engine score (0–100)
        risk = compute_pr_risk(
            files_changed=enriched.get("files_changed", 0),
            lines_added=enriched.get("lines_added", 0),
            lines_deleted=enriched.get("lines_deleted", 0),
            dependencies_updated=enriched.get("dependencies_changed", False),
            reviewer_count=enriched.get("reviewer_count", 0),
            author_experience=enriched.get("author_experience", 0.5),
        )

        # 2) ML priority prediction (0–1)
        ml_priority = predict_priority(enriched)

        # 3) Blend
        blended, breakdown = self._blend_scores(
            ml_priority=ml_priority,
            risk_score=risk["score"],
            hours_open=enriched.get("hours_open", 0),
            reviewer_load=enriched.get("reviewer_load", 0),
            deps_flag=enriched.get("dependencies_changed", False),
        )

        badge = _badge_for(blended)

        # 4) Reasons
        reasons: List[str] = list(risk.get("reasons", []))
        if enriched.get("hours_open", 0) > 48:
            reasons.append(f"Open for {enriched['hours_open']:.0f}h without merge")
        if enriched.get("reviewer_load", 0) > 5:
            reasons.append(f"Reviewer(s) have {enriched['reviewer_load']} open reviews — bottleneck")
        if enriched.get("label_priority_flag"):
            reasons.append("Marked with a priority label")

        result: Dict[str, Any] = {
            "pr_number": pr_data.get("pr_number", 0),
            "pr_title": pr_data.get("pr_title"),
            "pr_url": pr_data.get("pr_url"),
            "repository": pr_data.get("repository", ""),
            "author": pr_data.get("author"),
            "reviewers": pr_data.get("reviewers", []),
            "priority_score": round(blended, 4),
            "priority_badge": badge,
            "risk_level": risk["level"],
            "risk_score": float(risk["score"]),
            "ml_priority_probability": round(ml_priority, 4) if ml_priority is not None else None,
            "breakdown": breakdown,
            "reasons": reasons,
            "features_snapshot": {k: enriched.get(k) for k in (
                "files_changed", "lines_added", "lines_deleted", "dependencies_changed",
                "has_tests", "reviewer_count", "review_comment_count", "hours_open",
                "unique_extensions", "author_experience", "reviewer_load",
                "target_is_main", "label_priority_flag",
            )},
            "reallocation": None,
            "scored_at": datetime.now(timezone.utc).isoformat(),
            "hours_open": enriched.get("hours_open", 0),
            "files_changed": enriched.get("files_changed", 0),
            "has_reallocation": False,
        }

        # 5) Persist
        await self._persist(result, org_id)

        # 6) WebSocket broadcast (best-effort)
        await self._broadcast(result)

        return result

    # ── Batch score ──────────────────────────────────────────

    async def score_all_open_prs(self, org_id: Optional[str] = None) -> Dict[str, Any]:
        """Re-score all open PRs: pulls from GitLab API directly + any stored webhook events."""
        db = _get_db()
        if not db:
            return {"scored": 0, "error": "DB not available"}

        # Keyed by (pr_number, repository) — prefer GitLab API data over webhook stubs
        pr_map: Dict[tuple, Dict[str, Any]] = {}

        # 1) Fetch live open MRs straight from GitLab API
        try:
            gitlab_mrs = await self._fetch_gitlab_open_mrs(org_id)
            for pr in gitlab_mrs:
                key = (pr["pr_number"], pr["repository"])
                pr_map[key] = pr
        except Exception as exc:
            _log.warning("GitLab API MR fetch failed: %s", exc)

        # 2) Fill in any webhook events not already covered
        try:
            query = db.table("gitlab_events").select("*").eq("event_type", "pull_request").order("created_at", desc=True).limit(100)
            if org_id:
                query = query.eq("org_id", org_id)
            result = query.execute()
            for event in (result.data or []):
                pr_data = self._event_to_pr_data(event)
                key = (pr_data["pr_number"], pr_data["repository"])
                if key not in pr_map:
                    pr_map[key] = pr_data
        except Exception as exc:
            _log.warning("Failed to fetch PR events: %s", exc)

        scored = 0
        realloc_engine = ReallocationEngine()
        scored_results = []
        for pr_data in pr_map.values():
            try:
                result = await self.score_pr(pr_data, org_id)
                scored += 1
                scored_results.append(result)
            except Exception as exc:
                _log.warning("Failed to score PR %s: %s", pr_data.get("pr_number"), exc)

        # Auto-check reallocation triggers for scored PRs
        for result in scored_results:
            try:
                await realloc_engine.check_and_suggest(result, org_id=org_id)
            except Exception as exc:
                _log.debug("Reallocation check failed for PR %s: %s", result.get("pr_number"), exc)

        return {"scored": scored}

    async def _fetch_gitlab_open_mrs(self, org_id: Optional[str]) -> List[Dict[str, Any]]:
        """Fetch open MRs directly from GitLab API using the org's configured project."""
        import httpx
        from urllib.parse import quote
        from datetime import datetime, timezone
        from ..core.config import settings

        # Resolve org's gitlab_project and optional self-hosted URL
        gitlab_project: Optional[str] = None
        base_url = (settings.GITLAB_URL or "https://gitlab.com").rstrip("/")

        if org_id:
            db = _get_db()
            if db:
                try:
                    res = db.table("organizations").select("gitlab_project,gitlab_url,gitlab_org").eq("id", org_id).execute()
                    org = (res.data or [{}])[0]
                    proj = org.get("gitlab_project") or None
                    namespace = org.get("gitlab_org") or None
                    if proj:
                        # Build full path if namespace not already embedded
                        if namespace and "/" not in proj:
                            gitlab_project = f"{namespace}/{proj}"
                        else:
                            gitlab_project = proj
                    if org.get("gitlab_url"):
                        base_url = org["gitlab_url"].rstrip("/")
                except Exception:
                    pass

        if not gitlab_project:
            _log.info("No gitlab_project configured for org %s — skipping live MR fetch", org_id)
            return []

        api_base = f"{base_url}/api/v4"
        headers: Dict[str, str] = {"Accept": "application/json"}
        if settings.GITLAB_TOKEN:
            headers["PRIVATE-TOKEN"] = settings.GITLAB_TOKEN

        encoded = quote(gitlab_project, safe="")
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                f"{api_base}/projects/{encoded}/merge_requests",
                params={"state": "opened", "per_page": 50, "order_by": "updated_at"},
                headers=headers,
            )

        if r.status_code != 200:
            _log.warning("GitLab MR endpoint returned %s for project %s", r.status_code, gitlab_project)
            return []

        mrs: List[Dict[str, Any]] = []
        for mr in r.json():
            hours_open = 0.0
            if mr.get("created_at"):
                try:
                    dt = datetime.fromisoformat(mr["created_at"].replace("Z", "+00:00"))
                    hours_open = round((datetime.now(timezone.utc) - dt).total_seconds() / 3600, 1)
                except Exception:
                    pass
            mrs.append({
                "pr_number": mr["iid"],
                "repository": gitlab_project,
                "pr_title": mr.get("title", ""),
                "pr_url": mr.get("web_url"),
                "author": mr.get("author", {}).get("username"),
                "reviewers": [rv.get("username") for rv in (mr.get("reviewers") or [])],
                "reviewer_count": len(mr.get("reviewers") or []),
                "files_changed": int(mr.get("changes_count") or 0),
                "lines_added": int(mr.get("lines_added") or 0),
                "lines_deleted": int(mr.get("lines_deleted") or 0),
                "dependencies_changed": False,
                "has_tests": False,
                "review_comment_count": int(mr.get("user_notes_count") or 0),
                "hours_open": hours_open,
                "target_branch": mr.get("target_branch"),
                "labels": list(mr.get("labels") or []),
            })

        _log.info("Fetched %d open MRs from GitLab for project %s", len(mrs), gitlab_project)
        return mrs

    # ── Queue ────────────────────────────────────────────────

    async def get_priority_queue(
        self,
        org_id: Optional[str] = None,
        project_id: Optional[int] = None,
        limit: int = 100,
    ) -> List[Dict[str, Any]]:
        """Return priority-ranked open PRs."""
        db = _get_db()
        if not db:
            return []

        try:
            query = db.table("pr_priority_scores").select("*").eq("is_open", True).order("priority_score", desc=True).limit(limit)
            if org_id:
                query = query.eq("org_id", org_id)
            if project_id:
                query = query.eq("project_id", project_id)
            result = query.execute()
            rows = result.data or []
            entries = []
            for row in rows:
                entries.append({
                    "pr_number": row.get("pr_number"),
                    "pr_title": row.get("pr_title"),
                    "pr_url": row.get("pr_url"),
                    "repository": row.get("repository", ""),
                    "author": row.get("author"),
                    "reviewers": row.get("reviewers", []),
                    "priority_score": row.get("priority_score", 0),
                    "priority_badge": row.get("priority_badge", "NORMAL"),
                    "risk_level": row.get("risk_level", "LOW"),
                    "risk_score": row.get("risk_score", 0),
                    "hours_open": row.get("hours_open", 0),
                    "files_changed": row.get("files_changed", 0),
                    "has_reallocation": row.get("reallocation_suggested", False),
                    "scored_at": row.get("scored_at"),
                })
            return entries
        except Exception as exc:
            if _is_missing_table(exc):
                _log.error(
                    "Table 'pr_priority_scores' not found. "
                    "Run infra/migrate_pr_tables.sql in Supabase SQL Editor."
                )
            else:
                _log.warning("Queue fetch error: %s", exc)
            return []

    # ── Single PR detail ─────────────────────────────────────

    async def get_pr_detail(self, pr_number: int, repository: str = "", org_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
        db = _get_db()
        if not db:
            return None
        try:
            query = db.table("pr_priority_scores").select("*").eq("pr_number", pr_number).order("scored_at", desc=True).limit(1)
            if repository:
                query = query.eq("repository", repository)
            if org_id:
                query = query.eq("org_id", org_id)
            result = query.execute()
            if result.data:
                row = result.data[0]
                return {
                    "pr_number": row.get("pr_number"),
                    "pr_title": row.get("pr_title"),
                    "pr_url": row.get("pr_url"),
                    "repository": row.get("repository", ""),
                    "author": row.get("author"),
                    "reviewers": row.get("reviewers", []),
                    "priority_score": row.get("priority_score", 0),
                    "priority_badge": row.get("priority_badge", "NORMAL"),
                    "risk_level": row.get("risk_level", "LOW"),
                    "risk_score": row.get("risk_score", 0),
                    "ml_priority_probability": row.get("ml_priority_probability"),
                    "breakdown": row.get("breakdown", {}),
                    "reasons": row.get("reasons", []),
                    "features_snapshot": {
                        "files_changed": row.get("files_changed"),
                        "lines_added": row.get("lines_added"),
                        "lines_deleted": row.get("lines_deleted"),
                        "dependencies_changed": row.get("dependencies_changed"),
                        "has_tests": row.get("has_tests"),
                        "reviewer_count": row.get("reviewer_count"),
                        "review_comments": row.get("review_comments"),
                        "hours_open": row.get("hours_open"),
                        "author_experience": row.get("author_experience"),
                        "target_branch": row.get("target_branch"),
                    },
                    "reallocation": row.get("reallocation_details") if row.get("reallocation_suggested") else None,
                    "scored_at": row.get("scored_at"),
                }
        except Exception as exc:
            _log.warning("PR detail error: %s", exc)
        return None

    # ── Stats ────────────────────────────────────────────────

    async def get_stats(self, org_id: Optional[str] = None) -> Dict[str, Any]:
        db = _get_db()
        stats: Dict[str, Any] = {
            "total_open_prs": 0,
            "urgent_count": 0,
            "review_soon_count": 0,
            "normal_count": 0,
            "avg_priority_score": 0.0,
            "avg_hours_open": 0.0,
            "top_bottleneck_reviewers": [],
            "priority_trend_7d": [],
            "reallocation_acceptance_rate": None,
        }
        if not db:
            return stats

        try:
            query = db.table("pr_priority_scores").select("*").eq("is_open", True)
            if org_id:
                query = query.eq("org_id", org_id)
            result = query.execute()
            rows = result.data or []

            stats["total_open_prs"] = len(rows)
            if rows:
                scores = [r.get("priority_score", 0) for r in rows]
                stats["avg_priority_score"] = round(sum(scores) / len(scores), 3)
                hours = [r.get("hours_open", 0) for r in rows]
                stats["avg_hours_open"] = round(sum(hours) / len(hours), 1)
                stats["urgent_count"] = sum(1 for r in rows if r.get("priority_badge") == "URGENT")
                stats["review_soon_count"] = sum(1 for r in rows if r.get("priority_badge") == "REVIEW SOON")
                stats["normal_count"] = sum(1 for r in rows if r.get("priority_badge") == "NORMAL")

                # Bottleneck reviewers
                reviewer_prs: Dict[str, List[float]] = {}
                for r in rows:
                    for rv in (r.get("reviewers") or []):
                        reviewer_prs.setdefault(rv, []).append(r.get("priority_score", 0))
                bottlenecks = sorted(
                    [{"reviewer": rv, "pr_count": len(prs), "avg_priority": round(sum(prs)/len(prs), 3)}
                     for rv, prs in reviewer_prs.items()],
                    key=lambda x: x["pr_count"],
                    reverse=True,
                )[:5]
                stats["top_bottleneck_reviewers"] = bottlenecks

                # Build 7-day priority trend from scored_at timestamps
                from collections import defaultdict
                day_buckets: Dict[str, List[float]] = defaultdict(list)
                for r in rows:
                    sa = r.get("scored_at")
                    if sa:
                        try:
                            day_str = str(sa)[:10]  # "YYYY-MM-DD"
                            day_buckets[day_str].append(r.get("priority_score", 0))
                        except Exception:
                            pass
                if day_buckets:
                    sorted_days = sorted(day_buckets.keys())[-7:]
                    trend_data = []
                    for d in sorted_days:
                        day_scores = day_buckets[d]
                        avg_s = sum(day_scores) / len(day_scores) if day_scores else 0
                        urgent_r = sum(1 for s in day_scores if s > 0.7) / len(day_scores) if day_scores else 0
                        trend_data.append({
                            "date": d,
                            "avg_score": round(avg_s, 3),
                            "urgent_ratio": round(urgent_r, 3),
                        })
                    stats["priority_trend_7d"] = trend_data

        except Exception as exc:
            if _is_missing_table(exc):
                _log.error(
                    "Table 'pr_priority_scores' not found. "
                    "Run infra/migrate_pr_tables.sql in Supabase SQL Editor."
                )
            else:
                _log.warning("Stats fetch error: %s", exc)

        # Reallocation acceptance rate
        try:
            realloc_result = db.table("pr_reallocation_log").select("was_accepted").execute()
            realloc_rows = realloc_result.data or []
            decided = [r for r in realloc_rows if r.get("was_accepted") is not None]
            if decided:
                accepted = sum(1 for r in decided if r["was_accepted"])
                stats["reallocation_acceptance_rate"] = round(accepted / len(decided), 3)
        except Exception as exc:
            if not _is_missing_table(exc):
                _log.warning("Reallocation rate fetch error: %s", exc)

        return stats

    # ── Private helpers ──────────────────────────────────────

    async def _enrich_features(self, pr_data: Dict[str, Any], org_id: Optional[str]) -> Dict[str, Any]:
        """Add derived features from DB context."""
        enriched = dict(pr_data)

        # Compute derived features
        lines_added = enriched.get("lines_added", 0)
        lines_deleted = enriched.get("lines_deleted", 0)
        enriched["churn_ratio"] = round(lines_added / max(lines_deleted, 1), 2)

        target = enriched.get("target_branch", "")
        enriched["target_is_main"] = 1 if (target or "").lower() in _MAIN_BRANCHES else 0

        labels = enriched.get("labels", [])
        enriched["label_priority_flag"] = 1 if any(l.lower() in _URGENT_LABELS for l in labels) else 0

        # Defaults for fields we may not have yet
        enriched.setdefault("author_experience", 0.5)
        enriched.setdefault("reviewer_load", 0)
        enriched.setdefault("unique_extensions", 0)
        enriched.setdefault("project_avg_merge_hours", 24.0)
        enriched.setdefault("author_recent_merge_rate", 0.8)
        enriched.setdefault("blocked_tasks_in_project", 0)
        enriched.setdefault("open_prs_in_project", 0)
        enriched.setdefault("deps_updated", 1 if enriched.get("dependencies_changed") else 0)

        db = _get_db()
        if not db:
            return enriched

        # Author experience from knowledge_map
        author = enriched.get("author")
        if author:
            try:
                km = db.table("knowledge_map").select("expertise_score").eq("developer", author).order("expertise_score", desc=True).limit(1).execute()
                if km.data:
                    enriched["author_experience"] = float(km.data[0].get("expertise_score", 0.5))
            except Exception:
                pass

            # Also try expertise_scores
            try:
                es = db.table("expertise_scores").select("expertise_score").eq("contributor", author).order("expertise_score", desc=True).limit(1).execute()
                if es.data:
                    enriched["author_experience"] = max(enriched["author_experience"], float(es.data[0].get("expertise_score", 0)))
            except Exception:
                pass

        # Reviewer load from team_workload
        reviewers = enriched.get("reviewers", [])
        if reviewers:
            try:
                wl = db.table("team_workload").select("member_name, pr_count").execute()
                wl_map = {r["member_name"]: r.get("pr_count", 0) for r in (wl.data or [])}
                enriched["reviewer_load"] = sum(wl_map.get(rv, 0) for rv in reviewers)
            except Exception:
                pass

        # Open PRs and blocked tasks in project
        repo = enriched.get("repository", "")
        if repo:
            try:
                open_q = db.table("pr_priority_scores").select("id", count="exact").eq("repository", repo).eq("is_open", True).execute()
                enriched["open_prs_in_project"] = open_q.count or 0
            except Exception:
                pass

        return enriched

    def _blend_scores(
        self,
        ml_priority: Optional[float],
        risk_score: float,
        hours_open: float,
        reviewer_load: int,
        deps_flag: bool,
    ) -> tuple[float, Dict[str, float]]:
        """Weighted blend of all signals → single 0–1 score."""
        norm_risk = min(risk_score / 100.0, 1.0)
        staleness = min(hours_open / 72.0, 1.0)
        load_signal = min(reviewer_load / 10.0, 1.0)
        dep_signal = 1.0 if deps_flag else 0.0

        if ml_priority is not None:
            ml_component = round(ml_priority * 0.40, 4)
            risk_component = round(norm_risk * 0.30, 4)
        else:
            # No ML model — shift weight to rule-based risk
            ml_component = 0.0
            risk_component = round(norm_risk * 0.55, 4)

        staleness_component = round(staleness * 0.15, 4)
        load_component = round(load_signal * 0.10, 4)
        dep_component = round(dep_signal * 0.05, 4)

        blended = ml_component + risk_component + staleness_component + load_component + dep_component
        blended = round(min(max(blended, 0.0), 1.0), 4)

        breakdown = {
            "ml_model": ml_component,
            "risk_engine": risk_component,
            "staleness": staleness_component,
            "reviewer_load": load_component,
            "dependency_flag": dep_component,
        }

        return blended, breakdown

    async def _persist(self, result: Dict[str, Any], org_id: Optional[str]) -> None:
        """Upsert priority score to DB."""
        db = _get_db()
        if not db:
            return

        row = {
            "pr_number": result["pr_number"],
            "pr_title": result.get("pr_title"),
            "pr_url": result.get("pr_url"),
            "repository": result["repository"],
            "author": result.get("author"),
            "reviewers": result.get("reviewers", []),
            "priority_score": result["priority_score"],
            "priority_badge": result["priority_badge"],
            "risk_score": result.get("risk_score"),
            "risk_level": result.get("risk_level"),
            "ml_priority_probability": result.get("ml_priority_probability"),
            "files_changed": result.get("files_changed", 0),
            "lines_added": result.get("features_snapshot", {}).get("lines_added", 0),
            "lines_deleted": result.get("features_snapshot", {}).get("lines_deleted", 0),
            "dependencies_changed": result.get("features_snapshot", {}).get("dependencies_changed", False),
            "has_tests": result.get("features_snapshot", {}).get("has_tests", False),
            "reviewer_count": result.get("features_snapshot", {}).get("reviewer_count", 0),
            "hours_open": result.get("hours_open", 0),
            "author_experience": result.get("features_snapshot", {}).get("author_experience", 0.5),
            "review_comments": result.get("features_snapshot", {}).get("review_comment_count", 0),
            "target_branch": result.get("features_snapshot", {}).get("target_branch"),
            "breakdown": result.get("breakdown", {}),
            "reasons": result.get("reasons", []),
            "reallocation_suggested": result.get("has_reallocation", False),
            "reallocation_type": result.get("reallocation", {}).get("reallocation_type") if result.get("reallocation") else None,
            "reallocation_details": result.get("reallocation", {}),
            "scored_at": datetime.now(timezone.utc).isoformat(),
            "org_id": org_id,
            "is_open": True,
        }

        try:
            # Try upsert: delete old open entry for same PR, then insert
            db.table("pr_priority_scores").delete().eq(
                "pr_number", result["pr_number"]
            ).eq("repository", result["repository"]).eq("is_open", True).execute()

            db.table("pr_priority_scores").insert(row).execute()
        except Exception as exc:
            _log.warning("Failed to persist PR priority: %s", exc)

    async def _broadcast(self, result: Dict[str, Any]) -> None:
        """Best-effort WebSocket broadcast."""
        try:
            from ..core.websocket_manager import manager
            await manager.broadcast({
                "type": "pr_priority_update",
                "data": {
                    "pr_number": result["pr_number"],
                    "repository": result["repository"],
                    "priority_score": result["priority_score"],
                    "priority_badge": result["priority_badge"],
                    "risk_level": result.get("risk_level"),
                },
            })
        except Exception:
            pass

    def _event_to_pr_data(self, event: Dict[str, Any]) -> Dict[str, Any]:
        """Convert a gitlab_events row to ScorePRRequest-compatible dict."""
        files_changed_raw = event.get("files_changed", [])
        files_count = len(files_changed_raw) if isinstance(files_changed_raw, list) else int(files_changed_raw or 0)

        return {
            "pr_number": event.get("id", 0),
            "repository": event.get("repository", ""),
            "files_changed": files_count,
            "lines_added": event.get("lines_added", 0),
            "lines_deleted": event.get("lines_deleted", 0),
            "dependencies_changed": event.get("dependencies_changed", False),
            "has_tests": False,
            "reviewer_count": 0,
            "review_comment_count": 0,
            "hours_open": 0,
            "author": event.get("author"),
            "target_branch": event.get("branch"),
            "labels": [],
            "pr_title": event.get("action", "PR"),
            "pr_url": None,
            "reviewers": [],
        }
