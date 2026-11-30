import { getLLMConfig } from '../config.js';
import { LLMError } from '../errors.js';
import { timedFetch, readErrorDetail } from './http.js';
import { IMAGE_PROMPT, cleanDescription, readContent } from './imageText.js';

export function hasGroqKey() {
    return Boolean(getLLMConfig().groqApiKey);
}

function requireKey(cfg) {
    if (!cfg.groqApiKey) {
        throw new LLMError(
            'Groq API key is not configured. Set GROQ_API_KEY in backend/.env and restart the server.',
            503,
            'GROQ_KEY_MISSING'
        );
    }
    return cfg.groqApiKey;
}

function errorForStatus(res, detail) {
    if (res.status === 401 || res.status === 403) {
        return new LLMError('Groq rejected the API key. Check GROQ_API_KEY in backend/.env.', 502, 'GROQ_AUTH');
    }
    if (res.status === 429) {
        return new LLMError('Groq rate limit reached. Try again shortly.', 429, 'GROQ_RATE_LIMIT');
    }
    const suffix = detail ? `: ${detail.slice(0, 200)}` : '';
    return new LLMError(`Groq request failed (HTTP ${res.status})${suffix}`, 502, 'GROQ_ERROR');
}

async function groqRequest(body) {
    const cfg = getLLMConfig();
    const key = requireKey(cfg);

    const res = await timedFetch(
        cfg.groqChatUrl,
        {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${key}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(body)
        },
        cfg.groqTimeoutMs,
        'Groq'
    );

    if (!res.ok) {
        throw errorForStatus(res, await readErrorDetail(res));
    }
    return res.json();
}

/**
 * Chat completion through Groq's OpenAI-compatible API.
 * Set `json: true` to force a JSON object reply. Returns { text, model }.
 */
export async function chatCompletion(messages, { model, maxTokens = 900, temperature = 0.2, json = false } = {}) {
    const cfg = getLLMConfig();
    const usedModel = model || cfg.groqModel;

    const body = {
        model: usedModel,
        messages,
        max_completion_tokens: maxTokens,
        temperature
    };
    if (json) {
        body.response_format = { type: 'json_object' };
    }

    const data = await groqRequest(body);
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) {
        throw new LLMError('Groq returned an empty answer.', 502, 'GROQ_EMPTY');
    }
    return { text: text.trim(), model: usedModel };
}

/**
 * Image-to-text through a Groq vision model. Used when Hugging Face cannot be used.
 * `buffer` is the raw image bytes. Returns { text, model }.
 */
export async function describeImage(buffer, mimeType, { model } = {}) {
    const cfg = getLLMConfig();
    const usedModel = model || cfg.groqVisionModel;
    const dataUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;

    const data = await groqRequest({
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
        max_completion_tokens: 400,
        temperature: 0.2
    });

    const text = cleanDescription(readContent(data));
    if (!text) {
        throw new LLMError('The Groq vision model returned no text.', 502, 'GROQ_EMPTY');
    }
    return { text, model: usedModel };
}
