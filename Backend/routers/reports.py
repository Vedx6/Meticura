"""Summary Report router — generates comprehensive project health reports."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException

from ..routers.auth import get_current_user
from ..core.config import settings
from ..services.db_manager import get_db, get_user_org_id
from ..services.gitlab_integration import GitLabIntegration
from ..services.llm_client import LLMClient

router = APIRouter(prefix="/reports", tags=["Reports"])


# ── helpers ──────────────────────────────────────────────────

def _get_org_info(org_id: Optional[str]) -> Dict[str, Any]:
    db = get_db()
    if not db or not org_id:
        return {}
    try:
        result = db.table("organizations").select("*").eq("id", org_id).limit(1).execute()
        if result.data:
            return result.data[0]
    except Exception:
        pass
    return {}


def _get_org_members(org_id: Optional[str]) -> List[Dict]:
    db = get_db()
    if not db or not org_id:
        return []
    try:
        result = (
            db.table("users")
            .select("id, email, full_name, gitlab_username, role")
            .eq("org_id", org_id)
            .execute()
        )
        return result.data or []
    except Exception:
        return []


# ── Summary Report ───────────────────────────────────────────

@router.get("/summary")
async def get_summary_report(current_user: dict = Depends(get_current_user)):
    """Generate a comprehensive project health summary report."""
    db = get_db()
    org_id = get_user_org_id(current_user["email"])
    org_info = _get_org_info(org_id)
    members = _get_org_members(org_id)

    report: Dict[str, Any] = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "org_name": org_info.get("name", "Unknown"),
        "team_size": len(members),
    }

    # 1. Risk overview
    risk_section: Dict[str, Any] = {"current": None, "history": [], "trend": "stable"}
    if db:
        try:
            latest = db.table("risk_log").select("*").order("created_at", desc=True).limit(1).execute()
            if latest.data:
                r = latest.data[0]
                risk_section["current"] = {
                    "level": r.get("risk_level", "LOW"),
                    "score": r.get("risk_score", 0),
                    "reasons": r.get("reasons", []),
                }
        except Exception:
            pass
        try:
            history = db.table("risk_log").select("risk_score, risk_level, created_at").order("created_at", desc=True).limit(10).execute()
            if history.data:
                risk_section["history"] = history.data
                scores = [h["risk_score"] for h in history.data if h.get("risk_score") is not None]
                if len(scores) >= 2:
                    if scores[0] > scores[-1] + 5:
                        risk_section["trend"] = "increasing"
                    elif scores[0] < scores[-1] - 5:
                        risk_section["trend"] = "decreasing"
        except Exception:
            pass
    report["risk"] = risk_section

    # 2. Workload overview
    workload_section: Dict[str, Any] = {"members": [], "total_tasks": 0, "total_blocked": 0, "avg_utilization": 0}
    if db:
        try:
            wl_query = db.table("team_workload").select("*")
            if org_id:
                wl_query = wl_query.eq("org_id", org_id)
            wl = wl_query.execute()
            if wl.data:
                workload_section["members"] = wl.data
                workload_section["total_tasks"] = sum(m.get("task_count", 0) for m in wl.data)
                workload_section["total_blocked"] = sum(m.get("blocked_count", 0) for m in wl.data)
                utils = [m.get("utilization", 0) for m in wl.data if m.get("utilization") is not None]
                if utils:
                    workload_section["avg_utilization"] = round(sum(utils) / len(utils), 1)
        except Exception:
            pass
    report["workload"] = workload_section

    # 3. Project stats
    project_section: Dict[str, Any] = {"count": 0, "projects": [], "task_breakdown": {}}
    if db:
        try:
            proj_query = db.table("projects").select("*")
            if org_id:
                proj_query = proj_query.eq("org_id", org_id)
            projs = proj_query.execute()
            if projs.data:
                project_section["count"] = len(projs.data)
                project_section["projects"] = [
                    {"id": p["id"], "name": p.get("name", ""), "status": p.get("status", "")}
                    for p in projs.data[:10]
                ]
                # Task breakdown per status
                all_proj_ids = [p["id"] for p in projs.data]
                if all_proj_ids:
                    tasks = db.table("tasks").select("status").in_("project_id", all_proj_ids).execute()
                    if tasks.data:
                        breakdown: Dict[str, int] = {}
                        for t in tasks.data:
                            s = t.get("status", "unknown")
                            breakdown[s] = breakdown.get(s, 0) + 1
                        project_section["task_breakdown"] = breakdown
        except Exception:
            pass
    report["projects"] = project_section

    # 4. Recent activity — try live GitLab first, fall back to cached DB events
    activity_section: Dict[str, Any] = {"total_events": 0, "recent_events": []}
    gitlab_org_for_activity = org_info.get("gitlab_org") or settings.GITLAB_ORG or None
    if gitlab_org_for_activity:
        try:
            gl_act = GitLabIntegration(base_url=org_info.get("gitlab_url"))
            projects = await gl_act.get_org_projects(
                gitlab_org_for_activity, limit=3,
                project=org_info.get("gitlab_project"),
            )
            live_events: List[Dict] = []
            for proj in projects[:3]:
                evts = await gl_act.get_project_events(proj["id"], limit=5)
                for ev in evts:
                    live_events.append({
                        "event_type": ev.get("action", "event"),
                        "repository": proj.get("name", ""),
                        "created_at": ev.get("created_at", ""),
                        "actor": ev.get("author", ""),
                    })
            if live_events:
                activity_section["total_events"] = len(live_events)
                activity_section["recent_events"] = live_events[:5]
        except Exception:
            pass
    # Supplement with DB cache if live fetch got nothing
    if not activity_section["recent_events"] and db:
        try:
            events = db.table("gitlab_events").select("id, event_type, repository, created_at").order("created_at", desc=True).limit(20).execute()
            if events.data:
                activity_section["total_events"] = len(events.data)
                activity_section["recent_events"] = events.data[:5]
        except Exception:
            pass
    report["activity"] = activity_section

    # 5. AI Insights summary
    insights_section: Dict[str, Any] = {"unread_count": 0, "by_type": {}, "by_severity": {}, "recent": []}
    if db:
        try:
            insights = db.table("ai_insights").select("*").eq("is_read", False)
            if org_id:
                insights = insights.eq("org_id", org_id)
            result = insights.order("created_at", desc=True).limit(50).execute()
            if result.data:
                insights_section["unread_count"] = len(result.data)
                for ins in result.data:
                    t = ins.get("insight_type", "other")
                    s = ins.get("severity", "info")
                    insights_section["by_type"][t] = insights_section["by_type"].get(t, 0) + 1
                    insights_section["by_severity"][s] = insights_section["by_severity"].get(s, 0) + 1
                insights_section["recent"] = [
                    {"title": i["title"], "summary": i.get("summary", ""), "type": i.get("insight_type"), "severity": i.get("severity")}
                    for i in result.data[:5]
                ]
        except Exception:
            pass
    report["insights"] = insights_section

    # 6. ML model status
    ml_section: Dict[str, Any] = {"trained": False}
    try:
        from ..data_collection.ensemble_trainer import predict_risk
        ml_section["trained"] = True
    except Exception:
        pass
    report["ml_model"] = ml_section

    # 7. GitLab integration stats
    gitlab_section: Dict[str, Any] = {"connected_members": 0, "org_connected": False}
    gitlab_usernames = [m["gitlab_username"] for m in members if m.get("gitlab_username")]
    gitlab_section["connected_members"] = len(gitlab_usernames)
    # org_connected is true if the org has gitlab_org in DB OR GITLAB_ORG env is set
    gitlab_section["org_connected"] = bool(org_info.get("gitlab_org") or settings.GITLAB_ORG)
    if gitlab_usernames:
        try:
            gl = GitLabIntegration(base_url=org_info.get("gitlab_url"))
            open_mrs = 0
            for u in gitlab_usernames[:5]:
                mrs = await gl.get_member_open_mrs(u, limit=10)
                open_mrs += len(mrs)
            gitlab_section["total_open_mrs"] = open_mrs
        except Exception:
            gitlab_section["total_open_mrs"] = 0
    report["gitlab"] = gitlab_section

    return report


@router.post("/summary/ai")
async def generate_ai_summary(current_user: dict = Depends(get_current_user)):
    """Use AI to generate a natural-language executive summary from project data."""
    # First get the raw report data
    db = get_db()
    org_id = get_user_org_id(current_user["email"])
    org_info = _get_org_info(org_id)

    # Gather context
    context: Dict[str, Any] = {"org_name": org_info.get("name", "Unknown")}

    if db:
        try:
            risk = db.table("risk_log").select("*").order("created_at", desc=True).limit(1).execute()
            if risk.data:
                context["risk"] = risk.data[0]
        except Exception:
            pass
        try:
            wl_query = db.table("team_workload").select("*")
            if org_id:
                wl_query = wl_query.eq("org_id", org_id)
            wl = wl_query.execute()
            if wl.data:
                context["workload"] = wl.data
        except Exception:
            pass
        try:
            insights = db.table("ai_insights").select("title, summary, insight_type, severity").eq("is_read", False)
            if org_id:
                insights = insights.eq("org_id", org_id)
            result = insights.limit(10).execute()
            if result.data:
                context["active_insights"] = result.data
        except Exception:
            pass
        try:
            proj_query = db.table("projects").select("name, status")
            if org_id:
                proj_query = proj_query.eq("org_id", org_id)
            projs = proj_query.execute()
            if projs.data:
                context["projects"] = projs.data
        except Exception:
            pass

    llm = LLMClient()
    if not llm.client:
        return {
            "summary": "AI summary unavailable — GEMINI_API_KEY is not configured.",
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }

    prompt = f"""You are Meticura AI. Generate a concise executive project health summary report.

PROJECT DATA:
{json.dumps(context, default=str, indent=2)}

Write a structured report with these sections:
1. **Overall Health** — one sentence overall status
2. **Risk Status** — current risk level, trend, and top concerns
3. **Team Workload** — who is overloaded, who has capacity
4. **Key Insights** — top 2-3 actionable findings
5. **Recommendations** — 2-3 specific next steps

Be specific, reference names and numbers. Keep it under 300 words.
Use markdown formatting.
"""

    try:
        response = llm.client.generate_content(prompt)
        summary_text = (response.text or "").strip()
        if summary_text.startswith("```"):
            summary_text = summary_text.split("\n", 1)[1].rsplit("```", 1)[0].strip()
        return {
            "summary": summary_text,
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }
    except Exception as e:
        return {
            "summary": f"Could not generate AI summary: {str(e)}",
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }
