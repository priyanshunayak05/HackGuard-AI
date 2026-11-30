import apiClient from './api.js';

export async function createTeam(data) {
  const res = await apiClient.post('/teams', data);
  return res.team || res;
}

export async function getMyTeams() {
  const res = await apiClient.get('/teams/my-teams');
  return res.teams || [];
}

export async function browseTeams(params = {}) {
  const res = await apiClient.get('/teams/browse', { params });
  return res.teams || [];
}

export async function requestToJoinTeam(teamId, message = '') {
  return apiClient.post(`/teams/${teamId}/join-request`, { message });
}

export async function respondToJoinRequest(teamId, requestId, action) {
  return apiClient.post(`/teams/${teamId}/join-requests/${requestId}/respond`, { action });
}

export async function getTeamById(teamId) {
  const res = await apiClient.get(`/teams/${teamId}`);
  return res.team || res;
}

export async function inviteMember(teamId, email) {
  return apiClient.post(`/teams/${teamId}/invite`, { email });
}

export async function cancelInvitation(teamId, inviteId) {
  return apiClient.delete(`/teams/${teamId}/invite/${inviteId}`);
}

export async function enrollTeam(teamId, hackathonId) {
  return apiClient.post(`/teams/${teamId}/enroll/${hackathonId}`);
}

export async function removeMember(teamId, userId) {
  return apiClient.delete(`/teams/${teamId}/members/${userId}`);
}

export async function deleteTeam(teamId) {
  return apiClient.delete(`/teams/${teamId}`);
}

export async function getMyInvitations() {
  const res = await apiClient.get('/teams/invitations');
  return res.invitations || [];
}

export async function acceptInvitation(token) {
  return apiClient.post(`/teams/invitations/${token}/accept`);
}

export async function rejectInvitation(token) {
  return apiClient.post(`/teams/invitations/${token}/reject`);
}

export async function acceptInvitationById(inviteId) {
  return apiClient.post(`/teams/invitations/${inviteId}/accept-by-id`);
}

export async function rejectInvitationById(inviteId) {
  return apiClient.post(`/teams/invitations/${inviteId}/reject-by-id`);
}

const teamService = {
  createTeam,
  getMyTeams,
  browseTeams,
  requestToJoinTeam,
  respondToJoinRequest,
  getTeamById,
  inviteMember,
  cancelInvitation,
  enrollTeam,
  removeMember,
  deleteTeam,
  getMyInvitations,
  acceptInvitation,
  rejectInvitation,
  acceptInvitationById,
  rejectInvitationById,
};

export default teamService;
