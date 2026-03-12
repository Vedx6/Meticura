-- ============================================================
-- MIGRATION: PR Priority Analysis tables
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor → New query)
-- ============================================================

-- 1. PR priority scoring table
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


-- 2. Reallocation suggestions log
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
    was_accepted BOOLEAN,   -- NULL = pending, TRUE = accepted, FALSE = dismissed
    org_id UUID REFERENCES organizations(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_realloc_org ON pr_reallocation_log(org_id, was_accepted);
CREATE INDEX IF NOT EXISTS idx_realloc_pr ON pr_reallocation_log(pr_number, repository);
