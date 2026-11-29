-- ============================================================
-- HackGuard AI — COMPLETE Database Setup
-- Combines original schema + Phase 1 additions.
-- Safe to run on a fresh database.
-- Uses IF NOT EXISTS / IF EXISTS for all objects.
-- ============================================================


-- ============================================================
-- 1. USERS TABLE (already exists with one row possibly)
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone_number VARCHAR(30) NOT NULL,
    institution VARCHAR(200),
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'candidate'
        CHECK (role IN ('candidate', 'admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Case-insensitive unique email
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_idx ON users (LOWER(email));

-- Clean up old judge rows and old role constraint if present
UPDATE users SET role = 'candidate' WHERE role = 'judge';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('candidate', 'admin'));


-- ============================================================
-- 2. HACKATHONS TABLE
-- ============================================================

CREATE TABLE IF NOT EXISTS hackathons (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    created_by_admin_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    name VARCHAR(200) NOT NULL,
    short_description TEXT,
    description TEXT,
    problem_statement TEXT,
    rules TEXT,
    eligibility TEXT,
    banner_url TEXT,
    organizer_info TEXT,
    -- Computed status (from dates) kept for backward compatibility
    status VARCHAR(20) NOT NULL DEFAULT 'future'
        CHECK (status IN ('future', 'ongoing', 'completed')),
    -- Admin-controlled publication status
    published_status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (published_status IN (
            'draft', 'published', 'registration_open',
            'registration_closed', 'ongoing', 'completed'
        )),
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    registration_start_at TIMESTAMPTZ,
    registration_end_at TIMESTAMPTZ,
    submission_deadline TIMESTAMPTZ,
    min_team_size INT NOT NULL DEFAULT 1,
    max_team_size INT NOT NULL DEFAULT 5,
    allow_team_registration BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT valid_hackathon_dates CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_hackathons_status ON hackathons(status);
CREATE INDEX IF NOT EXISTS idx_hackathons_admin ON hackathons(created_by_admin_id);
CREATE INDEX IF NOT EXISTS idx_hackathons_published_status ON hackathons(published_status);

-- If upgrading from old schema, add new columns safely
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS short_description TEXT;
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS problem_statement TEXT;
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS rules TEXT;
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS eligibility TEXT;
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS banner_url TEXT;
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS organizer_info TEXT;
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS registration_start_at TIMESTAMPTZ;
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS registration_end_at TIMESTAMPTZ;
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS submission_deadline TIMESTAMPTZ;
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS min_team_size INT NOT NULL DEFAULT 1;
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS max_team_size INT NOT NULL DEFAULT 5;
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS allow_team_registration BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE hackathons ADD COLUMN IF NOT EXISTS published_status VARCHAR(30) NOT NULL DEFAULT 'draft';
ALTER TABLE hackathons DROP CONSTRAINT IF EXISTS hackathons_published_status_check;
ALTER TABLE hackathons ADD CONSTRAINT hackathons_published_status_check
    CHECK (published_status IN (
        'draft', 'published', 'registration_open',
        'registration_closed', 'ongoing', 'completed'
    ));


-- ============================================================
-- 3. STANDALONE TEAMS
-- ============================================================

CREATE TABLE IF NOT EXISTS teams (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    logo_url TEXT,
    created_by_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_teams_creator ON teams(created_by_user_id);


-- ============================================================
-- 4. TEAM MEMBERS
-- ============================================================

CREATE TABLE IF NOT EXISTS team_members (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    is_leader BOOLEAN NOT NULL DEFAULT FALSE,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (team_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_team_members_user ON team_members(user_id);
CREATE INDEX IF NOT EXISTS idx_team_members_team ON team_members(team_id);


-- ============================================================
-- 5. TEAM INVITATIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS team_invitations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    invited_by_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    invitee_email VARCHAR(255) NOT NULL,
    invitee_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    token TEXT NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'rejected', 'expired', 'cancelled')),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_team_invitations_active
    ON team_invitations(team_id, LOWER(invitee_email))
    WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_team_invitations_token ON team_invitations(token);
CREATE INDEX IF NOT EXISTS idx_team_invitations_email ON team_invitations(LOWER(invitee_email));


-- ============================================================
-- 6. HACKATHON REGISTRATIONS (team enrollment)
-- ============================================================

CREATE TABLE IF NOT EXISTS hackathon_registrations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hackathon_id BIGINT NOT NULL REFERENCES hackathons(id) ON DELETE CASCADE,
    team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE RESTRICT,
    enrolled_by_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status VARCHAR(20) NOT NULL DEFAULT 'registered'
        CHECK (status IN ('registered', 'disqualified', 'withdrawn')),
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hackathon_id, team_id)
);

CREATE INDEX IF NOT EXISTS idx_hackathon_registrations_hackathon ON hackathon_registrations(hackathon_id);
CREATE INDEX IF NOT EXISTS idx_hackathon_registrations_team ON hackathon_registrations(team_id);


-- ============================================================
-- 7. EVALUATION CRITERIA (per hackathon)
-- ============================================================

CREATE TABLE IF NOT EXISTS evaluation_criteria (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hackathon_id BIGINT NOT NULL REFERENCES hackathons(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    weight NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (weight >= 0 AND weight <= 100),
    max_marks NUMERIC(5,2) NOT NULL DEFAULT 100 CHECK (max_marks > 0),
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    evaluation_instructions TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evaluation_criteria_hackathon
    ON evaluation_criteria(hackathon_id, sort_order);


-- ============================================================
-- 8. PHASE 2 TABLES — kept for future use, do NOT remove
-- ============================================================

CREATE TABLE IF NOT EXISTS hackathon_entries (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hackathon_id BIGINT NOT NULL REFERENCES hackathons(id) ON DELETE CASCADE,
    created_by_candidate_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    entry_type VARCHAR(20) NOT NULL CHECK (entry_type IN ('individual', 'team')),
    display_name VARCHAR(150) NOT NULL,
    invite_code_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (id, hackathon_id)
);

CREATE INDEX IF NOT EXISTS idx_hackathon_entries_hackathon ON hackathon_entries(hackathon_id);

CREATE TABLE IF NOT EXISTS hackathon_entry_members (
    hackathon_id BIGINT NOT NULL,
    entry_id BIGINT NOT NULL,
    candidate_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    member_role VARCHAR(20) NOT NULL DEFAULT 'member' CHECK (member_role IN ('owner', 'member')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (entry_id, candidate_id),
    UNIQUE (hackathon_id, candidate_id),
    FOREIGN KEY (entry_id, hackathon_id) REFERENCES hackathon_entries(id, hackathon_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_entry_members_candidate ON hackathon_entry_members(candidate_id);

CREATE TABLE IF NOT EXISTS hackathon_submissions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hackathon_id BIGINT NOT NULL,
    entry_id BIGINT NOT NULL,
    level VARCHAR(20) NOT NULL CHECK (level IN ('screening', 'final')),
    submission_status VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (submission_status IN ('draft', 'submitted', 'graded')),
    synopsis_url TEXT,
    intro_video_url TEXT,
    github_repo_url TEXT,
    demo_video_url TEXT,
    score NUMERIC(5,2),
    feedback TEXT,
    decision VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (decision IN ('pending', 'passed', 'rejected')),
    graded_by_admin_id BIGINT REFERENCES users(id) ON DELETE RESTRICT,
    submitted_at TIMESTAMPTZ,
    graded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (entry_id, hackathon_id) REFERENCES hackathon_entries(id, hackathon_id) ON DELETE CASCADE,
    UNIQUE (entry_id, level)
);

CREATE INDEX IF NOT EXISTS idx_submissions_hackathon_level ON hackathon_submissions(hackathon_id, level);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON hackathon_submissions(submission_status);

CREATE TABLE IF NOT EXISTS hackathon_leaderboard (
    hackathon_id BIGINT NOT NULL,
    entry_id BIGINT NOT NULL,
    rank INTEGER NOT NULL CHECK (rank > 0),
    total_score NUMERIC(6,2),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (hackathon_id, entry_id),
    FOREIGN KEY (entry_id, hackathon_id) REFERENCES hackathon_entries(id, hackathon_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_ranking ON hackathon_leaderboard(hackathon_id, rank);


-- ============================================================
-- Setup complete.
-- ============================================================
