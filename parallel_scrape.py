"""Parallel GitLab MR scraper - scrapes data concurrently, flushes every 100 rows to CSV."""

from __future__ import annotations

import asyncio
import csv
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import PurePosixPath
from typing import Any, Dict, List, Optional

import httpx
import numpy as np
import pandas as pd

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
GITLAB_API = "https://gitlab.com/api/v4"
TIMEOUT = 60.0
CONCURRENCY = 3          # parallel project scrapers (reduced to avoid connection issues)
MR_PER_PROJECT = 300     # MRs to fetch per project
FLUSH_EVERY = 100        # flush to CSV every N records
TARGET_ROWS = 10_000
OUTPUT_CSV = os.path.join("Backend", "ml", "scraped_dataset.csv")

FEATURE_COLUMNS = [
    "files_changed", "lines_added", "lines_deleted", "add_delete_ratio",
    "deps_updated", "reviewer_count", "review_comment_count",
    "hours_open", "unique_extensions", "has_tests",
]
ALL_COLUMNS = [
    "mr_iid", *FEATURE_COLUMNS, "author", "was_merged", "is_risky",
]

_DEP_FILES = frozenset({
    "package.json", "package-lock.json", "yarn.lock",
    "requirements.txt", "Pipfile", "Pipfile.lock", "pyproject.toml", "poetry.lock",
    "pom.xml", "build.gradle", "go.mod", "go.sum",
    "Cargo.toml", "Cargo.lock", "Gemfile", "Gemfile.lock",
    "composer.json", "composer.lock",
})

# Large, active public GitLab projects
PROJECTS = [
    # Direct namespace/project (these work)
    ("fdroid", "fdroidclient"),
    ("fdroid", "fdroidserver"),
    ("fdroid", "repomaker"),
    ("inkscape", "inkscape"),
    ("postmarketOS", "pmaports"),
    ("graphviz", "graphviz"),
    ("tortoisegit", "tortoisegit"),
    ("CalcProgrammer1", "OpenRGB"),
    ("mailman", "mailman"),
    ("wireshark", "wireshark"),
    ("NTPsec", "ntpsec"),
    ("procps-ng", "procps"),
    ("AuroraOSS", "AuroraStore"),
    ("AuroraOSS", "AuroraDroid"),
    ("libvirt", "libvirt"),
    ("qemu-project", "qemu"),
    ("cryptsetup", "cryptsetup"),
    # GNOME uses subgroups: GNOME/project-name
    ("GNOME", "gnome-shell"),
    ("GNOME", "mutter"),
    ("GNOME", "gtk"),
    ("GNOME", "glib"),
    ("GNOME", "epiphany"),
    ("GNOME", "nautilus"),
    ("GNOME", "gnome-software"),
    ("GNOME", "gnome-control-center"),
    ("GNOME", "gnome-builder"),
    ("GNOME", "evolution"),
    ("GNOME", "gnome-maps"),
    ("GNOME", "gnome-calendar"),
    ("GNOME", "gnome-contacts"),
    ("GNOME", "gnome-terminal"),
    ("GNOME", "gnome-text-editor"),
    ("GNOME", "gnome-calculator"),
    ("GNOME", "file-roller"),
    ("GNOME", "eog"),
    ("GNOME", "evince"),
    ("GNOME", "gedit"),
    # freedesktop.org uses subgroups too
    ("mesa", "mesa"),
    ("pipewire", "pipewire"),
    ("wayland", "wayland"),
    # More active projects
    ("gitlab-org", "gitlab-runner"),
    ("gitlab-org", "cli"),
    ("veloren", "veloren"),
    ("OpenMW", "openmw"),
    ("pgjones", "quart"),
    ("accounts-sso", "signond"),
    ("rocketlogger", "rocketlogger"),
]


# ---------------------------------------------------------------------------
# CSV writer (append mode, thread-safe via asyncio single-thread)
# ---------------------------------------------------------------------------
class CSVFlusher:
    """Append-only CSV writer that flushes in chunks."""

    def __init__(self, path: str, columns: List[str]):
        self.path = path
        self.columns = columns
        self.buffer: List[Dict[str, Any]] = []
        self.total_written = 0
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        # Write header (overwrite)
        with open(path, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=columns, extrasaction="ignore")
            writer.writeheader()

    def add(self, record: Dict[str, Any]):
        self.buffer.append(record)
        if len(self.buffer) >= FLUSH_EVERY:
            self.flush()

    def flush(self):
        if not self.buffer:
            return
        with open(self.path, "a", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=self.columns, extrasaction="ignore")
            writer.writerows(self.buffer)
        self.total_written += len(self.buffer)
        print(f"    [FLUSH] Wrote {len(self.buffer)} rows -> total {self.total_written} in CSV")
        self.buffer.clear()  # free RAM


# ---------------------------------------------------------------------------
# Feature extraction (standalone, no class needed)
# ---------------------------------------------------------------------------
def extract_features(mr: Dict, changes: Dict, notes: List[Dict]) -> Dict[str, Any]:
    diffs = changes.get("changes", [])
    files_changed = len(diffs)
    lines_added = lines_deleted = deps_updated = 0
    file_paths: List[str] = []
    extensions: set = set()

    for diff in diffs:
        new_path = diff.get("new_path", "")
        file_paths.append(new_path)
        ext = PurePosixPath(new_path).suffix.lower()
        if ext:
            extensions.add(ext)
        diff_text = diff.get("diff", "")
        for line in diff_text.split("\n"):
            if line.startswith("+") and not line.startswith("+++"):
                lines_added += 1
            elif line.startswith("-") and not line.startswith("---"):
                lines_deleted += 1
        if PurePosixPath(new_path).name in _DEP_FILES:
            deps_updated += 1

    review_comments = [n for n in notes if n.get("system") is False]
    reviewer_count = len({n.get("author", {}).get("username", "") for n in review_comments})

    created_at = mr.get("created_at", "")
    merged_at = mr.get("merged_at")
    hours_open = 0.0
    if created_at:
        try:
            t0 = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
            t1 = datetime.now(timezone.utc)
            if merged_at:
                t1 = datetime.fromisoformat(merged_at.replace("Z", "+00:00"))
            hours_open = max((t1 - t0).total_seconds() / 3600, 0)
        except (ValueError, TypeError):
            pass

    state = mr.get("state", "")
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
        "author": mr.get("author", {}).get("username", "unknown"),
        "was_merged": 1 if state == "merged" else 0,
    }


# ---------------------------------------------------------------------------
# Parallel scraper
# ---------------------------------------------------------------------------
async def resolve_project_id(client: httpx.AsyncClient, ns: str, name: str) -> Optional[int]:
    encoded = f"{ns}%2F{name}"
    try:
        r = await client.get(f"{GITLAB_API}/projects/{encoded}")
        if r.status_code == 200:
            return int(r.json()["id"])
    except Exception:
        pass
    return None


async def _api_get(client: httpx.AsyncClient, url: str, params: dict = None):
    """GET with single retry on 429."""
    try:
        r = await client.get(url, params=params)
        if r.status_code == 429:
            wait = int(r.headers.get("Retry-After", "10"))
            print(f"      Rate-limited, waiting {wait}s ...")
            await asyncio.sleep(wait)
            r = await client.get(url, params=params)
        return r
    except Exception:
        return None


async def scrape_one_project(
    client: httpx.AsyncClient,
    sem: asyncio.Semaphore,
    project_id: int,
    project_label: str,
    flusher: CSVFlusher,
    mr_limit: int = MR_PER_PROJECT,
):
    """Scrape a single project (guarded by semaphore) and feed records to flusher."""
    async with sem:
        print(f"  [START] {project_label} (id={project_id})")
        try:
            # Fetch MR list
            mrs: List[Dict] = []
            max_pages = max(mr_limit // 100, 1)
            for page in range(1, max_pages + 1):
                r = await _api_get(client, f"{GITLAB_API}/projects/{project_id}/merge_requests", {
                    "state": "all", "per_page": 100, "page": page,
                    "order_by": "updated_at", "sort": "desc",
                })
                if r is None or r.status_code != 200:
                    break
                batch = r.json()
                if not batch:
                    break
                mrs.extend(batch)
            mrs = mrs[:mr_limit]

            count = 0
            total = len(mrs)
            for idx, mr in enumerate(mrs, 1):
                try:
                    mr_iid = mr.get("iid")
                    if mr_iid is None:
                        continue

                    # Fetch changes
                    changes: Dict = {}
                    r = await _api_get(client, f"{GITLAB_API}/projects/{project_id}/merge_requests/{mr_iid}/changes")
                    if r and r.status_code == 200:
                        changes = r.json()

                    # Fetch notes
                    notes: List[Dict] = []
                    r = await _api_get(client, f"{GITLAB_API}/projects/{project_id}/merge_requests/{mr_iid}/notes",
                                       {"per_page": 100})
                    if r and r.status_code == 200:
                        notes = r.json()

                    features = extract_features(mr, changes, notes)
                    flusher.add(features)
                    count += 1
                except Exception as e:
                    print(f"      {project_label} MR error: {e}")
                    continue

                # Small delay every 5 MRs to be polite
                if idx % 5 == 0:
                    await asyncio.sleep(0.3)

                if idx % 50 == 0:
                    print(f"    {project_label}: {idx}/{total} MRs processed")

            print(f"  [DONE] {project_label}: {count} records")
            return count
        except Exception as e:
            print(f"  [CRASH] {project_label}: {e}")
            return 0


async def run_scraper():
    t0 = time.time()
    headers = {"Accept": "application/json"}

    flusher = CSVFlusher(OUTPUT_CSV, ALL_COLUMNS)
    sem = asyncio.Semaphore(CONCURRENCY)

    limits = httpx.Limits(max_connections=10, max_keepalive_connections=5)
    async with httpx.AsyncClient(timeout=TIMEOUT, headers=headers, limits=limits, follow_redirects=True) as client:
        # Phase 1: resolve all project IDs in parallel
        print("=== Resolving project IDs ===")
        resolve_tasks = [resolve_project_id(client, ns, name) for ns, name in PROJECTS]
        project_ids = await asyncio.gather(*resolve_tasks)

        valid = []
        for (ns, name), pid in zip(PROJECTS, project_ids):
            if pid is not None:
                valid.append((pid, f"{ns}/{name}"))
                print(f"  OK {ns}/{name} -> {pid}")
            else:
                print(f"  SKIP {ns}/{name}")

        print(f"\n=== Scraping {len(valid)} projects (concurrency={CONCURRENCY}) ===")

        # Phase 2: scrape all projects in parallel (semaphore-limited)
        tasks = [
            scrape_one_project(client, sem, pid, label, flusher)
            for pid, label in valid
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        for i, result in enumerate(results):
            if isinstance(result, Exception):
                print(f"  ERROR {valid[i][1]}: {result}")

    # Final flush
    flusher.flush()
    scraped_count = flusher.total_written
    print(f"\n=== Scraped {scraped_count} records in {time.time() - t0:.1f}s ===")
    return scraped_count


def fill_synthetic(scraped_count: int):
    """Append synthetic data to reach TARGET_ROWS."""
    needed = TARGET_ROWS - scraped_count
    if needed <= 0:
        print(f"Already have {scraped_count} rows, no synthetic needed.")
        return

    print(f"\n=== Generating {needed} synthetic rows ===")
    rng = np.random.default_rng(42)
    import random
    random.seed(42)

    rows: List[Dict] = []
    for i in range(needed):
        files_changed = max(1, int(rng.lognormal(1.5, 1.0)))
        files_changed = min(files_changed, 500)
        lines_added = max(0, int(files_changed * rng.integers(5, 80) + rng.normal(0, 50)))
        lines_deleted = max(0, int(lines_added * rng.uniform(0.1, 1.2) + rng.normal(0, 20)))
        add_delete_ratio = round(lines_added / max(lines_deleted, 1), 2)
        deps_updated = int(rng.random() < 0.15)
        reviewer_count = int(rng.choice(
            [0, 0, 1, 1, 1, 2, 2, 3, 4, 5],
            p=[0.15, 0.10, 0.25, 0.15, 0.10, 0.10, 0.05, 0.05, 0.03, 0.02],
        ))
        review_comment_count = max(0, int(reviewer_count * rng.integers(0, 5) + rng.integers(0, 3)))
        hours_open = round(max(0.1, float(rng.lognormal(3.0, 1.5))), 1)
        hours_open = min(hours_open, 10000.0)
        unique_extensions = max(1, min(int(rng.lognormal(0.5, 0.7)), 20))
        has_tests = int(rng.random() < 0.40)

        rows.append({
            "mr_iid": 100000 + i,
            "files_changed": files_changed,
            "lines_added": lines_added,
            "lines_deleted": lines_deleted,
            "add_delete_ratio": add_delete_ratio,
            "deps_updated": deps_updated,
            "reviewer_count": reviewer_count,
            "review_comment_count": review_comment_count,
            "hours_open": hours_open,
            "unique_extensions": unique_extensions,
            "has_tests": has_tests,
            "author": f"synth_user_{i % 200}",
            "was_merged": int(rng.random() < 0.7),
        })

        # Flush every 1000 synthetic rows
        if len(rows) >= 1000:
            _append_rows(rows)
            rows.clear()

    if rows:
        _append_rows(rows)
        rows.clear()

    # Now auto-label everything
    print("=== Auto-labeling full dataset ===")
    df = pd.read_csv(OUTPUT_CSV)
    # Ensure numeric columns
    for col in FEATURE_COLUMNS:
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)
    # Composite risk score
    total_churn = df["lines_added"] + df["lines_deleted"]

    def _norm(s):
        mn, mx = s.min(), s.max()
        return (s - mn) / (mx - mn) if mx != mn else pd.Series(np.zeros(len(s)), index=s.index)

    composite = (
        _norm(df["files_changed"]) * 0.25
        + _norm(total_churn) * 0.25
        + _norm(df["deps_updated"]) * 0.15
        + (1 - _norm(df["reviewer_count"])) * 0.15
        + (1 - df["has_tests"].astype(float)) * 0.10
        + _norm(df["hours_open"]) * 0.10
    )
    threshold = np.percentile(composite, 75)
    df["is_risky"] = (composite >= threshold).astype(int)

    df.to_csv(OUTPUT_CSV, index=False)
    print(f"=== Final dataset: {len(df)} rows, {int(df['is_risky'].sum())} risky ===")


def _append_rows(rows: List[Dict]):
    with open(OUTPUT_CSV, "a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=ALL_COLUMNS, extrasaction="ignore")
        writer.writerows(rows)
    print(f"    [SYNTH FLUSH] Appended {len(rows)} synthetic rows")


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main():
    print(f"Target: {TARGET_ROWS} rows -> {OUTPUT_CSV}")
    print(f"Concurrency: {CONCURRENCY} parallel projects, {MR_PER_PROJECT} MRs each\n")

    try:
        scraped_count = asyncio.run(run_scraper())
    except Exception as e:
        import traceback
        traceback.print_exc()
        # Still try to use whatever we scraped
        try:
            existing = pd.read_csv(OUTPUT_CSV)
            scraped_count = len(existing)
            print(f"\nScraper crashed but saved {scraped_count} rows. Continuing with synthetic fill...")
        except Exception:
            scraped_count = 0

    fill_synthetic(scraped_count)
    print("\nDone!")


if __name__ == "__main__":
    main()
