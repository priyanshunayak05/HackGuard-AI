import { getLLMConfig } from '../config.js';
import { LLMError } from '../errors.js';
import { timedFetch, readErrorDetail } from './http.js';
import { IMAGE_PROMPT, cleanDescription, readContent } from './imageText.js';

// Hugging Face is used only for image-to-text. Text LLM calls go through Groq.
//
// Image reading uses an image-text-to-text (vision) model through the Hugging Face router's
// chat completions endpoint. Which models work depends on the providers enabled for your
// account, so the tool asks the router which vision models are live and tries them in order.

// Used after the configured and discovered models.
const DEFAULT_VISION_MODELS = ['Qwen/Qwen2.5-VL-3B-Instruct', 'zai-org/GLM-4.5V'];

const MAX_ATTEMPTS = 6;
const DISCOVERY_TTL_MS = 10 * 60 * 1000;
const DISCOVERY_RETRY_MS = 60 * 1000;

let discovery = { expiresAt: 0, ids: [] };

export function hasHuggingFaceToken() {
    return Boolean(getLLMConfig().hfToken);
}

function errorForStatus(res, detail) {
    if (res.status === 401 || res.status === 403) {
        return new LLMError(
            'Hugging Face rejected the token. Check that HF_TOKEN is valid and has permission to call Inference Providers.',
            502,
            'HF_AUTH'
        );
    }
    if (res.status === 402) {
        return new LLMError('Hugging Face Inference credits are used up for this account.', 502, 'HF_CREDITS');
    }
    if (res.status === 429) {
        return new LLMError('Hugging Face rate limit reached. Try again shortly.', 429, 'HF_RATE_LIMIT');
    }
    if (res.status === 503) {
        return new LLMError('The Hugging Face model is still loading. Try again in a few seconds.', 503, 'HF_MODEL_LOADING');
    }
    const suffix = detail ? `: ${detail.slice(0, 200)}` : '';
    return new LLMError(`Hugging Face request failed (HTTP ${res.status})${suffix}`, 502, 'HF_ERROR');
}

// Asks the router for models that accept images and have at least one live provider, fastest first.
// A failure here is not fatal: the configured and default models are still tried.
async function discoverVisionModels(cfg) {
    if (Date.now() < discovery.expiresAt) return discovery.ids;

    try {
        const res = await timedFetch(
            cfg.imageModelsUrl,
            { headers: { Authorization: `Bearer ${cfg.hfToken}`, Accept: 'application/json' } },
            15000,
            'Hugging Face'
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        const models = Array.isArray(data?.data) ? data.data : [];
        const ids = models
            .map((m) => {
                const acceptsImages =
                    Array.isArray(m?.architecture?.input_modalities) && m.architecture.input_modalities.includes('image');
                const live = (Array.isArray(m?.providers) ? m.providers : []).filter((p) => p?.status === 'live');
                if (!m?.id || !acceptsImages || live.length === 0) return null;
                const latencies = live.map((p) => p.first_token_latency_ms).filter(Number.isFinite);
                return { id: m.id, latency: latencies.length ? Math.min(...latencies) : Infinity };
            })
            .filter(Boolean)
            .sort((a, b) => a.latency - b.latency)
            .map((m) => m.id)
            .slice(0, MAX_ATTEMPTS);

        discovery = { expiresAt: Date.now() + DISCOVERY_TTL_MS, ids };
    } catch {
        discovery = { expiresAt: Date.now() + DISCOVERY_RETRY_MS, ids: [] };
    }
    return discovery.ids;
}

/**
 * Image-to-text through a Hugging Face vision (image-text-to-text) model.
 * `buffer` is the raw image bytes. Order tried: HF_IMAGE_MODEL, models the router reports as live
 * for vision, then built-in defaults. Returns { text, model }.
 */
export async function imageToText(buffer, mimeType, { model } = {}) {
    const cfg = getLLMConfig();
    if (!cfg.hfToken) {
        throw new LLMError(
            'Hugging Face token is not configured. Set HF_TOKEN in backend/.env and restart the server.',
            503,
            'HF_TOKEN_MISSING'
        );
    }

    const candidates = model
        ? [model]
        : [...new Set([...cfg.imageModels, ...(await discoverVisionModels(cfg)), ...DEFAULT_VISION_MODELS])].slice(
              0,
              MAX_ATTEMPTS
          );

    const dataUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;
    const tried = [];
    let lastError = null;

    for (const usedModel of candidates) {
        tried.push(usedModel);

        const res = await timedFetch(
            cfg.imageChatUrl,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${cfg.hfToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: usedModel,
                    messages: [
                        {
                            role: 'user',
                            content: [
                                { type: 'text', text: IMAGE_PROMPT },
                                { type: 'image_url', image_url: { url: dataUrl } }
                            ]
                        }
                    ],
                    max_tokens: 300,
                    temperature: 0.2
                })
            },
            cfg.hfTimeoutMs,
            'Hugging Face'
        );

        if (!res.ok) {
            const err = errorForStatus(res, await readErrorDetail(res));
            // Wrong token, no credits or rate limit: another model will not help.
            if (['HF_AUTH', 'HF_CREDITS', 'HF_RATE_LIMIT'].includes(err.code)) throw err;
            lastError = err;
            continue;
        }

        const text = cleanDescription(readContent(await res.json()));
        if (text) {
            return { text, model: usedModel };
        }
        lastError = new LLMError('The image model returned no text.', 502, 'HF_EMPTY');
    }

    if (lastError?.code === 'HF_MODEL_LOADING') throw lastError;

    throw new LLMError(
        `No Hugging Face vision model worked for your account (tried: ${tried.join(', ') || 'none'}). ` +
            'Enable more providers at huggingface.co/settings/inference-providers, or set HF_IMAGE_MODEL in backend/.env ' +
            `to a vision model you can use. Last error: ${lastError?.message || 'unknown'}`,
        502,
        'HF_NO_VISION_MODEL'
    );
}
