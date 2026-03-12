# Frontend Setup Guide

## Overview

The Meticura frontend is a **React 18 Single Page Application** built with **Vite**, styled with **Tailwind CSS**, and featuring animated UI via **Framer Motion**. It communicates with the backend via **Axios** with JWT-based authentication.

---

## Tech Stack

| Technology | Version | Purpose |
|-----------|---------|---------|
| React | 18.2 | UI framework |
| Vite | 5.1 | Build tool & dev server |
| Tailwind CSS | 3.4 | Utility-first styling |
| React Router DOM | 6.30 | Client-side routing |
| Axios | 1.6 | HTTP client |
| Recharts | 2.12 | Charts & data visualization |
| Framer Motion | 11.0 | Animations |
| Lucide React | 0.344 | Icon library |
| Moment.js | 2.30 | Date/time formatting |

---

## Prerequisites

- **Node.js 18+** (or **Bun** as an alternative)
- **npm** (comes with Node.js) or **bun**

---

## Project Structure

```
Frontend/
├── index.html              # Entry HTML (PWA-ready)
├── package.json            # Dependencies & scripts
├── vite.config.js          # Vite config (proxy, build splits)
├── tailwind.config.js      # Tailwind theme configuration
├── postcss.config.js       # PostCSS plugins
├── Dockerfile              # Multi-stage Docker build
├── public/                 # Static assets (icons, manifest)
└── src/
    ├── main.jsx            # React entry point
    ├── App.jsx             # Route definitions (18+ routes)
    ├── services/
    │   └── api.js          # Axios instance with JWT interceptor
    └── components/
        ├── Auth/           # Login, Register, AuthProvider
        ├── Landing/        # Public landing page
        ├── Onboarding/     # Team/org setup wizard
        ├── Layout/         # AppLayout, Sidebar, ProtectedRoute
        ├── Dashboard/      # Main dashboard
        ├── ProjectView/    # Project management
        ├── KanbanBoard/    # Drag-and-drop task board
        ├── Analytics/      # Code metrics & charts
        ├── PRAnalysis/     # PR priority & risk analysis
        ├── AIInsights/     # AI-powered suggestions
        ├── KnowledgeMap/   # Developer expertise map
        ├── TeamPlanner/    # Sprint planning
        ├── TeamManagement/ # Team member management
        ├── TeamChat/       # Real-time team messaging
        ├── Tickets/        # Issue tracker
        ├── Documents/      # Knowledge documents
        ├── SummaryReport/  # Sprint/project reports
        ├── CICDForecasting/# CI/CD pipeline dashboard
        ├── ThreatModeling/ # Security threat analysis
        ├── GitHubConnect/  # GitHub integration page
        ├── ActivityTimeline/ # Activity log
        ├── Notifications/  # Notification system
        └── ErrorBoundary/  # Error handling wrapper
```

---

## Local Setup

### 1. Install Dependencies

```bash
cd Frontend

# Using npm
npm install

# OR using Bun
bun install
```

### 2. Configure Environment

Create a `.env` file inside the `Frontend/` directory (optional — defaults to `http://localhost:8000`):

```env
VITE_API_BASE_URL=http://localhost:8000
```

> **Note:** In development mode, Vite's proxy automatically forwards `/api` requests to `http://localhost:8000`, so this variable is optional during local development.

### 3. Start Development Server

```bash
# Using npm
npm run dev

# OR using Bun
bun dev
```

The app will be available at **http://localhost:5173**.

### 4. Build for Production

```bash
npm run build
```

Output is generated in `Frontend/dist/`. The build includes:
- Code splitting (vendor, charts, motion, utils, icons as separate chunks)
- CSS minification
- ES2020 target

### 5. Preview Production Build

```bash
npm run preview
```

### 6. Lint

```bash
npm run lint
```

---

## Vite Proxy Configuration

During development, Vite proxies API and WebSocket requests to the backend:

| Path | Target | Description |
|------|--------|-------------|
| `/api/*` | `http://localhost:8000` | All REST API calls |
| `/ws` | `ws://localhost:8000` | WebSocket connection |

This means you don't need to configure CORS during local development — just ensure the backend is running on port 8000.

---

## Authentication Flow

1. User registers/logs in via `/register` or `/login`
2. JWT token is stored in `localStorage`
3. Axios interceptor auto-attaches `Authorization: Bearer <token>` to every request
4. On 401 response, user is redirected to `/login` and token is cleared

---

## Frontend Routes

| Route | Page | Protected |
|-------|------|-----------|
| `/` | Landing Page | No |
| `/login` | Login | No |
| `/register` | Register | No |
| `/onboarding` | Onboarding | Yes |
| `/app` | Dashboard | Yes |
| `/app/projects` | Project View | Yes |
| `/app/board` | Kanban Board | Yes |
| `/app/knowledge` | Knowledge Map | Yes |
| `/app/activity` | Activity Timeline | Yes |
| `/app/planner` | Team Planner | Yes |
| `/app/docs` | Documents | Yes |
| `/app/team` | Team Management | Yes |
| `/app/insights` | AI Insights | Yes |
| `/app/reports` | Summary Reports | Yes |
| `/app/analytics` | Analytics Dashboard | Yes |
| `/app/github` | GitHub Connect | Yes |
| `/app/threats` | Threat Modeling | Yes |
| `/app/cicd` | CI/CD Dashboard | Yes |
| `/app/tickets` | Tickets View | Yes |
| `/app/team-chat` | Team Chat | Yes |
| `/app/pr-analysis` | PR Analysis | Yes |

---

## Docker Build

```bash
# From project root
docker build -f Frontend/Dockerfile -t meticura-frontend .
docker run -p 3000:80 meticura-frontend
```

The Dockerfile uses a multi-stage build:
1. **Build stage** — Node 20 Alpine, installs deps, runs `vite build`
2. **Runtime stage** — Nginx 1.27 Alpine, serves static files with SPA fallback

The Nginx config (`nginx/frontend.conf`) includes:
- Gzip compression
- 1-year cache for hashed assets
- SPA fallback (`try_files $uri $uri/ /index.html`)
- Security headers (X-Frame-Options, X-Content-Type-Options, Referrer-Policy)
