-- ============================================================
-- HackGuard AI — Phase 2 Migration
-- Automated GitHub Repository Submission & Evaluation Engine
-- ============================================================

-- 1. Submissions (linked to hackathon + team)
CREATE TABLE IF NOT EXISTS submissions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hackathon_id BIGINT NOT NULL REFERENCES hackathons(id) ON DELETE CASCADE,
    team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    submitted_by_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    github_repo_url TEXT NOT NULL,
    repo_owner VARCHAR(100) NOT NULL,
    repo_name VARCHAR(100) NOT NULL,
    default_branch VARCHAR(100) DEFAULT 'main',
    project_title VARCHAR(200) NOT NULL,
    project_summary TEXT,
    status VARCHAR(25) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'validating', 'evaluated', 'failed', 'published')),
    error_message TEXT,
    ai_total_score NUMERIC(6,2),
    admin_override_score NUMERIC(6,2),
    final_score NUMERIC(6,2),
    admin_feedback TEXT,
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    modified_by_admin_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    evaluated_at TIMESTAMPTZ,
    published_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hackathon_id, team_id)
);

CREATE INDEX IF NOT EXISTS idx_submissions_v2_hackathon ON submissions(hackathon_id);
CREATE INDEX IF NOT EXISTS idx_submissions_v2_team ON submissions(team_id);
CREATE INDEX IF NOT EXISTS idx_submissions_v2_status ON submissions(status);

-- 2. Repository Inspection Snapshot
CREATE TABLE IF NOT EXISTS repo_inspections (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    submission_id BIGINT NOT NULL UNIQUE REFERENCES submissions(id) ON DELETE CASCADE,
    repo_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    languages JSONB NOT NULL DEFAULT '{}'::jsonb,
    file_count INT NOT NULL DEFAULT 0,
    total_lines INT NOT NULL DEFAULT 0,
    has_readme BOOLEAN NOT NULL DEFAULT FALSE,
    has_tests BOOLEAN NOT NULL DEFAULT FALSE,
    has_ci BOOLEAN NOT NULL DEFAULT FALSE,
    has_license BOOLEAN NOT NULL DEFAULT FALSE,
    security_findings JSONB NOT NULL DEFAULT '[]'::jsonb,
    quality_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    efficiency_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
    accessibility_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
    inspected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Per-Criterion Evaluation Report
CREATE TABLE IF NOT EXISTS evaluation_reports (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    submission_id BIGINT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
    criterion_id BIGINT REFERENCES evaluation_criteria(id) ON DELETE SET NULL,
    criterion_name VARCHAR(100) NOT NULL,
    weight NUMERIC(5,2) NOT NULL DEFAULT 0,
    max_marks NUMERIC(5,2) NOT NULL DEFAULT 100,
    ai_score NUMERIC(5,2) NOT NULL DEFAULT 0,
    admin_score NUMERIC(5,2),
    final_score NUMERIC(5,2) NOT NULL DEFAULT 0,
    summary TEXT,
    strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
    issues JSONB NOT NULL DEFAULT '[]'::jsonb,
    evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_eval_reports_submission ON evaluation_reports(submission_id);

-- 4. Team Join Requests (Participant requests to join an available team)
CREATE TABLE IF NOT EXISTS team_join_requests (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ,
    UNIQUE (team_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_team_join_requests_team ON team_join_requests(team_id, status);

-- 5. Optional target hackathon on teams (so teams show which hackathon they were created for)
ALTER TABLE teams ADD COLUMN IF NOT EXISTS hackathon_id BIGINT REFERENCES hackathons(id) ON DELETE SET NULL;
