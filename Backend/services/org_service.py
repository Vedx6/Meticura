"""Organization management service — org CRUD, member management, GitLab data sync."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from .db_manager import get_db
from .gitlab_service import GitLabService


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug or "org"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class OrgService:
    def __init__(self):
        self.db = get_db()
        self.gitlab = GitLabService()

    # ── Organization CRUD ────────────────────────────────────

    async def create_org(self, name: str, creator_email: str, gitlab_org: Optional[str] = None, gitlab_url: Optional[str] = None) -> Dict[str, Any]:
        slug = _slugify(name)
        if not self.db:
            raise ValueError("Database not available")

        # Look up creator user id
        user_result = self.db.table("users").select("id").eq("email", creator_email).limit(1).execute()
        creator_id = user_result.data[0]["id"] if user_result.data else None

        # Ensure slug is unique
        existing = self.db.table("organizations").select("id").eq("slug", slug).execute()
        if existing.data:
            slug = f"{slug}-{int(datetime.now(timezone.utc).timestamp()) % 10000}"

        insert_payload: Dict[str, Any] = {
            "name": name,
            "slug": slug,
            "gitlab_org": gitlab_org,
            "created_by": creator_id,
        }
        if gitlab_url:
            insert_payload["gitlab_url"] = gitlab_url.rstrip("/")

        org = self.db.table("organizations").insert(insert_payload).execute()

        org_data = org.data[0] if org.data else {}
        org_id = org_data.get("id")

        # Assign creator to org as admin
        if org_id and creator_id:
            self.db.table("users").update({
                "org_id": org_id,
                "role": "admin",
            }).eq("id", creator_id).execute()

        org_data["member_count"] = 1
        return org_data

    async def get_org(self, org_id: str) -> Optional[Dict[str, Any]]:
        if not self.db:
            return None
        result = self.db.table("organizations").select("*").eq("id", org_id).limit(1).execute()
        if not result.data:
            return None
        org = result.data[0]
        members = self.db.table("users").select("id").eq("org_id", org_id).execute()
        org["member_count"] = len(members.data) if members.data else 0
        return org

    async def get_org_for_user(self, email: str) -> Optional[Dict[str, Any]]:
        if not self.db:
            return None
        user = self.db.table("users").select("org_id").eq("email", email).limit(1).execute()
        if not user.data or not user.data[0].get("org_id"):
            return None
        return await self.get_org(user.data[0]["org_id"])

    # ── Member Management ────────────────────────────────────

    async def get_members(self, org_id: str) -> List[Dict[str, Any]]:
        if not self.db:
            return []
        result = (
            self.db.table("users")
            .select("id, email, full_name, role, gitlab_username, avatar_url, gitlab_data, is_active, created_at")
            .eq("org_id", org_id)
            .order("created_at")
            .execute()
        )
        return result.data or []

    async def add_member(self, org_id: str, data: Dict[str, Any], hashed_password: str) -> Dict[str, Any]:
        if not self.db:
            raise ValueError("Database not available")

        # Check if email already exists
        existing = self.db.table("users").select("id,org_id").eq("email", data["email"]).limit(1).execute()
        if existing.data:
            if existing.data[0].get("org_id"):
                raise ValueError("User already belongs to an organization")
            # Existing user without org — assign them
            self.db.table("users").update({
                "org_id": org_id,
                "role": data.get("role", "member"),
                "gitlab_username": data.get("gitlab_username"),
                "full_name": data.get("full_name"),
            }).eq("id", existing.data[0]["id"]).execute()
            return {**existing.data[0], "role": data.get("role", "member")}

        # Create new user
        user_payload = {
            "email": data["email"],
            "full_name": data.get("full_name", ""),
            "hashed_password": hashed_password,
            "role": data.get("role", "member"),
            "gitlab_username": data.get("gitlab_username"),
            "org_id": org_id,
        }
        result = self.db.table("users").insert(user_payload).execute()
        user = result.data[0] if result.data else {}

        # Fetch GitLab data
        if data.get("gitlab_username"):
            try:
                gl_data = await self.gitlab.get_full_profile(data["gitlab_username"])
                self.db.table("users").update({
                    "avatar_url": gl_data.get("avatar_url"),
                    "gitlab_data": gl_data,
                }).eq("id", user.get("id")).execute()
                user["avatar_url"] = gl_data.get("avatar_url")
                user["gitlab_data"] = gl_data
            except Exception:
                pass

        return user

    async def update_member(self, member_id: str, data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        if not self.db:
            return None
        update = {k: v for k, v in data.items() if v is not None}
        if not update:
            return None
        result = self.db.table("users").update(update).eq("id", member_id).execute()
        return result.data[0] if result.data else None

    async def remove_member(self, member_id: str) -> bool:
        if not self.db:
            return False
        self.db.table("users").update({"org_id": None, "role": "member"}).eq("id", member_id).execute()
        return True

    async def sync_gitlab_data(self, member_id: str) -> Optional[Dict[str, Any]]:
        if not self.db:
            return None
        user = self.db.table("users").select("gitlab_username").eq("id", member_id).limit(1).execute()
        if not user.data or not user.data[0].get("gitlab_username"):
            return None

        username = user.data[0]["gitlab_username"]
        gl_data = await self.gitlab.get_full_profile(username)

        self.db.table("users").update({
            "avatar_url": gl_data.get("avatar_url"),
            "gitlab_data": gl_data,
        }).eq("id", member_id).execute()

        return gl_data

        return gh_data

    # ── User onboarding state ────────────────────────────────

    async def get_user_profile(self, email: str) -> Dict[str, Any]:
        if not self.db:
            return {"email": email, "role": "member", "org_id": None, "needs_onboarding": True}
        result = (
            self.db.table("users")
            .select("id, email, full_name, role, org_id, gitlab_username, avatar_url, is_active, created_at")
            .eq("email", email)
            .limit(1)
            .execute()
        )
        if not result.data:
            return {"email": email, "role": "member", "org_id": None, "needs_onboarding": True}
        user = result.data[0]
        user["needs_onboarding"] = not user.get("org_id")
        return user
