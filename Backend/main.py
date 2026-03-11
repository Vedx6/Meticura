from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
from dotenv import load_dotenv

load_dotenv()

try:
    from .core.config import settings
except Exception:
    class _Settings:
        PROJECT_NAME = "Meticura"
        API_V1_PREFIX = "/api/v1"
    settings = _Settings()

try:
    from .core.websocket_manager import manager
except Exception:
    manager = None

app = FastAPI(title=settings.PROJECT_NAME)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from .routers import auth, chat, events, risk, webhooks, workload

app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(chat.router, prefix=settings.API_V1_PREFIX)
app.include_router(events.router, prefix=settings.API_V1_PREFIX)
app.include_router(risk.router, prefix=settings.API_V1_PREFIX)
app.include_router(workload.router, prefix=settings.API_V1_PREFIX)
app.include_router(webhooks.router)

for mod_name in ("projects", "knowledge", "notifications", "documents", "activity"):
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


@app.get("/")
async def root():
    return {"message": "Meticura AI Dashboard API is running"}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}

if __name__ == "__main__":
    uvicorn.run("Backend.main:app", host="0.0.0.0", port=8000, reload=True)
