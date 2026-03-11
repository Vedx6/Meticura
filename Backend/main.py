from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import os
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Meticura AI Dashboard API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from .routers import auth, chat, events, knowledge, projects, risk, webhooks, workload

# Legacy and new prefixes for compatibility
app.include_router(chat.router, prefix="/api/v1")
app.include_router(chat.router)

app.include_router(webhooks.router, prefix="/api/v1")
app.include_router(webhooks.router)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(auth.router)

app.include_router(events.router, prefix="/api/v1")
app.include_router(risk.router, prefix="/api/v1")
app.include_router(workload.router, prefix="/api/v1")
app.include_router(projects.router, prefix="/api/v1")
app.include_router(knowledge.router, prefix="/api/v1")

@app.get("/")
async def root():
    return {"message": "Meticura AI Dashboard API is running"}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}

if __name__ == "__main__":
    uvicorn.run("Backend.main:app", host="0.0.0.0", port=8000, reload=True)
