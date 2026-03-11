#!/usr/bin/env python3
"""Apply infra/schema.sql against the Supabase PostgreSQL database.

Usage:
    python migrate.py

Requires DATABASE_URL in Backend/.env (or the environment):
    postgresql://postgres.[ref]:[password]@aws-[region].pooler.supabase.com:6543/postgres

Find it in: Supabase Dashboard → Settings → Database → Connection string → URI
"""
import os
import sys
from pathlib import Path

# Load .env
env_file = Path(__file__).parent / "Backend" / ".env"
if env_file.exists():
    for line in env_file.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, _, v = line.partition("=")
            os.environ.setdefault(k.strip(), v.strip())

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
if not DATABASE_URL:
    print("ERROR: DATABASE_URL is not set in Backend/.env")
    print()
    print("Find it in Supabase Dashboard → Settings → Database → Connection string → URI")
    print("Format: postgresql://postgres.[ref]:[password]@aws-[region].pooler.supabase.com:6543/postgres")
    sys.exit(1)

try:
    import psycopg2
except ImportError:
    print("ERROR: psycopg2 not installed. Run: pip install psycopg2-binary")
    sys.exit(1)

schema_file = Path(__file__).parent / "infra" / "schema.sql"
if not schema_file.exists():
    print(f"ERROR: {schema_file} not found")
    sys.exit(1)

sql = schema_file.read_text()

print(f"Connecting to database...")
try:
    conn = psycopg2.connect(DATABASE_URL)
    conn.autocommit = True
    cur = conn.cursor()
    print(f"Applying {schema_file} ...")
    cur.execute(sql)
    cur.close()
    conn.close()
    print("✓ Schema applied successfully.")
except Exception as e:
    print(f"ERROR: {e}")
    sys.exit(1)
