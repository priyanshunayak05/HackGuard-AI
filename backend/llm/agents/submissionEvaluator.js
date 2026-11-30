// Scoring agent for a team submission.
//
// It receives the output of three tools and scores every hackathon criterion with Groq:
//   1. GITHUB_TOOL_OUTPUT  - the repository inspector (githubEvaluator.js)
//   2. PDF_TOOL_OUTPUT     - text and evaluation from the PDF tool
//   3. IMAGE_TOOL_OUTPUT   - descriptions from the image-to-text tool
// How to score lives in prompts/submission-evaluator.system.txt (edit that file to change the rules).
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { chatCompletion, hasGroqKey } from '../providers/groq.js';
import { getLLMConfig } from '../config.js';
import { LLMError } from '../errors.js';
import { evaluateAgainstCriteria } from '../../services/githubEvaluator.js';
import { runAttachmentTools, replaceAttachments, loadAttachments } from '../attachments.js';

const PROMPT_FILE = new URL('../prompts/submission-evaluator.system.txt', import.meta.url);

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const round2 = (n) => Math.round(n * 100) / 100;

function stamp() {
    return new Date().toISOString().split('T')[1].slice(0, 8);
}

function clip(value, max) {
    const text = typeof value === 'string' ? value : '';
    return text.length > max ? `${text.slice(0, max)}...[truncated]` : text;
}

function textList(value, maxItems, maxChars) {
    if (!Array.isArray(value)) return [];
    return value
        .filter((item) => typeof item === 'string' && item.trim())
        .map((item) => item.trim().slice(0, maxChars))
        .slice(0, maxItems);
}

// Read on every call so edits to the prompt file apply without restarting the server.
async function loadSystemPrompt() {
    const text = (await fs.readFile(PROMPT_FILE, 'utf8')).trim();
    if (!text) {
        throw new LLMError('The scoring system prompt file is empty.', 500, 'PROMPT_EMPTY');
    }
    return { text, version: crypto.createHash('sha256').update(text).digest('hex').slice(0, 12) };
}

// ---------------------------------------------------------------
// Build the agent input from the tool outputs
// ---------------------------------------------------------------
function buildGithubSection(inspection, scale) {
    const meta = inspection.repoMetadata || {};
    const audit = inspection.commitAudit || {};
    const docker = inspection.dockerExecution || {};
    const fingerprint = inspection.plagiarismFingerprint || {};

    const summary = {
        repository: {
            name: meta.fullName,
            description: clip(meta.description, 300),
            stars: meta.stars,
            forks: meta.forks,
            license: meta.license,
            topics: meta.topics,
            lastPush: meta.pushedAt
        },
        languages: inspection.languages,
        fileCount: inspection.fileCount,
        sampledLines: inspection.totalLines,
        dependencies: (fingerprint.dependencies || []).slice(0, 40),
        readme: { present: inspection.hasReadme, length: inspection.readmeLength },
        testing: {
            hasTests: inspection.hasTests,
            testFiles: inspection.testFilesCount,
            hasTestScript: inspection.hasTestScript,
            hasCi: inspection.hasCi
        },
        tooling: {
            hasLinterConfig: inspection.hasLinterConfig,
            hasGitignore: inspection.hasGitignore,
            hasLicense: inspection.hasLicense
        },
        security: { findings: (inspection.securityFindings || []).slice(0, 15) },
        efficiencyNotes: (inspection.efficiencyNotes || []).slice(0, 10),
        accessibility: {
            frontendFilesChecked: inspection.frontendFilesChecked,
            filesWithAccessibilitySignals: inspection.a11ySignalsFound,
            notes: (inspection.accessibilityNotes || []).slice(0, 8)
        },
        commitAudit: {
            commitsSampled: audit.totalCommitsFetched,
            authors: audit.uniqueAuthorsCount,
            preHackathonCommits: audit.preHackathonCommitsCount,
            preHackathonPercent: audit.preHackathonRatio,
            singleCommitDump: audit.singleCommitDump,
            integrityScore: audit.integrityScore,
            flags: (audit.flags || []).map((f) => ({ code: f.code, severity: f.severity, message: f.message }))
        },
        sandbox: {
            usedDocker: docker.usedDocker,
            status: docker.status,
            exitCode: docker.exitCode,
            image: docker.image,
            durationSec: docker.executionDurationSec
        },
        samplePaths: (inspection.samplePaths || []).slice(0, 30)
    };

    const excerptChars = Math.round(1200 * scale);
    const codeExcerpts = Object.entries(inspection.sampledFileContents || {})
        .filter(([path]) => !/readme/i.test(path) && !/package\.json$/i.test(path))
        .slice(0, 6)
        .map(([path, content]) => `--- ${path} ---\n${clip(content, excerptChars)}`)
        .join('\n\n');

    return [
        JSON.stringify(summary),
        '',
        'README_EXCERPT:',
        clip(inspection.readmeText, Math.round(1500 * scale)) || '(no README)',
        '',
        'CODE_EXCERPTS:',
        codeExcerpts || '(no source files sampled)'
    ].join('\n');
}

function buildPdfSection(attachments, scale) {
    const pdfs = attachments.filter((a) => a.kind === 'pdf');
    if (pdfs.length === 0) return 'Not provided by the team.';

    return pdfs
        .map((a) => {
            if (a.status !== 'processed') {
                return `File "${a.fileName}" could not be read: ${a.error || 'unknown error'}`;
            }
            const r = a.result || {};
            const ev = r.evaluation || {};
            const toolEvaluation = {
                mode: r.mode,
                overallScore: ev.overallScore,
                criteria: (ev.criteria || []).map((c) => ({ name: c.name, score: c.score, max: c.max, comment: c.comment })),
                summary: ev.summary,
                strengths: ev.strengths,
                weaknesses: ev.weaknesses
            };
            const header = JSON.stringify({ file: a.fileName, pages: r.file?.pages, words: r.file?.words, toolEvaluation });
            const text = clip(r.extractedText || r.extractedTextPreview || '', Math.round(4500 * scale));
            return `${header}\nPDF_TEXT:\n${text}`;
        })
        .join('\n\n');
}

function buildImageSection(attachments) {
    const images = attachments.filter((a) => a.kind === 'image');
    if (images.length === 0) return 'Not provided by the team.';

    return images
        .map((a, i) =>
            a.status === 'processed'
                ? `Image ${i + 1} (${a.fileName}): ${a.result?.caption || '(no description)'}`
                : `Image ${i + 1} (${a.fileName}) could not be described: ${a.error || 'unknown error'}`
        )
        .join('\n');
}

function composeAgentInput({ hackathon, projectTitle, projectSummary, criteriaList, inspection, attachments }, maxChars) {
    for (const scale of [1, 0.6, 0.35]) {
        const text = [
            '=== HACKATHON ===',
            JSON.stringify({
                name: hackathon?.name,
                problemStatement: clip(hackathon?.problem_statement || hackathon?.description, 1500),
                criteria: criteriaList
            }),
            '',
            '=== SUBMISSION ===',
            JSON.stringify({ projectTitle, projectSummary: clip(projectSummary, 800) }),
            '',
            '=== GITHUB_TOOL_OUTPUT ===',
            buildGithubSection(inspection, scale),
            '',
            '=== PDF_TOOL_OUTPUT ===',
            buildPdfSection(attachments, scale),
            '',
            '=== IMAGE_TOOL_OUTPUT ===',
            buildImageSection(attachments),
            '',
            'Score every criterion now and reply with the JSON object only.'
        ].join('\n');

        if (text.length <= maxChars) return text;
        if (scale === 0.35) return text.slice(0, maxChars);
    }
    return '';
}

// ---------------------------------------------------------------
// Read the agent's answer
// ---------------------------------------------------------------
function parseJson(raw) {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
        return JSON.parse(raw.slice(start, end + 1));
    } catch {
        return null;
    }
}

const RELEVANCE_LABELS = ['relevant', 'partly_relevant', 'irrelevant', 'unclear'];

// The agent's verdict on whether each uploaded PDF / image relates to the hackathon and the project.
function normalizeAttachmentChecks(value) {
    if (!Array.isArray(value)) return [];
    return value
        .filter(
            (item) =>
                item &&
                ['pdf', 'image'].includes(item.kind) &&
                typeof item.name === 'string' &&
                RELEVANCE_LABELS.includes(item.relevance)
        )
        .map((item) => ({
            kind: item.kind,
            name: item.name.trim().slice(0, 200),
            relevance: item.relevance,
            note: typeof item.note === 'string' ? item.note.trim().slice(0, 200) : ''
        }))
        .slice(0, 8);
}

function weightedTotal(reports) {
    const totalWeight = reports.reduce((sum, r) => sum + r.weight, 0);
    let total = 0;
    for (const r of reports) {
        const normalized = r.maxMarks > 0 ? (r.aiScore / r.maxMarks) * 100 : 0;
        total += totalWeight > 0 ? normalized * (r.weight / totalWeight) : normalized / Math.max(1, reports.length);
    }
    return round2(clamp(total, 0, 100));
}

// Turns the agent's JSON into the report shape saved in evaluation_reports.
// Any criterion the agent skipped keeps its rule-based score. Returns null if the answer is unusable.
function normalizeAgentOutput(parsed, baselineReports) {
    if (!parsed || typeof parsed !== 'object') return null;

    const given = Array.isArray(parsed.criteria) ? parsed.criteria : [];
    if (baselineReports.length > 0 && !given.some((c) => Number.isFinite(parseFloat(c?.score)))) {
        return null;
    }

    const reports = baselineReports.map((base, index) => {
        const match =
            given.find((c) => c && String(c.criterionId) === String(base.criterionId)) ||
            given.find((c) => String(c?.name || c?.criterionName || '').toLowerCase() === base.criterionName.toLowerCase()) ||
            given[index];

        const score = parseFloat(match?.score);
        if (!Number.isFinite(score)) {
            return {
                ...base,
                evidence: [...base.evidence, 'The AI agent gave no score for this criterion; the rule-based score was used.']
            };
        }

        return {
            criterionId: base.criterionId,
            criterionName: base.criterionName,
            weight: base.weight,
            maxMarks: base.maxMarks,
            aiScore: round2(clamp(score, 0, base.maxMarks)),
            summary: (typeof match.summary === 'string' && match.summary.trim().slice(0, 400)) || base.summary,
            strengths: textList(match.strengths, 5, 250),
            issues: textList(match.issues, 5, 250),
            evidence: [...textList(match.evidence, 5, 250), `Rule-based baseline: ${base.aiScore} / ${base.maxMarks}`]
        };
    });

    return {
        reports,
        aiTotalScore: weightedTotal(reports),
        overall: {
            overallSummary: typeof parsed.overallSummary === 'string' ? parsed.overallSummary.trim().slice(0, 900) : '',
            strengths: textList(parsed.strengths, 5, 250),
            weaknesses: textList(parsed.weaknesses, 5, 250),
            integrityNotes: textList(parsed.integrityNotes, 5, 250),
            suggestions: textList(parsed.suggestions, 5, 250),
            attachmentChecks: normalizeAttachmentChecks(parsed.attachmentChecks)
        }
    };
}

// ---------------------------------------------------------------
// Saving (inside the submission transaction, guarded by savepoints so a
// missing table never breaks the GitHub evaluation)
// ---------------------------------------------------------------
async function withSavepoint(client, name, work) {
    await client.query(`SAVEPOINT ${name}`);
    try {
        await work();
        await client.query(`RELEASE SAVEPOINT ${name}`);
        return true;
    } catch (err) {
        await client.query(`ROLLBACK TO SAVEPOINT ${name}`);
        console.error(`LLM agent save step "${name}" failed:`, err.message);
        return false;
    }
}

async function saveAiReport(client, submissionId, report) {
    await client.query(
        `INSERT INTO submission_ai_reports
            (submission_id, mode, model, prompt_version, warning, agent_input, agent_output, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())
         ON CONFLICT (submission_id) DO UPDATE SET
            mode = EXCLUDED.mode,
            model = EXCLUDED.model,
            prompt_version = EXCLUDED.prompt_version,
            warning = EXCLUDED.warning,
            agent_input = EXCLUDED.agent_input,
            agent_output = EXCLUDED.agent_output,
            updated_at = NOW()`,
        [
            submissionId,
            report.mode,
            report.model,
            report.promptVersion,
            report.warning,
            report.agentInput,
            JSON.stringify(report.output)
        ]
    );
}

// ---------------------------------------------------------------
// Main entry: used by evaluation.controller.js
// ---------------------------------------------------------------
/**
 * Runs the attachment tools (if files were uploaded), builds the agent input from all tool outputs,
 * scores every criterion, and saves attachments plus the AI report.
 * Returns { aiTotalScore, reports } in the format evaluation_reports expects.
 */
export async function evaluateSubmissionWithAgent({
    client,
    submissionId,
    inspection,
    hackathon,
    projectTitle,
    projectSummary,
    criteria = [],
    uploads = null,
    onLog = () => {}
}) {
    const cfg = getLLMConfig();
    const log = (message) => {
        try { onLog(`[${stamp()}] ${message}`); } catch { /* ignore listener errors */ }
    };

    // 1. Tool outputs from the uploaded PDF and images (or the saved ones when re-evaluating)
    const fresh = uploads ? await runAttachmentTools(uploads, { title: projectTitle, onLog }) : [];

    let attachments = fresh;
    let saved = true;
    if (fresh.length > 0) {
        saved = await withSavepoint(client, 'sp_attachments_save', () => replaceAttachments(client, submissionId, fresh));
    }
    if (fresh.length === 0 || saved) {
        await withSavepoint(client, 'sp_attachments_load', async () => {
            attachments = await loadAttachments(client, submissionId);
        });
    }
    if (!saved) {
        log('[AI-AGENT] [WARN] Attachment results could not be saved. Run scripts/run-phase3-migration.mjs.');
    }

    const pdfCount = attachments.filter((a) => a.kind === 'pdf').length;
    const imageCount = attachments.filter((a) => a.kind === 'image').length;
    log(`[AI-AGENT] Tool outputs ready: GitHub inspection, ${pdfCount} PDF, ${imageCount} image(s).`);

    // 2. Rule-based baseline: used as a fallback and shown as evidence next to the AI score
    const baseline = evaluateAgainstCriteria(criteria, inspection, hackathon, { projectTitle, projectSummary });

    let mode = 'heuristic';
    let model = null;
    let warning = null;
    let promptVersion = null;
    let agentInput = '';
    let reports = baseline.reports;
    let aiTotalScore = baseline.aiTotalScore;
    let overall = {
        overallSummary: 'Rule-based scores from the repository inspection. The AI agent was not used.',
        strengths: [],
        weaknesses: [],
        integrityNotes: (inspection.commitAudit?.flags || []).map((f) => f.message).slice(0, 5),
        suggestions: [],
        attachmentChecks: []
    };

    // 3. Ask the agent
    if (!hasGroqKey()) {
        warning = 'GROQ_API_KEY is not set, so the rule-based scores were used instead of the AI agent.';
    } else {
        try {
            const prompt = await loadSystemPrompt();
            promptVersion = prompt.version;

            const criteriaList = baseline.reports.map((r) => ({
                id: String(r.criterionId),
                name: r.criterionName,
                weightPercent: r.weight,
                maxMarks: r.maxMarks
            }));
            agentInput = composeAgentInput(
                { hackathon, projectTitle, projectSummary, criteriaList, inspection, attachments },
                cfg.agentMaxInputChars
            );

            log(`[AI-AGENT] Sending ${agentInput.length} characters of tool output to the Groq agent...`);
            const reply = await chatCompletion(
                [
                    { role: 'system', content: prompt.text },
                    { role: 'user', content: agentInput }
                ],
                { maxTokens: 2500, json: true }
            );

            const normalized = normalizeAgentOutput(parseJson(reply.text), baseline.reports);
            if (normalized) {
                mode = 'llm';
                model = reply.model;
                reports = normalized.reports;
                aiTotalScore = normalized.aiTotalScore;
                overall = normalized.overall;
            } else {
                warning = 'The AI agent returned an unreadable answer, so the rule-based scores were used.';
            }
        } catch (err) {
            if (err instanceof LLMError) {
                warning = `${err.message} The rule-based scores were used instead.`;
            } else {
                console.error('Submission agent failed:', err);
                warning = 'The AI agent failed unexpectedly, so the rule-based scores were used.';
            }
        }
    }

    if (warning) log(`[AI-AGENT] [WARN] ${warning}`);

    // 4. Save the report (exact input, output, mode, prompt version)
    await withSavepoint(client, 'sp_ai_report_save', () =>
        saveAiReport(client, submissionId, {
            mode,
            model,
            promptVersion,
            warning,
            agentInput,
            output: { ...overall, baselineTotal: baseline.aiTotalScore, finalTotal: aiTotalScore }
        })
    );

    log(`[AI-AGENT] Evaluation finished: ${aiTotalScore}/100 (${mode === 'llm' ? `AI agent, ${model}` : 'rule-based'}).`);
    return { aiTotalScore, reports };
}

// ---------------------------------------------------------------
// Read side: used by getSubmissionDetail
// ---------------------------------------------------------------
function withoutToolScores(attachment) {
    if (attachment.kind !== 'pdf') return attachment;
    return { ...attachment, result: { ...attachment.result, evaluation: undefined } };
}

/**
 * Saved tool results and AI report for a submission.
 * Scores (the AI report and the PDF tool's score) are included only when includeScores is true.
 */
export async function loadLLMDetail(db, submissionId, { includeScores }) {
    try {
        let attachments = await loadAttachments(db, submissionId);
        let aiReport = null;

        if (includeScores) {
            const res = await db.query(
                `SELECT mode, model, prompt_version, warning, agent_input, agent_output, updated_at
                 FROM submission_ai_reports
                 WHERE submission_id = $1`,
                [submissionId]
            );
            const row = res.rows[0];
            if (row) {
                aiReport = {
                    mode: row.mode,
                    model: row.model,
                    promptVersion: row.prompt_version,
                    warning: row.warning,
                    agentInput: row.agent_input,
                    output: row.agent_output,
                    updatedAt: row.updated_at
                };
            }
        } else {
            attachments = attachments.map(withoutToolScores);
        }

        return { available: true, attachments, aiReport };
    } catch (err) {
        // The phase 3 tables do not exist until the migration is run.
        console.error('Load LLM detail error:', err.message);
        return { available: false, attachments: [], aiReport: null };
    }
}
