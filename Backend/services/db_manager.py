"""
Centralized Database Manager - single Supabase client for the entire app.
Provides get_db() for all services; falls back to SupabaseService wrapper.
"""
import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

_supabase_client = None
_warning_cache: set = set()
_table_ok_cache: set = set()


def _warn_once(message: str) -> None:
    if message in _warning_cache:
        return
    print(message)
    _warning_cache.add(message)


def get_db():
    """Get the shared Supabase client. Returns None if not configured."""
    global _supabase_client
    if _supabase_client is not None:
        return _supabase_client

    url = os.getenv("SUPABASE_URL", "").strip()
    key = os.getenv("SUPABASE_KEY", "").strip()

    if not url or not key or not url.startswith("http"):
        try:
            from .database import SupabaseService
            svc = SupabaseService()
            if svc.client:
                _supabase_client = svc.get_client()
                return _supabase_client
        except Exception:
            pass
        _warn_once("Warning: Supabase not configured. DB features disabled.")
        return None

    try:
        from supabase import create_client
        _supabase_client = create_client(url, key)
        return _supabase_client
    except Exception as e:
        _warn_once(f"Supabase init error: {e}")
        return None


def has_table_columns(db, table: str, required_columns: list) -> bool:
    """Validate table/column availability to make DB operations migration-safe."""
    cache_key = f"{table}:{','.join(required_columns)}"
    if cache_key in _table_ok_cache:
        return True
    try:
        select_columns = ", ".join(required_columns)
        db.table(table).select(select_columns).limit(1).execute()
        _table_ok_cache.add(cache_key)
        return True
    except Exception as e:
        _warn_once(f"Warning: Missing or incompatible schema for '{table}': {e}")
        return False


def get_user_org_id(email: str) -> Optional[str]:
    """Return the org_id for the given user email, or None."""
    db = get_db()
    if not db:
        return None
    try:
        result = db.table("users").select("org_id").eq("email", email).limit(1).execute()
        if result.data:
            return result.data[0].get("org_id")
    except Exception:
        pass
    return None
