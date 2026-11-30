-- ============================================================
-- HackGuard AI — Phase 4 Migration
-- Per-hackathon setting: may team leaders resubmit after results are published?
-- ============================================================

ALTER TABLE hackathons
    ADD COLUMN IF NOT EXISTS allow_resubmission BOOLEAN NOT NULL DEFAULT FALSE;
