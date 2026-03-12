-- ============================================================
-- PR ANALYSIS — Priority Scoring + Reallocation Engine
-- Run this migration AFTER the main schema.sql
-- ============================================================

-- Stores computed priority for each PR, updated on every score event
CREATE TABLE IF NOT EXISTS pr_priority_scores (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pr_number INTEGER NOT NULL,
    pr_title TEXT,
    pr_url TEXT,
    repository TEXT NOT NULL,
    project_id INTEGER,
    author TEXT,
    reviewers JSONB DEFAULT '[]',

    -- Scoring
    priority_score FLOAT NOT NULL,
    priority_badge TEXT NOT NULL CHECK (priority_badge IN ('URGENT', 'REVIEW SOON', 'NORMAL')),
    risk_score FLOAT,
    risk_level TEXT CHECK (risk_level IN ('HIGH', 'MEDIUM', 'LOW')),
    ml_priority_probability FLOAT,

    -- Feature snapshot (for explainability & retraining)
    files_changed INTEGER DEFAULT 0,
    lines_added INTEGER DEFAULT 0,
    lines_deleted INTEGER DEFAULT 0,
    dependencies_changed BOOLEAN DEFAULT FALSE,
    has_tests BOOLEAN DEFAULT FALSE,
    reviewer_count INTEGER DEFAULT 0,
    hours_open FLOAT DEFAULT 0,
    author_experience FLOAT DEFAULT 0.5,
    review_comments INTEGER DEFAULT 0,
    target_branch TEXT,
    labels JSONB DEFAULT '[]',

    -- Score breakdown
    breakdown JSONB DEFAULT '{}',
    reasons JSONB DEFAULT '[]',

    -- Reallocation
    reallocation_suggested BOOLEAN DEFAULT FALSE,
    reallocation_type TEXT,
    reallocation_details JSONB DEFAULT '{}',

    -- Metadata
    scored_at TIMESTAMPTZ DEFAULT NOW(),
    org_id UUID,
    is_open BOOLEAN DEFAULT TRUE,
    merged_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pr_priority_org ON pr_priority_scores(org_id);
CREATE INDEX IF NOT EXISTS idx_pr_priority_repo ON pr_priority_scores(repository);
CREATE INDEX IF NOT EXISTS idx_pr_priority_score ON pr_priority_scores(priority_score DESC);
CREATE INDEX IF NOT EXISTS idx_pr_priority_open ON pr_priority_scores(is_open) WHERE is_open = TRUE;
CREATE UNIQUE INDEX IF NOT EXISTS idx_pr_priority_unique_pr ON pr_priority_scores(pr_number, repository, org_id) WHERE is_open = TRUE;

-- Audit trail of reallocation recommendations
CREATE TABLE IF NOT EXISTS pr_reallocation_log (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pr_number INTEGER NOT NULL,
    repository TEXT NOT NULL,
    reallocation_type TEXT NOT NULL,
    current_assignee TEXT,
    suggested_assignee TEXT,
    reason TEXT,
    ai_explanation TEXT,
    confidence FLOAT,
    was_accepted BOOLEAN,
    org_id UUID,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pr_realloc_org ON pr_reallocation_log(org_id);
CREATE INDEX IF NOT EXISTS idx_pr_realloc_pending ON pr_reallocation_log(was_accepted) WHERE was_accepted IS NULL;

-- Tracks model versions, accuracy, and retraining history
CREATE TABLE IF NOT EXISTS pr_priority_model_meta (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    model_version TEXT NOT NULL,
    accuracy FLOAT,
    f1_score FLOAT,
    auc_score FLOAT,
    training_samples INTEGER,
    feature_columns JSONB,
    trained_at TIMESTAMPTZ DEFAULT NOW(),
    model_path TEXT,
    is_active BOOLEAN DEFAULT TRUE
);
