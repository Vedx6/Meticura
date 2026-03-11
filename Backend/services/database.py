import os
from typing import Optional

from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()

class SupabaseService:
    def __init__(self):
        self.url = os.getenv("SUPABASE_URL")
        self.key = os.getenv("SUPABASE_KEY")
        if self.url and self.key and self.url.startswith("http"):
            try:
                self.client: Client = create_client(self.url, self.key)
            except Exception as e:
                print(f"Supabase initialization error: {e}")
                self.client = None
        else:
            if not self.url or not self.key:
                print("Warning: Supabase credentials not found in .env")
            elif not self.url.startswith("http"):
                print(f"Warning: Invalid Supabase URL: {self.url}")
            self.client = None

    def get_client(self) -> Client:
        if not self.client:
            raise Exception("Supabase credentials not configured in .env")
        return self.client

    async def get_sprint_data(self, project_id: str):
        # Implementation for Task 6 and 7 (GitHub integration)
        pass

    async def save_insight(self, insight_data: dict):
        return self.get_client().table("sprint_insights").insert(insight_data).execute()


def get_db() -> Optional[Client]:
    """Return a Supabase client when configured, else None."""
    service = SupabaseService()
    return service.client
