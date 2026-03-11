from .services.database import SupabaseService
import asyncio

async def init_db():
    db = SupabaseService()
    if not db.client:
        print("Supabase client not configured. Skipping DB initialization.")
        return

    # In a real app, you would use migrations. 
    # For now, we manually ensure tables exist by trying to select from them.
    # Note: PostgREST doesn't support easy 'CREATE TABLE' via HTTP client.
    # We will log the instructions for the user.
    print("""
    ========================================================================
    DATABASE SETUP INSTRUCTIONS:
    Please run the following SQL commands in your Supabase SQL Editor:

    CREATE TABLE IF NOT EXISTS chat_history (
        id BIGSERIAL PRIMARY KEY,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        session_id TEXT,
        user_email TEXT,
        role TEXT,
        content TEXT
    );

    CREATE TABLE IF NOT EXISTS github_events (
        id BIGSERIAL PRIMARY KEY,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        event_type TEXT,
        payload JSONB,
        repository TEXT
    );
    ========================================================================
    """)

if __name__ == "__main__":
    asyncio.run(init_db())
