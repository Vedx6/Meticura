"""GitHub integration router — search users, repos, and get AI-powered summaries."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query

from ..routers.auth import get_current_user
from ..services.llm_client import LLMClient

router = APIRouter(prefix="/github", tags=["GitHub"])

GITHUB_API = "https://api.github.com"
_HEADERS = {"Accept": "application/vnd.github+json"}


# ── User Profile ─────────────────────────────────────────────

@router.get("/user/{username}")
async def get_github_user(username: str, current_user: dict = Depends(get_current_user)):
    """Fetch a GitHub user profile."""
    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.get(f"{GITHUB_API}/users/{username}", headers=_HEADERS)

    if r.status_code == 404:
        raise HTTPException(status_code=404, detail=f"GitHub user '{username}' not found")
    if r.status_code == 403:
        raise HTTPException(status_code=403, detail="GitHub API rate limit exceeded")
    if r.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch GitHub user")

    data = r.json()
    return {
        "login": data.get("login"),
        "name": data.get("name"),
        "avatar_url": data.get("avatar_url"),
        "bio": data.get("bio"),
        "public_repos": data.get("public_repos", 0),
        "followers": data.get("followers", 0),
        "following": data.get("following", 0),
        "html_url": data.get("html_url"),
        "company": data.get("company"),
        "location": data.get("location"),
        "created_at": data.get("created_at"),
    }


# ── User Repos ───────────────────────────────────────────────

@router.get("/user/{username}/repos")
async def get_user_repos(
    username: str,
    limit: int = Query(20, ge=1, le=100),
    current_user: dict = Depends(get_current_user),
):
    """Fetch public repositories for a GitHub user."""
    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.get(
            f"{GITHUB_API}/users/{username}/repos",
            params={
                "per_page": limit,
                "sort": "updated",
                "direction": "desc",
                "type": "owner",
            },
            headers=_HEADERS,
        )

    if r.status_code == 404:
        raise HTTPException(status_code=404, detail=f"GitHub user '{username}' not found")
    if r.status_code == 403:
        raise HTTPException(status_code=403, detail="GitHub API rate limit exceeded")
    if r.status_code != 200:
        raise HTTPException(status_code=502, detail="Failed to fetch repositories")

    repos = []
    for repo in r.json():
        repos.append({
            "id": repo.get("id"),
            "name": repo.get("name"),
            "full_name": repo.get("full_name"),
            "description": repo.get("description"),
            "language": repo.get("language"),
            "stargazers_count": repo.get("stargazers_count", 0),
            "forks_count": repo.get("forks_count", 0),
            "open_issues_count": repo.get("open_issues_count", 0),
            "html_url": repo.get("html_url"),
            "updated_at": repo.get("updated_at"),
            "created_at": repo.get("created_at"),
        })
    return repos


# ── Repo Summary with AI ─────────────────────────────────────

@router.get("/repos/{owner}/{repo}/summary")
async def get_repo_summary(
    owner: str,
    repo: str,
    current_user: dict = Depends(get_current_user),
):
    """Fetch repo details, recent activity, and generate an AI analysis."""
    metrics: Dict[str, Any] = {}
    recent_activity: Dict[str, Any] = {}

    async with httpx.AsyncClient(timeout=20.0) as client:
        # 1. Repo info
        rr = await client.get(f"{GITHUB_API}/repos/{owner}/{repo}", headers=_HEADERS)
        if rr.status_code != 200:
            raise HTTPException(status_code=rr.status_code, detail="Failed to fetch repository")
        repo_data = rr.json()

        metrics["open_issues_count"] = repo_data.get("open_issues_count", 0)
        metrics["stargazers_count"] = repo_data.get("stargazers_count", 0)
        metrics["forks_count"] = repo_data.get("forks_count", 0)
        metrics["language"] = repo_data.get("language")

        # 2. Recent commits
        cr = await client.get(
            f"{GITHUB_API}/repos/{owner}/{repo}/commits",
            params={"per_page": 10},
            headers=_HEADERS,
        )
        commits = []
        if cr.status_code == 200:
            for c in cr.json():
                commit_data = c.get("commit", {})
                commits.append({
                    "sha": c.get("sha", "")[:8],
                    "message": commit_data.get("message", ""),
                    "author": commit_data.get("author", {}).get("name", "Unknown"),
                    "date": commit_data.get("author", {}).get("date", ""),
                })
        metrics["recent_commits_count"] = len(commits)
        recent_activity["commits"] = commits

        # 3. Open PRs
        pr = await client.get(
            f"{GITHUB_API}/repos/{owner}/{repo}/pulls",
            params={"state": "open", "per_page": 10},
            headers=_HEADERS,
        )
        prs = []
        if pr.status_code == 200:
            for p in pr.json():
                prs.append({
                    "id": p.get("id"),
                    "number": p.get("number"),
                    "title": p.get("title"),
                    "user": {"login": p.get("user", {}).get("login", "")},
                    "html_url": p.get("html_url"),
                    "commits": p.get("commits", 0),
                    "created_at": p.get("created_at"),
                })
        metrics["total_prs"] = len(prs)
        recent_activity["open_prs"] = prs

        # 4. Contributors
        contr = await client.get(
            f"{GITHUB_API}/repos/{owner}/{repo}/contributors",
            params={"per_page": 10},
            headers=_HEADERS,
        )
        contributors_count = 0
        if contr.status_code == 200:
            contributors_count = len(contr.json())
        metrics["contributors_count"] = contributors_count

    # 5. Generate AI summary
    ai_summary = "AI summary unavailable."
    llm = LLMClient()
    if llm.client:
        import json
        prompt = f"""Analyze this GitHub repository and provide a brief summary:

Repository: {owner}/{repo}
Description: {repo_data.get('description', 'N/A')}
Language: {repo_data.get('language', 'N/A')}
Stars: {metrics['stargazers_count']} | Forks: {metrics['forks_count']}
Open Issues: {metrics['open_issues_count']} | Open PRs: {metrics['total_prs']}
Contributors: {contributors_count}

Recent commits: {json.dumps(commits[:5], default=str)}
Open PRs: {json.dumps([{{"title": p["title"], "user": p["user"]["login"]}} for p in prs[:5]], default=str)}

Provide:
1. A brief overview of the project's health and activity level
2. Key observations about development patterns
3. Potential risks or areas of concern
4. One recommendation for improvement

Keep it concise — under 200 words. Be specific and reference data."""

        try:
            response = llm.client.generate_content(prompt)
            text = (response.text or "").strip()
            if text.startswith("```"):
                text = text.split("\n", 1)[1].rsplit("```", 1)[0].strip()
            ai_summary = text
        except Exception as e:
            ai_summary = f"Could not generate AI analysis: {str(e)}"

    return {
        "full_name": f"{owner}/{repo}",
        "description": repo_data.get("description"),
        "metrics": metrics,
        "recent_activity": recent_activity,
        "ai_summary": ai_summary,
    }
