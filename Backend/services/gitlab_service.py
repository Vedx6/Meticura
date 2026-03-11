"""GitLab API integration service — fetches user profiles, projects, commits, languages."""

from typing import Any, Dict, List, Optional

import httpx


GITLAB_API = "https://gitlab.com/api/v4"
_TIMEOUT = 10.0


class GitLabService:
    """Wrapper around the GitLab REST API."""

    def __init__(self, token: Optional[str] = None):
        headers: Dict[str, str] = {}
        if token:
            headers["PRIVATE-TOKEN"] = token
        self._headers = headers

    async def get_user(self, username: str) -> Optional[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{GITLAB_API}/users",
                params={"username": username},
                headers=self._headers,
            )
            if r.status_code != 200:
                return None
            users = r.json()
            if not users:
                return None
            data = users[0]
            return {
                "login": data.get("username"),
                "name": data.get("name"),
                "avatar_url": data.get("avatar_url"),
                "bio": data.get("bio"),
                "public_repos": 0,
                "followers": 0,
                "html_url": data.get("web_url"),
                "company": data.get("organization"),
                "location": data.get("location"),
                "created_at": data.get("created_at"),
                "id": data.get("id"),
            }

    async def get_projects(self, username: str, limit: int = 10) -> List[Dict[str, Any]]:
        user = await self.get_user(username)
        if not user or not user.get("id"):
            return []

        user_id = user["id"]
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{GITLAB_API}/users/{user_id}/projects",
                params={"order_by": "updated_at", "per_page": limit, "visibility": "public"},
                headers=self._headers,
            )
            if r.status_code != 200:
                return []
            projects = []
            for proj in r.json():
                projects.append({
                    "name": proj.get("name"),
                    "full_name": proj.get("path_with_namespace"),
                    "description": proj.get("description"),
                    "language": None,
                    "stargazers_count": proj.get("star_count", 0),
                    "forks_count": proj.get("forks_count", 0),
                    "open_issues_count": proj.get("open_issues_count", 0),
                    "updated_at": proj.get("last_activity_at"),
                    "html_url": proj.get("web_url"),
                    "id": proj.get("id"),
                })
            return projects

    async def get_languages(self, username: str) -> List[str]:
        projects = await self.get_projects(username, limit=20)
        langs: set = set()
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            for proj in projects[:10]:
                proj_id = proj.get("id")
                if not proj_id:
                    continue
                r = await client.get(
                    f"{GITLAB_API}/projects/{proj_id}/languages",
                    headers=self._headers,
                )
                if r.status_code == 200:
                    lang_data = r.json()
                    langs.update(lang_data.keys())
        return sorted(langs)

    async def get_recent_commits(self, username: str, limit: int = 30) -> List[Dict[str, Any]]:
        projects = await self.get_projects(username, limit=5)
        commits: List[Dict[str, Any]] = []
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            for proj in projects[:5]:
                proj_id = proj.get("id")
                if not proj_id:
                    continue
                r = await client.get(
                    f"{GITLAB_API}/projects/{proj_id}/repository/commits",
                    params={"per_page": 10},
                    headers=self._headers,
                )
                if r.status_code != 200:
                    continue
                for c in r.json():
                    if c.get("author_name", "").lower() == username.lower() or c.get("author_email", "").lower().startswith(username.lower()):
                        commits.append({
                            "sha": c.get("short_id", c.get("id", "")[:7]),
                            "message": (c.get("title") or c.get("message") or "")[:120],
                            "repo": proj.get("full_name"),
                            "date": c.get("created_at"),
                        })
                if len(commits) >= limit:
                    break
        return commits[:limit]

    async def get_full_profile(self, username: str) -> Dict[str, Any]:
        user = await self.get_user(username) or {}
        projects = await self.get_projects(username, limit=10)
        languages = await self.get_languages(username)
        commits = await self.get_recent_commits(username, limit=20)
        return {
            "username": username,
            "avatar_url": user.get("avatar_url"),
            "bio": user.get("bio"),
            "public_repos": len(projects),
            "followers": user.get("followers", 0),
            "total_commits": len(commits),
            "top_languages": languages,
            "recent_repos": projects[:6],
            "recent_commits": commits[:10],
            "profile_url": user.get("html_url"),
        }
