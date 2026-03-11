from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
from dotenv import load_dotenv
<<<<<<< HEAD

from .core.config import settings
from .core.websocket_manager import manager
=======
>>>>>>> 5d4a632d9c6b4359aef0b8f0263b82ec6e968ba1

load_dotenv()

app = FastAPI(title=settings.PROJECT_NAME)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

<<<<<<< HEAD
from .routers import auth, chat, events, risk, webhooks, workload
=======
from .routers import auth, chat, events, knowledge, projects, risk, webhooks, workload
>>>>>>> 5d4a632d9c6b4359aef0b8f0263b82ec6e968ba1

app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(chat.router, prefix=settings.API_V1_PREFIX)
app.include_router(events.router, prefix=settings.API_V1_PREFIX)
app.include_router(risk.router, prefix=settings.API_V1_PREFIX)
app.include_router(workload.router, prefix=settings.API_V1_PREFIX)
app.include_router(webhooks.router, prefix=settings.API_V1_PREFIX)

app.include_router(auth.router)
app.include_router(chat.router)
app.include_router(webhooks.router)

try:
    from .routers import projects

<<<<<<< HEAD
    app.include_router(projects.router, prefix=settings.API_V1_PREFIX)
except ImportError:
    pass

try:
    from .routers import knowledge

    app.include_router(knowledge.router, prefix=settings.API_V1_PREFIX)
except ImportError:
    pass


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
=======
app.include_router(events.router, prefix="/api/v1")
app.include_router(risk.router, prefix="/api/v1")
app.include_router(workload.router, prefix="/api/v1")
app.include_router(projects.router, prefix="/api/v1")
app.include_router(knowledge.router, prefix="/api/v1")
>>>>>>> 5d4a632d9c6b4359aef0b8f0263b82ec6e968ba1

@app.get("/")
async def root():
    return {"message": "Meticura AI Dashboard API is running"}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}

if __name__ == "__main__":
    uvicorn.run("Backend.main:app", host="0.0.0.0", port=8000, reload=True)
