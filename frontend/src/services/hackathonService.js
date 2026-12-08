import apiClient from './api.js';

// All hackathon-related API calls
// Note: apiClient already unwraps response.data, so we extract the nested key here.

export async function getAllHackathons(params = {}) {
  const res = await apiClient.get('/hackathons', { params });
  return res.hackathons || res;
}

export async function getHackathonById(id) {
  const res = await apiClient.get(`/hackathons/${id}`);
  return res.hackathon || res;
}

export async function getMyHackathons(params = {}) {
  const res = await apiClient.get('/hackathons/admin/created-by-me', { params });
  return res.hackathons || res;
}

export async function createHackathon(data) {
  const res = await apiClient.post('/hackathons', data);
  return res.hackathon || res;
}

export async function editHackathon(id, data) {
  const res = await apiClient.put(`/hackathons/${id}`, data);
  return res.hackathon || res;
}

export async function updatePublishedStatus(id, publishedStatus) {
  // PUT instead of PATCH: some browser extensions/proxies strip PATCH from the CORS preflight
  return apiClient.put(`/hackathons/${id}/status`, { publishedStatus });
}

export async function deleteHackathon(id) {
  return apiClient.delete(`/hackathons/${id}`);
}

export async function getHackathonRegistrations(hackathonId) {
  const res = await apiClient.get(`/hackathons/${hackathonId}/registrations`);
  return res.registrations || res;
}

// Evaluation Criteria
export async function getCriteria(hackathonId) {
  const res = await apiClient.get(`/hackathons/${hackathonId}/criteria`);
  return res.criteria || res;
}

export async function addCriterion(hackathonId, data) {
  const res = await apiClient.post(`/hackathons/${hackathonId}/criteria`, data);
  return res.criterion || res;
}

export async function updateCriterion(hackathonId, criterionId, data) {
  const res = await apiClient.put(`/hackathons/${hackathonId}/criteria/${criterionId}`, data);
  return res.criterion || res;
}

export async function deleteCriterion(hackathonId, criterionId) {
  return apiClient.delete(`/hackathons/${hackathonId}/criteria/${criterionId}`);
}

// Default export for pages that import hackathonService as default
const hackathonService = {
  getAllHackathons,
  getHackathonById,
  getMyHackathons,
  createHackathon,
  editHackathon,
  updatePublishedStatus,
  deleteHackathon,
  getHackathonRegistrations,
  getCriteria,
  addCriterion,
  updateCriterion,
  deleteCriterion,
};

export default hackathonService;
