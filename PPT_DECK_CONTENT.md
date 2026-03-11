# Meticura PPT Content Document

## Title
**Meticura: AI-Driven Project Intelligence Platform for Engineering Teams**

Tagline: *From raw development activity to real-time risk intelligence and proactive decision support.*

## Problem Statement
Modern software teams generate huge volumes of engineering signals (PRs, commits, blocked tasks, review delays, dependency updates), but most teams still rely on manual interpretation.

Key pain points:
- High-risk pull requests are identified too late.
- Review workload is unevenly distributed, causing bottlenecks.
- Dependency-related changes create hidden cross-team risk.
- Team leads lack a real-time view of project health and delivery risk.
- Retrospective analysis is reactive instead of predictive.

## Innovative Solution
Meticura combines **event ingestion + rule engine + ML scoring + LLM assistance** in one platform.

Core innovation pillars:
- **PR Risk Intelligence:** Uses risk heuristics and data-driven scoring to classify merge risk.
- **Dynamic Project Context AI:** LLM assistant enriches responses with live risk/workload/event context.
- **Proactive Suggestions Engine:** Recommends task reallocation, review redistribution, and risk mitigation actions.
- **Session-Aware AI Chat:** Persistent multi-turn chat with history and session management.
- **Actionable Dashboard Architecture:** Frontend components consume API + live updates to keep teams aligned.

## Business Model
Primary model: **B2B SaaS for software teams and engineering organizations**.

Potential monetization:
- **Tiered subscriptions:**
  - Starter: small teams, basic risk dashboard.
  - Growth: advanced analytics, team-level insights.
  - Enterprise: SSO, governance controls, audit logs, custom policies.
- **Usage-based AI add-on:** premium LLM usage and higher suggestion frequency.
- **Integration package:** onboarding and integration support for GitHub/GitLab/Jira ecosystems.

Target customers:
- Startups scaling engineering teams.
- Mid-size SaaS companies with active PR workflows.
- Enterprise engineering orgs needing governance and delivery predictability.

## Feasibility and Viability
### Technical Feasibility
- Existing stack already implemented in repo:
  - Backend: FastAPI + Supabase + Python services.
  - Frontend: React + Vite + Tailwind.
  - AI: Gemini-based LLM client with dynamic prompt context.
- Incremental architecture: features are modular (`chat_service`, `suggestion_engine`, router endpoints, reusable schemas).
- Deployment-friendly: API-first design and scheduled trigger support via GitHub Actions.

### Product Viability
- Clear recurring problem in engineering operations.
- Strong value for both ICs (faster guidance) and managers (risk visibility).
- Expandable roadmap: dependency intelligence, reviewer recommendation, expertise mapping, and governance.

## Impacts and Benefits
### Team-Level Benefits
- Faster identification of risky merges.
- Better balancing of review and task load.
- Improved delivery predictability.
- Reduced firefighting through early warning indicators.

### Organization-Level Benefits
- Better engineering throughput with fewer process bottlenecks.
- Improved release confidence and fewer incident-prone changes.
- Scalable decision support across multiple projects/teams.

### User Experience Benefits
- Natural-language AI assistant for project status questions.
- Session history and persistent context for continuity.
- Proactive suggestions surfaced directly in chat UX.

## System Complexity
Meticura is a **multi-layer intelligent system** with moderate-to-high integration complexity.

Complexity dimensions:
- **Data complexity:** event streams, risk logs, workload signals, suggestion lifecycle.
- **Service complexity:** coordinated behavior across router, LLM client, chat persistence, and suggestion engine.
- **State complexity:** chat sessions, message history, auth-scoped retrieval, dismissed suggestions.
- **Operational complexity:** secure secrets management, scheduler triggers, API reliability, DB schema consistency.

Architecture complexity (high-level):
1. Ingestion/API layer (FastAPI endpoints)
2. Intelligence layer (rules + ML/LLM suggestion generation)
3. Persistence layer (Supabase tables: `chat_history`, `ai_suggestions`, risk/workload/event tables)
4. Experience layer (React dashboard + chat/history/suggestions components)

Why complexity is manageable:
- Clean modular boundaries in backend services.
- Typed request/response schemas for safer integration.
- Test coverage on core chat endpoints.
- Graceful fallback behavior when DB/LLM dependencies are unavailable.

## References
### Internal Project References
- `planning/Meticura_PRD_TRD.md`
- `planning/USER_2_PLAN.md`
- `Backend/routers/chat.py`
- `Backend/services/llm_client.py`
- `Backend/services/chat_service.py`
- `Backend/services/suggestion_engine.py`
- `Backend/models/chat_schemas.py`
- `Backend/tests/test_chat.py`
- `Frontend/src/components/ChatWidget/ChatWidget.jsx`
- `Frontend/src/components/ChatWidget/ChatHistory.jsx`
- `Frontend/src/components/ChatWidget/ProactiveSuggestion.jsx`

### Technology References
- FastAPI documentation
- React + Vite documentation
- Tailwind CSS documentation
- Supabase documentation
- Google Gemini API documentation
- scikit-learn / XGBoost documentation
