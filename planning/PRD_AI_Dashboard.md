












# Product Requirements Document
## AI-Powered Project Risk & Insights Dashboard
### Sprint Intelligence Platform

**Version 1.0 | March 2026 | CONFIDENTIAL**

---

## 1. Executive Summary

This document defines the product requirements for an AI-Powered Project Risk & Insights Dashboard — a real-time engineering project management platform that combines live GitHub, Slack, and Jira integrations with a Predictive Risk Engine and AI Assistant powered by Google Gemini.

The platform replaces static mock dashboards with live event ingestion, machine-learning-driven risk scoring, and automated decision recommendations, enabling engineering leads to move from reactive issue management to proactive sprint intelligence.

---

## 2. Product Vision & Goals

### 2.1 Vision Statement

Enable engineering teams to predict and prevent sprint failures before they happen, using real-time signals from their existing toolchain and AI-driven insights surfaced directly in their project dashboard.

### 2.2 Primary Goals

- Wire a live AI Assistant backed by a real LLM (Gemini/OpenAI) responding to sprint questions in real-time
- Implement a Predictive Risk Engine that assigns GREEN / YELLOW / RED risk scores based on live project data
- Connect live GitHub event ingestion (push, PR, CI/CD) into the AI Insights Feed
- Persist all project and task data in a Supabase (PostgreSQL) backend replacing all mock data
- Surface automated recommendations: task reallocations, reviewer assignments, risk mitigations

---

## 3. Stakeholders & Users

| Stakeholder | Role | Primary Need |
|---|---|---|
| Engineering Leads | Primary User | Sprint risk visibility and team workload overview |
| Developers | Secondary User | PR risk scores and task assignment clarity |
| Mentors / Evaluators | External Reviewer | Proof of live AI, persistence, and velocity |
| Product Managers | Stakeholder | Sprint retrospectives and delivery forecasting |

---

## 4. Feature Requirements

> **Tasks 1–5 are CRITICAL / HIGH PRIORITY** and must be completed before the first mentoring evaluation.

---

### 4.1 Wire the AI Assistant to a Real LLM
**Priority: 🔴 CRITICAL**

Replace any static or mock AI responses with a live `fetch()` call to the OpenAI or Gemini free-tier API. The assistant must respond dynamically to sprint questions using real mock sprint data passed as system context.

**Acceptance Criteria**
- Chat widget exists and is functional in the UI
- Fetch call is made to OpenAI or Gemini API on every question
- Current mock sprint data is included in the system prompt as context
- Response is a real LLM response string, not a static hardcoded reply
- At least one live question answered correctly within 45 minutes of setup

---

### 4.2 Connect One Live GitHub Event
**Priority: 🔴 CRITICAL**

Add a lightweight Express or FastAPI endpoint (deployable locally) that receives GitHub webhook payloads for push or PR events, and renders the latest event in the AI Insights Feed on the dashboard. No database required — in-memory is sufficient for demo.

**Acceptance Criteria**
- Webhook endpoint receives push or PR events from GitHub
- Latest event appears in the AI Insights Feed in real time
- No database dependency — in-memory store is acceptable
- Endpoint deployable locally for demo purposes

---

### 4.3 Make the Predictive Risk Engine Return One Real Score
**Priority: 🔴 CRITICAL**

Implement hard-coded risk scoring logic based on project data already present in the frontend. If open PRs > 3 AND blocked tasks > 2 THEN risk = HIGH. Compute from the mock data and display a colored badge (GREEN / YELLOW / RED) on the Project Dashboard.

**Acceptance Criteria**
- Risk badge displays on the Project Dashboard with correct color
- Logic evaluates open PR count and blocked task count from existing data
- Three states supported: GREEN (low), YELLOW (medium), RED (high)
- Mentors can ask "how does it decide risk?" and receive a coherent explanation

---

### 4.4 Persist Workload Data to a Database
**Priority: 🟠 HIGH**

Spin up a Supabase free-tier PostgreSQL instance. Add an API route that saves the team workload array on page load and reads it back on refresh. The Team Workload Tracker must no longer lose data on browser refresh, proving backend persistence to mentors.

**Acceptance Criteria**
- Supabase PostgreSQL instance provisioned and connected
- Team workload data persists across browser refreshes
- API route saves workload array on page load
- API route reads workload array on refresh
- No data loss on refresh — mentors can verify this live

---

### 4.5 Tag v0.1 on GitLab
**Priority: 🟠 HIGH**

Once the LLM chat returns a live response AND the risk badge displays on the dashboard, create a GitLab release tag v0.1. This demonstrates commit velocity to mentors who check commit history, not just final code.

**Acceptance Criteria**
- `git tag v0.1` created and pushed to origin
- Tag created only after: (a) LLM chat is live AND (b) risk badge displays
- Commit history shows meaningful velocity, not single-commit dumps

---

## 5. Extended Feature Roadmap

The following features represent the expanded product scope from the Modified Problem Statement. These are **MEDIUM priority** and scheduled for post-v0.1 development.

### 5.1 Backend API & Database Persistence
**Priority: 🔵 MEDIUM**
- Full FastAPI and Spring Boot backend replacing all mock data
- PostgreSQL (Supabase) for all project and task records
- Replace seeded demo data with real persisted project state

### 5.2 Advanced Predictive Risk & Insights Engine
**Priority: 🔵 MEDIUM**
- **Sprint Delay Prediction** — XGBoost classifier trained on sprint history (blocked task ratio, PR age, days remaining) to predict delays before they occur
- **PR Risk Scoring** — Random Forest model analysing files changed, LOC delta, test coverage delta, contributor seniority, and dependency updates to assign HIGH / MEDIUM / LOW risk to every pull request
- **CI/CD Failure Forecasting** — Logistic Regression model using historical build results, config changes, and commit signals to generate a failure probability score per upcoming build
- **Sentiment Analysis** — HuggingFace DistilBERT pipeline running on Slack messages and Jira comments to detect team stress, hidden blockers, and urgency signals
- **Smart Review Prioritization** — Weighted scoring model ranking open PRs by age, size, blocked dependencies, and ML risk score to surface the most critical reviews first
- All models ship with a synthetic data bootstrap for v0; retrain automatically after each sprint/PR/build cycle

### 5.3 Smart Communication Analysis
**Priority: 🔵 MEDIUM**
- Integrate with Slack and Jira to extract context from team conversations and ticket updates
- Detect hidden blockers and team misalignment
- Surface signals automatically in the dashboard

### 5.4 Live Event Ingestion
**Priority: 🔵 MEDIUM**
- Replace seeded demo data with GitHub, Slack, and Jira API streams
- Real-time developer activity, task updates, and communication events in the platform

### 5.5 Automated Decision Recommendations
**Priority: 🔵 MEDIUM**
- AI engine suggests task reallocations, reviewer changes, and risk mitigations
- Move the assistant from reactive Q&A to proactive management support

### 5.6 CI/CD Failure Forecasting
**Priority: 🔵 MEDIUM**
- Analyse historical build results alongside commit-level signals
- Generate failure probability score per upcoming build
- Alert teams before triggering resource-intensive pipelines

### 5.7 Developer Expertise Mapping
**Priority: 🔵 MEDIUM**
- Build knowledge map from commit history, PR ownership, code reviews, bug fixes
- Auto-recommend most qualified reviewers per pull request
- Direct debugging tasks to the right expert automatically

### 5.8 Cross-Project Dependency Risk Detection
**Priority: 🔵 MEDIUM**
- Analyse relationships between repositories, services, and tickets
- Identify when delays in one component cascade to downstream projects
- Flag at-risk dependent teams before the delay propagates

### 5.9 AI Sprint Retrospectives
**Priority: 🔵 MEDIUM**
- Auto-generate from sprint activity: completed tasks, blocked issues, PR review times
- Produce structured summaries: accomplishments, blockers, inefficiencies, improvement suggestions

### 5.10 Smart Review Prioritization
**Priority: 🔵 MEDIUM**
- Priority score per open PR: age, code change size, dependent tasks, review assignment status
- Surface most urgent PRs at top of review queue to reduce bottlenecks

---

## 6. Non-Functional Requirements

| Category | Requirement |
|---|---|
| Performance | AI chat response within 5 seconds of query submission |
| Availability | Dashboard available 99.5% uptime during demo windows |
| Scalability | API handles concurrent webhook events without data loss |
| Security | API keys stored as environment variables, never in source code |
| Persistence | Zero data loss on browser refresh after Task 4 completion |
| Observability | Commit history shows velocity; GitLab tag history maintained |

---

## 7. Success Metrics

- Mentors verify live LLM response during demo (not static string)
- Risk badge visible on dashboard with correct color logic explained
- GitHub webhook event rendered in AI Insights Feed live
- Team workload data survives browser refresh
- GitLab v0.1 tag exists with meaningful commit history
- Zero mock/hardcoded data in production paths post-v0.1

---

## 8. Phased Delivery Timeline

| Phase | Tasks | Target |
|---|---|---|
| Phase 0 — Demo Ready | Tasks 1–3 (LLM, GitHub Event, Risk Engine) | Before Mentoring Round 1 |
| Phase 1 — Persistence | Tasks 4–5 (Supabase, GitLab v0.1 Tag) | Week 1 |
| Phase 2 — Extended Features | Tasks 5.1–5.5 (Backend, ML Risk, Slack/Jira) | Week 2–3 |
| Phase 3 — Intelligence Layer | Tasks 5.6–5.10 (CI/CD, Expertise, Retros) | Week 4+ |
