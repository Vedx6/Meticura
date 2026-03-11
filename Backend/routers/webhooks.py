from fastapi import APIRouter, Request, Header, HTTPException
from typing import Optional
import hmac
import hashlib
import os
import json
from ..services.database import SupabaseService

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])
db = SupabaseService()

GITHUB_WEBHOOK_SECRET = os.getenv("GITHUB_WEBHOOK_SECRET", "")

@router.get("/events")
async def get_webhook_events(repo: Optional[str] = None):
    try:
        if not db.client:
            return {"events": get_mock_events()}
            
        query = db.get_client().table("github_events").select("*").order("created_at", desc=True).limit(10)
        if repo:
            query = query.eq("repository", repo)
            
        result = query.execute()
        return {"events": result.data if result.data else get_mock_events()}
    except Exception as e:
        print(f"DB Error fetching events: {e}")
        return {"events": get_mock_events()}

def get_mock_events():
    return [
        {
            "event_type": "push",
            "repository": "meticura/platform",
            "created_at": "2026-03-11T10:00:00Z",
            "payload": {"commits": [{"message": "Initial architectural setup"}]}
        },
        {
            "event_type": "pull_request",
            "repository": "meticura/backend",
            "created_at": "2026-03-11T09:45:00Z",
            "payload": {"pull_request": {"title": "Implement JWT authentication"}}
        }
    ]

@router.post("/github")
async def github_webhook(
    request: Request,
    x_hub_signature_256: str = Header(None)
):
    payload_body = await request.body()
    
    # Verify GitHub signature if secret is configured
    if GITHUB_WEBHOOK_SECRET and x_hub_signature_256:
        signature = 'sha256=' + hmac.new(
            GITHUB_WEBHOOK_SECRET.encode(),
            payload_body,
            hashlib.sha256
        ).hexdigest()
        
        if not hmac.compare_digest(signature, x_hub_signature_256):
            raise HTTPException(status_code=401, detail="Invalid signature")

    payload = await request.json()
    event_type = request.headers.get("X-GitHub-Event", "unknown")
    
    # Log webhook event to database
    if db.client:
        try:
            db.get_client().table("github_events").insert({
                "event_type": event_type,
                "payload": payload,
                "repository": payload.get("repository", {}).get("full_name")
            }).execute()
        except Exception as e:
            print(f"Failed to save webhook event: {e}")

    # Process specific events
    if event_type == "push":
        # Example: Trigger AI analysis on code change
        return {"status": "success", "message": "Push event received and logged"}
    
    if event_type == "pull_request":
        # Example: Analyze PR risk
        return {"status": "success", "message": "PR event received and logged"}

    return {"status": "success", "event": event_type}
