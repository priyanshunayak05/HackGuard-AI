import apiClient from './api';

// Model calls can be slow (cold starts), so uploads get a longer timeout than the default.
const UPLOAD_TIMEOUT_MS = 120000;

function buildForm(file, fields = {}) {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value) form.append(key, value);
  });
  form.append('file', file);
  return form;
}

const uploadConfig = {
  headers: { 'Content-Type': 'multipart/form-data' },
  timeout: UPLOAD_TIMEOUT_MS,
};

// Which tools exist and whether Groq / Hugging Face are configured
export function getLLMStatus() {
  return apiClient.get('/llm/tools');
}

// Upload a PDF -> text is read and evaluated
export function evaluatePdf(file, { title, focus } = {}) {
  return apiClient.post('/llm/pdf/evaluate', buildForm(file, { title, focus }), uploadConfig);
}

// Upload an image -> described in text
export function describeImage(file) {
  return apiClient.post('/llm/image/describe', buildForm(file), uploadConfig);
}
