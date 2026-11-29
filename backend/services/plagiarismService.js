/**
 * Deterministic Cross-Team Plagiarism & Code Similarity Engine
 * Compares submissions within the same hackathon using stored repository
 * file-tree paths, dependency manifests, and 4-token code shingles.
 */

function jaccardSimilarity(arrA = [], arrB = []) {
    if (!arrA.length || !arrB.length) return { score: 0, intersection: [] };
    const setA = new Set(arrA);
    const setB = new Set(arrB);
    const intersection = [];
    for (const item of setA) {
        if (setB.has(item)) intersection.push(item);
    }
    const unionSize = setA.size + setB.size - intersection.length;
    return {
        score: unionSize > 0 ? intersection.length / unionSize : 0,
        intersection
    };
}

const BOILERPLATE_PATHS = new Set([
    'package.json',
    'package-lock.json',
    'readme.md',
    '.gitignore',
    'index.html',
    'vite.config.js',
    'src/main.jsx',
    'src/app.jsx',
    'src/index.css',
    'requirements.txt'
]);

/**
 * Compare all pairs of evaluated submissions for a hackathon.
 * @param {Array<Object>} rows DB rows joined from submissions + teams + repo_inspections
 * @returns {Array<Object>}
 */
export function compareHackathonSubmissions(rows) {
    const pairs = [];

    for (let i = 0; i < rows.length; i++) {
        for (let j = i + 1; j < rows.length; j++) {
            const a = rows[i];
            const b = rows[j];

            const fpA = a.quality_metrics?.plagiarismFingerprint || {};
            const fpB = b.quality_metrics?.plagiarismFingerprint || {};

            const sameRepoUrl =
                a.github_repo_url &&
                b.github_repo_url &&
                a.github_repo_url.toLowerCase().replace(/\/+$/, '') ===
                b.github_repo_url.toLowerCase().replace(/\/+$/, '');

            const pathsA = (fpA.treePaths || []).filter((p) => !BOILERPLATE_PATHS.has(p));
            const pathsB = (fpB.treePaths || []).filter((p) => !BOILERPLATE_PATHS.has(p));
            const treeMatch = jaccardSimilarity(pathsA, pathsB);

            const depMatch = jaccardSimilarity(fpA.dependencies || [], fpB.dependencies || []);
            const shingleMatch = jaccardSimilarity(fpA.shingles || [], fpB.shingles || []);

            let combined = 0;
            if (sameRepoUrl) {
                combined = 1;
            } else if ((fpA.shingles?.length || 0) > 0 && (fpB.shingles?.length || 0) > 0) {
                combined = shingleMatch.score * 0.55 + treeMatch.score * 0.25 + depMatch.score * 0.20;
            } else {
                const langsA = Object.keys(a.languages || {});
                const langsB = Object.keys(b.languages || {});
                const langMatch = jaccardSimilarity(langsA, langsB);
                combined = treeMatch.score * 0.50 + depMatch.score * 0.30 + langMatch.score * 0.20;
            }

            const similarityPct = Math.round(combined * 1000) / 10;
            const flagged = similarityPct >= 30;

            const reasons = [];
            if (sameRepoUrl) {
                reasons.push('Both teams submitted the exact same GitHub repository URL.');
            }
            if (shingleMatch.intersection.length > 0) {
                reasons.push(
                    `${shingleMatch.intersection.length} identical code token shingle(s) (${Math.round(shingleMatch.score * 100)}% token overlap).`
                );
            }
            if (treeMatch.intersection.length > 0) {
                reasons.push(
                    `${treeMatch.intersection.length} matching non-boilerplate file path(s) (${Math.round(treeMatch.score * 100)}% tree overlap).`
                );
            }
            if (depMatch.intersection.length > 0) {
                reasons.push(
                    `Shared dependencies: ${depMatch.intersection.slice(0, 8).join(', ')}.`
                );
            }

            pairs.push({
                id: `${a.id}-${b.id}`,
                submissionA: {
                    id: a.id,
                    teamId: a.team_id,
                    teamName: a.team_name,
                    projectTitle: a.project_title,
                    githubRepoUrl: a.github_repo_url
                },
                submissionB: {
                    id: b.id,
                    teamId: b.team_id,
                    teamName: b.team_name,
                    projectTitle: b.project_title,
                    githubRepoUrl: b.github_repo_url
                },
                similarityPct,
                flagged,
                breakdown: {
                    codeTokenOverlapPct: Math.round(shingleMatch.score * 1000) / 10,
                    fileTreeOverlapPct: Math.round(treeMatch.score * 1000) / 10,
                    dependencyOverlapPct: Math.round(depMatch.score * 1000) / 10
                },
                matchedFiles: treeMatch.intersection.slice(0, 15),
                matchedDependencies: depMatch.intersection.slice(0, 15),
                reasons
            });
        }
    }

    pairs.sort((x, y) => y.similarityPct - x.similarityPct);
    return pairs;
}
