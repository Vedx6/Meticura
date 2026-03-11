"""Risk Router - project and PR-level risk APIs."""

from fastapi import APIRouter

from ..services.risk_engine import compute_pr_risk, compute_risk

router = APIRouter(prefix="/risk", tags=["Risk Engine"])


def _get_db_client():
    """Return a DB client compatible with both current and future branches."""
    try:
        from ..services.db_manager import get_db  # type: ignore

        return get_db()
    except Exception:
        pass

    try:
        from ..services.database import SupabaseService

        svc = SupabaseService()
        return svc.get_client() if svc.client else None
    except Exception:
        return None


@router.get("/")
async def get_current_risk():
    db = _get_db_client()

    open_prs = 0
    blocked_tasks = 0
    total_tasks = 0
    recent_events = []

    if db:
        try:
            wl_result = db.table("team_workload").select("*").execute()
            workload = wl_result.data or []
            open_prs = sum(item.get("pr_count", 0) for item in workload)
            blocked_tasks = sum(item.get("blocked_count", 0) for item in workload)
            total_tasks = sum(item.get("task_count", 0) for item in workload)
        except Exception as exc:
            print(f"Workload fetch error: {exc}")

        try:
            events_result = (
                db.table("gitlab_events")
                .select("*")
                .order("created_at", desc=True)
                .limit(20)
                .execute()
            )
            recent_events = events_result.data or []
        except Exception as exc:
            print(f"Events fetch error: {exc}")

    risk = compute_risk(open_prs, blocked_tasks, total_tasks, recent_events)

    if db:
        try:
            db.table("risk_log").insert(
                {
                    "pr_count": open_prs,
                    "blocked_count": blocked_tasks,
                    "risk_level": risk["level"],
                    "risk_score": risk["score"],
                    "ml_score": risk.get("ml_score"),
                    "reasons": risk["reasons"],
                    "triggered_by": "api_poll",
                }
            ).execute()
        except Exception as exc:
            print(f"Risk log save error: {exc}")

    return {
        "level": risk["level"],
        "color": risk["color"],
        "score": risk["score"],
        "reasons": risk["reasons"],
    }


@router.get("/history")
async def get_risk_history(limit: int = 20):
    db = _get_db_client()
    if not db:
        return {"entries": []}

    try:
        result = (
            db.table("risk_log")
            .select("*")
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )
        return {"entries": result.data or []}
    except Exception:
        return {"entries": []}


@router.post("/recalc")
async def force_recalculation():
    risk = await get_current_risk()

    try:
        from ..core.websocket_manager import manager  # type: ignore

        await manager.broadcast({"type": "risk_update", "data": risk})
    except Exception:
        pass

    return risk


@router.get("/pr/{pr_number}")
async def get_pr_risk(pr_number: int, repository: str = ""):
    db = _get_db_client()

    if db and repository:
        try:
            result = (
                db.table("pr_risk_scores")
                .select("*")
                .eq("pr_number", pr_number)
                .eq("repository", repository)
                .order("created_at", desc=True)
                .limit(1)
                .execute()
            )
            if result.data:
                return result.data[0]
        except Exception:
            pass

    return compute_pr_risk(files_changed=0, lines_added=0, lines_deleted=0)
