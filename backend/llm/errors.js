// Error type for everything in the llm/ folder. Routes turn it into an HTTP response.
export class LLMError extends Error {
    constructor(message, status = 500, code = 'LLM_ERROR') {
        super(message);
        this.name = 'LLMError';
        this.status = status;
        this.code = code;
    }
}
