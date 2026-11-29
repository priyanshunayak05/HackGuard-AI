// Automated GitHub Repository Inspector & Evaluation Engine (Phase 2)
// Validates public GitHub repos, inspects tree + key source files,
// runs static/heuristic analysis across 6 dimensions, executes inside Docker sandbox
// when Docker is available, and scores against hackathon criteria.
import { runInDockerSandbox } from './dockerSandbox.js';

const GITHUB_API = 'https://api.github.com';
const RAW_GITHUB = 'https://raw.githubusercontent.com';

const SOURCE_EXTENSIONS = ['.js', '.jsx', '.ts', '.tsx', '.py', '.java', '.go', '.html', '.css'];
const FRONTEND_EXTENSIONS = ['.jsx', '.tsx', '.html', '.vue', '.svelte'];

const STOP_WORDS = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'into', 'build',
    'using', 'create', 'system', 'platform', 'application', 'project', 'should',
    'must', 'will', 'have', 'are', 'was', 'were', 'been', 'being', 'about', 'can'
]);

/**
 * Strictly validate and parse a GitHub repository URL.
 * Prevents SSRF by only allowing https://github.com/<owner>/<repo>.
 */
export function parseGitHubRepoUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
        throw new Error('GitHub repository URL is required');
    }

    let parsed;
    try {
        parsed = new URL(rawUrl.trim());
    } catch {
        throw new Error('Invalid URL format');
    }

    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
        throw new Error('Only HTTPS GitHub URLs without credentials are allowed');
    }

    const host = parsed.hostname.toLowerCase();
    if (host !== 'github.com' && host !== 'www.github.com') {
        throw new Error('URL must be a github.com repository link');
    }

    const segments = parsed.pathname
        .replace(/\.git$/i, '')
        .split('/')
        .filter(Boolean);

    if (segments.length < 2) {
        throw new Error('URL must point to a repository (https://github.com/owner/repo)');
    }

    const [owner, repo] = segments;
    const validName = /^[a-zA-Z0-9._-]+$/;
    if (!validName.test(owner) || !validName.test(repo)) {
        throw new Error('Invalid GitHub owner or repository name');
    }

    return {
        owner,
        repo,
        cleanUrl: `https://github.com/${owner}/${repo}`
    };
}

function githubHeaders() {
    const headers = {
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'HackGuard-AI-Evaluator'
    };
    if (process.env.GITHUB_TOKEN) {
        headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    return headers;
}

async function fetchJson(url) {
    const res = await fetch(url, {
        headers: githubHeaders(),
        signal: AbortSignal.timeout(12000)
    });
    if (res.status === 404) {
        throw new Error('GitHub repository not found or is private');
    }
    if (res.status === 403) {
        throw new Error('GitHub API rate limit reached. Try again later or configure GITHUB_TOKEN.');
    }
    if (!res.ok) {
        throw new Error(`GitHub API error (HTTP ${res.status})`);
    }
    return res.json();
}

async function fetchRawText(owner, repo, branch, filePath) {
    const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
    const url = `${RAW_GITHUB}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${encodedPath}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const text = await res.text();
    return text.slice(0, 20000); // cap per-file read at 20KB
}

/**
 * Clean async hook/adapter for future LLM-powered evaluation (Gemini / OpenAI).
 * Returns null when no AI API key is configured, falling back seamlessly to
 * deterministic heuristic evaluation.
 *
 * @param {Object} params
 * @param {Object} params.repoMeta
 * @param {Object<string, string>} params.files
 * @param {string} params.readme
 * @param {string} params.problemStatement
 * @param {Array<Object>} params.criteria
 * @returns {Promise<Object|null>}
 */
export async function runAIReviewHook({ repoMeta, files, readme, problemStatement, criteria }) {
    const hasKey = Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);
    if (!hasKey) {
        return null;
    }
    // Plug-in point for Aryan's LLM integration:
    // Return { aiTotalScore, reports: [{ criterionId, aiScore, summary, strengths, issues, evidence }] }
    return null;
}

function fnv1a32(str) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = (hash * 0x01000193) >>> 0;
    }
    return hash.toString(36);
}

function buildPlagiarismFingerprint(paths, fileContents, packageJson) {
    const normalizedPaths = paths
        .filter((p) => !p.includes('node_modules/') && !p.includes('dist/') && !p.includes('build/'))
        .map((p) => p.toLowerCase())
        .slice(0, 150);

    const deps = new Set();
    if (packageJson) {
        Object.keys(packageJson.dependencies || {}).forEach((d) => deps.add(d.toLowerCase()));
        Object.keys(packageJson.devDependencies || {}).forEach((d) => deps.add(d.toLowerCase()));
    }
    const reqTxt = Object.entries(fileContents).find(([k]) => k.toLowerCase().endsWith('requirements.txt'));
    if (reqTxt && reqTxt[1]) {
        reqTxt[1].split(/\r?\n/).forEach((line) => {
            const clean = line.split(/[=<>!#]/)[0].trim().toLowerCase();
            if (clean) deps.add(clean);
        });
    }

    const shingleSet = new Set();
    const fileShingles = {};
    for (const [filePath, content] of Object.entries(fileContents)) {
        if (!SOURCE_EXTENSIONS.some((ext) => filePath.toLowerCase().endsWith(ext))) continue;
        const tokens = content
            .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, ' ')
            .trim()
            .split(/\s+/)
            .filter((t) => t.length >= 2);
        const perFile = [];
        for (let i = 0; i <= tokens.length - 4 && perFile.length < 40; i += 2) {
            const h = fnv1a32(`${tokens[i]} ${tokens[i + 1]} ${tokens[i + 2]} ${tokens[i + 3]}`);
            shingleSet.add(h);
            perFile.push(h);
        }
        if (perFile.length > 0) {
            fileShingles[filePath] = perFile;
        }
    }

    return {
        treePaths: normalizedPaths,
        dependencies: Array.from(deps).slice(0, 80),
        shingles: Array.from(shingleSet).slice(0, 200),
        fileShingles
    };
}

function analyzeCommitHistory(commits, hackathon, fileCount) {
    const validCommits = Array.isArray(commits) ? commits : [];
    const totalCommitsFetched = validCommits.length;

    const authorMap = new Map();
    const timestamps = [];

    for (const c of validCommits) {
        const name = c?.commit?.author?.name || c?.author?.login || 'Unknown';
        const email = c?.commit?.author?.email || '';
        const key = `${name.toLowerCase()}|${email.toLowerCase()}`;
        authorMap.set(key, name);

        const dateStr = c?.commit?.author?.date || c?.commit?.committer?.date;
        if (dateStr) {
            const ts = Date.parse(dateStr);
            if (!Number.isNaN(ts)) timestamps.push(ts);
        }
    }

    timestamps.sort((a, b) => a - b);
    const earliestCommitAt = timestamps.length > 0 ? new Date(timestamps[0]).toISOString() : null;
    const latestCommitAt = timestamps.length > 0 ? new Date(timestamps[timestamps.length - 1]).toISOString() : null;

    const refStartRaw = hackathon?.starts_at || hackathon?.registration_start || hackathon?.created_at || null;
    const refStartMs = refStartRaw ? Date.parse(refStartRaw) : NaN;
    let preHackathonCommitsCount = 0;
    if (!Number.isNaN(refStartMs) && timestamps.length > 0) {
        preHackathonCommitsCount = timestamps.filter((t) => t < refStartMs).length;
    }
    const preHackathonRatio = totalCommitsFetched > 0
        ? Math.round((preHackathonCommitsCount / totalCommitsFetched) * 100)
        : 0;

    const singleCommitDump = totalCommitsFetched > 0 && totalCommitsFetched <= 2 && fileCount >= 12;
    const flags = [];
    let integrityScore = 100;

    if (totalCommitsFetched === 0) {
        flags.push({
            code: 'NO_COMMIT_HISTORY',
            severity: 'medium',
            message: 'Unable to retrieve commit history from GitHub API.'
        });
        integrityScore -= 15;
    } else {
        if (preHackathonRatio >= 50) {
            flags.push({
                code: 'PRE_EXISTING_REPO',
                severity: 'high',
                message: `${preHackathonCommitsCount}/${totalCommitsFetched} sampled commits (${preHackathonRatio}%) predate the hackathon start.`
            });
            integrityScore -= 35;
        } else if (preHackathonCommitsCount > 0) {
            flags.push({
                code: 'EARLY_COMMITS_DETECTED',
                severity: 'low',
                message: `${preHackathonCommitsCount} commit(s) were made before the hackathon start window.`
            });
            integrityScore -= 10;
        }

        if (singleCommitDump) {
            flags.push({
                code: 'SINGLE_COMMIT_DUMP',
                severity: 'high',
                message: `Only ${totalCommitsFetched} commit(s) for ${fileCount} files — indicates potential bulk copy-paste or pre-built dump.`
            });
            integrityScore -= 30;
        }
    }

    return {
        totalCommitsFetched,
        uniqueAuthorsCount: authorMap.size,
        uniqueAuthors: Array.from(authorMap.values()).slice(0, 10),
        earliestCommitAt,
        latestCommitAt,
        preHackathonCommitsCount,
        preHackathonRatio,
        singleCommitDump,
        integrityScore: Math.max(0, integrityScore),
        flags
    };
}

/**
 * Fetch repository metadata, languages, tree, commit history, and sample source files.
 */
export async function inspectGitHubRepository(owner, repo, onLog = () => {}, hackathon = null) {
    const startedAt = Date.now();
    const logs = [];
    const emit = (msg) => {
        const ts = new Date().toISOString().split('T')[1].slice(0, 8);
        const line = `[${ts}] ${msg}`;
        logs.push(line);
        try { onLog(line); } catch { /* ignore listener errors */ }
    };

    emit(`[HACKGUARD-SANDBOX] Initializing isolated evaluation container...`);
    emit(`[HACKGUARD-SANDBOX] Target repository: https://github.com/${owner}/${repo}`);
    emit(`[GITHUB-API] Fetching repository metadata...`);

    const repoData = await fetchJson(`${GITHUB_API}/repos/${owner}/${repo}`);

    if (repoData.private) {
        emit(`[ERROR] Repository is private. Access denied.`);
        throw new Error('Repository must be public for automated evaluation');
    }

    const defaultBranch = repoData.default_branch || 'main';
    emit(`[GITHUB-API] Verified public repo (branch: ${defaultBranch}, stars: ${repoData.stargazers_count || 0})`);
    emit(`[GITHUB-API] Fetching language breakdown, commit history & recursive file tree...`);

    const [languages, treeData, commitsData] = await Promise.all([
        fetchJson(`${GITHUB_API}/repos/${owner}/${repo}/languages`).catch(() => ({})),
        fetchJson(`${GITHUB_API}/repos/${owner}/${repo}/git/trees/${defaultBranch}?recursive=1`).catch(() => ({ tree: [] })),
        fetchJson(`${GITHUB_API}/repos/${owner}/${repo}/commits?per_page=30`).catch(() => ([]))
    ]);

    const blobs = (treeData.tree || []).filter(item => item.type === 'blob');
    if (blobs.length === 0) {
        emit(`[ERROR] Repository tree is empty.`);
        throw new Error('Repository appears to be empty');
    }

    emit(`[SANDBOX-FS] Indexed ${blobs.length} files (${Object.keys(languages).join(', ') || 'Unknown'} detected)`);

    const paths = blobs.map(b => b.path);
    const readmePath = paths.find(p => /^readme(\.md|\.txt)?$/i.test(p.split('/').pop()));
    const pkgJsonPath = paths.find(p => p.toLowerCase() === 'package.json' || p.toLowerCase().endsWith('/package.json'));
    const hasTests = paths.some(p =>
        /(^|\/)(test|tests|__tests__|spec|specs)\//i.test(p) ||
        /\.(test|spec)\.(js|jsx|ts|tsx|py|go|java)$/i.test(p)
    );
    const hasCi = paths.some(p => p.startsWith('.github/workflows/') || p === '.gitlab-ci.yml');
    const hasGitignore = paths.some(p => p.split('/').pop() === '.gitignore');
    const hasEnvCommitted = paths.some(p => /^\.env(\.local|\.production)?$/i.test(p.split('/').pop()));
    const hasLinterConfig = paths.some(p =>
        /(\.eslintrc|eslint\.config|\.prettierrc|tsconfig\.json|pyproject\.toml|\.flake8)/i.test(p.split('/').pop())
    );

    // Select up to 8 representative source files (prioritize src/, app/, controllers/, routes/)
    const sourceFiles = paths
        .filter(p => {
            const lower = p.toLowerCase();
            if (lower.includes('node_modules/') || lower.includes('dist/') || lower.includes('build/') || lower.includes('.min.')) {
                return false;
            }
            return SOURCE_EXTENSIONS.some(ext => lower.endsWith(ext));
        })
        .sort((a, b) => a.length - b.length)
        .slice(0, 8);

    const filesToFetch = new Set(sourceFiles);
    if (readmePath) filesToFetch.add(readmePath);
    if (pkgJsonPath) filesToFetch.add(pkgJsonPath);

    emit(`[SANDBOX-FETCH] Pulling ${filesToFetch.size} key source & manifest files for static inspection...`);

    const fetchedEntries = await Promise.all(
        Array.from(filesToFetch).map(async (filePath) => {
            const content = await fetchRawText(owner, repo, defaultBranch, filePath);
            if (content !== null) emit(`[SANDBOX-READ] Loaded ${filePath} (${content.length} bytes)`);
            return [filePath, content];
        })
    );

    const fileContents = Object.fromEntries(fetchedEntries.filter(([, c]) => c !== null));
    const readmeText = readmePath ? (fileContents[readmePath] || '') : '';
    let packageJson = null;
    if (pkgJsonPath && fileContents[pkgJsonPath]) {
        try {
            packageJson = JSON.parse(fileContents[pkgJsonPath]);
        } catch {
            packageJson = null;
        }
    }

    // Run static analysis across sampled source files
    const securityFindings = [];
    const efficiencyNotes = [];
    const accessibilityNotes = [];
    let totalSampledLines = 0;
    let frontendFilesChecked = 0;
    let a11ySignalsFound = 0;

    if (hasEnvCommitted) {
        securityFindings.push({
            severity: 'high',
            file: '.env',
            issue: 'Environment file (.env) appears to be committed to the repository.'
        });
    }
    if (!hasGitignore) {
        securityFindings.push({
            severity: 'low',
            file: '.gitignore',
            issue: 'No .gitignore found; secrets or build artifacts may be accidentally tracked.'
        });
    }

    for (const [filePath, content] of Object.entries(fileContents)) {
        if (filePath === readmePath || filePath === pkgJsonPath) continue;
        const lines = content.split('\n');
        totalSampledLines += lines.length;

        // Security checks
        if (/(AKIA[0-9A-Z]{16}|ghp_[a-zA-Z0-9]{30,}|-----BEGIN (RSA |EC )?PRIVATE KEY-----)/.test(content)) {
            securityFindings.push({ severity: 'critical', file: filePath, issue: 'Possible hardcoded API key or private key detected.' });
        }
        if (/\beval\s*\(/.test(content)) {
            securityFindings.push({ severity: 'high', file: filePath, issue: 'Use of eval() detected; potential code injection risk.' });
        }
        if (/dangerouslySetInnerHTML|\.innerHTML\s*=/.test(content)) {
            securityFindings.push({ severity: 'medium', file: filePath, issue: 'Direct HTML injection pattern (innerHTML / dangerouslySetInnerHTML) detected.' });
        }
        if (/rejectUnauthorized\s*:\s*false/.test(content)) {
            securityFindings.push({ severity: 'medium', file: filePath, issue: 'TLS certificate verification disabled (rejectUnauthorized: false).' });
        }

        // Efficiency checks
        if (/fs\.(readFileSync|writeFileSync|existsSync)/.test(content) && !filePath.includes('config')) {
            efficiencyNotes.push(`${filePath}: Synchronous filesystem call detected; prefer async/promises in request paths.`);
        }
        if (/SELECT\s+\*\s+FROM/i.test(content)) {
            efficiencyNotes.push(`${filePath}: SELECT * query detected; selecting explicit columns improves I/O efficiency.`);
        }

        // Accessibility checks for frontend files
        if (FRONTEND_EXTENSIONS.some(ext => filePath.toLowerCase().endsWith(ext))) {
            frontendFilesChecked++;
            if (/(aria-|alt=|role=|<label|<main|<nav)/.test(content)) {
                a11ySignalsFound++;
            } else {
                accessibilityNotes.push(`${filePath}: No ARIA, alt, or semantic landmark attributes observed in sampled snippet.`);
            }
        }
    }

    const testFilesCount = paths.filter(p =>
        /(^|\/)(test|tests|__tests__|spec|specs)\//i.test(p) ||
        /\.(test|spec)\.(js|jsx|ts|tsx|py|go|java)$/i.test(p)
    ).length;

    const hasTestScript = Boolean(packageJson?.scripts?.test && !packageJson.scripts.test.includes('no test specified'));

    emit(`[ANALYZER-SEC] Security scan complete: ${securityFindings.length} finding(s)`);
    emit(`[ANALYZER-QA] Tests detected: ${testFilesCount} file(s), CI: ${hasCi ? 'yes' : 'no'}, README: ${readmePath ? 'yes' : 'no'}`);
    emit(`[ANALYZER-EFF] Efficiency notes: ${efficiencyNotes.length}, A11y frontend files: ${frontendFilesChecked}`);

    const commitAudit = analyzeCommitHistory(commitsData, hackathon, paths.length);
    emit(`[COMMIT-AUDIT] Analyzed ${commitAudit.totalCommitsFetched} commit(s) by ${commitAudit.uniqueAuthorsCount} author(s) — Integrity Score: ${commitAudit.integrityScore}/100`);
    for (const flag of commitAudit.flags) {
        emit(`[COMMIT-AUDIT] [${flag.severity.toUpperCase()}] ${flag.message}`);
    }

    const plagiarismFingerprint = buildPlagiarismFingerprint(paths, fileContents, packageJson);

    const durationSec = Math.round(((Date.now() - startedAt) / 1000) * 100) / 100;
    emit(`[HACKGUARD-SANDBOX] Static inspection finished in ${durationSec}s`);

    // Execute repository in isolated Docker container (falls back gracefully if Docker daemon is off)
    const dockerResult = await runInDockerSandbox(`https://github.com/${owner}/${repo}.git`, (line) => {
        logs.push(line);
        try { onLog(line); } catch { /* ignore */ }
    });

    const totalDurationSec = Math.round((durationSec + (dockerResult.executionDurationSec || 0)) * 100) / 100;

    return {
        defaultBranch,
        repoMetadata: {
            fullName: repoData.full_name,
            description: repoData.description || '',
            stars: repoData.stargazers_count || 0,
            forks: repoData.forks_count || 0,
            openIssues: repoData.open_issues_count || 0,
            license: repoData.license?.spdx_id || null,
            topics: repoData.topics || [],
            pushedAt: repoData.pushed_at,
            htmlUrl: repoData.html_url,
            commitAudit
        },
        languages,
        fileCount: paths.length,
        totalLines: totalSampledLines,
        hasReadme: Boolean(readmePath),
        readmeLength: readmeText.length,
        readmeText,
        sampledFileContents: fileContents,
        hasTests: hasTests || hasTestScript,
        testFilesCount,
        hasTestScript,
        hasCi,
        hasLicense: Boolean(repoData.license),
        hasGitignore,
        hasLinterConfig,
        frontendFilesChecked,
        a11ySignalsFound,
        securityFindings,
        efficiencyNotes,
        accessibilityNotes,
        commitAudit,
        plagiarismFingerprint,
        samplePaths: paths.slice(0, 30),
        executionLogs: logs,
        durationSec: totalDurationSec,
        dockerExecution: dockerResult,
        qualityMetrics: {
            sampledFiles: Object.keys(fileContents).length,
            hasLinterConfig,
            hasGitignore,
            hasReadme: Boolean(readmePath),
            readmeChars: readmeText.length,
            hasCi,
            durationSec: totalDurationSec,
            commitAudit,
            plagiarismFingerprint,
            executionLogs: logs,
            dockerExecution: {
                usedDocker: dockerResult.usedDocker,
                status: dockerResult.status,
                exitCode: dockerResult.exitCode,
                containerId: dockerResult.containerId,
                image: dockerResult.image,
                executionDurationSec: dockerResult.executionDurationSec,
                durationMs: dockerResult.durationMs ?? 0
            }
        }
    };
}

function clamp(val, min, max) {
    return Math.max(min, Math.min(max, Math.round(val * 100) / 100));
}

function evaluateSingleCriterion(criterion, inspection, hackathon, submissionInfo) {
    const nameLower = criterion.name.toLowerCase();
    const maxMarks = parseFloat(criterion.max_marks ?? criterion.maxMarks ?? 100);
    let ratio = 0.7;
    const strengths = [];
    const issues = [];
    const evidence = [];
    let summary = '';

    if (nameLower.includes('quality') || nameLower.includes('code')) {
        let score = 0.45;
        if (inspection.hasReadme && inspection.readmeLength > 200) {
            score += 0.2;
            strengths.push(`Documentation present (${inspection.readmeLength} chars in README).`);
        } else {
            issues.push('README is missing or very brief.');
        }
        if (inspection.hasLinterConfig) {
            score += 0.15;
            strengths.push('Project includes linter/formatter or TypeScript configuration.');
        } else {
            issues.push('No linter/formatter configuration detected.');
        }
        if (inspection.fileCount >= 5) {
            score += 0.15;
            strengths.push(`Modular structure across ${inspection.fileCount} files.`);
        }
        if (inspection.hasGitignore) score += 0.05;
        ratio = Math.min(1, score);
        evidence.push(`Files in repo: ${inspection.fileCount}`, `Languages: ${Object.keys(inspection.languages).join(', ') || 'N/A'}`);
        summary = `Repository contains ${inspection.fileCount} files with ${inspection.hasReadme ? 'documentation' : 'no README'} and ${inspection.hasLinterConfig ? 'tooling configs' : 'no linter config'}.`;
    } else if (nameLower.includes('security')) {
        let score = 0.92;
        const criticals = inspection.securityFindings.filter(f => f.severity === 'critical').length;
        const highs = inspection.securityFindings.filter(f => f.severity === 'high').length;
        const mediums = inspection.securityFindings.filter(f => f.severity === 'medium').length;
        const lows = inspection.securityFindings.filter(f => f.severity === 'low').length;

        score -= criticals * 0.4 + highs * 0.25 + mediums * 0.12 + lows * 0.05;
        if (inspection.securityFindings.length === 0) {
            strengths.push('No hardcoded secrets, unsafe eval(), or committed .env files found in sampled files.');
        } else {
            inspection.securityFindings.forEach(f => issues.push(`[${f.severity.toUpperCase()}] ${f.file}: ${f.issue}`));
        }
        if (inspection.hasGitignore) {
            strengths.push('.gitignore is present to protect sensitive files.');
        }
        ratio = Math.max(0.1, Math.min(1, score));
        evidence.push(`Security findings: ${inspection.securityFindings.length} across ${inspection.qualityMetrics.sampledFiles} sampled files`);
        summary = inspection.securityFindings.length === 0
            ? 'Clean static security scan with no exposed secrets or high-risk patterns.'
            : `Detected ${inspection.securityFindings.length} security finding(s) requiring attention.`;
    } else if (nameLower.includes('efficien') || nameLower.includes('perform')) {
        let score = 0.85 - inspection.efficiencyNotes.length * 0.1;
        if (inspection.efficiencyNotes.length === 0) {
            strengths.push('No blocking sync I/O or SELECT * anti-patterns detected in sampled code.');
        } else {
            inspection.efficiencyNotes.forEach(n => issues.push(n));
        }
        if (inspection.fileCount > 0 && inspection.fileCount < 500) {
            strengths.push('Lean repository footprint.');
        }
        ratio = Math.max(0.25, Math.min(1, score));
        evidence.push(`Sampled ${inspection.totalLines} lines of source code`);
        summary = inspection.efficiencyNotes.length === 0
            ? 'Codebase shows clean async patterns and lean structure.'
            : `Found ${inspection.efficiencyNotes.length} potential efficiency improvement(s).`;
    } else if (nameLower.includes('test')) {
        let score = 0.25;
        if (inspection.testFilesCount > 0) {
            score += 0.45;
            strengths.push(`Found ${inspection.testFilesCount} automated test file(s).`);
        } else {
            issues.push('No dedicated test files detected in repository tree.');
        }
        if (inspection.hasTestScript) {
            score += 0.15;
            strengths.push('Configured test script found in package.json.');
        }
        if (inspection.hasCi) {
            score += 0.15;
            strengths.push('CI pipeline (.github/workflows) configured.');
        } else {
            issues.push('No CI workflow detected.');
        }
        ratio = Math.min(1, score);
        evidence.push(`Test files: ${inspection.testFilesCount}`, `CI configured: ${inspection.hasCi ? 'Yes' : 'No'}`);
        summary = inspection.hasTests
            ? `Automated testing signals present (${inspection.testFilesCount} test file(s), CI: ${inspection.hasCi ? 'yes' : 'no'}).`
            : 'No automated test suite or test script was detected.';
    } else if (nameLower.includes('accessib') || nameLower.includes('ui') || nameLower.includes('ux')) {
        if (inspection.frontendFilesChecked === 0) {
            ratio = 0.7;
            strengths.push('Backend/CLI project — UI accessibility checks not applicable.');
            summary = 'No frontend markup files in sampled set; neutral baseline score applied.';
        } else {
            const coverage = inspection.a11ySignalsFound / inspection.frontendFilesChecked;
            ratio = clamp(0.4 + coverage * 0.6, 0.3, 1);
            if (inspection.a11ySignalsFound > 0) {
                strengths.push(`Accessibility attributes/landmarks found in ${inspection.a11ySignalsFound}/${inspection.frontendFilesChecked} sampled UI files.`);
            }
            inspection.accessibilityNotes.forEach(n => issues.push(n));
            summary = `Checked ${inspection.frontendFilesChecked} frontend file(s); ${inspection.a11ySignalsFound} contained explicit semantic/ARIA signals.`;
        }
        evidence.push(`Frontend files sampled: ${inspection.frontendFilesChecked}`);
    } else {
        // Problem Statement Alignment or Custom Criterion
        const targetText = `${hackathon.name || ''} ${hackathon.problem_statement || ''} ${hackathon.description || ''}`.toLowerCase();
        const keywords = Array.from(new Set(
            targetText
                .replace(/[^a-z0-9\s]/g, ' ')
                .split(/\s+/)
                .filter(w => w.length >= 4 && !STOP_WORDS.has(w))
        )).slice(0, 25);

        const repoCorpus = `${inspection.repoMetadata.description} ${inspection.repoMetadata.topics.join(' ')} ${inspection.readmeText} ${submissionInfo.projectTitle || ''} ${submissionInfo.projectSummary || ''} ${inspection.samplePaths.join(' ')}`.toLowerCase();
        const matched = keywords.filter(k => repoCorpus.includes(k));
        const matchRatio = keywords.length > 0 ? matched.length / Math.min(keywords.length, 10) : 0.75;

        ratio = clamp(0.45 + Math.min(1, matchRatio) * 0.55, 0.4, 1);
        if (matched.length > 0) {
            strengths.push(`Matched problem-domain concepts: ${matched.slice(0, 6).join(', ')}.`);
        } else {
            issues.push('Low keyword overlap between hackathon problem statement and repository README/description.');
        }
        if (submissionInfo.projectSummary && submissionInfo.projectSummary.length > 30) {
            strengths.push('Clear project summary provided with submission.');
        }
        evidence.push(`Matched ${matched.length} domain keyword(s)`);
        summary = `Evaluated alignment against "${hackathon.name}" problem statement (${matched.length} keyword matches).`;
    }

    const aiScore = clamp(ratio * maxMarks, 0, maxMarks);
    return {
        criterionId: criterion.id,
        criterionName: criterion.name,
        weight: parseFloat(criterion.weight),
        maxMarks,
        aiScore,
        summary,
        strengths,
        issues,
        evidence
    };
}

/**
 * Score all enabled criteria for a hackathon and compute weighted total (0..100).
 */
export function evaluateAgainstCriteria(criteriaList, inspection, hackathon, submissionInfo) {
    const enabled = criteriaList.filter(c => c.is_enabled !== false && c.isEnabled !== false);
    const reports = enabled.map(c => evaluateSingleCriterion(c, inspection, hackathon, submissionInfo));

    const totalWeight = reports.reduce((s, r) => s + r.weight, 0);
    let weightedSum = 0;

    for (const r of reports) {
        const normalized = r.maxMarks > 0 ? (r.aiScore / r.maxMarks) * 100 : 0;
        if (totalWeight > 0) {
            weightedSum += normalized * (r.weight / totalWeight);
        } else {
            weightedSum += normalized / Math.max(1, reports.length);
        }
    }

    return {
        aiTotalScore: clamp(weightedSum, 0, 100),
        reports
    };
}
