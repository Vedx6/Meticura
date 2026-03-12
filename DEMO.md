# Meticura — Demo Guide

## What Works (Real, Functional Features)

### Authentication & User Management
- JWT-based registration and login (email + hashed password via bcrypt)
- Token stored in localStorage, auto-attached to all API requests
- Organization creation and onboarding flow

### AI Chat Assistant
- Conversational AI powered by **Google Gemini** (`gemini-3-flash-preview`)
- Full chat history persisted in Supabase (session-based)
- Context-aware responses for DevOps and project management queries

### GitLab Integration (Live API)
- Connects to GitLab via personal access token
- Syncs **projects, merge requests, commits, pipelines, and member activity**
- Polling-based sync with real-time data from GitLab API
- Developer language/tech stack detection from repos

### PR Analysis — ML-Powered
- **Risk Classifier**: 5-model ensemble (RandomForest, GradientBoosting, XGBoost, LogisticRegression, SVM) with soft-voting — trained to ≥90% accuracy
- **Priority Predictor**: Stacked regression (GradientBoosting + RandomForest base → Ridge meta-learner) scoring PRs 0–1
- Endpoints for scoring, reallocation suggestions, model info, and on-demand retraining
- 18 input features: files_changed, lines_added/deleted, reviewer_load, hours_open, author_experience, etc.

### Analytics Dashboard
- Commit frequency stats, merge request analytics
- Developer velocity metrics, code churn analysis
- All data sourced from GitLab API + Supabase

### Workload Tracking
- Per-member task count, blocked count, PR count, expertise score
- CRUD operations with Supabase persistence
- Summary/aggregation endpoints

### Ticket / Issue Management
- Create, update, delete tickets with categories (bug, feature, complaint)
- Status tracking and priority levels
- Stored in Supabase

### Knowledge Map
- Developer expertise tracking by file path
- Commit count, lines owned, tech stack per developer
- Built from GitLab commit history

### Reports & Insights
- AI-generated sprint summaries (Gemini-powered)
- Project-level risk assessments
- Sprint analytics snapshots with bottleneck detection

### CI/CD Dashboard
- Pipeline status visualization and forecasting
- Data from GitLab pipelines API

### Team Chat
- Real-time team messaging
- Persisted in database

### Threat Modeling
- Security threat identification and analysis
- Risk severity classification

### Frontend (18 Routed Pages)
- Landing page, Login, Register, Onboarding
- Dashboard, Projects, Kanban Board, Activity Timeline
- Knowledge Map, Team Planner, Documents, Team Management
- AI Insights, Summary Reports, Analytics, CI/CD Dashboard
- Tickets, Team Chat, PR Analysis, Threat Modeling, GitHub Connect

### Deployment Infrastructure
- Docker Compose with Nginx load balancer
- 2 backend replicas behind round-robin
- Rate limiting (30 req/s per IP), gzip compression, static asset caching
- Railway and Render deployment configs included

---

## What Is Mocked / Simulated

### Kanban Board Demo Data
- Hardcoded `DEMO_TASKS` array with sample tasks (Alice, Bob, Charlie, Diana as assignees)
- Falls back to demo project (`Traksha Platform`) when API call fails or no projects exist
- Demo tasks loaded as placeholder when no real data is available

### ML Training Data (Synthetic)
- `seed_data.py` generates **10,000+ synthetic merge request samples** for model training
- Uses realistic statistical distributions (log-normal for files_changed, correlated lines, etc.)
- No real historical MR data used for initial training — models retrain on live data once available

### Graceful Fallbacks
- Services return empty arrays `[]` when Supabase is unreachable (instead of crashing)
- Auth checks silently pass if database is unavailable (allows partial functionality)
- GitLab features degrade gracefully when `GITLAB_TOKEN` is not set

---

## Known Issues

### Incomplete Implementations
- **`get_sprint_data()`** in `database.py` is a stub (`pass`) — marked for GitLab integration (Task 6 & 7) but not implemented
- **GitHub Connect** page exists in frontend but has no corresponding backend router — UI only, no real GitHub API integration
- **WebSocket manager** framework exists but real-time push notifications are not fully wired up

### Silent Error Handling
- Multiple `try/except: pass` blocks across services that swallow errors silently:
  - `gitlab_integration.py`: ML prediction returns `None` on any error
  - `pr_analysis_service.py`: GitLab API failures caught and ignored
  - Router optional imports fail silently (notifications, documents, activity)
- DB column validation (`db_manager.py`) returns `None` on failure instead of raising — can mask schema drift

### Database / Migration
- Migration statements silently skipped with debug logs (`"Migration statement skipped"`) — may mask schema issues
- No automated migration runner — schema changes require manual SQL execution in Supabase

### Configuration
- `JWT_SECRET` has a hardcoded default (`meticura-secret-change-in-production`) — must be overridden in production
- `GITLAB_TOKEN` is optional but many features silently degrade without clear user feedback when it's missing
- GitLab scope issues (`read_api`) only visible by manually visiting `/gitlab/debug`

### Frontend
- No offline/error state UI for most pages — if API is down, pages may show blank or spinner indefinitely
- Kanban board silently falls back to demo data without notifying the user
