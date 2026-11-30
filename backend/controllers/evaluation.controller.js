import pool from '../config/db.js';
import {
    parseGitHubRepoUrl,
    inspectGitHubRepository,
    evaluateAgainstCriteria,
    runAIReviewHook
} from '../services/githubEvaluator.js';
import { compareHackathonSubmissions } from '../services/plagiarismService.js';
import { evaluateSubmissionWithAgent, loadLLMDetail } from '../llm/agents/submissionEvaluator.js';

// Optional PDF / screenshots sent with the submission (multipart form). Null when none were attached.
function uploadsFrom(req) {
    const files = req.files;
    if (!files || (!files.pdf?.length && !files.images?.length)) return null;
    return { pdf: files.pdf || [], images: files.images || [] };
}

function isValidId(value) {
    return (
        typeof value === 'string' &&
        /^[1-9]\d{0,18}$/.test(value) &&
        (value.length < 19 || value <= '9223372036854775807')
    );
}

/**
 * Helper: run inspection + evaluation and persist results in a transaction.
 */
async function runAndSaveEvaluation(client, submissionId, owner, repo, hackathon, projectTitle, projectSummary, onLog = () => {}, uploads = null) {
    const inspection = await inspectGitHubRepository(owner, repo, onLog, hackathon);

    onLog(`[${new Date().toISOString().split('T')[1].slice(0, 8)}] [SCORER] Loading hackathon evaluation criteria...`);
    const criteriaRes = await client.query(
        `SELECT * FROM evaluation_criteria WHERE hackathon_id = $1 ORDER BY sort_order ASC, id ASC`,
        [hackathon.id]
    );

    // The LLM agent scores every criterion from: the GitHub tool output (inspection),
    // the PDF tool text/evaluation and the image-to-text results. It falls back to the rule-based scores.
    const { aiTotalScore, reports } = await evaluateSubmissionWithAgent({
        client,
        submissionId,
        inspection,
        hackathon,
        projectTitle,
        projectSummary,
        criteria: criteriaRes.rows,
        uploads,
        onLog
    });
    onLog(`[${new Date().toISOString().split('T')[1].slice(0, 8)}] [SCORER] Evaluated ${reports.length} criteria (weighted score computed).`);

    // Upsert repo_inspections
    await client.query(
        `INSERT INTO repo_inspections (
            submission_id, repo_metadata, languages, file_count, total_lines,
            has_readme, has_tests, has_ci, has_license,
            security_findings, quality_metrics, efficiency_notes, accessibility_notes, inspected_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW())
         ON CONFLICT (submission_id) DO UPDATE SET
            repo_metadata = EXCLUDED.repo_metadata,
            languages = EXCLUDED.languages,
            file_count = EXCLUDED.file_count,
            total_lines = EXCLUDED.total_lines,
            has_readme = EXCLUDED.has_readme,
            has_tests = EXCLUDED.has_tests,
            has_ci = EXCLUDED.has_ci,
            has_license = EXCLUDED.has_license,
            security_findings = EXCLUDED.security_findings,
            quality_metrics = EXCLUDED.quality_metrics,
            efficiency_notes = EXCLUDED.efficiency_notes,
            accessibility_notes = EXCLUDED.accessibility_notes,
            inspected_at = NOW()`,
        [
            submissionId,
            JSON.stringify(inspection.repoMetadata),
            JSON.stringify(inspection.languages),
            inspection.fileCount,
            inspection.totalLines,
            inspection.hasReadme,
            inspection.hasTests,
            inspection.hasCi,
            inspection.hasLicense,
            JSON.stringify(inspection.securityFindings),
            JSON.stringify(inspection.qualityMetrics),
            JSON.stringify(inspection.efficiencyNotes),
            JSON.stringify(inspection.accessibilityNotes)
        ]
    );

    // Replace evaluation_reports
    await client.query(`DELETE FROM evaluation_reports WHERE submission_id = $1`, [submissionId]);

    for (const r of reports) {
        await client.query(
            `INSERT INTO evaluation_reports (
                submission_id, criterion_id, criterion_name, weight, max_marks,
                ai_score, final_score, summary, strengths, issues, evidence
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
            [
                submissionId,
                r.criterionId,
                r.criterionName,
                r.weight,
                r.maxMarks,
                r.aiScore,
                r.aiScore,
                r.summary,
                JSON.stringify(r.strengths),
                JSON.stringify(r.issues),
                JSON.stringify(r.evidence)
            ]
        );
    }

    // Update submission scores & status
    const updatedSub = await client.query(
        `UPDATE submissions
         SET default_branch = $1,
             status = 'evaluated',
             error_message = NULL,
             ai_total_score = $2,
             final_score = COALESCE(admin_override_score, $2),
             evaluated_at = NOW(),
             updated_at = NOW()
         WHERE id = $3
         RETURNING *`,
        [inspection.defaultBranch, aiTotalScore, submissionId]
    );

    return updatedSub.rows[0];
}

// ----------------------------------------------------------------
// SUBMIT GITHUB REPOSITORY (Team Leader only)
// ----------------------------------------------------------------
async function submitProject(req, res) {
    try {
        const userId = req.user.id;
        const { hackathonId, teamId, githubRepoUrl, projectTitle, projectSummary } = req.body || {};

        if (!isValidId(String(hackathonId || '')) || !isValidId(String(teamId || ''))) {
            return res.status(400).json({ message: 'Valid hackathonId and teamId are required' });
        }

        if (typeof projectTitle !== 'string' || !projectTitle.trim() || projectTitle.trim().length > 200) {
            return res.status(400).json({ message: 'Project title is required (max 200 characters)' });
        }

        let parsedRepo;
        try {
            parsedRepo = parseGitHubRepoUrl(githubRepoUrl);
        } catch (err) {
            return res.status(400).json({ message: err.message });
        }

        // Verify caller is team leader
        const leaderCheck = await pool.query(
            `SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2 AND is_leader = true`,
            [teamId, userId]
        );
        if (leaderCheck.rows.length === 0) {
            return res.status(403).json({ message: 'Only the team leader can submit a repository' });
        }

        // Verify team is enrolled in this hackathon
        const regCheck = await pool.query(
            `SELECT id FROM hackathon_registrations WHERE hackathon_id = $1 AND team_id = $2 AND status = 'registered'`,
            [hackathonId, teamId]
        );
        if (regCheck.rows.length === 0) {
            return res.status(403).json({ message: 'Your team is not enrolled in this hackathon' });
        }

        // Fetch hackathon details
        const hackRes = await pool.query(`SELECT * FROM hackathons WHERE id = $1`, [hackathonId]);
        if (hackRes.rows.length === 0) {
            return res.status(404).json({ message: 'Hackathon not found' });
        }
        const hackathon = hackRes.rows[0];

        // Check existing submission is not already published
        const existingRes = await pool.query(
            `SELECT id, is_published FROM submissions WHERE hackathon_id = $1 AND team_id = $2`,
            [hackathonId, teamId]
        );
        // Published results lock the team's submission unless the organizer allowed resubmission.
        if (existingRes.rows[0]?.is_published && !hackathon.allow_resubmission) {
            return res.status(409).json({ message: 'Results are already published and the organizer has not allowed resubmission for this hackathon.' });
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const upsertRes = await client.query(
                `INSERT INTO submissions (
                    hackathon_id, team_id, submitted_by_user_id,
                    github_repo_url, repo_owner, repo_name,
                    project_title, project_summary, status, submitted_at, updated_at
                 ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'validating',NOW(),NOW())
                 ON CONFLICT (hackathon_id, team_id) DO UPDATE SET
                    submitted_by_user_id = EXCLUDED.submitted_by_user_id,
                    github_repo_url = EXCLUDED.github_repo_url,
                    repo_owner = EXCLUDED.repo_owner,
                    repo_name = EXCLUDED.repo_name,
                    project_title = EXCLUDED.project_title,
                    project_summary = EXCLUDED.project_summary,
                    status = 'validating',
                    admin_override_score = NULL,
                    is_published = FALSE,
                    published_at = NULL,
                    submitted_at = NOW(),
                    updated_at = NOW()
                 RETURNING *`,
                [
                    hackathonId,
                    teamId,
                    userId,
                    parsedRepo.cleanUrl,
                    parsedRepo.owner,
                    parsedRepo.repo,
                    projectTitle.trim(),
                    typeof projectSummary === 'string' ? projectSummary.trim() : null
                ]
            );

            const submission = upsertRes.rows[0];
            const evaluated = await runAndSaveEvaluation(
                client,
                submission.id,
                parsedRepo.owner,
                parsedRepo.repo,
                hackathon,
                projectTitle.trim(),
                typeof projectSummary === 'string' ? projectSummary.trim() : '',
                () => {},
                uploadsFrom(req)
            );

            await client.query('COMMIT');
            return res.status(201).json({
                message: 'Repository validated and evaluated successfully',
                submission: formatSubmission(evaluated)
            });
        } catch (err) {
            await client.query('ROLLBACK');
            return res.status(400).json({ message: err.message || 'Repository evaluation failed' });
        } finally {
            client.release();
        }
    } catch (error) {
        console.error('Submit project error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

function formatSubmission(row) {
    return {
        id: row.id,
        hackathonId: row.hackathon_id,
        hackathonName: row.hackathon_name,
        teamId: row.team_id,
        teamName: row.team_name,
        leaderName: row.leader_name,
        isLeader: row.is_leader,
        githubRepoUrl: row.github_repo_url,
        repoOwner: row.repo_owner,
        repoName: row.repo_name,
        defaultBranch: row.default_branch,
        projectTitle: row.project_title,
        projectSummary: row.project_summary,
        status: row.status,
        errorMessage: row.error_message,
        aiTotalScore: row.ai_total_score !== null ? parseFloat(row.ai_total_score) : null,
        adminOverrideScore: row.admin_override_score !== null ? parseFloat(row.admin_override_score) : null,
        finalScore: row.final_score !== null ? parseFloat(row.final_score) : null,
        adminFeedback: row.admin_feedback,
        isPublished: row.is_published,
        submittedAt: row.submitted_at,
        evaluatedAt: row.evaluated_at,
        publishedAt: row.published_at
    };
}

// ----------------------------------------------------------------
// GET MY SUBMISSIONS (Participant — all teams user belongs to)
// ----------------------------------------------------------------
async function getMySubmissions(req, res) {
    try {
        const userId = req.user.id;
        const result = await pool.query(
            `SELECT s.*, h.name AS hackathon_name, t.name AS team_name, tm.is_leader
             FROM submissions s
             JOIN hackathons h ON h.id = s.hackathon_id
             JOIN teams t ON t.id = s.team_id
             JOIN team_members tm ON tm.team_id = s.team_id AND tm.user_id = $1
             ORDER BY s.submitted_at DESC`,
            [userId]
        );

        const submissions = result.rows.map(row => {
            const formatted = formatSubmission(row);
            // Teams see the AI score right after evaluation (provisional);
            // the final score and organizer feedback stay hidden until the Admin publishes.
            if (!row.is_published) {
                if (row.status !== 'evaluated') formatted.aiTotalScore = null;
                formatted.adminOverrideScore = null;
                formatted.finalScore = null;
                formatted.adminFeedback = null;
            }
            return formatted;
        });

        return res.status(200).json({ submissions });
    } catch (error) {
        console.error('Get my submissions error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

// ----------------------------------------------------------------
// GET SINGLE SUBMISSION DETAIL + REPORT (Member or Hackathon Admin)
// ----------------------------------------------------------------
async function getSubmissionDetail(req, res) {
    try {
        const { submissionId } = req.params;
        const userId = req.user.id;
        const isAdmin = req.user.role === 'admin';

        if (!isValidId(submissionId)) {
            return res.status(400).json({ message: 'Invalid submission ID' });
        }

        const subRes = await pool.query(
            `SELECT s.*, h.name AS hackathon_name, h.created_by_admin_id, t.name AS team_name
             FROM submissions s
             JOIN hackathons h ON h.id = s.hackathon_id
             JOIN teams t ON t.id = s.team_id
             WHERE s.id = $1`,
            [submissionId]
        );

        if (subRes.rows.length === 0) {
            return res.status(404).json({ message: 'Submission not found' });
        }

        const sub = subRes.rows[0];

        if (isAdmin) {
            if (String(sub.created_by_admin_id) !== String(userId)) {
                return res.status(403).json({ message: 'You do not own this hackathon' });
            }
        } else {
            const memberRes = await pool.query(
                `SELECT is_leader FROM team_members WHERE team_id = $1 AND user_id = $2`,
                [sub.team_id, userId]
            );
            if (memberRes.rows.length === 0) {
                return res.status(403).json({ message: 'Access denied' });
            }
        }

        const [inspRes, reportRes] = await Promise.all([
            pool.query(`SELECT * FROM repo_inspections WHERE submission_id = $1`, [submissionId]),
            pool.query(`SELECT * FROM evaluation_reports WHERE submission_id = $1 ORDER BY id ASC`, [submissionId])
        ]);

        const formattedSub = formatSubmission(sub);
        const canSeeScores = isAdmin || sub.is_published;
        // Teams may see the provisional AI evaluation (score, per-criterion deductions) once evaluated.
        const canSeeAiReport = canSeeScores || sub.status === 'evaluated';
        const llm = await loadLLMDetail(pool, submissionId, { includeScores: canSeeAiReport });

        if (!canSeeScores) {
            if (!canSeeAiReport) formattedSub.aiTotalScore = null;
            formattedSub.adminOverrideScore = null;
            formattedSub.finalScore = null;
            formattedSub.adminFeedback = null;
        }

        return res.status(200).json({
            submission: formattedSub,
            inspection: inspRes.rows[0] || null,
            llm,
            reports: canSeeAiReport
                ? reportRes.rows.map(r => ({
                    id: r.id,
                    criterionId: r.criterion_id,
                    criterionName: r.criterion_name,
                    weight: parseFloat(r.weight),
                    maxMarks: parseFloat(r.max_marks),
                    aiScore: parseFloat(r.ai_score),
                    adminScore: canSeeScores && r.admin_score !== null ? parseFloat(r.admin_score) : null,
                    finalScore: canSeeScores ? parseFloat(r.final_score) : parseFloat(r.ai_score),
                    summary: r.summary,
                    strengths: r.strengths,
                    issues: r.issues,
                    evidence: r.evidence
                }))
                : []
        });
    } catch (error) {
        console.error('Get submission detail error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

// ----------------------------------------------------------------
// LIST HACKATHON SUBMISSIONS (Admin, owner only)
// ----------------------------------------------------------------
async function getHackathonSubmissions(req, res) {
    try {
        const { hackathonId } = req.params;
        const adminId = req.user.id;

        if (!isValidId(hackathonId)) {
            return res.status(400).json({ message: 'Invalid hackathon ID' });
        }

        const ownerCheck = await pool.query(
            `SELECT id, name FROM hackathons WHERE id = $1 AND created_by_admin_id = $2`,
            [hackathonId, adminId]
        );
        if (ownerCheck.rows.length === 0) {
            return res.status(404).json({ message: 'Hackathon not found or you do not own it' });
        }

        const result = await pool.query(
            `SELECT s.*, h.name AS hackathon_name, t.name AS team_name, leader.name AS leader_name
             FROM submissions s
             JOIN hackathons h ON h.id = s.hackathon_id
             JOIN teams t ON t.id = s.team_id
             JOIN team_members tm_lead ON tm_lead.team_id = t.id AND tm_lead.is_leader = true
             JOIN users leader ON leader.id = tm_lead.user_id
             WHERE s.hackathon_id = $1
             ORDER BY s.final_score DESC NULLS LAST, s.submitted_at DESC`,
            [hackathonId]
        );

        return res.status(200).json({
            hackathon: ownerCheck.rows[0],
            submissions: result.rows.map(formatSubmission)
        });
    } catch (error) {
        console.error('Get hackathon submissions error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

// ----------------------------------------------------------------
// RE-RUN AI EVALUATION (Admin, owner only)
// ----------------------------------------------------------------
async function reEvaluateSubmission(req, res) {
    try {
        const { submissionId } = req.params;
        const adminId = req.user.id;

        if (!isValidId(submissionId)) {
            return res.status(400).json({ message: 'Invalid submission ID' });
        }

        const subRes = await pool.query(
            `SELECT s.*, h.created_by_admin_id
             FROM submissions s
             JOIN hackathons h ON h.id = s.hackathon_id
             WHERE s.id = $1`,
            [submissionId]
        );

        if (subRes.rows.length === 0) {
            return res.status(404).json({ message: 'Submission not found' });
        }
        const sub = subRes.rows[0];
        if (String(sub.created_by_admin_id) !== String(adminId)) {
            return res.status(403).json({ message: 'You do not own this hackathon' });
        }

        const hackRes = await pool.query(`SELECT * FROM hackathons WHERE id = $1`, [sub.hackathon_id]);
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const updated = await runAndSaveEvaluation(
                client,
                sub.id,
                sub.repo_owner,
                sub.repo_name,
                hackRes.rows[0],
                sub.project_title,
                sub.project_summary || ''
            );
            await client.query('COMMIT');
            return res.status(200).json({
                message: 'Re-evaluation completed',
                submission: formatSubmission(updated)
            });
        } catch (err) {
            await client.query('ROLLBACK');
            return res.status(400).json({ message: err.message || 'Re-evaluation failed' });
        } finally {
            client.release();
        }
    } catch (error) {
        console.error('Re-evaluate error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

// ----------------------------------------------------------------
// ADMIN MODIFY SCORES / FEEDBACK (Admin, owner only)
// ----------------------------------------------------------------
async function updateSubmissionScores(req, res) {
    try {
        const { submissionId } = req.params;
        const adminId = req.user.id;
        const { criteriaScores, adminOverrideScore, adminFeedback } = req.body || {};

        if (!isValidId(submissionId)) {
            return res.status(400).json({ message: 'Invalid submission ID' });
        }

        const subRes = await pool.query(
            `SELECT s.*, h.created_by_admin_id
             FROM submissions s
             JOIN hackathons h ON h.id = s.hackathon_id
             WHERE s.id = $1`,
            [submissionId]
        );
        if (subRes.rows.length === 0) {
            return res.status(404).json({ message: 'Submission not found' });
        }
        if (String(subRes.rows[0].created_by_admin_id) !== String(adminId)) {
            return res.status(403).json({ message: 'You do not own this hackathon' });
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Update per-criterion admin scores if provided
            if (Array.isArray(criteriaScores)) {
                for (const item of criteriaScores) {
                    if (item.reportId && item.adminScore !== undefined && item.adminScore !== null && item.adminScore !== '') {
                        const scoreVal = parseFloat(item.adminScore);
                        if (!isNaN(scoreVal) && scoreVal >= 0) {
                            await client.query(
                                `UPDATE evaluation_reports
                                 SET admin_score = LEAST($1, max_marks),
                                     final_score = LEAST($1, max_marks),
                                     updated_at = NOW()
                                 WHERE id = $2 AND submission_id = $3`,
                                [scoreVal, item.reportId, submissionId]
                            );
                        }
                    }
                }
            }

            // Recompute weighted total from evaluation_reports
            const reportsRes = await client.query(
                `SELECT weight, max_marks, final_score FROM evaluation_reports WHERE submission_id = $1`,
                [submissionId]
            );
            const totalWeight = reportsRes.rows.reduce((s, r) => s + parseFloat(r.weight), 0);
            let computedTotal = 0;
            for (const r of reportsRes.rows) {
                const norm = parseFloat(r.max_marks) > 0 ? (parseFloat(r.final_score) / parseFloat(r.max_marks)) * 100 : 0;
                computedTotal += totalWeight > 0
                    ? norm * (parseFloat(r.weight) / totalWeight)
                    : norm / Math.max(1, reportsRes.rows.length);
            }
            computedTotal = Math.round(Math.max(0, Math.min(100, computedTotal)) * 100) / 100;

            const hasExplicitOverride = adminOverrideScore !== undefined && adminOverrideScore !== null && adminOverrideScore !== '';
            const overrideVal = hasExplicitOverride ? Math.max(0, Math.min(100, parseFloat(adminOverrideScore))) : null;
            const finalScore = overrideVal !== null ? overrideVal : computedTotal;

            const updated = await client.query(
                `UPDATE submissions
                 SET admin_override_score = $1,
                     final_score = $2,
                     admin_feedback = $3,
                     modified_by_admin_id = $4,
                     updated_at = NOW()
                 WHERE id = $5
                 RETURNING *`,
                [overrideVal, finalScore, adminFeedback || null, adminId, submissionId]
            );

            await client.query('COMMIT');
            return res.status(200).json({
                message: 'Scores updated successfully',
                submission: formatSubmission(updated.rows[0])
            });
        } catch (err) {
            await client.query('ROLLBACK');
            throw err;
        } finally {
            client.release();
        }
    } catch (error) {
        console.error('Update scores error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

// ----------------------------------------------------------------
// PUBLISH FINAL RESULTS FOR A HACKATHON (Admin, owner only)
// ----------------------------------------------------------------
async function publishHackathonResults(req, res) {
    try {
        const { hackathonId } = req.params;
        const adminId = req.user.id;

        if (!isValidId(hackathonId)) {
            return res.status(400).json({ message: 'Invalid hackathon ID' });
        }

        const ownerCheck = await pool.query(
            `SELECT id FROM hackathons WHERE id = $1 AND created_by_admin_id = $2`,
            [hackathonId, adminId]
        );
        if (ownerCheck.rows.length === 0) {
            return res.status(404).json({ message: 'Hackathon not found or you do not own it' });
        }

        const result = await pool.query(
            `UPDATE submissions
             SET is_published = TRUE,
                 status = 'published',
                 published_at = NOW(),
                 updated_at = NOW()
             WHERE hackathon_id = $1 AND status IN ('evaluated', 'published')
             RETURNING id`,
            [hackathonId]
        );

        return res.status(200).json({
            message: `Published results for ${result.rows.length} submission(s)`,
            publishedCount: result.rows.length
        });
    } catch (error) {
        console.error('Publish results error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

// ----------------------------------------------------------------
// GET HACKATHON LEADERBOARD
// ----------------------------------------------------------------
async function getHackathonLeaderboard(req, res) {
    try {
        const { hackathonId } = req.params;
        const isAdmin = req.user.role === 'admin';

        if (!isValidId(hackathonId)) {
            return res.status(400).json({ message: 'Invalid hackathon ID' });
        }

        const hackRes = await pool.query(
            `SELECT id, name, created_by_admin_id FROM hackathons WHERE id = $1`,
            [hackathonId]
        );
        if (hackRes.rows.length === 0) {
            return res.status(404).json({ message: 'Hackathon not found' });
        }

        const isOwnerAdmin = isAdmin && String(hackRes.rows[0].created_by_admin_id) === String(req.user.id);
        const publishFilter = isOwnerAdmin ? `s.status IN ('evaluated', 'published')` : `s.is_published = TRUE`;

        const result = await pool.query(
            `SELECT
                RANK() OVER (ORDER BY s.final_score DESC NULLS LAST, s.submitted_at ASC)::int AS rank,
                s.id AS "submissionId",
                s.team_id AS "teamId",
                t.name AS "teamName",
                s.project_title AS "projectTitle",
                s.github_repo_url AS "githubRepoUrl",
                s.ai_total_score AS "aiTotalScore",
                s.final_score AS "finalScore",
                s.is_published AS "isPublished",
                s.evaluated_at AS "evaluatedAt"
             FROM submissions s
             JOIN teams t ON t.id = s.team_id
             WHERE s.hackathon_id = $1 AND ${publishFilter}
             ORDER BY rank ASC`,
            [hackathonId]
        );

        return res.status(200).json({
            hackathon: { id: hackRes.rows[0].id, name: hackRes.rows[0].name },
            leaderboard: result.rows.map(r => ({
                ...r,
                aiTotalScore: r.aiTotalScore !== null ? parseFloat(r.aiTotalScore) : null,
                finalScore: r.finalScore !== null ? parseFloat(r.finalScore) : null
            }))
        });
    } catch (error) {
        console.error('Leaderboard error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

// ----------------------------------------------------------------
// STREAMING SUBMIT GITHUB REPOSITORY (SSE Live Terminal Logs)
// ----------------------------------------------------------------
async function submitProjectStream(req, res) {
    const userId = req.user.id;
    const { hackathonId, teamId, githubRepoUrl, projectTitle, projectSummary } = req.body || {};

    if (!isValidId(String(hackathonId || '')) || !isValidId(String(teamId || ''))) {
        return res.status(400).json({ message: 'Valid hackathonId and teamId are required' });
    }
    if (typeof projectTitle !== 'string' || !projectTitle.trim() || projectTitle.trim().length > 200) {
        return res.status(400).json({ message: 'Project title is required (max 200 characters)' });
    }

    let parsedRepo;
    try {
        parsedRepo = parseGitHubRepoUrl(githubRepoUrl);
    } catch (err) {
        return res.status(400).json({ message: err.message });
    }

    const leaderCheck = await pool.query(
        `SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2 AND is_leader = true`,
        [teamId, userId]
    );
    if (leaderCheck.rows.length === 0) {
        return res.status(403).json({ message: 'Only the team leader can submit a repository' });
    }

    const regCheck = await pool.query(
        `SELECT id FROM hackathon_registrations WHERE hackathon_id = $1 AND team_id = $2 AND status = 'registered'`,
        [hackathonId, teamId]
    );
    if (regCheck.rows.length === 0) {
        return res.status(403).json({ message: 'Your team is not enrolled in this hackathon' });
    }

    const hackRes = await pool.query(`SELECT * FROM hackathons WHERE id = $1`, [hackathonId]);
    if (hackRes.rows.length === 0) {
        return res.status(404).json({ message: 'Hackathon not found' });
    }
    const hackathon = hackRes.rows[0];

    const existingRes = await pool.query(
        `SELECT id, is_published FROM submissions WHERE hackathon_id = $1 AND team_id = $2`,
        [hackathonId, teamId]
    );
    // Published results lock the team's submission unless the organizer allowed resubmission.
    if (existingRes.rows[0]?.is_published && !hackathon.allow_resubmission) {
        return res.status(409).json({ message: 'Results are already published and the organizer has not allowed resubmission for this hackathon.' });
    }

    // Switch to SSE stream
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload) => {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        sendEvent({ type: 'log', line: `[${new Date().toISOString().split('T')[1].slice(0, 8)}] [HACKGUARD-RUNNER] Creating submission record...` });

        const upsertRes = await client.query(
            `INSERT INTO submissions (
                hackathon_id, team_id, submitted_by_user_id,
                github_repo_url, repo_owner, repo_name,
                project_title, project_summary, status, submitted_at, updated_at
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'validating',NOW(),NOW())
             ON CONFLICT (hackathon_id, team_id) DO UPDATE SET
                submitted_by_user_id = EXCLUDED.submitted_by_user_id,
                github_repo_url = EXCLUDED.github_repo_url,
                repo_owner = EXCLUDED.repo_owner,
                repo_name = EXCLUDED.repo_name,
                project_title = EXCLUDED.project_title,
                project_summary = EXCLUDED.project_summary,
                status = 'validating',
                admin_override_score = NULL,
                is_published = FALSE,
                published_at = NULL,
                submitted_at = NOW(),
                updated_at = NOW()
             RETURNING *`,
            [
                hackathonId,
                teamId,
                userId,
                parsedRepo.cleanUrl,
                parsedRepo.owner,
                parsedRepo.repo,
                projectTitle.trim(),
                typeof projectSummary === 'string' ? projectSummary.trim() : null
            ]
        );

        const evaluated = await runAndSaveEvaluation(
            client,
            upsertRes.rows[0].id,
            parsedRepo.owner,
            parsedRepo.repo,
            hackathon,
            projectTitle.trim(),
            typeof projectSummary === 'string' ? projectSummary.trim() : '',
            (line) => sendEvent({ type: 'log', line }),
            uploadsFrom(req)
        );

        await client.query('COMMIT');
        sendEvent({ type: 'log', line: `[${new Date().toISOString().split('T')[1].slice(0, 8)}] [HACKGUARD-RUNNER] Evaluation saved. Process exited with code 0.` });
        sendEvent({ type: 'done', submission: formatSubmission(evaluated) });
        res.end();
    } catch (err) {
        await client.query('ROLLBACK');
        sendEvent({ type: 'log', line: `[${new Date().toISOString().split('T')[1].slice(0, 8)}] [ERROR] ${err.message || 'Evaluation failed'}` });
        sendEvent({ type: 'error', message: err.message || 'Repository evaluation failed' });
        res.end();
    } finally {
        client.release();
    }
}

// ----------------------------------------------------------------
// CROSS-TEAM PLAGIARISM CHECK FOR A HACKATHON (Admin only)
// ----------------------------------------------------------------
async function getHackathonPlagiarism(req, res) {
    try {
        const { hackathonId } = req.params;
        if (!isValidId(hackathonId)) {
            return res.status(400).json({ message: 'Invalid hackathon ID' });
        }

        const result = await pool.query(
            `SELECT s.id, s.team_id, s.project_title, s.github_repo_url,
                    t.name AS team_name,
                    ri.languages, ri.quality_metrics
             FROM submissions s
             JOIN teams t ON t.id = s.team_id
             LEFT JOIN repo_inspections ri ON ri.submission_id = s.id
             WHERE s.hackathon_id = $1 AND s.status IN ('evaluated', 'published')
             ORDER BY s.submitted_at ASC`,
            [hackathonId]
        );

        const pairs = compareHackathonSubmissions(result.rows);
        const flaggedCount = pairs.filter((p) => p.flagged).length;

        return res.status(200).json({
            hackathonId,
            submissionCount: result.rows.length,
            totalPairsCompared: pairs.length,
            flaggedCount,
            pairs
        });
    } catch (error) {
        console.error('Get hackathon plagiarism error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

// ----------------------------------------------------------------
// PUBLISH / UNPUBLISH ONE SUBMISSION (Admin, owner only)
// ----------------------------------------------------------------
async function setSubmissionPublished(req, res, publish) {
    try {
        const { submissionId } = req.params;
        const adminId = req.user.id;

        if (!isValidId(submissionId)) {
            return res.status(400).json({ message: 'Invalid submission ID' });
        }

        const subRes = await pool.query(
            `SELECT s.id, s.status, s.is_published, h.created_by_admin_id
             FROM submissions s
             JOIN hackathons h ON h.id = s.hackathon_id
             WHERE s.id = $1`,
            [submissionId]
        );
        if (subRes.rows.length === 0) {
            return res.status(404).json({ message: 'Submission not found' });
        }
        const sub = subRes.rows[0];
        if (String(sub.created_by_admin_id) !== String(adminId)) {
            return res.status(403).json({ message: 'You do not own this hackathon' });
        }
        if (!['evaluated', 'published'].includes(sub.status)) {
            return res.status(409).json({ message: 'Only evaluated submissions can be published.' });
        }

        const updated = publish
            ? await pool.query(
                `UPDATE submissions
                 SET is_published = TRUE,
                     status = 'published',
                     final_score = COALESCE(admin_override_score, final_score, ai_total_score),
                     published_at = NOW(),
                     updated_at = NOW()
                 WHERE id = $1
                 RETURNING *`,
                [submissionId]
            )
            : await pool.query(
                `UPDATE submissions
                 SET is_published = FALSE,
                     status = 'evaluated',
                     published_at = NULL,
                     updated_at = NOW()
                 WHERE id = $1
                 RETURNING *`,
                [submissionId]
            );

        return res.status(200).json({
            message: publish
                ? 'Result published and saved. The team can now see the score and report.'
                : 'Result unpublished.',
            submission: formatSubmission(updated.rows[0])
        });
    } catch (error) {
        console.error('Publish submission error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

const publishSubmission = (req, res) => setSubmissionPublished(req, res, true);
const unpublishSubmission = (req, res) => setSubmissionPublished(req, res, false);

export {
    publishSubmission,
    unpublishSubmission,
    submitProject,
    submitProjectStream,
    getMySubmissions,
    getSubmissionDetail,
    getHackathonSubmissions,
    getHackathonPlagiarism,
    reEvaluateSubmission,
    updateSubmissionScores,
    publishHackathonResults,
    getHackathonLeaderboard
};
