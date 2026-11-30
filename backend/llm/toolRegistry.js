import { LLMError } from './errors.js';

/**
 * Holds the tools the LLM framework can run.
 *
 * A tool is a plain object:
 *   { name, description, input, run(input, context) }
 */
export class ToolRegistry {
    #tools = new Map();

    register(tool) {
        if (!tool || typeof tool.name !== 'string' || typeof tool.run !== 'function') {
            throw new Error('A tool needs a string "name" and a run() function.');
        }
        if (this.#tools.has(tool.name)) {
            throw new Error(`Tool "${tool.name}" is already registered.`);
        }
        this.#tools.set(tool.name, tool);
        return this;
    }

    has(name) {
        return this.#tools.has(name);
    }

    list() {
        return [...this.#tools.values()].map(({ name, description = '', input = {} }) => ({
            name,
            description,
            input
        }));
    }

    async run(name, input = {}, context = {}) {
        const tool = this.#tools.get(name);
        if (!tool) {
            throw new LLMError(`Unknown tool: ${name}`, 404, 'UNKNOWN_TOOL');
        }
        return tool.run(input, context);
    }
}
