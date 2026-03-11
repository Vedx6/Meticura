"""Threat Modeling router — AI-powered STRIDE analysis, attack trees, and mitigations."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..routers.auth import get_current_user
from ..services.db_manager import get_db, get_user_org_id
from ..services.llm_client import LLMClient

router = APIRouter(prefix="/threats", tags=["Threat Modeling"])


# ── Schemas ──────────────────────────────────────────────────

class ThreatModelRequest(BaseModel):
    app_name: str
    app_description: str
    app_type: str = "web"
    auth_methods: List[str] = Field(default_factory=list)
    data_sensitivity: str = "medium"
    internet_facing: bool = True
    components: List[str] = Field(default_factory=list)


class AttackTreeRequest(BaseModel):
    app_name: str
    app_description: str = ""
    threat_title: str
    stride_category: str = ""


class MitigationRequest(BaseModel):
    app_name: str
    app_description: str = ""
    threats: List[Dict[str, str]] = Field(default_factory=list)


# ── Generate Threat Model ────────────────────────────────────

@router.post("/generate")
async def generate_threat_model(
    req: ThreatModelRequest,
    current_user: dict = Depends(get_current_user),
):
    """Use AI to generate a STRIDE threat model for an application."""
    llm = LLMClient()
    if not llm.client:
        raise HTTPException(status_code=503, detail="AI service unavailable — GEMINI_API_KEY not configured")

    prompt = f"""You are a cybersecurity expert. Perform a STRIDE threat analysis for the following application.

APPLICATION DETAILS:
- Name: {req.app_name}
- Description: {req.app_description}
- Type: {req.app_type}
- Authentication: {', '.join(req.auth_methods) if req.auth_methods else 'Not specified'}
- Data Sensitivity: {req.data_sensitivity}
- Internet-facing: {req.internet_facing}
- Components: {', '.join(req.components) if req.components else 'Not specified'}

Generate a comprehensive STRIDE threat model. Return ONLY valid JSON (no markdown, no code fences) with this structure:
{{
  "summary": "Brief overall threat landscape summary",
  "threats": [
    {{
      "title": "Threat title",
      "stride_category": "S|T|R|I|D|E",
      "severity": "critical|high|medium|low",
      "description": "Detailed description of the threat",
      "attack_vector": "How this attack could be carried out",
      "impact": "Potential business impact",
      "affected_component": "Which component is affected",
      "likelihood": "high|medium|low",
      "mitigation": "Brief recommended mitigation"
    }}
  ]
}}

Include 6-10 threats covering all STRIDE categories. Be specific to the application described."""

    try:
        response = llm.client.generate_content(prompt)
        text = (response.text or "").strip()

        # Strip markdown code fences if present
        if text.startswith("```"):
            text = text.split("\n", 1)[1].rsplit("```", 1)[0].strip()

        model_data = json.loads(text)
    except json.JSONDecodeError:
        return {"error": "AI returned invalid JSON. Please try again."}
    except Exception as e:
        return {"error": f"AI generation failed: {str(e)}"}

    # Persist to database
    model_id = str(uuid.uuid4())
    org_id = get_user_org_id(current_user["email"])
    now = datetime.now(timezone.utc).isoformat()

    record = {
        "id": model_id,
        "org_id": org_id,
        "user_email": current_user["email"],
        "app_name": req.app_name,
        "app_description": req.app_description,
        "app_type": req.app_type,
        "data_sensitivity": req.data_sensitivity,
        "internet_facing": req.internet_facing,
        "summary": model_data.get("summary", ""),
        "threats": json.dumps(model_data.get("threats", [])),
        "created_at": now,
    }

    db = get_db()
    if db:
        try:
            db.table("threat_models").insert(record).execute()
        except Exception:
            pass  # Still return the model even if DB save fails

    return {
        "id": model_id,
        "app_name": req.app_name,
        "app_type": req.app_type,
        "data_sensitivity": req.data_sensitivity,
        "summary": model_data.get("summary", ""),
        "threats": model_data.get("threats", []),
        "created_at": now,
    }


# ── List Threat Models ───────────────────────────────────────

@router.get("/")
async def list_threat_models(current_user: dict = Depends(get_current_user)):
    """List all saved threat models for the current org."""
    db = get_db()
    if not db:
        return {"threat_models": []}

    org_id = get_user_org_id(current_user["email"])
    try:
        query = db.table("threat_models").select("id, app_name, app_type, data_sensitivity, summary, created_at")
        if org_id:
            query = query.eq("org_id", org_id)
        result = query.order("created_at", desc=True).execute()
        models = []
        for m in (result.data or []):
            models.append({
                "id": m["id"],
                "app_name": m.get("app_name", ""),
                "app_type": m.get("app_type", ""),
                "data_sensitivity": m.get("data_sensitivity", ""),
                "summary": m.get("summary", ""),
                "created_at": m.get("created_at", ""),
            })
        return {"threat_models": models}
    except Exception:
        return {"threat_models": []}


# ── Get Single Threat Model ──────────────────────────────────

@router.get("/{model_id}")
async def get_threat_model(model_id: str, current_user: dict = Depends(get_current_user)):
    """Get a specific threat model with full threat details."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=404, detail="Model not found")

    try:
        result = db.table("threat_models").select("*").eq("id", model_id).limit(1).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Model not found")

        m = result.data[0]
        threats = m.get("threats", "[]")
        if isinstance(threats, str):
            threats = json.loads(threats)

        return {
            "id": m["id"],
            "app_name": m.get("app_name", ""),
            "app_type": m.get("app_type", ""),
            "data_sensitivity": m.get("data_sensitivity", ""),
            "internet_facing": m.get("internet_facing", True),
            "summary": m.get("summary", ""),
            "threats": threats,
            "created_at": m.get("created_at", ""),
        }
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=404, detail="Model not found")


# ── Delete Threat Model ──────────────────────────────────────

@router.delete("/{model_id}")
async def delete_threat_model(model_id: str, current_user: dict = Depends(get_current_user)):
    """Delete a saved threat model."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=404, detail="Model not found")

    org_id = get_user_org_id(current_user["email"])
    try:
        query = db.table("threat_models").delete().eq("id", model_id)
        if org_id:
            query = query.eq("org_id", org_id)
        query.execute()
        return {"status": "deleted", "id": model_id}
    except Exception:
        raise HTTPException(status_code=500, detail="Failed to delete model")


# ── Generate Attack Tree ─────────────────────────────────────

@router.post("/attack-tree")
async def generate_attack_tree(
    req: AttackTreeRequest,
    current_user: dict = Depends(get_current_user),
):
    """Generate an attack tree for a specific threat."""
    llm = LLMClient()
    if not llm.client:
        return {"error": "AI service unavailable"}

    prompt = f"""You are a cybersecurity expert. Generate an attack tree for the following threat.

Application: {req.app_name}
Context: {req.app_description}
Threat: {req.threat_title}
STRIDE Category: {req.stride_category}

Return ONLY valid JSON (no markdown, no code fences) with this structure:
{{
  "threat": "{req.threat_title}",
  "root_goal": "The attacker's primary goal",
  "nodes": [
    {{
      "id": 1,
      "label": "Attack step description",
      "parent_id": null,
      "type": "AND|OR",
      "difficulty": "easy|medium|hard",
      "description": "Detailed explanation"
    }}
  ]
}}

Include 6-10 nodes showing different attack paths. The root node should have parent_id null."""

    try:
        response = llm.client.generate_content(prompt)
        text = (response.text or "").strip()
        if text.startswith("```"):
            text = text.split("\n", 1)[1].rsplit("```", 1)[0].strip()
        return json.loads(text)
    except json.JSONDecodeError:
        return {"error": "AI returned invalid response. Please try again."}
    except Exception as e:
        return {"error": f"Generation failed: {str(e)}"}


# ── Generate Mitigations ─────────────────────────────────────

@router.post("/mitigations")
async def generate_mitigations(
    req: MitigationRequest,
    current_user: dict = Depends(get_current_user),
):
    """Generate detailed mitigations for a set of threats."""
    llm = LLMClient()
    if not llm.client:
        return {"error": "AI service unavailable"}

    threats_text = json.dumps(req.threats, indent=2)

    prompt = f"""You are a cybersecurity expert. Generate detailed mitigations for these threats.

Application: {req.app_name}
Context: {req.app_description}

Threats:
{threats_text}

Return ONLY valid JSON (no markdown, no code fences) with this structure:
{{
  "mitigations": [
    {{
      "threat_title": "Original threat title",
      "controls": [
        {{
          "name": "Security control name",
          "description": "How to implement this control",
          "priority": "critical|high|medium|low",
          "effort": "low|medium|high",
          "type": "preventive|detective|corrective"
        }}
      ]
    }}
  ],
  "general_recommendations": ["Recommendation 1", "Recommendation 2"]
}}

Provide 2-3 controls per threat. Be specific and actionable."""

    try:
        response = llm.client.generate_content(prompt)
        text = (response.text or "").strip()
        if text.startswith("```"):
            text = text.split("\n", 1)[1].rsplit("```", 1)[0].strip()
        return json.loads(text)
    except json.JSONDecodeError:
        return {"error": "AI returned invalid response. Please try again."}
    except Exception as e:
        return {"error": f"Generation failed: {str(e)}"}
