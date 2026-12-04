import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Always load backend/.env, whatever folder the server was started from
// (e.g. `node backend/main.js` from the project root). Existing variables are not overridden.
const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');
dotenv.config({ path: envPath, quiet: true });
console.log(
    `[LLM] .env: ${envPath} | GROQ_API_KEY ${process.env.GROQ_API_KEY ? 'found' : 'MISSING'} | HF_TOKEN ${
        process.env.HF_TOKEN || process.env.HUGGINGFACE_API_KEY ? 'found' : 'missing'
    }`
);

// LLM settings, read from environment variables each time so .env changes are picked up on restart.
function positiveNumber(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function getLLMConfig() {
    return {
        // Groq: text LLM (PDF evaluation, chat)
        groqApiKey: process.env.GROQ_API_KEY || '',
        groqChatUrl: process.env.GROQ_CHAT_URL || 'https://api.groq.com/openai/v1/chat/completions',
        groqModel: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
        groqTimeoutMs: positiveNumber(process.env.GROQ_TIMEOUT_MS, 30000),
        // Groq vision model, used for images when Hugging Face cannot be used
        groqVisionModel: process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b',
        // Which provider reads images: "auto" (Hugging Face first, Groq as backup), "huggingface" or "groq"
        imageProvider: ['auto', 'huggingface', 'groq'].includes((process.env.IMAGE_PROVIDER || '').toLowerCase())
            ? process.env.IMAGE_PROVIDER.toLowerCase()
            : 'auto',

        // Hugging Face: image-to-text
        hfToken: process.env.HF_TOKEN || process.env.HUGGINGFACE_API_KEY || '',
        imageChatUrl: process.env.HF_IMAGE_CHAT_URL || 'https://router.huggingface.co/v1/chat/completions',
        imageModelsUrl: process.env.HF_MODELS_URL || 'https://router.huggingface.co/v1/models',
        // Optional: your preferred vision models, comma separated. Tried first. Leave unset to auto-detect.
        imageModels: (process.env.HF_IMAGE_MODEL || '')
            .split(',')
            .map((name) => name.trim())
            .filter(Boolean),
        hfTimeoutMs: positiveNumber(process.env.HF_TIMEOUT_MS, 60000),

        // Upload limits
        maxPdfBytes: positiveNumber(process.env.LLM_MAX_PDF_MB, 10) * 1024 * 1024,
        maxImageBytes: positiveNumber(process.env.LLM_MAX_IMAGE_MB, 8) * 1024 * 1024,

        // How much PDF text is sent to the model
        maxPdfChars: positiveNumber(process.env.LLM_MAX_PDF_CHARS, 12000),

        // Total size of the text sent to the scoring agent
        agentMaxInputChars: positiveNumber(process.env.LLM_AGENT_MAX_INPUT_CHARS, 18000)
    };
}
