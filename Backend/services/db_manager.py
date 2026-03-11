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
