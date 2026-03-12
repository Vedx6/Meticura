# Meticura — Deployment Guide

## Architecture

```
                  ┌──────────────────────────┐
                  │    Nginx Load Balancer    │
                  │       (port 80)           │
                  └─────┬──────────┬──────────┘
                        │          │
          ┌─────────────┤          ├─────────────┐
          ▼             │          │              ▼
  ┌───────────────┐     │          │     ┌───────────────┐
  │  Backend #1   │     │          │     │  Backend #2   │
  │  (gunicorn    │     │          │     │  (gunicorn    │
  │   + uvicorn)  │     │          │     │   + uvicorn)  │
  │  :8000        │     │          │     │  :8000        │
  └───────────────┘     │          │     └───────────────┘
                        ▼          │
                 ┌──────────┐      │
                 │ Frontend │      │       ┌──────────────┐
                 │ (Nginx)  │◄─────┘       │  Supabase    │
                 │ static   │              │  (Postgres)  │
                 └──────────┘              └──────────────┘
```

- **Load Balancer**: Nginx with `least_conn` across 2 backend replicas. Rate-limited at 30 req/s per IP.
- **Backend**: FastAPI served by Gunicorn (4 Uvicorn workers per container).
- **Frontend**: Vite-built React SPA served by Nginx with gzip + 1-year cache on hashed assets.
- **Database**: Supabase (managed PostgreSQL) — external, not containerized.

---

## Quick Start

### 1. Clone & configure

```bash
git clone <repo-url> && cd meticura
cp .env.example .env
# Edit .env with your real values
```

### 2. Deploy with Docker Compose

```bash
docker compose up -d --build
```

The app is available at `http://localhost` (port 80).

### 3. Scale backends (optional)

The default config runs 2 backend replicas. To adjust, edit `docker-compose.yml` and `nginx/loadbalancer.conf` to add/remove `backend-N` entries.

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `JWT_SECRET` | Yes | Random 64+ char string for JWT signing |
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_KEY` | Yes | Supabase anon/service key |
| `GEMINI_API_KEY` | Yes | Google Gemini API key |
| `GITLAB_TOKEN` | No | GitLab personal access token |
| `GITLAB_WEBHOOK_SECRET` | No | GitLab webhook HMAC secret |
| `GITLAB_ORG` | No | GitLab organization name |
| `GITLAB_URL` | No | Self-hosted GitLab URL (default: gitlab.com) |
| `VITE_API_BASE_URL` | No | API URL for frontend (leave empty when using load balancer) |
| `CORS_ORIGINS` | No | Comma-separated allowed origins (default: `*`) |
| `ENVIRONMENT` | No | Set to `production` to disable `/docs` |
| `LB_PORT` | No | Load balancer port (default: 80) |

---

## Database Setup

Run the schema in Supabase SQL Editor:

```sql
-- Paste contents of infra/schema.sql
```

---

## GitLab CI/CD Pipeline

The pipeline (`.gitlab-ci.yml`) has 4 stages:

| Stage | Jobs | Trigger |
|-------|------|---------|
| **lint** | `lint:backend` (ruff), `lint:frontend` (eslint) | On file changes |
| **test** | `test:backend` (pytest) | On file changes |
| **build** | Build & push Docker images to GitLab Container Registry | Default branch or tags |
| **deploy** | SSH into server, pull & restart containers | Manual trigger |

### Required CI/CD Variables (Settings → CI/CD → Variables)

| Variable | Scope | Description |
|----------|-------|-------------|
| `DEPLOY_HOST` | staging | Server IP/hostname |
| `DEPLOY_USER` | staging | SSH username |
| `SSH_PRIVATE_KEY` | staging | SSH private key (file type) |
| `PROD_DEPLOY_HOST` | production | Production server IP |
| `PROD_DEPLOY_USER` | production | Production SSH user |
| `PROD_SSH_PRIVATE_KEY` | production | Production SSH key |
| `VITE_API_BASE_URL` | all | Production API URL |

All Supabase/Gemini/JWT secrets should also be set on the deploy server's `.env` file.

---

## Performance Optimizations

### Frontend
- **Code splitting**: Vendor, charts, motion, utils, and icons are separate chunks
- **Gzip compression**: Nginx compresses JS/CSS/JSON/SVG at level 6
- **Immutable caching**: Vite-hashed assets cached for 1 year (`Cache-Control: public, immutable`)
- **Minification**: esbuild minifies JS; CSS is minified by Vite

### Backend
- **Gunicorn + Uvicorn workers**: 4 async workers per container
- **Load balancing**: `least_conn` distributes to least-busy replica
- **Rate limiting**: 30 req/s per IP with burst of 50

### Load Balancer
- **WebSocket support**: Persistent connections proxied with 1-hour timeout
- **Timeouts**: 120s read timeout for ML endpoints; 10s connect timeout
- **Health endpoint**: `/health` returns `200 OK` instantly

---

## Production Checklist

- [ ] Set a strong random `JWT_SECRET` (not the default)
- [ ] Set `ENVIRONMENT=production` to disable Swagger docs
- [ ] Set `CORS_ORIGINS` to your actual domain(s)
- [ ] Run `infra/schema.sql` in Supabase
- [ ] Configure GitLab CI/CD variables
- [ ] Set up SSL/TLS (add certbot or use a cloud load balancer)
- [ ] Set up log aggregation (Docker logs → centralized logging)
