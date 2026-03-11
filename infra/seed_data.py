"""
Seed script - run with: python -m infra.seed_data
Populates demo data for hackathon presentation.
"""
import os
import sys

from dotenv import load_dotenv
from supabase import create_client

load_dotenv(os.path.join(os.path.dirname(__file__), "..", "Backend", ".env"))

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")


def seed():
    if not SUPABASE_URL or not SUPABASE_KEY or not SUPABASE_URL.startswith("http"):
        print("ERROR: Set SUPABASE_URL and SUPABASE_KEY in Backend/.env")
        sys.exit(1)

    db = create_client(SUPABASE_URL, SUPABASE_KEY)

    workload_data = [
        {"member_name": "Alice", "task_count": 5, "blocked_count": 0, "pr_count": 3, "expertise_score": 0.85},
        {"member_name": "Bob", "task_count": 6, "blocked_count": 1, "pr_count": 2, "expertise_score": 0.72},
        {"member_name": "Charlie", "task_count": 7, "blocked_count": 1, "pr_count": 1, "expertise_score": 0.65},
        {"member_name": "Dave", "task_count": 8, "blocked_count": 0, "pr_count": 1, "expertise_score": 0.58},
    ]
    for row in workload_data:
        db.table("team_workload").upsert(row, on_conflict="member_name").execute()

    project = {
        "name": "Meticura Platform",
        "description": "AI-Driven Project Intelligence Platform",
        "repository_url": "https://gitlab.com/meticura/platform",
        "sprint_number": 1,
        "status": "active",
        "risk_level": "LOW",
    }
    db.table("projects").upsert(project, on_conflict="name").execute()

    print("Seed data inserted successfully!")


if __name__ == "__main__":
    seed()
