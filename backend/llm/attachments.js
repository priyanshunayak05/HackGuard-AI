// Runs the PDF and image tools on files a team uploads with a submission,
// and saves / loads the tool results. The uploaded files themselves are not stored.
import llm from './index.js';
import { LLMError } from './errors.js';

const MAX_IMAGES = 5;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function stamp() {
    return new Date().toISOString().split('T')[1].slice(0, 8);
}

function friendlyError(err, toolName) {
    if (err instanceof LLMError) return err.message;
    console.error(`Attachment tool "${toolName}" failed:`, err);
    return 'Could not process this file.';
}

// Hugging Face models can need a few seconds to wake up; retry once.
async function runToolWithRetry(toolName, input) {
    try {
        return await llm.runTool(toolName, input);
    } catch (err) {
        if (err instanceof LLMError && err.code === 'HF_MODEL_LOADING') {
            await wait(6000);
            return llm.runTool(toolName, input);
        }
        throw err;
    }
}

/**
 * uploads = { pdf: [file], images: [file, ...] } as produced by multer.
 * Returns a list of { kind, fileName, mimeType, sizeBytes, status, error, result }.
 * A file that cannot be processed is recorded as failed; it never stops the submission.
 */
export async function runAttachmentTools(uploads, { title = '', onLog = () => {} } = {}) {
    const log = (message) => {
        try { onLog(`[${stamp()}] ${message}`); } catch { /* ignore listener errors */ }
    };

    const items = [];
    const pdf = uploads?.pdf?.[0];
    const images = (uploads?.images || []).slice(0, MAX_IMAGES);

    if (pdf) {
        log(`[PDF-TOOL] Reading "${pdf.originalname}" (${Math.round(pdf.size / 1024)} KB)...`);
        try {
            const result = await runToolWithRetry('pdf_evaluator', {
                buffer: pdf.buffer,
                filename: pdf.originalname,
                title
            });
            items.push({
                kind: 'pdf',
                fileName: pdf.originalname,
                mimeType: 'application/pdf',
                sizeBytes: pdf.size,
                status: 'processed',
                error: null,
                result
            });
            log(`[PDF-TOOL] Read ${result.file.words} words from ${result.file.pages} page(s). Tool score ${result.evaluation.overallScore}/100 (${result.mode}).`);
        } catch (err) {
            const message = friendlyError(err, 'pdf_evaluator');
            items.push({
                kind: 'pdf',
                fileName: pdf.originalname,
                mimeType: 'application/pdf',
                sizeBytes: pdf.size,
                status: 'failed',
                error: message,
                result: {}
            });
            log(`[PDF-TOOL] [WARN] ${message}`);
        }
    }

    for (const image of images) {
        log(`[IMAGE-TOOL] Describing "${image.originalname}" (${Math.round(image.size / 1024)} KB)...`);
        try {
            const result = await runToolWithRetry('image_to_text', {
                buffer: image.buffer,
                filename: image.originalname
            });
            items.push({
                kind: 'image',
                fileName: image.originalname,
                mimeType: result.file.mimeType,
                sizeBytes: image.size,
                status: 'processed',
                error: null,
                result
            });
            log(`[IMAGE-TOOL] ${image.originalname}: ${result.caption}`);
        } catch (err) {
            const message = friendlyError(err, 'image_to_text');
            items.push({
                kind: 'image',
                fileName: image.originalname,
                mimeType: image.mimetype,
                sizeBytes: image.size,
                status: 'failed',
                error: message,
                result: {}
            });
            log(`[IMAGE-TOOL] [WARN] ${image.originalname}: ${message}`);
        }
    }

    return items;
}

// A new upload of a kind (pdf / image) replaces the stored results of that kind.
export async function replaceAttachments(client, submissionId, items) {
    const kinds = [...new Set(items.map((item) => item.kind))];
    if (kinds.length === 0) return;

    await client.query(
        `DELETE FROM submission_attachments WHERE submission_id = $1 AND kind = ANY($2::text[])`,
        [submissionId, kinds]
    );

    for (const item of items) {
        await client.query(
            `INSERT INTO submission_attachments
                (submission_id, kind, file_name, mime_type, size_bytes, status, error_message, result)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [
                submissionId,
                item.kind,
                String(item.fileName).slice(0, 255),
                item.mimeType || null,
                item.sizeBytes || 0,
                item.status,
                item.error,
                JSON.stringify(item.result || {})
            ]
        );
    }
}

export async function loadAttachments(db, submissionId) {
    const res = await db.query(
        `SELECT id, kind, file_name, mime_type, size_bytes, status, error_message, result, created_at
         FROM submission_attachments
         WHERE submission_id = $1
         ORDER BY kind ASC, id ASC`,
        [submissionId]
    );
    return res.rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        fileName: row.file_name,
        mimeType: row.mime_type,
        sizeBytes: row.size_bytes,
        status: row.status,
        error: row.error_message,
        result: row.result || {},
        createdAt: row.created_at
    }));
}
