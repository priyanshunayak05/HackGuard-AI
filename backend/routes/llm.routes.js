import express from 'express';
import multer from 'multer';
import requireAuth from '../middleware/requireAuth.js';
import llm from '../llm/index.js';
import { getLLMConfig } from '../llm/config.js';
import { LLMError } from '../llm/errors.js';

const router = express.Router();
const limits = getLLMConfig();

// Files stay in memory only; nothing is written to disk.
const pdfUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: limits.maxPdfBytes, files: 1 },
    fileFilter(req, file, cb) {
        if (file.mimetype !== 'application/pdf') {
            return cb(new LLMError('Only PDF files are allowed.', 400, 'BAD_FILE_TYPE'));
        }
        cb(null, true);
    }
});

const imageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: limits.maxImageBytes, files: 1 },
    fileFilter(req, file, cb) {
        if (!file.mimetype.startsWith('image/')) {
            return cb(new LLMError('Only image files are allowed.', 400, 'BAD_FILE_TYPE'));
        }
        cb(null, true);
    }
});

// Simple per-user limit so one account cannot burn through the Hugging Face quota.
const WINDOW_MS = 60_000;
const MAX_CALLS_PER_WINDOW = 10;
const recentCalls = new Map();

setInterval(() => {
    const cutoff = Date.now() - WINDOW_MS;
    for (const [userId, times] of recentCalls) {
        const fresh = times.filter((t) => t > cutoff);
        if (fresh.length === 0) recentCalls.delete(userId);
        else recentCalls.set(userId, fresh);
    }
}, WINDOW_MS).unref();

function limitLLMCalls(req, res, next) {
    const now = Date.now();
    const recent = (recentCalls.get(req.user.id) || []).filter((t) => now - t < WINDOW_MS);
    if (recent.length >= MAX_CALLS_PER_WINDOW) {
        return res.status(429).json({ message: 'Too many AI requests. Please wait a minute and try again.' });
    }
    recent.push(now);
    recentCalls.set(req.user.id, recent);
    next();
}

// Runs multer and answers upload problems with clear JSON messages.
function receiveFile(upload, maxBytes) {
    const handler = upload.single('file');
    return (req, res, next) => {
        handler(req, res, (err) => {
            if (!err) return next();
            if (err instanceof multer.MulterError) {
                if (err.code === 'LIMIT_FILE_SIZE') {
                    const mb = Math.round(maxBytes / 1024 / 1024);
                    return res.status(413).json({ message: `File is too large (max ${mb} MB).` });
                }
                return res.status(400).json({ message: 'Invalid upload. Send one file in the "file" field.' });
            }
            if (err instanceof LLMError) {
                return res.status(err.status).json({ message: err.message, code: err.code });
            }
            return res.status(400).json({ message: 'Upload failed.' });
        });
    };
}

function cleanText(value, max) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

async function runTool(res, toolName, input) {
    try {
        const result = await llm.runTool(toolName, input);
        return res.status(200).json({ message: 'Done', result });
    } catch (err) {
        if (err instanceof LLMError) {
            return res.status(err.status).json({ message: err.message, code: err.code });
        }
        console.error(`LLM tool "${toolName}" failed:`, err);
        return res.status(500).json({ message: 'The AI tool failed unexpectedly.' });
    }
}

// Which tools exist and whether Hugging Face is configured
router.get('/tools', requireAuth, (req, res) => {
    res.status(200).json({ tools: llm.listTools(), status: llm.status() });
});

// Upload a PDF -> read its text -> evaluate it
router.post(
    '/pdf/evaluate',
    requireAuth,
    limitLLMCalls,
    receiveFile(pdfUpload, limits.maxPdfBytes),
    (req, res) => {
        if (!req.file) {
            return res.status(400).json({ message: 'Attach a PDF in the "file" field.' });
        }
        return runTool(res, 'pdf_evaluator', {
            buffer: req.file.buffer,
            filename: req.file.originalname,
            title: cleanText(req.body?.title, 120),
            focus: cleanText(req.body?.focus, 300)
        });
    }
);

// Upload an image -> describe it in text
router.post(
    '/image/describe',
    requireAuth,
    limitLLMCalls,
    receiveFile(imageUpload, limits.maxImageBytes),
    (req, res) => {
        if (!req.file) {
            return res.status(400).json({ message: 'Attach an image in the "file" field.' });
        }
        return runTool(res, 'image_to_text', {
            buffer: req.file.buffer,
            filename: req.file.originalname
        });
    }
);

export default router;
