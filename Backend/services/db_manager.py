<<<<<<< HEAD
"""
Centralized Database Manager - single Supabase client for the entire app.
All users import: from Backend.services.db_manager import get_db
"""
import os
from typing import Optional

from dotenv import load_dotenv
from supabase import Client, create_client

load_dotenv()

_supabase_client: Optional[Client] = None
_warning_cache: set[str] = set()


def _warn_once(message: str) -> None:
    if message in _warning_cache:
        return
    print(message)
    _warning_cache.add(message)


def get_db() -> Optional[Client]:
    """Get the shared Supabase client. Returns None if not configured."""
    global _supabase_client
    if _supabase_client is not None:
        return _supabase_client

    url = os.getenv("SUPABASE_URL", "")
    key = os.getenv("SUPABASE_KEY", "")

    if not url or not key or not url.startswith("http"):
        _warn_once("Warning: Supabase not configured. DB features disabled.")
        return None

    try:
        _supabase_client = create_client(url, key)
        return _supabase_client
    except Exception as e:
        _warn_once(f"Supabase init error: {e}")
        return None


def has_table_columns(db: Client, table: str, required_columns: list[str]) -> bool:
    """Validate table/column availability to make DB operations migration-safe."""
    try:
        select_columns = ", ".join(required_columns)
        db.table(table).select(select_columns).limit(1).execute()
        return True
    except Exception as e:
        _warn_once(f"Warning: Missing or incompatible schema for '{table}': {e}")
        return False
=======
"""Compatibility DB manager wrapper.

Provides get_db() for services that expect USER 1's db_manager module.
"""

from functools import lru_cache

from .database import SupabaseService


@lru_cache(maxsize=1)
def _service() -> SupabaseService:
    return SupabaseService()


def get_db():
    service = _service()
    if not service.client:
        return None
    try:
        return service.get_client()
    except Exception:
        return None
>>>>>>> 5d4a632d9c6b4359aef0b8f0263b82ec6e968ba1
