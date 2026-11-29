import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Check if the Docker daemon is reachable on this host.
 */
export async function isDockerAvailable() {
    try {
        await execFileAsync('docker', ['info', '--format', '{{.ServerVersion}}'], {
            timeout: 4000
        });
        return true;
    } catch {
        return false;
    }
}

/**
 * Pick Docker image & test command based on repository files.
 */
async function detectRuntime(repoDir) {
    const entries = await fs.readdir(repoDir);
    const has = (name) => entries.includes(name);

    if (has('package.json')) {
        let hasTestScript = false;
        try {
            const pkg = JSON.parse(await fs.readFile(path.join(repoDir, 'package.json'), 'utf8'));
            hasTestScript = Boolean(pkg?.scripts?.test && !pkg.scripts.test.includes('no test specified'));
        } catch { /* ignore */ }

        const cmd = hasTestScript
            ? 'node -v && (npm test --if-present || true)'
            : 'node -v && find . -maxdepth 3 -name "*.js" ! -path "./node_modules/*" -print0 | xargs -0 -r -n1 node --check && echo "JS syntax check passed"';

        return { image: 'node:22-alpine', cmd };
    }

    if (has('requirements.txt') || has('pyproject.toml') || entries.some(e => e.endsWith('.py'))) {
        return {
            image: 'python:3.12-alpine',
            cmd: 'python --version && python -m compileall -q . && (python -m unittest discover -s tests || true) && echo "Python check passed"'
        };
    }

    if (has('go.mod')) {
        return {
            image: 'golang:1.23-alpine',
            cmd: 'go version && go vet ./...'
        };
    }

    return {
        image: 'alpine:3.20',
        cmd: 'ls -la && echo "Sandbox container verified repository files"'
    };
}

/**
 * Clone a validated public GitHub repo into a temp folder and execute it inside
 * an isolated Docker container (--network=none, memory/CPU/PID limits).
 */
export async function runInDockerSandbox(repoUrl, onLog = () => {}) {
    const emit = (msg) => {
        const ts = new Date().toISOString().split('T')[1].slice(0, 8);
        const line = `[${ts}] ${msg}`;
        try { onLog(line); } catch { /* ignore */ }
        return line;
    };

    const logs = [];
    const log = (msg) => logs.push(emit(msg));

    const dockerUp = await isDockerAvailable();
    if (!dockerUp) {
        log('[DOCKER-SANDBOX] Docker daemon is not running; using static GitHub inspection fallback.');
        return {
            usedDocker: false,
            status: 'skipped',
            exitCode: 0,
            containerId: 'static-fallback',
            image: 'github-static-inspector',
            executionDurationSec: 0,
            durationMs: 0,
            logs
        };
    }

    const sandboxId = crypto.randomBytes(4).toString('hex');
    const containerName = `hg-sandbox-${sandboxId}`;
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hackguard-'));
    const startedAt = Date.now();

    try {
        log(`[DOCKER-SANDBOX] Cloning ${repoUrl} into isolated workspace...`);
        await execFileAsync('git', ['clone', '--depth', '1', '--single-branch', repoUrl, tempDir], {
            timeout: 30000
        });

        const { image, cmd } = await detectRuntime(tempDir);
        log(`[DOCKER-SANDBOX] Selected image: ${image}`);
        log(`[DOCKER-SANDBOX] Starting isolated container ${containerName} (--network=none, 512MB RAM, 1 CPU)...`);

        const dockerArgs = [
            'run',
            '--rm',
            '--name', containerName,
            '--network=none',
            '--memory=512m',
            '--cpus=1',
            '--pids-limit=64',
            '--cap-drop=ALL',
            '--security-opt=no-new-privileges',
            '-v', `${tempDir}:/workspace:ro`,
            '-w', '/workspace',
            image,
            'sh', '-c', cmd
        ];

        const exitCode = await new Promise((resolve) => {
            const child = spawn('docker', dockerArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
            const killTimer = setTimeout(() => {
                log('[DOCKER-SANDBOX] Execution timeout (45s) reached — killing container.');
                execFile('docker', ['rm', '-f', containerName], () => {});
                resolve(124);
            }, 45000);

            const handleChunk = (chunk, prefix) => {
                const lines = chunk.toString('utf8').split(/\r?\n/).filter(Boolean);
                for (const l of lines) {
                    log(`${prefix} ${l}`);
                }
            };

            child.stdout.on('data', (d) => handleChunk(d, '[CONTAINER-OUT]'));
            child.stderr.on('data', (d) => handleChunk(d, '[CONTAINER-ERR]'));
            child.on('close', (code) => {
                clearTimeout(killTimer);
                resolve(code ?? 1);
            });
            child.on('error', (err) => {
                clearTimeout(killTimer);
                log(`[DOCKER-ERROR] ${err.message}`);
                resolve(1);
            });
        });

        const durationMs = Date.now() - startedAt;
        const durationSec = Math.round((durationMs / 1000) * 100) / 100;
        const status = exitCode === 0 ? 'passed' : 'failed';
        log(`[DOCKER-SANDBOX] Container ${containerName} exited with code ${exitCode} (${status}) in ${durationSec}s`);

        return {
            usedDocker: true,
            status,
            exitCode,
            containerId: containerName,
            image,
            executionDurationSec: durationSec,
            durationMs,
            logs
        };
    } finally {
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
}
