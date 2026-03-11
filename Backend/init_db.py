from .services.database import SupabaseService
import asyncio


SQL_SETUP = """
CREATE TABLE IF NOT EXISTS chat_history (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    session_id TEXT,
    user_email TEXT,
    role TEXT,
    content TEXT
);

CREATE TABLE IF NOT EXISTS gitlab_events (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    event_type TEXT,
    payload JSONB,
    repository TEXT
);

CREATE TABLE IF NOT EXISTS ai_suggestions (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    suggestion_type TEXT,
    title TEXT,
    description TEXT,
    severity TEXT,
    is_dismissed BOOLEAN DEFAULT FALSE
);
"""


async def init_db():
    db = SupabaseService()

    # In a real app, you would use migrations. 
    # For now, we manually ensure tables exist by trying to select from them.
    # Note: PostgREST doesn't support easy 'CREATE TABLE' via HTTP client.
    # We will log the instructions for the user.
    print("""
    ========================================================================
    DATABASE SETUP INSTRUCTIONS:
    Please run the following SQL commands in your Supabase SQL Editor:
    """)

    print(SQL_SETUP)

    print("""
    ========================================================================
    """)

    if not db.client:
        print("Supabase client not configured. Cannot verify table existence automatically.")
        return

    for table in ["chat_history", "ai_suggestions"]:
        try:
            db.get_client().table(table).select("id").limit(1).execute()
            print(f"[OK] Table accessible: {table}")
        except Exception as exc:
            print(f"[WARN] Could not verify table '{table}': {exc}")

if __name__ == "__main__":
    asyncio.run(init_db())
