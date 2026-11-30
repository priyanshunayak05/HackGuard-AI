import { imageToText as huggingFaceImageToText } from '../providers/huggingface.js';
import { describeImage as groqDescribeImage, hasGroqKey } from '../providers/groq.js';
import { getLLMConfig } from '../config.js';
import { LLMError } from '../errors.js';

// Check the real file signature instead of trusting the browser's content type.
function sniffImageType(b) {
    if (!Buffer.isBuffer(b) || b.length < 12) return null;
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b.subarray(0, 4).toString('latin1') === 'GIF8') return 'image/gif';
    if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
    return null;
}

// After a problem that will not fix itself soon (no credits, bad token), skip Hugging Face for a while
// instead of failing on every image first.
const HF_PAUSE_MS = 10 * 60 * 1000;
const HF_PAUSE_CODES = ['HF_CREDITS', 'HF_AUTH'];
let huggingFacePausedUntil = 0;

async function describe(buffer, mimeType) {
    const { imageProvider } = getLLMConfig();

    if (imageProvider === 'groq') {
        const result = await groqDescribeImage(buffer, mimeType);
        return { provider: 'groq', ...result, note: null };
    }

    const paused = imageProvider === 'auto' && Date.now() < huggingFacePausedUntil;
    let huggingFaceError = null;

    if (!paused) {
        try {
            const result = await huggingFaceImageToText(buffer, mimeType);
            return { provider: 'huggingface', ...result, note: null };
        } catch (err) {
            if (!(err instanceof LLMError)) throw err;
            // Only "auto" falls back, and only when a Groq key exists.
            if (imageProvider === 'huggingface' || !hasGroqKey()) throw err;
            if (HF_PAUSE_CODES.includes(err.code)) huggingFacePausedUntil = Date.now() + HF_PAUSE_MS;
            huggingFaceError = err;
        }
    }

    if (!hasGroqKey()) {
        throw new LLMError('Hugging Face is unavailable and no GROQ_API_KEY is set for the backup.', 503, 'IMAGE_NO_PROVIDER');
    }

    const result = await groqDescribeImage(buffer, mimeType);
    return {
        provider: 'groq',
        ...result,
        note: huggingFaceError
            ? `Hugging Face could not be used (${huggingFaceError.message}), so Groq read this image.`
            : 'Hugging Face is paused (no credits or an invalid token), so Groq read this image.'
    };
}

export default {
    name: 'image_to_text',
    description:
        'Describes an uploaded image in words (including visible text) with a Hugging Face vision model, falling back to a Groq vision model.',
    input: {
        buffer: 'Image file bytes: PNG, JPEG, WebP or GIF (required)',
        filename: 'Original file name (optional)'
    },

    async run({ buffer, filename = 'image' }) {
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
            throw new LLMError('The uploaded file is empty.', 400, 'EMPTY_FILE');
        }

        const mimeType = sniffImageType(buffer);
        if (!mimeType) {
            throw new LLMError('Unsupported image. Upload a PNG, JPEG, WebP or GIF file.', 400, 'BAD_IMAGE');
        }

        const { text, model, provider, note } = await describe(buffer, mimeType);

        return {
            tool: 'image_to_text',
            file: {
                name: String(filename).slice(0, 200),
                sizeBytes: buffer.length,
                mimeType
            },
            provider,
            model,
            note,
            caption: text
        };
    }
};
