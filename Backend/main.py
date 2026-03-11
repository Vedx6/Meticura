from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import logging
import uvicorn
from dotenv import load_dotenv

from .core.config import settings
from .core.websocket_manager import manager

load_dotenv()

# Configure logging so GitLab calls are visible in the terminal
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logging.getLogger("gitlab").setLevel(logging.INFO)

app = FastAPI(title=settings.PROJECT_NAME)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from .routers import auth, chat, cicd, events, knowledge, ml_pipeline, org, planner, projects, reports, risk, team_chat, tickets, webhooks, workload, analytics, github_connect, threats, gitlab_sync

app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(chat.router, prefix=settings.API_V1_PREFIX)
app.include_router(cicd.router, prefix=settings.API_V1_PREFIX)
app.include_router(events.router, prefix=settings.API_V1_PREFIX)
app.include_router(risk.router, prefix=settings.API_V1_PREFIX)
app.include_router(workload.router, prefix=settings.API_V1_PREFIX)
app.include_router(webhooks.router, prefix=settings.API_V1_PREFIX)
app.include_router(projects.router, prefix=settings.API_V1_PREFIX)
app.include_router(tickets.router, prefix=settings.API_V1_PREFIX)
app.include_router(knowledge.router, prefix=settings.API_V1_PREFIX)
app.include_router(org.router, prefix=settings.API_V1_PREFIX)
app.include_router(ml_pipeline.router, prefix=settings.API_V1_PREFIX)
app.include_router(planner.router, prefix=settings.API_V1_PREFIX)
app.include_router(reports.router, prefix=settings.API_V1_PREFIX)
app.include_router(analytics.router, prefix=settings.API_V1_PREFIX)
app.include_router(github_connect.router, prefix=settings.API_V1_PREFIX)
app.include_router(threats.router, prefix=settings.API_V1_PREFIX)
app.include_router(gitlab_sync.router, prefix=settings.API_V1_PREFIX)
app.include_router(team_chat.router, prefix=settings.API_V1_PREFIX)

# Optional routers (may not exist yet)
for mod_name in ("notifications", "documents", "activity"):
    try:
        mod = __import__(f"Backend.routers.{mod_name}", fromlist=["router"])
        app.include_router(mod.router, prefix=settings.API_V1_PREFIX)
    except (ImportError, AttributeError):
        pass


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    if manager is None:
        await websocket.close()
        return
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)


@app.on_event("startup")
async def bootstrap_cicd_model():
    """Pre-train the CI/CD model on synthetic baseline data if not already trained.
    This ensures the dashboard never shows 'untrained' on first load."""
    try:
        from .services.cicd_forecaster import CICDForecaster, _CICD_MODEL_PATH
        if not _CICD_MODEL_PATH.exists():
            _log = logging.getLogger("cicd")
            _log.info("CI/CD model not found — bootstrapping on synthetic baseline data …")
            forecaster = CICDForecaster()
            synthetic_df = forecaster.generate_synthetic_training_data(600)
            result = forecaster.train_model(synthetic_df, data_source="synthetic_baseline")
            _log.info(
                "CI/CD model bootstrapped: accuracy=%.4f auc=%.4f samples=%d",
                result.get("accuracy", 0), result.get("auc", 0), result.get("samples", 0),
            )
    except Exception as _exc:
        logging.getLogger("cicd").warning("CI/CD model bootstrap failed: %s", _exc)


@app.on_event("startup")
async def apply_migrations():
    """Apply lightweight schema migrations on startup."""
    try:
        from .services.db_manager import get_db
        db = get_db()
        if db:
            # Ensure deadline column exists on tasks table
            db.rpc("exec_sql", {"sql": "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS deadline TIMESTAMPTZ;"}).execute()
    except Exception:
        pass  # RPC not available or already applied — safe to ignore

    try:
        from .services.db_manager import get_db
        db = get_db()
        if db:
            db.rpc("exec_sql", {"sql": "ALTER TABLE organizations ADD COLUMN IF NOT EXISTS gitlab_url TEXT;"}).execute()
    except Exception:
        pass  # Column already exists or RPC unavailable

    try:
        from .services.db_manager import get_db
        db = get_db()
        if db:
            db.rpc("exec_sql", {"sql": """
                ALTER TABLE chat_history ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
            """}).execute()
    except Exception:
        pass

    try:
        from .services.db_manager import get_db
        db = get_db()
        if db:
            db.rpc("exec_sql", {"sql": """
                CREATE TABLE IF NOT EXISTS tickets (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    org_id UUID REFERENCES organizations(id),
                    title TEXT NOT NULL,
                    description TEXT,
                    category TEXT DEFAULT 'complaint',
                    priority TEXT DEFAULT 'medium',
                    status TEXT DEFAULT 'open',
                    submitted_by TEXT NOT NULL,
                    assigned_to TEXT,
                    created_at TIMESTAMPTZ DEFAULT NOW(),
                    updated_at TIMESTAMPTZ DEFAULT NOW()
                );
            """}).execute()
    except Exception:
        pass


@app.get("/")
async def root():
    return {"message": "Meticura AI Dashboard API is running"}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}

if __name__ == "__main__":
    uvicorn.run("Backend.main:app", host="0.0.0.0", port=8000, reload=True)
