import { LLMError } from '../errors.js';

// fetch with a timeout and friendly errors. `provider` is only used in messages.
export async function timedFetch(url, init, timeoutMs, provider) {
    try {
        return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
        if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
            throw new LLMError(`${provider} took too long to respond.`, 504, 'PROVIDER_TIMEOUT');
        }
        throw new LLMError(`Could not reach ${provider}.`, 502, 'PROVIDER_UNREACHABLE');
    }
}

export async function readErrorDetail(res) {
    try {
        const body = await res.json();
        const detail = body?.error?.message || body?.error || body?.message || '';
        return typeof detail === 'string' ? detail : JSON.stringify(detail);
    } catch {
        return '';
    }
}
