# Product Requirements Document

## PR Risk Intelligence, Developer Expertise Mapping & Cross-Project Dependency Risk Detection

### Sprint Intelligence Platform — Feature Module PRD

**Version 1.0 | March 2026 | CONFIDENTIAL**

---

## 1. Executive Summary

This document defines the product requirements for three tightly integrated features built on top of the GitHub Webhook pipeline:

1. **PR Risk Prediction Engine** — analyses every pull request's metadata, files changed, dependency updates, test coverage delta, and contributor commit history to assign a risk score (HIGH / MEDIUM / LOW) and flag high-risk PRs for additional review before merge.

2. **Developer Expertise Mapping System** — builds a live knowledge map from commit history, PR ownership, code reviews, bug fixes, and module-level contributions to automatically recommend the most qualified reviewer for each PR and route debugging tasks to the right expert.

3. **Cross-Project Dependency Risk Detection** — analyses relationships between repositories, services, and Jira tickets to identify when delays in one component may cascade into downstream projects, and automatically flags at-risk dependent teams before the delay propagates.

All three features are triggered by a single **GitHub Webhook event stream**, making them part of one unified real-time workflow.

---

## 2. Problem Statement

Engineering teams face three compounding problems at review time:

- **Risky PRs go undetected** — large, untested, or dependency-heavy PRs are merged without additional scrutiny, causing post-merge regressions.
- **Wrong reviewers are assigned** — PRs are reviewed by available team members rather than the most knowledgeable ones, leading to shallow reviews and missed bugs.
- **Cascading delays are invisible** — a delayed service or blocked task in one repository silently blocks dependent teams downstream, only discovered when it is too late.

These three features form a closed-loop system: every PR that enters the repository is automatically scored for risk, routed to the best reviewer, and checked for cross-project blast radius — all without any manual triage.

---

## 3. Stakeholders

| Stakeholder | Role | Need |
|---|---|---|
| Engineering Leads | Primary User | Visibility into PR risk and cross-team dependency exposure |
| Developers | Primary User | Automated reviewer suggestions and risk feedback on their own PRs |
| Code Reviewers | Primary User | Prioritised review queue surfacing the most critical PRs first |
| QA / Release Engineers | Secondary User | Early warning on high-risk merges before they hit staging |
| Project Managers | Secondary User | Dependency delay alerts before sprint commitments are missed |
| Mentors / Evaluators | External Reviewer | Live demonstration of webhook-driven intelligence |

---

## 4. Feature 1 — PR Risk Prediction Engine

### 4.1 Overview

Every pull request opened, updated, or reopened on GitHub triggers a webhook event. The PR Risk Prediction Engine intercepts this event, extracts structured metadata, runs it through a trained ML model and rule-based fallback, and writes a risk score back to the PR as a GitHub Check or comment within seconds of the event.

### 4.2 User Stories

- As a **developer**, I want to see a risk badge on my PR immediately after I open it so I know if I need to add tests or split the PR before requesting review.
- As an **engineering lead**, I want high-risk PRs automatically flagged in the dashboard so I can prioritise my review time without manually inspecting every PR.
- As a **reviewer**, I want to know why a PR is high-risk (specific reasons listed) so I know where to focus my review effort.
- As a **release engineer**, I want all HIGH-risk PRs to require at least two approvals before merge so risky code cannot be merged with a single rubber-stamp review.

### 4.3 Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| PR-001 | System receives GitHub webhook on `pull_request` events (opened, synchronize, reopened) | CRITICAL |
| PR-002 | Extract PR metadata: files changed, lines added/deleted, target branch, PR age, reviewer count | CRITICAL |
| PR-003 | Detect dependency file changes (package.json, requirements.txt, go.mod, pom.xml, Gemfile) | CRITICAL |
| PR-004 | Compute test coverage delta by comparing test file changes vs total files changed | CRITICAL |
| PR-005 | Fetch contributor commit history from GitHub API and compute an experience score | HIGH |
| PR-006 | Run ML risk model and produce a score 0–100 with confidence level | HIGH |
| PR-007 | Classify result as HIGH (≥65), MEDIUM (35–64), or LOW (<35) | CRITICAL |
| PR-008 | Post risk score as a GitHub Check Run on the PR with reasons listed | HIGH |
| PR-009 | Display risk badge and breakdown in the dashboard AI Insights Feed | HIGH |
| PR-010 | HIGH-risk PRs automatically added to a priority review queue in the dashboard | HIGH |
| PR-011 | Rule-based fallback scoring when ML model is unavailable | MEDIUM |
| PR-012 | Risk score recalculated on every new commit push to the PR | MEDIUM |
| PR-013 | Risk history stored in database per PR for trend analysis | MEDIUM |

### 4.4 Risk Score Dimensions

| Dimension | Weight | Signal |
|---|---|---|
| Size (files + lines) | 25% | Large PRs are harder to review and more likely to introduce bugs |
| Test coverage delta | 25% | PRs that add code without tests carry higher regression risk |
| Dependency updates | 20% | Dependency changes can introduce breaking changes or vulnerabilities |
| Contributor experience | 15% | First-time or infrequent contributors have higher defect rates |
| PR age & staleness | 10% | Long-open PRs may have unresolved conflicts or stale context |
| Target branch | 5% | Direct merges to `main`/`production` carry higher risk |

### 4.5 Acceptance Criteria

- PR risk badge (HIGH / MEDIUM / LOW) appears on the dashboard within 10 seconds of a PR being opened or updated
- GitHub Check Run posted to the PR with a human-readable risk breakdown
- HIGH-risk PRs surface in a dedicated review queue on the dashboard
- Risk score recalculates on every new push to the PR branch
- At least 3 specific risk reasons returned alongside every score (e.g. "No test files changed", "Modifies 4 dependency files", "PR has 620 lines added")
- Rule-based fallback produces a valid score if the ML model is unavailable

---

## 5. Feature 2 — Developer Expertise Mapping System

### 5.1 Overview

The system continuously builds and updates a knowledge graph from GitHub activity — commits, PR reviews, bug fix labels, and file-level ownership — and uses this graph to automatically suggest the most qualified reviewer when a new PR is opened. The same expertise map is used to route debugging tasks to the right developer in Jira.

### 5.2 User Stories

- As an **engineering lead**, I want reviewer suggestions automatically posted on every new PR so I don't spend time manually figuring out who owns which module.
- As a **developer opening a PR**, I want to see who has the deepest knowledge of the files I changed so I can request a meaningful review.
- As a **project manager**, I want debugging tasks routed to the right expert automatically so blocked tasks get resolved faster.
- As a **reviewer**, I want to see my expertise profile on the dashboard showing which modules I own, so I can manage my review workload accurately.

### 5.3 Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| EXP-001 | Receive GitHub webhook on `push` and `pull_request` events to update the expertise graph | CRITICAL |
| EXP-002 | Build a module ownership map: track which files/modules each contributor has committed to | CRITICAL |
| EXP-003 | Weight contributions: recent commits > old commits; bug fixes > feature commits | HIGH |
| EXP-004 | Track PR review history: who reviewed which modules and how many reviews they gave | HIGH |
| EXP-005 | On new PR opened: extract changed file list and match against expertise graph | CRITICAL |
| EXP-006 | Return top 3 reviewer suggestions ranked by expertise score for the PR's affected modules | CRITICAL |
| EXP-007 | Post reviewer suggestions as a comment on the GitHub PR | HIGH |
| EXP-008 | Display expertise profiles on the dashboard per developer | MEDIUM |
| EXP-009 | Integrate with Jira: when a bug ticket is created, suggest the expert for that module | MEDIUM |
| EXP-010 | Expertise graph persisted in database and incrementally updated on each event | HIGH |
| EXP-011 | Handle contributors who have left the team — decay their scores over time | MEDIUM |
| EXP-012 | Show expertise heatmap per repository module in the dashboard | LOW |

### 5.4 Expertise Score Factors

| Factor | Description | Weight |
|---|---|---|
| Commit frequency (module) | Number of commits touching this module | 30% |
| Recency | Exponential decay — recent contributions weighted more | 25% |
| PR reviews on module | Number of reviews given on PRs touching this module | 20% |
| Bug fix contributions | Commits labelled as bug fixes in this module | 15% |
| PR ownership | PRs authored that modified this module | 10% |

### 5.5 Acceptance Criteria

- Reviewer suggestion comment posted on every new PR within 15 seconds of the `pull_request.opened` event
- Top 3 reviewers listed with their expertise score and the specific modules they own that overlap with the PR
- Expertise graph updates in real time on every push event
- Dashboard shows each developer's top 5 owned modules
- Jira integration suggests the right expert when a bug ticket is filed against a known module
- Expertise scores decay for contributors who have not committed in 90+ days

---

## 6. Feature 3 — Cross-Project Dependency Risk Detection

### 6.1 Overview

Modern engineering projects span multiple repositories and services. A delay or failure in one repository can silently cascade into dependent downstream services. This feature analyses declared and inferred dependencies between repositories, services, and Jira tickets — and raises automatic alerts on the dashboard when a detected delay in one component threatens dependent teams.

### 6.2 User Stories

- As an **engineering lead**, I want to be alerted when a delay in a service my team depends on is detected so I can adjust my sprint plan proactively.
- As a **project manager**, I want a visual dependency map showing which projects are at risk today so I can communicate early to stakeholders.
- As a **developer**, I want to know if my blocked PR or task is blocking other teams downstream so I can escalate it appropriately.
- As a **release engineer**, I want a pre-release dependency check that flags any at-risk upstream services before I trigger a deployment.

### 6.3 Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| DEP-001 | Parse repository dependency declarations (package.json, requirements.txt, go.mod, pom.xml) to build a static dependency graph | CRITICAL |
| DEP-002 | Receive GitHub webhooks and detect when a repository has stalled (no pushes, open PRs > threshold, CI failing) | CRITICAL |
| DEP-003 | Infer service dependencies from Jira ticket cross-references and Slack mentions | HIGH |
| DEP-004 | Maintain a directed dependency graph: Node = repo/service, Edge = depends-on relationship | CRITICAL |
| DEP-005 | When a node enters a "delayed/at-risk" state, traverse the graph to find all downstream dependents | CRITICAL |
| DEP-006 | Send dashboard alerts to teams that own at-risk downstream services | HIGH |
| DEP-007 | Calculate a cascade risk score: how many downstream teams are affected and how critically | HIGH |
| DEP-008 | Display dependency graph as an interactive visualisation on the dashboard | MEDIUM |
| DEP-009 | Integrate with Slack to notify dependent team channels when their upstream is at risk | MEDIUM |
| DEP-010 | Allow teams to declare explicit service dependencies via a YAML config file in their repository | MEDIUM |
| DEP-011 | Historical delay tracking: record which services have been delayed and how often they cascaded | LOW |

### 6.4 Delay Detection Signals

| Signal | Threshold | Weight |
|---|---|---|
| No new commits in repository | > 3 days during active sprint | HIGH |
| CI/CD pipeline failing consecutively | ≥ 3 failed builds in a row | HIGH |
| Open PRs unreviewed | > 5 days with no review activity | MEDIUM |
| Jira tickets blocked | > 30% of sprint tickets in BLOCKED state | HIGH |
| Milestone overdue | Sprint end date passed with < 70% completion | MEDIUM |

### 6.5 Acceptance Criteria

- Dependency graph constructed from repository manifests within 60 seconds of a new repository being connected
- Dashboard alert raised within 60 seconds of a delay signal being detected in an upstream service
- Cascade impact computed correctly: affected downstream services listed with their dependency path
- Dependency graph visualisation renders correctly in the dashboard with directed edges
- Slack notification sent to affected team channel when their upstream is flagged at-risk
- `dependency.yaml` config file in a repository root is parsed and respected as an explicit dependency declaration

---

## 7. End-to-End GitHub Webhook Workflow

All three features are unified under a single GitHub Webhook pipeline. The flow from a single PR event is:

```
Developer opens / updates PR
        |
        v
GitHub fires webhook --> POST /webhook/github
        |
        |--[pull_request event]--+
        |                        |
        |                   [1] PR Risk Engine
        |                        | Score PR metadata
        |                        | Run ML model
        |                        | Post GitHub Check
        |                        | Alert dashboard
        |                        |
        |                   [2] Expertise Mapper
        |                        | Extract changed files
        |                        | Query expertise graph
        |                        | Post reviewer suggestions
        |                        |
        |                   [3] Dependency Risk Detector
        |                        | Check if this repo is upstream of others
        |                        | Detect stall/delay signals
        |                        | Alert downstream teams if at-risk
        |
        |--[push event]----------+
                                 |
                            Update expertise graph
                            Recalculate PR risk if PR open
                            Update dependency graph
```

---

## 8. Non-Functional Requirements

| Category | Requirement |
|---|---|
| Latency | Risk score posted to GitHub Check within 10 seconds of webhook receipt |
| Latency | Reviewer suggestion comment posted within 15 seconds of PR open event |
| Latency | Dependency alert raised within 60 seconds of delay signal detection |
| Reliability | Webhook handler must process events idempotently (duplicate events handled safely) |
| Scalability | System handles 50 concurrent webhook events without data loss or queue overflow |
| Persistence | All PR risk scores, expertise scores, and dependency edges persisted in Supabase |
| Availability | Webhook endpoint 99.5% uptime — use a queue (e.g. Redis or in-memory) to absorb spikes |
| Security | GitHub webhook signatures (HMAC SHA-256) validated on every request |
| Observability | All three engines log their decisions with reasoning to a structured audit log |

---

## 9. Success Metrics

| Metric | Target |
|---|---|
| PR risk coverage | 100% of PRs receive a risk score within 10 seconds |
| Reviewer suggestion accuracy | Top-3 suggestions include the eventual actual reviewer ≥ 70% of the time |
| Dependency alert lead time | Cascade alerts raised ≥ 24 hours before the delay impacts downstream teams |
| False positive rate (PR risk HIGH) | < 20% of HIGH-risk PRs are merged without any review comments |
| Dashboard engagement | Engineering leads check the dashboard at least once per sprint day |
| Mentor demo pass | All three features demonstrate live on a real GitHub webhook event during mentoring round |

---

## 10. Phased Delivery

| Phase | Deliverable | Target |
|---|---|---|
| Phase 1 | Webhook receiver + PR risk score (rule-based) + dashboard badge | Week 1 |
| Phase 2 | ML PR risk model + GitHub Check Run posting | Week 2 |
| Phase 3 | Expertise graph built from commit history + reviewer suggestions on PR | Week 2–3 |
| Phase 4 | Dependency graph construction + delay detection + cascade alerts | Week 3–4 |
| Phase 5 | Slack notifications + Jira integration + dashboard visualisations | Week 4+ |
