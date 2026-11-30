-- ============================================================
-- HackGuard AI — Phase 3 Migration
-- PDF / image attachments and the LLM agent report for submissions
-- ============================================================

-- 1. Results of the PDF and image tools for a submission.
--    The uploaded files themselves are NOT stored, only what the tools produced.
CREATE TABLE IF NOT EXISTS submission_attachments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    submission_id BIGINT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
    kind VARCHAR(10) NOT NULL CHECK (kind IN ('pdf', 'image')),
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100),
    size_bytes INT NOT NULL DEFAULT 0,
    status VARCHAR(10) NOT NULL DEFAULT 'processed'
        CHECK (status IN ('processed', 'failed')),
    error_message TEXT,
    result JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submission_attachments_submission
    ON submission_attachments(submission_id);

-- 2. The LLM agent report (one per submission, replaced on re-evaluation).
--    agent_input is the exact text sent to the agent; agent_output is what came back.
CREATE TABLE IF NOT EXISTS submission_ai_reports (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    submission_id BIGINT NOT NULL UNIQUE REFERENCES submissions(id) ON DELETE CASCADE,
    mode VARCHAR(12) NOT NULL CHECK (mode IN ('llm', 'heuristic')),
    model VARCHAR(100),
    prompt_version VARCHAR(40),
    warning TEXT,
    agent_input TEXT,
    agent_output JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
