// Shared by the image-to-text providers (Hugging Face and Groq).

export const IMAGE_PROMPT =
    'Describe this image in 2 to 3 sentences. If it shows an app screen, website, diagram or document, ' +
    'say what it shows and read out any important visible text. Reply with the description only.';

// Some vision models wrap their answer in reasoning or box tags. Keep only the description.
export function cleanDescription(text) {
    return text
        .replace(/<think>[\s\S]*?<\/think>/gi, '')
        .replace(/<\|begin_of_box\|>|<\|end_of_box\|>/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

// Text of an OpenAI-style chat completion reply.
export function readContent(data) {
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
        return content.map((part) => (typeof part?.text === 'string' ? part.text : '')).join(' ');
    }
    return '';
}
