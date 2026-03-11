"""Priority Service - score PR urgency for review queues."""


def compute_priority(risk_score: float, hours_since_opened: float, dependencies_changed: bool) -> dict:
    staleness = min(hours_since_opened / 72.0, 1.0)
    dep_flag = 1.0 if dependencies_changed else 0.0

    priority = (risk_score / 100.0 * 0.40) + (staleness * 0.30) + (dep_flag * 0.30)
    priority = round(priority, 3)

    if priority > 0.7:
        badge = "URGENT"
        badge_color = "RED"
    elif priority > 0.4:
        badge = "REVIEW SOON"
        badge_color = "YELLOW"
    else:
        badge = "NORMAL"
        badge_color = "GREEN"

    return {
        "priority_score": priority,
        "badge": badge,
        "badge_color": badge_color,
        "breakdown": {
            "risk_component": round(risk_score / 100.0 * 0.40, 3),
            "staleness_component": round(staleness * 0.30, 3),
            "dependency_component": round(dep_flag * 0.30, 3),
        },
    }
