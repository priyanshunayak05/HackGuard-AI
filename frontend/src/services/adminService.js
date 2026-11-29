import apiClient from './api.js';

// Admin-only endpoints

export async function getDashboardStats() {
  const res = await apiClient.get('/admin/stats');
  return res.stats || res;
}

export async function getParticipants(params = {}) {
  const res = await apiClient.get('/admin/participants', { params });
  return res.participants || res;
}

export async function getAllTeams(params = {}) {
  const res = await apiClient.get('/admin/teams', { params });
  return res.teams || res;
}

export async function getAllEnrollments(params = {}) {
  const res = await apiClient.get('/admin/enrollments', { params });
  return res.enrollments || res;
}

const adminService = {
  getDashboardStats,
  getParticipants,
  getAllTeams,
  getAllEnrollments,
};

export default adminService;
