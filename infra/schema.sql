-- ============================================================
-- METICURA DATABASE SCHEMA
-- Run once in Supabase SQL Editor
-- ============================================================

-- Users (USER 1)
CREATE TABLE IF NOT EXISTS users (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT,
    hashed_password TEXT NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Chat History (USER 2)
CREATE TABLE IF NOT EXISTS chat_history (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    session_id TEXT NOT NULL,
    user_email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chat_session ON chat_history(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_user ON chat_history(user_email);

-- AI Suggestions (USER 2)
CREATE TABLE IF NOT EXISTS ai_suggestions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    suggestion_type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    severity TEXT DEFAULT 'info',
    is_dismissed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- GitLab Events (USER 3)
CREATE TABLE IF NOT EXISTS gitlab_events (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    event_type TEXT NOT NULL,
    action TEXT,
    repository TEXT,
    author TEXT,
    branch TEXT,
    files_changed JSONB DEFAULT '[]',
    lines_added INT DEFAULT 0,
    lines_deleted INT DEFAULT 0,
    dependencies_changed BOOLEAN DEFAULT FALSE,
    message TEXT,
    raw_payload JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_events_type ON gitlab_events(event_type);
CREATE INDEX IF NOT EXISTS idx_events_repo ON gitlab_events(repository);

-- Risk Log (USER 3)
CREATE TABLE IF NOT EXISTS risk_log (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pr_count INT DEFAULT 0,
    blocked_count INT DEFAULT 0,
    risk_level TEXT NOT NULL,
    risk_score INT DEFAULT 0,
    ml_score FLOAT,
    reasons JSONB DEFAULT '[]',
    triggered_by TEXT DEFAULT 'manual',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- PR Risk Scores (USER 3)
CREATE TABLE IF NOT EXISTS pr_risk_scores (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pr_number INT NOT NULL,
    repository TEXT NOT NULL,
    risk_level TEXT NOT NULL,
    risk_score INT DEFAULT 0,
    priority_score FLOAT DEFAULT 0.0,
    reasons JSONB DEFAULT '[]',
    files_changed JSONB DEFAULT '[]',
    author TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pr_risk ON pr_risk_scores(pr_number, repository);

-- Team Workload (USER 4)
CREATE TABLE IF NOT EXISTS team_workload (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    member_name TEXT UNIQUE NOT NULL,
    task_count INT DEFAULT 0,
    blocked_count INT DEFAULT 0,
    pr_count INT DEFAULT 0,
    expertise_score FLOAT DEFAULT 0.0,
    org_id UUID REFERENCES organizations(id),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Projects (USER 4)
CREATE TABLE IF NOT EXISTS projects (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    repository_url TEXT,
    sprint_number INT DEFAULT 1,
    status TEXT DEFAULT 'active',
    risk_level TEXT DEFAULT 'LOW',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tasks (USER 4)
CREATE TABLE IF NOT EXISTS tasks (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    assignee TEXT,
    status TEXT DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'review', 'done', 'blocked')),
    is_blocked BOOLEAN DEFAULT FALSE,
    priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee);

-- Knowledge Map (USER 4)
CREATE TABLE IF NOT EXISTS knowledge_map (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    developer TEXT NOT NULL,
    file_path TEXT NOT NULL,
    commit_count INT DEFAULT 0,
    lines_owned INT DEFAULT 0,
    tech_stack TEXT[] DEFAULT '{}',
    expertise_score FLOAT DEFAULT 0.0,
    last_commit_at TIMESTAMPTZ,
    UNIQUE(developer, file_path)
);
CREATE INDEX IF NOT EXISTS idx_knowledge_dev ON knowledge_map(developer);

-- Sprint Insights (shared)
CREATE TABLE IF NOT EXISTS sprint_insights (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    project_id UUID REFERENCES projects(id),
    sprint_id TEXT,
    risk_assessment TEXT,
    bottlenecks JSONB DEFAULT '[]',
    developer_health JSONB DEFAULT '{}',
    prediction_meta JSONB DEFAULT '{}',
    generated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- ORGANIZATION & TEAM MANAGEMENT
-- ============================================================

-- Organizations
CREATE TABLE IF NOT EXISTS organizations (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    gitlab_org TEXT,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_org_slug ON organizations(slug);

-- Add org-related columns to users (safe for existing rows)
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'member' CHECK (role IN ('admin', 'manager', 'member'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES organizations(id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS gitlab_username TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS gitlab_data JSONB DEFAULT '{}';

-- Add gitlab_url (self-hosted GitLab base URL) to organizations
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS gitlab_url TEXT;

-- Add gitlab_project (specific repo name, e.g. "my-repo" or "group/my-repo")
-- Allows token-free public project access via direct path lookup
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS gitlab_project TEXT;

-- Add org_id isolation to chat_history
ALTER TABLE chat_history ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_chat_history_org ON chat_history(org_id);
CREATE INDEX IF NOT EXISTS idx_chat_history_session ON chat_history(session_id, org_id);

-- Add org_id to projects
ALTER TABLE projects ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES organizations(id);

-- AI Insights (generated per-org)
CREATE TABLE IF NOT EXISTS ai_insights (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    org_id UUID REFERENCES organizations(id),
    insight_type TEXT NOT NULL CHECK (insight_type IN ('risk', 'workload', 'performance', 'dependency', 'recommendation')),
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    details JSONB DEFAULT '{}',
    severity TEXT DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_insights_org ON ai_insights(org_id);
CREATE INDEX IF NOT EXISTS idx_insights_type ON ai_insights(insight_type);

-- Task assignment history (for reassignment tracking)
CREATE TABLE IF NOT EXISTS task_assignments (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
    previous_assignee TEXT,
    new_assignee TEXT NOT NULL,
    reason TEXT,
    assigned_by TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assignments_task ON task_assignments(task_id);

-- Enable Row Level Security (optional, for production)
-- ALTER TABLE users ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE chat_history ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- MIGRATION: Add org_id to team_workload (safe for existing rows)
-- ============================================================
ALTER TABLE team_workload ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES organizations(id);
CREATE INDEX IF NOT EXISTS idx_workload_org ON team_workload(org_id);

-- ============================================================
-- CI/CD FAILURE FORECASTING
-- ============================================================

-- Stores one prediction per forecast run (one per project+ref+event)
CREATE TABLE IF NOT EXISTS cicd_predictions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    project_id TEXT NOT NULL,
    project_name TEXT,
    ref TEXT NOT NULL DEFAULT 'main',
    commit_sha TEXT,
    failure_probability FLOAT NOT NULL,
    risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
    prediction_method TEXT DEFAULT 'heuristic',  -- 'ml_ensemble' | 'heuristic'
    signals JSONB DEFAULT '{}',                 -- all extracted features
    model_accuracy FLOAT,                       -- accuracy of the ML model at train time
    training_samples INT,                       -- how many historical pipelines were used
    forecast_for TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_cicd_project ON cicd_predictions(project_id);
CREATE INDEX IF NOT EXISTS idx_cicd_ref ON cicd_predictions(project_id, ref);
CREATE INDEX IF NOT EXISTS idx_cicd_created ON cicd_predictions(created_at DESC);

-- Notifications table (if not already created by another migration)
CREATE TABLE IF NOT EXISTS notifications (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT,
    category TEXT DEFAULT 'system',
    severity TEXT DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
    link TEXT,
    read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at DESC);

-- Deadline column on tasks
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS deadline TIMESTAMPTZ;

-- Tickets / complaint system
CREATE TABLE IF NOT EXISTS tickets (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    category TEXT DEFAULT 'complaint' CHECK (category IN ('bug','feature','complaint','other')),
    status TEXT DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved','closed')),
    priority TEXT DEFAULT 'medium' CHECK (priority IN ('low','medium','high','critical')),
    submitted_by TEXT NOT NULL,
    assigned_to TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tickets_org ON tickets(org_id);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(org_id, status);
CREATE INDEX IF NOT EXISTS idx_tickets_submitter ON tickets(submitted_by);

-- Team Chat (org-scoped real-time messaging)
CREATE TABLE IF NOT EXISTS team_chat_messages (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    org_id UUID REFERENCES organizations(id) ON DELETE CASCADE NOT NULL,
    user_email TEXT NOT NULL,
    full_name TEXT,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_team_chat_org ON team_chat_messages(org_id, created_at DESC);

-- ============================================================
-- PR PRIORITY ANALYSIS & REALLOCATION (PR Analysis feature)
-- ============================================================

-- Stores per-PR priority scores (upserted on every score run)
CREATE TABLE IF NOT EXISTS pr_priority_scores (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pr_number INT NOT NULL,
    repository TEXT NOT NULL DEFAULT '',
    pr_title TEXT,
    pr_url TEXT,
    author TEXT,
    reviewers JSONB DEFAULT '[]',
    priority_score FLOAT DEFAULT 0.0,
    priority_badge TEXT DEFAULT 'NORMAL',
    risk_level TEXT DEFAULT 'LOW',
    risk_score FLOAT DEFAULT 0.0,
    ml_priority_probability FLOAT,
    breakdown JSONB DEFAULT '{}',
    reasons JSONB DEFAULT '[]',
    features_snapshot JSONB DEFAULT '{}',
    files_changed INT DEFAULT 0,
    lines_added INT DEFAULT 0,
    lines_deleted INT DEFAULT 0,
    dependencies_changed BOOLEAN DEFAULT FALSE,
    has_tests BOOLEAN DEFAULT FALSE,
    reviewer_count INT DEFAULT 0,
    hours_open FLOAT DEFAULT 0,
    author_experience FLOAT DEFAULT 0.5,
    review_comments INT DEFAULT 0,
    target_branch TEXT,
    reallocation_suggested BOOLEAN DEFAULT FALSE,
    reallocation_type TEXT,
    reallocation_details JSONB DEFAULT '{}',
    is_open BOOLEAN DEFAULT TRUE,
    org_id UUID REFERENCES organizations(id),
    scored_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pr_priority_org ON pr_priority_scores(org_id, is_open);
CREATE INDEX IF NOT EXISTS idx_pr_priority_score ON pr_priority_scores(priority_score DESC);
CREATE INDEX IF NOT EXISTS idx_pr_priority_repo ON pr_priority_scores(repository);

-- Stores reallocation suggestions with accept/dismiss tracking
CREATE TABLE IF NOT EXISTS pr_reallocation_log (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pr_number INT NOT NULL,
    repository TEXT NOT NULL DEFAULT '',
    reallocation_type TEXT NOT NULL,
    current_assignee TEXT,
    suggested_assignee TEXT,
    reason TEXT DEFAULT '',
    ai_explanation TEXT,
    confidence FLOAT DEFAULT 0.0,
    was_accepted BOOLEAN,       -- NULL = pending, TRUE = accepted, FALSE = dismissed
    org_id UUID REFERENCES organizations(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_realloc_org ON pr_reallocation_log(org_id, was_accepted);
CREATE INDEX IF NOT EXISTS idx_realloc_pr ON pr_reallocation_log(pr_number, repository);

