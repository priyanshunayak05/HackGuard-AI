// LLM framework entry point.
// Routes talk only to `llm`; tools and providers stay behind it.
//   - Groq          -> text LLM (chat, PDF evaluation)
//   - Hugging Face  -> image-to-text
import { ToolRegistry } from './toolRegistry.js';
import { getLLMConfig } from './config.js';
import { chatCompletion, hasGroqKey } from './providers/groq.js';
import { hasHuggingFaceToken } from './providers/huggingface.js';
import pdfEvaluatorTool from './tools/pdfEvaluatorTool.js';
import imageToTextTool from './tools/imageToTextTool.js';

const tools = new ToolRegistry();
tools.register(pdfEvaluatorTool).register(imageToTextTool);

export const llm = {
    tools,

    // Plain chat with the Groq model: llm.chat([{ role, content }])
    chat: (messages, options) => chatCompletion(messages, options),

    runTool: (name, input, context) => tools.run(name, input, context),

    listTools: () => tools.list(),

    status: () => {
        const cfg = getLLMConfig();
        return {
            groqConfigured: hasGroqKey(),
            huggingFaceConfigured: hasHuggingFaceToken(),
            textModel: cfg.groqModel,
            imageModel: cfg.imageModels.join(', ') || 'auto-detected'
        };
    }
};

export default llm;
