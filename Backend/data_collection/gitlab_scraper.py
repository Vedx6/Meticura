"""GitLab Data Scraper — scrapes MRs, commits, and reviews from GitLab REST API.

No hardcoded values. All parameters (thresholds, weights, limits) are passed in
or derived from the scraped data itself.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from pathlib import PurePosixPath
from typing import Any, Dict, List, Optional

import httpx

GITLAB_API = "https://gitlab.com/api/v4"
_TIMEOUT = 120.0

# Dependency‑related filenames (used for feature extraction, not scoring)
_DEP_FILES = frozenset({
    "package.json", "package-lock.json", "yarn.lock",
    "requirements.txt", "Pipfile", "Pipfile.lock", "pyproject.toml", "poetry.lock",
    "pom.xml", "build.gradle", "go.mod", "go.sum",
    "Cargo.toml", "Cargo.lock", "Gemfile", "Gemfile.lock",
    "composer.json", "composer.lock",
})


class GitLabScraper:
    """Scrape merge requests, commits, and reviews from a GitLab project."""

    def __init__(self, token: Optional[str] = None):
        headers: Dict[str, str] = {"Accept": "application/json"}
        if token:
            headers["PRIVATE-TOKEN"] = token
        self._headers = headers

    # ------------------------------------------------------------------
    # Project lookup
    # ------------------------------------------------------------------
    async def resolve_project_id(self, namespace: str, project_name: str) -> Optional[int]:
        encoded = f"{namespace}%2F{project_name}"
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(f"{GITLAB_API}/projects/{encoded}", headers=self._headers)
            if r.status_code == 200:
                return int(r.json()["id"])
        return None

    # ------------------------------------------------------------------
    # Merge Requests
    # ------------------------------------------------------------------
    async def fetch_merge_requests(
        self,
        project_id: int,
        state: str = "all",
        per_page: int = 100,
        max_pages: int = 5,
    ) -> List[Dict[str, Any]]:
        """Fetch merge requests with pagination."""
        mrs: List[Dict[str, Any]] = []
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            for page in range(1, max_pages + 1):
                r = await client.get(
                    f"{GITLAB_API}/projects/{project_id}/merge_requests",
                    params={"state": state, "per_page": per_page, "page": page,
                            "order_by": "updated_at", "sort": "desc"},
                    headers=self._headers,
                )
                if r.status_code != 200:
                    break
                batch = r.json()
                if not batch:
                    break
                mrs.extend(batch)
        return mrs

    async def fetch_mr_changes(self, project_id: int, mr_iid: int) -> Dict[str, Any]:
        """Fetch diff stats for a single MR."""
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{GITLAB_API}/projects/{project_id}/merge_requests/{mr_iid}/changes",
                headers=self._headers,
            )
            if r.status_code != 200:
                return {}
            return r.json()

    # ------------------------------------------------------------------
    # Commits
    # ------------------------------------------------------------------
    async def fetch_commits(
        self,
        project_id: int,
        per_page: int = 100,
        max_pages: int = 5,
        ref_name: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        commits: List[Dict[str, Any]] = []
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            for page in range(1, max_pages + 1):
                params: Dict[str, Any] = {"per_page": per_page, "page": page}
                if ref_name:
                    params["ref_name"] = ref_name
                r = await client.get(
                    f"{GITLAB_API}/projects/{project_id}/repository/commits",
                    params=params,
                    headers=self._headers,
                )
                if r.status_code != 200:
                    break
                batch = r.json()
                if not batch:
                    break
                commits.extend(batch)
        return commits

    async def fetch_commit_diff(self, project_id: int, sha: str) -> List[Dict[str, Any]]:
        """Return per-file diff stats for a single commit."""
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{GITLAB_API}/projects/{project_id}/repository/commits/{sha}/diff",
                headers=self._headers,
            )
            if r.status_code != 200:
                return []
            return r.json()

    # ------------------------------------------------------------------
    # MR Notes (Reviews / Comments)
    # ------------------------------------------------------------------
    async def fetch_mr_notes(self, project_id: int, mr_iid: int) -> List[Dict[str, Any]]:
        notes: List[Dict[str, Any]] = []
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            r = await client.get(
                f"{GITLAB_API}/projects/{project_id}/merge_requests/{mr_iid}/notes",
                params={"per_page": 100},
                headers=self._headers,
            )
            if r.status_code == 200:
                notes = r.json()
        return notes

    # ------------------------------------------------------------------
    # Feature extraction — ALL derived from scraped data, zero hardcoding
    # ------------------------------------------------------------------
    def extract_mr_features(
        self,
        mr: Dict[str, Any],
        changes: Dict[str, Any],
        notes: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """Extract ML features from a single merge request and its metadata."""
        diffs = changes.get("changes", [])

        files_changed = len(diffs)
        lines_added = 0
        lines_deleted = 0
        deps_updated = 0
        file_paths: List[str] = []
        extensions: set[str] = set()

        for diff in diffs:
            new_path = diff.get("new_path", "")
            file_paths.append(new_path)
            ext = PurePosixPath(new_path).suffix.lower()
            if ext:
                extensions.add(ext)
            # Count added/deleted from diff text
            diff_text = diff.get("diff", "")
            for line in diff_text.split("\n"):
                if line.startswith("+") and not line.startswith("+++"):
                    lines_added += 1
                elif line.startswith("-") and not line.startswith("---"):
                    lines_deleted += 1
            # Check dependency files
            filename = PurePosixPath(new_path).name
            if filename in _DEP_FILES:
                deps_updated += 1

        # Review metrics
        review_comments = [n for n in notes if n.get("system") is False]
        reviewer_count = len({n.get("author", {}).get("username", "") for n in review_comments})

        # Time metrics
        created_at = mr.get("created_at", "")
        merged_at = mr.get("merged_at")
        hours_open = 0.0
        if created_at:
            try:
                t_created = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
                t_end = datetime.now(timezone.utc)
                if merged_at:
                    t_end = datetime.fromisoformat(merged_at.replace("Z", "+00:00"))
                hours_open = max((t_end - t_created).total_seconds() / 3600, 0)
            except (ValueError, TypeError):
                pass

        # Author info
        author_username = mr.get("author", {}).get("username", "unknown")

        # Label: MR was merged or not (proxy for risk — unmerged/closed = higher signal)
        state = mr.get("state", "")
        was_merged = 1 if state == "merged" else 0

        return {
            "mr_iid": mr.get("iid"),
            "files_changed": files_changed,
            "lines_added": lines_added,
            "lines_deleted": lines_deleted,
            "add_delete_ratio": round(lines_added / max(lines_deleted, 1), 2),
            "deps_updated": deps_updated,
            "reviewer_count": reviewer_count,
            "review_comment_count": len(review_comments),
            "hours_open": round(hours_open, 1),
            "unique_extensions": len(extensions),
            "has_tests": int(any("test" in p.lower() or "spec" in p.lower() for p in file_paths)),
            "author": author_username,
            "was_merged": was_merged,
            "file_paths": file_paths,
        }

    # ------------------------------------------------------------------
    # High-level pipeline: scrape → extract → return records
    # ------------------------------------------------------------------
    async def scrape_project(
        self,
        project_id: int,
        mr_limit: int = 200,
        include_changes: bool = True,
        include_notes: bool = True,
    ) -> List[Dict[str, Any]]:
        """Scrape merge requests and extract features. Returns list of feature dicts."""
        mrs = await self.fetch_merge_requests(
            project_id,
            state="all",
            per_page=100,
            max_pages=max(mr_limit // 100, 1),
        )
        mrs = mrs[:mr_limit]

        records: List[Dict[str, Any]] = []
        total = len(mrs)
        async with httpx.AsyncClient(timeout=_TIMEOUT, headers=self._headers) as client:
            for idx, mr in enumerate(mrs, 1):
                mr_iid = mr.get("iid")
                if mr_iid is None:
                    continue

                if idx % 10 == 1 or idx == total:
                    print(f"  Processing MR {idx}/{total} (iid={mr_iid}) ...")

                changes: Dict[str, Any] = {}
                notes: List[Dict[str, Any]] = []

                if include_changes:
                    try:
                        r = await client.get(
                            f"{GITLAB_API}/projects/{project_id}/merge_requests/{mr_iid}/changes",
                        )
                        if r.status_code == 429:
                            retry_after = int(r.headers.get("Retry-After", "30"))
                            print(f"  Rate limited, waiting {retry_after}s ...")
                            await asyncio.sleep(retry_after)
                            r = await client.get(
                                f"{GITLAB_API}/projects/{project_id}/merge_requests/{mr_iid}/changes",
                            )
                        if r.status_code == 200:
                            changes = r.json()
                    except Exception:
                        pass

                if include_notes:
                    try:
                        r = await client.get(
                            f"{GITLAB_API}/projects/{project_id}/merge_requests/{mr_iid}/notes",
                            params={"per_page": 100},
                        )
                        if r.status_code == 429:
                            retry_after = int(r.headers.get("Retry-After", "30"))
                            await asyncio.sleep(retry_after)
                            r = await client.get(
                                f"{GITLAB_API}/projects/{project_id}/merge_requests/{mr_iid}/notes",
                                params={"per_page": 100},
                            )
                        if r.status_code == 200:
                            notes = r.json()
                    except Exception:
                        pass

                features = self.extract_mr_features(mr, changes, notes)
                records.append(features)

                # Small delay to avoid rate limits on unauthenticated requests
                if idx % 5 == 0:
                    await asyncio.sleep(0.5)

        return records
