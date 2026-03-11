# Technical Requirements Document

## PR Risk Intelligence, Developer Expertise Mapping & Cross-Project Dependency Risk Detection

### Sprint Intelligence Platform — Engineering Specification

**Version 1.0 | March 2026 | CONFIDENTIAL**

---

## 1. Technical Overview

| Attribute | Value |
|---|---|
| Backend | FastAPI (Python 3.11+) |
| Database | Supabase (PostgreSQL) |
| Graph Engine | NetworkX (in-process) |
| ML Models | scikit-learn, XGBoost, HuggingFace Transformers |
| Webhook Source | GitHub Webhooks (HMAC SHA-256 validated) |
| GitHub API Client | PyGitHub / httpx (async) |
| Jira Integration | Jira REST API v3 |
| Slack Integration | Slack Events API + Web API |
| Queue | In-memory asyncio queue (v0); Redis (Phase 2) |
| Deployment | Local via uvicorn + ngrok; cloud via Render/Railway |

---

## 2. Unified GitHub Webhook Architecture

### 2.1 Single Entry Point

All three features are driven by one webhook endpoint. Event routing, fan-out, and processing happen asynchronously after the webhook responds with HTTP 200 immediately.

```
POST /webhook/github
        |
        +--> validate HMAC signature
        |
        +--> HTTP 200 immediately (GitHub requires < 10s response)
        |
        +--> push to async event queue
                    |
                    +--> event_router(event_type, payload)
                                |
                                |--[pull_request]--+--> pr_risk_engine.process(payload)
                                |                  +--> expertise_mapper.on_pr_event(payload)
                                |                  +--> dependency_detector.on_pr_event(payload)
                                |
                                |--[push]-----------+--> expertise_mapper.on_push(payload)
                                |                   +--> dependency_detector.on_push(payload)
                                |                   +--> pr_risk_engine.recalculate_open_prs(payload)
                                |
                                |--[create/delete]--+--> dependency_detector.on_branch_event(payload)
```

### 2.2 Project Structure

```
backend/
  main.py                        # FastAPI app, lifespan, CORS
  routers/
    webhook.py                   # POST /webhook/github entry point
    pr_risk.py                   # GET/POST /api/pr-risk/*
    expertise.py                 # GET /api/expertise/*
    dependency.py                # GET /api/dependency/*
  services/
    event_router.py              # Fan-out dispatcher
    pr_risk_engine.py            # Feature 1 — risk scoring
    expertise_mapper.py          # Feature 2 — knowledge graph
    dependency_detector.py       # Feature 3 — cascade detection
    github_client.py             # Async GitHub API wrapper
    jira_client.py               # Jira REST API wrapper
    slack_client.py              # Slack Web API wrapper
  ml/
    models/
      pr_risk_model.pkl          # Trained Random Forest
      pr_risk_scaler.pkl         # Feature scaler
    train_pr_risk.py             # Training script
    synthetic_data.py            # Bootstrap training data generator
    feature_extractor.py         # PR payload -> feature vector
  models/
    schemas.py                   # Pydantic request/response schemas
    db.py                        # Supabase client
  config.py                      # Environment variable loader
  .env                           # Secrets (gitignored)
```

---

## 3. Webhook Receiver — Shared Infrastructure

### 3.1 Endpoint

```
POST /webhook/github
Headers:
  X-GitHub-Event: pull_request | push | create | delete | issues
  X-Hub-Signature-256: sha256=<hmac>
  Content-Type: application/json
```

### 3.2 HMAC Validation

```python
import hmac, hashlib

def verify_github_signature(payload_bytes: bytes, signature_header: str, secret: str) -> bool:
    expected = "sha256=" + hmac.new(
        secret.encode(), payload_bytes, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature_header)

@app.post("/webhook/github")
async def github_webhook(request: Request, background_tasks: BackgroundTasks):
    body = await request.body()
    sig = request.headers.get("X-Hub-Signature-256", "")
    if not verify_github_signature(body, sig, settings.GITHUB_WEBHOOK_SECRET):
        raise HTTPException(status_code=401, detail="Invalid signature")

    event_type = request.headers.get("X-GitHub-Event")
    payload = json.loads(body)

    # Respond immediately — GitHub expects < 10s
    background_tasks.add_task(event_router.dispatch, event_type, payload)
    return {"status": "accepted"}
```

### 3.3 Event Router

```python
# services/event_router.py
async def dispatch(event_type: str, payload: dict):
    tasks = []
    if event_type == "pull_request":
        action = payload.get("action")
        if action in ("opened", "synchronize", "reopened"):
            tasks = [
                pr_risk_engine.process(payload),
                expertise_mapper.on_pr_event(payload),
                dependency_detector.on_pr_event(payload),
            ]
        elif action == "closed" and payload["pull_request"]["merged"]:
            tasks = [expertise_mapper.on_pr_merged(payload)]

    elif event_type == "push":
        tasks = [
            expertise_mapper.on_push(payload),
            dependency_detector.on_push(payload),
            pr_risk_engine.recalculate_open_prs(payload),
        ]

    await asyncio.gather(*tasks, return_exceptions=True)
```

### 3.4 Database Tables — Shared

```sql
-- Webhook event audit log
CREATE TABLE webhook_events (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    event_type TEXT NOT NULL,
    repo_full_name TEXT NOT NULL,
    action TEXT,
    payload JSONB,
    processed_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 4. Feature 1 — PR Risk Prediction Engine

### 4.1 Processing Flow

```
pull_request webhook payload
        |
        v
[Feature Extractor]          <- extract structured features from payload + GitHub API
        |
        v
[ML Model]                   <- Random Forest predict_proba -> risk score 0-100
        |     (fallback)
        v
[Rule-Based Scorer]          <- if model unavailable or cold start
        |
        v
[Risk Classifier]            <- HIGH / MEDIUM / LOW + reasons[]
        |
        v
[GitHub Check Run]           <- POST to GitHub Checks API
        +
[Dashboard Event]            <- write to pr_risk_scores table
        +
[Priority Queue Update]      <- if HIGH, add to review_queue table
```

### 4.2 Feature Extraction

```python
# ml/feature_extractor.py
import httpx

async def extract_pr_features(payload: dict, github_token: str) -> dict:
    pr = payload["pull_request"]
    repo = payload["repository"]["full_name"]
    pr_number = pr["number"]

    # Files changed — fetch from GitHub API
    async with httpx.AsyncClient() as client:
        headers = {"Authorization": f"Bearer {github_token}"}
        files_resp = await client.get(
            f"https://api.github.com/repos/{repo}/pulls/{pr_number}/files",
            headers=headers
        )
        files = files_resp.json()

        # Contributor stats
        commits_resp = await client.get(
            f"https://api.github.com/repos/{repo}/commits",
            params={"author": pr["user"]["login"], "per_page": 100},
            headers=headers
        )
        contributor_commits = len(commits_resp.json())

    # Dependency file detection
    DEPENDENCY_FILES = {
        "package.json", "package-lock.json", "requirements.txt",
        "Pipfile", "go.mod", "go.sum", "pom.xml", "build.gradle",
        "Gemfile", "Cargo.toml", "pyproject.toml"
    }
    filenames = [f["filename"].split("/")[-1] for f in files]
    dep_changes = sum(1 for f in filenames if f in DEPENDENCY_FILES)

    # Test coverage delta
    test_files_changed = sum(
        1 for f in files
        if "test" in f["filename"].lower() or "spec" in f["filename"].lower()
    )
    total_files = len(files)
    test_ratio = test_files_changed / total_files if total_files > 0 else 0.0

    # PR age in hours
    from datetime import datetime, timezone
    created_at = datetime.fromisoformat(pr["created_at"].replace("Z", "+00:00"))
    pr_age_hours = (datetime.now(timezone.utc) - created_at).total_seconds() / 3600

    return {
        "files_changed": total_files,
        "lines_added": pr["additions"],
        "lines_deleted": pr["deletions"],
        "dependency_files_changed": dep_changes,
        "test_coverage_ratio": round(test_ratio, 3),
        "contributor_commit_count": contributor_commits,
        "pr_age_hours": round(pr_age_hours, 1),
        "requested_reviewers": len(pr["requested_reviewers"]),
        "target_branch_is_main": 1 if pr["base"]["ref"] in ("main", "master", "production") else 0,
        "has_description": 1 if pr["body"] and len(pr["body"]) > 50 else 0,
    }
```

### 4.3 ML Model — Random Forest

```python
# ml/train_pr_risk.py
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report
import joblib, pandas as pd

FEATURE_COLS = [
    "files_changed", "lines_added", "lines_deleted",
    "dependency_files_changed", "test_coverage_ratio",
    "contributor_commit_count", "pr_age_hours",
    "requested_reviewers", "target_branch_is_main", "has_description"
]

def train(df: pd.DataFrame):
    X = df[FEATURE_COLS]
    y = df["risk_label"]   # 0=LOW, 1=MEDIUM, 2=HIGH

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    model = RandomForestClassifier(
        n_estimators=200,
        max_depth=8,
        min_samples_split=5,
        class_weight="balanced",   # handles imbalanced HIGH/LOW labels
        random_state=42
    )
    model.fit(X_train_scaled, y_train)
    print(classification_report(y_test, model.predict(X_test_scaled)))

    joblib.dump(model, "ml/models/pr_risk_model.pkl")
    joblib.dump(scaler, "ml/models/pr_risk_scaler.pkl")
    return model, scaler
```

### 4.4 Risk Scoring (Inference + Rule-Based Fallback)

```python
# services/pr_risk_engine.py
import joblib
import numpy as np

LABELS = {0: "LOW", 1: "MEDIUM", 2: "HIGH"}
SCORE_MAP = {"LOW": 20, "MEDIUM": 50, "HIGH": 80}

def ml_score(features: dict) -> dict:
    model = joblib.load("ml/models/pr_risk_model.pkl")
    scaler = joblib.load("ml/models/pr_risk_scaler.pkl")
    X = np.array([[features[c] for c in FEATURE_COLS]])
    X_scaled = scaler.transform(X)
    proba = model.predict_proba(X_scaled)[0]
    label_idx = int(np.argmax(proba))
    return {
        "level": LABELS[label_idx],
        "score": int(proba[label_idx] * 100),
        "confidence": round(float(proba[label_idx]), 2)
    }

def rule_based_score(features: dict) -> dict:
    score = 0
    reasons = []

    if features["files_changed"] > 20:
        score += 25; reasons.append(f"{features['files_changed']} files changed (>20 threshold)")
    if features["lines_added"] > 500:
        score += 20; reasons.append(f"{features['lines_added']} lines added (>500 threshold)")
    if features["test_coverage_ratio"] < 0.1:
        score += 25; reasons.append("Less than 10% of changed files are test files")
    if features["dependency_files_changed"] > 0:
        score += 15; reasons.append(f"{features['dependency_files_changed']} dependency file(s) modified")
    if features["contributor_commit_count"] < 10:
        score += 10; reasons.append("Contributor has fewer than 10 commits in this repository")
    if features["target_branch_is_main"]:
        score += 5; reasons.append("PR targets main/master/production branch")

    level = "HIGH" if score >= 65 else "MEDIUM" if score >= 35 else "LOW"
    return {"level": level, "score": score, "reasons": reasons}

async def process(payload: dict):
    features = await extract_pr_features(payload, settings.GITHUB_TOKEN)
    try:
        result = ml_score(features)
    except Exception:
        result = rule_based_score(features)

    result["reasons"] = build_reasons(features)
    result["pr_number"] = payload["pull_request"]["number"]
    result["repo"] = payload["repository"]["full_name"]

    await save_risk_score(result)
    await post_github_check(result, payload)
    await notify_dashboard(result)
```

### 4.5 GitHub Check Run Posting

```python
# services/github_client.py
async def post_github_check(result: dict, payload: dict):
    repo = payload["repository"]["full_name"]
    sha = payload["pull_request"]["head"]["sha"]
    level = result["level"]

    conclusion = "failure" if level == "HIGH" else "neutral" if level == "MEDIUM" else "success"
    title = f"PR Risk: {level} (score: {result['score']}/100)"
    summary = "\n".join(f"- {r}" for r in result.get("reasons", []))

    async with httpx.AsyncClient() as client:
        await client.post(
            f"https://api.github.com/repos/{repo}/check-runs",
            headers={
                "Authorization": f"Bearer {settings.GITHUB_TOKEN}",
                "Accept": "application/vnd.github+json"
            },
            json={
                "name": "PR Risk Engine",
                "head_sha": sha,
                "status": "completed",
                "conclusion": conclusion,
                "output": {
                    "title": title,
                    "summary": summary
                }
            }
        )
```

### 4.6 Database Schema

```sql
CREATE TABLE pr_risk_scores (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    repo_full_name TEXT NOT NULL,
    pr_number INTEGER NOT NULL,
    risk_level TEXT NOT NULL,          -- HIGH | MEDIUM | LOW
    risk_score INTEGER NOT NULL,       -- 0-100
    confidence FLOAT,
    reasons JSONB,                     -- array of reason strings
    features JSONB,                    -- raw feature vector stored for retraining
    scored_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_pr_risk_repo_pr ON pr_risk_scores(repo_full_name, pr_number);
CREATE INDEX idx_pr_risk_level ON pr_risk_scores(risk_level);
```

### 4.7 API Endpoints

```
GET  /api/pr-risk?repo=org/repo                    List all scored PRs with risk levels
GET  /api/pr-risk/{repo}/{pr_number}               Get risk detail for a specific PR
GET  /api/pr-risk/queue                            Get priority review queue (HIGH risk PRs)
POST /api/pr-risk/recalculate/{repo}/{pr_number}   Manually trigger rescore
GET  /api/pr-risk/stats                            Aggregate risk stats (% HIGH this week etc.)
```

---

## 5. Feature 2 — Developer Expertise Mapping System

### 5.1 Processing Flow

```
push event / pull_request.merged event
        |
        v
[Commit Parser]              <- extract author, files changed per commit
        |
        v
[Module Extractor]           <- map file paths to logical modules
        |
        v
[Graph Updater]              <- update NetworkX graph: contributor -> module edges
        |
        v
[Score Recalculator]         <- recompute expertise scores with recency decay
        |
        v
[Persistence Layer]          <- write to expertise_scores table

On pull_request.opened:
        |
        v
[File List Extractor]        <- which modules does this PR touch?
        |
        v
[Graph Query]                <- who has highest expertise score for these modules?
        |
        v
[Reviewer Suggester]         <- return top 3 ranked by score
        |
        v
[GitHub Comment Poster]      <- post suggestion on the PR
```

### 5.2 Module Extraction

```python
# services/expertise_mapper.py

def extract_module(filepath: str) -> str:
    """Map a file path to a logical module name."""
    parts = filepath.split("/")
    # Use top-level directory as module identifier
    # e.g. "src/auth/login.py" -> "auth"
    #      "services/payment/stripe.py" -> "payment"
    if len(parts) >= 2:
        # Skip generic top-level dirs
        skip = {"src", "app", "lib", "pkg", "internal", "cmd"}
        for part in parts:
            if part not in skip and not part.startswith("."):
                return part
    return parts[0] if parts else "root"
```

### 5.3 Expertise Graph with Recency Decay

```python
import networkx as nx
from datetime import datetime, timezone
import math

class ExpertiseGraph:
    def __init__(self):
        self.G = nx.DiGraph()

    def add_contribution(self, author: str, module: str,
                         contribution_type: str, timestamp: datetime):
        """
        Contribution types: 'commit', 'bug_fix', 'pr_review', 'pr_author'
        Type weights: bug_fix=3, pr_review=2, commit=1, pr_author=1.5
        """
        type_weights = {
            "bug_fix": 3.0,
            "pr_review": 2.0,
            "pr_author": 1.5,
            "commit": 1.0
        }
        base_weight = type_weights.get(contribution_type, 1.0)

        # Recency decay: halve score every 90 days
        days_ago = (datetime.now(timezone.utc) - timestamp).days
        decay = math.exp(-0.693 * days_ago / 90)   # half-life = 90 days
        weighted = base_weight * decay

        if self.G.has_edge(author, module):
            self.G[author][module]["weight"] += weighted
            self.G[author][module]["raw_count"] += 1
        else:
            self.G.add_edge(author, module, weight=weighted, raw_count=1)

    def get_top_experts(self, modules: list[str], exclude: str = None, top_n: int = 3) -> list[dict]:
        """Return top N experts for a list of modules."""
        scores: dict[str, float] = {}
        for module in modules:
            for author in self.G.predecessors(module):
                if author == exclude:
                    continue
                scores[author] = scores.get(author, 0) + self.G[author][module]["weight"]
        ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)
        return [
            {"reviewer": r, "score": round(s, 2), "modules": modules}
            for r, s in ranked[:top_n]
        ]
```

### 5.4 Reviewer Suggestion on PR Open

```python
async def on_pr_event(payload: dict):
    action = payload["pull_request"]["action"] if "action" in payload else payload.get("action")
    pr = payload["pull_request"]

    if payload.get("action") == "opened":
        # Get files changed in this PR
        files = await github_client.get_pr_files(
            payload["repository"]["full_name"],
            pr["number"]
        )
        modules = list(set(extract_module(f["filename"]) for f in files))
        pr_author = pr["user"]["login"]

        # Query expertise graph
        suggestions = expertise_graph.get_top_experts(modules, exclude=pr_author, top_n=3)

        if suggestions:
            comment = build_reviewer_comment(suggestions, modules)
            await github_client.post_pr_comment(
                payload["repository"]["full_name"],
                pr["number"],
                comment
            )
            await db.save_reviewer_suggestions(pr["number"], suggestions)

def build_reviewer_comment(suggestions: list, modules: list) -> str:
    module_list = ", ".join(f"`{m}`" for m in modules)
    lines = [
        f"## 🤖 Reviewer Suggestions",
        f"Based on expertise in modules: {module_list}",
        ""
    ]
    medals = ["🥇", "🥈", "🥉"]
    for i, s in enumerate(suggestions):
        lines.append(f"{medals[i]} **@{s['reviewer']}** — expertise score: `{s['score']}`")
    lines += ["", "_Powered by Developer Expertise Mapping — scores based on commit history, PR reviews, and bug fixes._"]
    return "\n".join(lines)
```

### 5.5 Database Schema

```sql
CREATE TABLE expertise_scores (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    contributor TEXT NOT NULL,
    module TEXT NOT NULL,
    repo_full_name TEXT NOT NULL,
    expertise_score FLOAT DEFAULT 0,
    raw_contribution_count INTEGER DEFAULT 0,
    last_contribution_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(contributor, module, repo_full_name)
);

CREATE TABLE reviewer_suggestions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    repo_full_name TEXT NOT NULL,
    pr_number INTEGER NOT NULL,
    suggested_reviewer TEXT NOT NULL,
    expertise_score FLOAT,
    modules JSONB,
    was_accepted BOOLEAN DEFAULT NULL,   -- updated when PR is merged
    suggested_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_expertise_module ON expertise_scores(module, repo_full_name);
CREATE INDEX idx_expertise_contributor ON expertise_scores(contributor);
```

### 5.6 API Endpoints

```
GET  /api/expertise/profile/{username}             Developer's expertise profile
GET  /api/expertise/module/{module}                Top experts for a module
GET  /api/expertise/suggest?repo=X&pr=42          Get reviewer suggestions for a PR
GET  /api/expertise/leaderboard?repo=X             Top contributors by overall score
POST /api/expertise/rebuild?repo=X                Rebuild graph from scratch using full commit history
```

---

## 6. Feature 3 — Cross-Project Dependency Risk Detection

### 6.1 Processing Flow

```
[Startup / Repository Registration]
        |
        v
[Dependency Parser]          <- clone repos, parse manifest files (package.json etc.)
        |
        v
[Dependency Graph Builder]   <- NetworkX DiGraph: node=repo, edge=depends-on
        |
        v
[dependency.yaml Parser]     <- explicit overrides from repo root

On every GitHub webhook event:
        |
        v
[Signal Detector]            <- check this repo's health signals (CI, commit activity, blocked PRs)
        |
        v
[Delay Classifier]           <- is this repo "delayed/at-risk"?
        |
        v
[Cascade Traversal]          <- BFS/DFS downstream from delayed node
        |
        v
[Alert Dispatcher]           <- notify dashboard + Slack channels of dependent teams
```

### 6.2 Dependency Graph Construction

```python
# services/dependency_detector.py
import networkx as nx
from typing import Optional
import httpx, json

class DependencyGraph:
    def __init__(self):
        self.G = nx.DiGraph()  # Edge: A -> B means "A depends on B"

    def add_repo(self, repo: str, metadata: dict = {}):
        self.G.add_node(repo, **metadata)

    def add_dependency(self, dependent: str, upstream: str, source: str = "manifest"):
        """dependent relies on upstream. If upstream is delayed, dependent is at risk."""
        self.G.add_edge(dependent, upstream, source=source)

    def get_downstream_dependents(self, delayed_repo: str) -> list[str]:
        """Find all repos that depend (directly or transitively) on delayed_repo."""
        dependents = []
        for node in self.G.nodes():
            if node != delayed_repo and nx.has_path(self.G, node, delayed_repo):
                path = nx.shortest_path(self.G, node, delayed_repo)
                dependents.append({
                    "repo": node,
                    "path": path,
                    "distance": len(path) - 1  # hops away
                })
        return sorted(dependents, key=lambda x: x["distance"])
```

### 6.3 Manifest Parsing

```python
async def parse_dependencies_from_repo(repo_full_name: str) -> list[str]:
    """
    Fetch manifest files from GitHub and extract declared dependencies.
    Returns list of dependency package/service names.
    """
    MANIFEST_FILES = {
        "package.json": parse_package_json,
        "requirements.txt": parse_requirements_txt,
        "go.mod": parse_go_mod,
        "pom.xml": parse_pom_xml,
        "dependency.yaml": parse_custom_yaml,   # explicit service deps
    }
    discovered = []
    async with httpx.AsyncClient() as client:
        for filename, parser in MANIFEST_FILES.items():
            url = f"https://api.github.com/repos/{repo_full_name}/contents/{filename}"
            resp = await client.get(url, headers={"Authorization": f"Bearer {settings.GITHUB_TOKEN}"})
            if resp.status_code == 200:
                content = base64.b64decode(resp.json()["content"]).decode()
                discovered.extend(parser(content))
    return discovered

def parse_custom_yaml(content: str) -> list[str]:
    """
    Parse explicit dependency.yaml placed in repo root.
    Format:
      depends_on:
        - repo: org/service-auth
          criticality: HIGH
        - repo: org/service-payments
          criticality: MEDIUM
    """
    import yaml
    data = yaml.safe_load(content)
    return [dep["repo"] for dep in data.get("depends_on", [])]
```

### 6.4 Delay Signal Detection

```python
async def compute_repo_health(repo_full_name: str) -> dict:
    """
    Aggregate health signals for a repository.
    Returns a health score and whether the repo should be classified as "delayed".
    """
    signals = {}
    async with httpx.AsyncClient() as client:
        headers = {"Authorization": f"Bearer {settings.GITHUB_TOKEN}"}

        # Signal 1: Days since last commit to default branch
        commits = await client.get(
            f"https://api.github.com/repos/{repo_full_name}/commits",
            params={"per_page": 1}, headers=headers
        )
        if commits.json():
            last_commit = commits.json()[0]["commit"]["committer"]["date"]
            days_stale = (datetime.now(timezone.utc) - datetime.fromisoformat(
                last_commit.replace("Z", "+00:00"))).days
            signals["days_since_last_commit"] = days_stale
        
        # Signal 2: Open PRs with no review activity > 5 days
        open_prs = await client.get(
            f"https://api.github.com/repos/{repo_full_name}/pulls",
            params={"state": "open", "per_page": 50}, headers=headers
        )
        stale_prs = sum(1 for pr in open_prs.json()
                        if pr.get("requested_reviewers") and
                        (datetime.now(timezone.utc) - datetime.fromisoformat(
                            pr["updated_at"].replace("Z", "+00:00"))).days > 5)
        signals["stale_open_prs"] = stale_prs

        # Signal 3: Recent CI failure rate (from Checks API)
        # Fetched from last 10 workflow runs
        runs = await client.get(
            f"https://api.github.com/repos/{repo_full_name}/actions/runs",
            params={"per_page": 10}, headers=headers
        )
        if runs.status_code == 200:
            run_list = runs.json().get("workflow_runs", [])
            failed = sum(1 for r in run_list if r["conclusion"] == "failure")
            signals["ci_failure_rate"] = failed / len(run_list) if run_list else 0

    # Classify delay
    is_delayed = (
        signals.get("days_since_last_commit", 0) > 3 or
        signals.get("stale_open_prs", 0) > 3 or
        signals.get("ci_failure_rate", 0) > 0.5
    )
    return {"signals": signals, "is_delayed": is_delayed, "repo": repo_full_name}
```

### 6.5 Cascade Alert Dispatcher

```python
async def check_and_alert(repo_full_name: str, payload: dict):
    health = await compute_repo_health(repo_full_name)

    if not health["is_delayed"]:
        return   # repo is healthy, no cascade risk

    # Find all downstream dependents
    dependents = dependency_graph.get_downstream_dependents(repo_full_name)
    if not dependents:
        return

    alert = {
        "delayed_repo": repo_full_name,
        "signals": health["signals"],
        "affected_dependents": dependents,
        "cascade_depth": max(d["distance"] for d in dependents),
        "total_teams_affected": len(dependents),
        "detected_at": datetime.utcnow().isoformat()
    }

    # Save to DB
    await db.save_cascade_alert(alert)

    # Notify dashboard
    await dashboard_events.push("cascade_alert", alert)

    # Notify Slack channels for each affected team
    for dep in dependents:
        channel = await db.get_team_slack_channel(dep["repo"])
        if channel:
            await slack_client.post_alert(
                channel=channel,
                message=build_slack_alert(alert, dep)
            )

def build_slack_alert(alert: dict, dependent: dict) -> str:
    path = " → ".join(dependent["path"])
    return (
        f":warning: *Dependency Risk Alert*\n"
        f"*Your service `{dependent['repo']}` may be at risk.*\n"
        f"Upstream service `{alert['delayed_repo']}` appears delayed.\n"
        f"Dependency path: `{path}`\n"
        f"Detected signals: {', '.join(alert['signals'].keys())}\n"
        f"_Raised automatically by the Cross-Project Dependency Risk Detector._"
    )
```

### 6.6 Explicit Dependency Declaration (`dependency.yaml`)

Teams place this file in their repository root to declare service dependencies explicitly:

```yaml
# dependency.yaml
service_name: order-service
team: platform-team
slack_channel: "#platform-alerts"

depends_on:
  - repo: org/auth-service
    criticality: HIGH
    reason: All API requests require auth token validation
  - repo: org/payment-service
    criticality: HIGH
    reason: Order completion triggers payment processing
  - repo: org/notification-service
    criticality: LOW
    reason: Order confirmation emails (non-blocking)
```

### 6.7 Database Schema

```sql
CREATE TABLE dependency_edges (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    dependent_repo TEXT NOT NULL,
    upstream_repo TEXT NOT NULL,
    source TEXT DEFAULT 'manifest',    -- 'manifest' | 'yaml' | 'inferred'
    criticality TEXT DEFAULT 'MEDIUM', -- HIGH | MEDIUM | LOW
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(dependent_repo, upstream_repo)
);

CREATE TABLE repo_health_snapshots (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    repo_full_name TEXT NOT NULL,
    is_delayed BOOLEAN DEFAULT FALSE,
    signals JSONB,
    snapshot_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE cascade_alerts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    delayed_repo TEXT NOT NULL,
    affected_dependents JSONB,
    cascade_depth INTEGER,
    total_teams_affected INTEGER,
    resolved BOOLEAN DEFAULT FALSE,
    detected_at TIMESTAMPTZ DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_dep_edges_upstream ON dependency_edges(upstream_repo);
CREATE INDEX idx_dep_edges_dependent ON dependency_edges(dependent_repo);
CREATE INDEX idx_cascade_alerts_repo ON cascade_alerts(delayed_repo);
```

### 6.8 API Endpoints

```
GET  /api/dependency/graph                         Full dependency graph as nodes + edges
GET  /api/dependency/health/{repo}                 Health signals for a specific repo
GET  /api/dependency/dependents/{repo}             All downstream repos that depend on this repo
GET  /api/dependency/alerts                        All active cascade alerts
POST /api/dependency/alerts/{id}/resolve           Mark a cascade alert as resolved
POST /api/dependency/rebuild                       Rebuild full graph by re-parsing all manifests
```

---

## 7. Synthetic Training Data — PR Risk Model Bootstrap

```python
# ml/synthetic_data.py
import numpy as np
import pandas as pd

def generate_pr_training_data(n: int = 500) -> pd.DataFrame:
    np.random.seed(42)
    df = pd.DataFrame({
        "files_changed":              np.random.randint(1, 60, n),
        "lines_added":                np.random.randint(1, 1500, n),
        "lines_deleted":              np.random.randint(0, 800, n),
        "dependency_files_changed":   np.random.randint(0, 5, n),
        "test_coverage_ratio":        np.random.uniform(0, 1, n),
        "contributor_commit_count":   np.random.randint(1, 300, n),
        "pr_age_hours":               np.random.uniform(0, 336, n),
        "requested_reviewers":        np.random.randint(0, 4, n),
        "target_branch_is_main":      np.random.randint(0, 2, n),
        "has_description":            np.random.randint(0, 2, n),
    })

    # Label generation rules (domain knowledge encoded)
    high_risk = (
        (df["files_changed"] > 25) |
        (df["lines_added"] > 600) |
        (df["dependency_files_changed"] > 2) |
        (df["test_coverage_ratio"] < 0.05)
    )
    low_risk = (
        (df["files_changed"] < 5) &
        (df["test_coverage_ratio"] > 0.4) &
        (df["dependency_files_changed"] == 0) &
        (df["contributor_commit_count"] > 50)
    )
    df["risk_label"] = 1   # MEDIUM default
    df.loc[high_risk, "risk_label"] = 2   # HIGH
    df.loc[low_risk, "risk_label"] = 0    # LOW
    return df
```

---

## 8. Environment Variables

| Variable | Feature | Source |
|---|---|---|
| `GITHUB_WEBHOOK_SECRET` | All features | GitHub webhook settings |
| `GITHUB_TOKEN` | All features | GitHub personal access token (repo scope) |
| `SUPABASE_URL` | All features | Supabase project settings |
| `SUPABASE_ANON_KEY` | All features | Supabase project settings |
| `SLACK_BOT_TOKEN` | Expertise + Dependency | Slack app settings |
| `JIRA_BASE_URL` | Expertise (Jira routing) | Jira instance URL |
| `JIRA_API_TOKEN` | Expertise (Jira routing) | Jira account settings |
| `NGROK_URL` | Local dev only | ngrok dashboard |

---

## 9. Local Development Setup

```bash
# 1. Clone and install
git clone <repo>
cd backend
pip install -r requirements.txt

# requirements.txt key packages:
# fastapi uvicorn httpx pydantic python-dotenv
# networkx scikit-learn xgboost joblib
# transformers torch supabase-py pyyaml

# 2. Bootstrap ML model
python ml/synthetic_data.py     # generate training data
python ml/train_pr_risk.py      # train and save model

# 3. Start backend
uvicorn main:app --reload --port 8000

# 4. Expose webhook via ngrok
ngrok http 8000
# Copy the HTTPS URL -> paste into GitHub webhook settings
# Events to select: pull_request, push

# 5. Verify webhook
curl -X POST http://localhost:8000/webhook/github \
  -H "X-GitHub-Event: ping" \
  -H "X-Hub-Signature-256: sha256=<valid_hmac>" \
  -d '{"zen": "test"}'
```

---

## 10. Testing Plan

| Layer | Test | Tool |
|---|---|---|
| Webhook signature validation | Valid + invalid HMAC cases | pytest |
| Feature extractor | Mock GitHub API responses | pytest + respx |
| Rule-based risk scorer | Edge cases: all LOW / all HIGH / boundary | pytest |
| ML model inference | Smoke test with sample feature vector | pytest |
| Expertise graph | Add contributions, query top experts, decay test | pytest |
| Dependency graph | BFS traversal correctness with mock graph | pytest |
| Cascade alert | End-to-end: delayed repo -> alert raised for dependents | pytest |
| GitHub Check posting | Mock httpx, assert correct payload shape | pytest + respx |
| API endpoints | All GET/POST routes respond correctly | pytest + httpx |
