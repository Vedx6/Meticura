CREATE TABLE IF NOT EXISTS chat_history (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    session_id TEXT,
    user_email TEXT,
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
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
