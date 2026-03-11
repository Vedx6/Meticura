"""
Centralized Database Manager - single Supabase client for the entire app.
Provides get_db() for all services; falls back to SupabaseService wrapper.
"""
import os
from typing import Optional

from dotenv import load_dotenv

load_dotenv()

_supabase_client = None
_warning_cache = set()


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

    url = os.getenv("SUPABASE_URL", "")
    key = os.getenv("SUPABASE_KEY", "")

    if not url or not key or not url.startswith("http"):
        # Try the SupabaseService wrapper as fallback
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
    try:
        select_columns = ", ".join(required_columns)
        db.table(table).select(select_columns).limit(1).execute()
        return True
    except Exception as e:
        _warn_once(f"Warning: Missing or incompatible schema for '{table}': {e}")
        return False
