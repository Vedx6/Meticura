# Meticura — AI-Powered DevOps Intelligence Dashboard

> Built at **Loop Hackathon** — a 24-hour National Level Hackathon by **Bharati Vidyapeeth College of Engineering, Navi Mumbai** in association with **C-DAC**, Ministry of Electronics & IT, Government of India.

Meticura is an intelligent project management and DevOps analytics platform that integrates with **GitLab**, uses **Google Gemini AI** for insights, and employs **ML models** (ensemble classifiers) for PR risk scoring and priority prediction — all backed by a **Supabase PostgreSQL** database.

---

## Team Members

| Name | GitLab / GitHub | Email |
|------|----------------|-------|
| Vishal | Vishal-43 | vishalsodmise@gmail.com |
| Vedant | Vedx6 | vedanttt06@gmail.com |
| Anurag | Anurag CapCut | anuragcapcut@gmail.com |
| Dayesh | Dayesh late | latedayesh@gmail.com |
| Lokesh Konka | Lokesh Konka | konkalokesh372@gmail.com |
| wastedx7 | wastedx7 | wastedx7@gmail.com |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 18, Vite, Tailwind CSS, Framer Motion, Recharts, Axios |
| **Backend** | Python, FastAPI, Gunicorn + Uvicorn |
| **Database** | Supabase (PostgreSQL) |
| **AI / LLM** | Google Gemini (`gemini-3-flash-preview`) |
| **ML Models** | scikit-learn, XGBoost (ensemble risk classifier + stacked PR priority predictor) |
| **Auth** | JWT (PyJWT + passlib/bcrypt) |
| **Integrations** | GitLab API (MRs, commits, pipelines), WebSockets |
| **Infra / Deploy** | Docker Compose, Nginx load balancer (2 backend replicas), Railway / Render |

---

## Project Structure

```
meticura/
├── Backend/
│   ├── main.py              # FastAPI app entry point
│   ├── core/                # Config, WebSocket manager
│   ├── routers/             # 20+ API route modules
│   ├── services/            # Business logic & integrations
│   ├── ml/                  # ML models, trainers, seed data
│   ├── models/              # Pydantic schemas
│   ├── data_collection/     # Dataset pipeline & ensemble trainer
│   └── sql/                 # SQL migration scripts
├── Frontend/
│   ├── src/
│   │   ├── components/      # 28 React component directories
│   │   ├── services/        # Axios API client (api.js)
│   │   └── App.jsx          # 18+ routes
│   └── package.json
├── infra/                   # DB schema, seed data, migrations
├── nginx/                   # Nginx configs (load balancer + frontend)
├── docker-compose.yml       # Full-stack orchestration
└── .env                     # Environment variables (not committed)
```

---

## Prerequisites

- **Python 3.10+**
- **Node.js 18+** (or Bun)
- **Docker & Docker Compose** (for containerized deployment)
- A **Supabase** project (free tier works)
- A **Google Gemini API key**
- (Optional) A **GitLab personal access token** with `read_api` scope

---

## Environment Variables

Create a `.env` file in the project root:

```env
# Required
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-supabase-anon-key
GEMINI_API_KEY=your-gemini-api-key
JWT_SECRET=a-strong-random-secret

# Optional
GITLAB_TOKEN=your-gitlab-pat
GITLAB_ORG=your-gitlab-group
GITLAB_URL=https://gitlab.com
LLM_MODEL=gemini-3-flash-preview
CORS_ORIGINS=http://localhost:5173
ENVIRONMENT=development
```

---

## How to Run

### Option 1 — Docker Compose (Recommended)

```bash
docker compose up --build
```

This starts:
- **Nginx load balancer** on port `80`
- **2 backend replicas** (FastAPI + Gunicorn)
- **Frontend** (Vite production build served via Nginx)

Open [http://localhost](http://localhost) in your browser.

### Option 2 — Run Locally (Development)

**1. Backend**

```bash
# Create and activate virtual environment
python -m venv .venv
source .venv/bin/activate

# Install dependencies
pip install -r Backend/requirements.txt

# Run the backend
uvicorn Backend.main:app --reload --port 8000
```

API docs available at [http://localhost:8000/docs](http://localhost:8000/docs)

**2. Frontend**

```bash
cd Frontend

# Install dependencies
npm install    # or: bun install

# Start dev server
npm run dev    # or: bun dev
```

Frontend available at [http://localhost:5173](http://localhost:5173)

---

## API Overview

All API routes are prefixed with `/api/v1`. Key endpoint groups:

| Module | Endpoints | Description |
|--------|-----------|-------------|
| Auth | `/auth/*` | Register, login, JWT tokens |
| Chat | `/chat/*` | AI assistant (Gemini-powered) with history |
| GitLab Sync | `/gitlab/*` | Sync projects, MRs, commits, pipelines |
| PR Analysis | `/pr-analysis/*` | ML-based PR risk & priority scoring |
| Analytics | `/analytics/*` | Commit stats, velocity, code churn |
| Workload | `/workload/*` | Team workload tracking |
| Risk | `/risk/*` | Project risk assessment |
| Tickets | `/tickets/*` | Issue / ticket management |
| Reports | `/reports/*` | AI-generated sprint summaries |
| CI/CD | `/cicd/*` | Pipeline forecasting |
| Knowledge | `/knowledge/*` | Developer expertise mapping |
| Planner | `/planner/*` | Sprint & team planning |
| Threats | `/threats/*` | Threat modeling |

---
## System Architecture
\meticura\System Architecture.png
## License

Hackathon project — all rights reserved by the team.