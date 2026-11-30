import apiClient from './api.js';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

export async function submitProject(data) {
  const res = await apiClient.post('/submissions', data);
  return res.submission || res;
}

/**
 * Submit project and stream live sandbox terminal logs via SSE.
 * `data` may include pdfFile (File) and imageFiles (File[]); then it is sent as a multipart form.
 */
export async function submitProjectStream(data, { onLog } = {}) {
  const token = localStorage.getItem('hackguard_token');
  const { pdfFile = null, imageFiles = [], ...fields } = data;
  const hasFiles = Boolean(pdfFile) || imageFiles.length > 0;

  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  let body;

  if (hasFiles) {
    // The browser sets the multipart Content-Type (with its boundary) itself.
    body = new FormData();
    Object.entries(fields).forEach(([key, value]) => body.append(key, value ?? ''));
    if (pdfFile) body.append('pdf', pdfFile);
    imageFiles.forEach((file) => body.append('images', file));
  } else {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(fields);
  }

  const response = await fetch(`${API_BASE}/submissions/stream`, {
    method: 'POST',
    headers,
    body,
  });

  if (!response.ok) {
    let errMsg = `HTTP ${response.status}`;
    try {
      const json = await response.json();
      errMsg = json.message || errMsg;
    } catch { /* ignore */ }
    throw new Error(errMsg);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream')) {
    const json = await response.json();
    return json.submission || json;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalSubmission = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() || '';

    for (const chunk of chunks) {
      const line = chunk.trim();
      if (!line.startsWith('data:')) continue;
      const payload = JSON.parse(line.slice(5).trim());
      if (payload.type === 'log' && onLog) {
        onLog(payload.line);
      } else if (payload.type === 'error') {
        throw new Error(payload.message || 'Evaluation failed');
      } else if (payload.type === 'done') {
        finalSubmission = payload.submission;
      }
    }
  }

  return finalSubmission;
}

export async function getMySubmissions() {
  const res = await apiClient.get('/submissions/my');
  return res.submissions || [];
}

export async function getSubmissionDetail(submissionId) {
  return apiClient.get(`/submissions/${submissionId}`);
}

export async function getHackathonSubmissions(hackathonId) {
  const res = await apiClient.get(`/submissions/hackathon/${hackathonId}`);
  return res.submissions || [];
}

export async function reEvaluateSubmission(submissionId) {
  const res = await apiClient.post(`/submissions/${submissionId}/re-evaluate`);
  return res.submission || res;
}

export async function updateSubmissionScores(submissionId, data) {
  const res = await apiClient.put(`/submissions/${submissionId}/scores`, data);
  return res.submission || res;
}

export async function publishSubmission(submissionId) {
  return apiClient.post(`/submissions/${submissionId}/publish`);
}

export async function unpublishSubmission(submissionId) {
  return apiClient.post(`/submissions/${submissionId}/unpublish`);
}

export async function publishHackathonResults(hackathonId) {
  return apiClient.post(`/submissions/hackathon/${hackathonId}/publish`);
}

export async function getHackathonLeaderboard(hackathonId) {
  return apiClient.get(`/submissions/hackathon/${hackathonId}/leaderboard`);
}

export async function getHackathonPlagiarism(hackathonId) {
  return apiClient.get(`/submissions/hackathon/${hackathonId}/plagiarism`);
}

const submissionService = {
  submitProject,
  submitProjectStream,
  getMySubmissions,
  getSubmissionDetail,
  getHackathonSubmissions,
  getHackathonPlagiarism,
  reEvaluateSubmission,
  updateSubmissionScores,
  publishHackathonResults,
  publishSubmission,
  unpublishSubmission,
  getHackathonLeaderboard,
};

export default submissionService;
