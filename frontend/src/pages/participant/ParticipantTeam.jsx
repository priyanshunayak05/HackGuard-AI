import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import teamService from '../../services/teamService';
import hackathonService from '../../services/hackathonService';
import { useToast } from '../../components/common/Toast';
import {
  PlusCircle, Users, Mail, Trophy, X, UserMinus, ChevronDown, ChevronRight,
  Search, UserPlus, CheckCircle, XCircle, AlertCircle, Trash2
} from 'lucide-react';

const inputClass = "w-full px-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white text-graphite focus:outline-none focus:ring-2 focus:ring-signal-blue/30 focus:border-signal-blue transition";

export default function ParticipantTeam() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('my-teams');

  // My Teams state
  const [teams, setTeams] = useState([]);
  const [myInvitations, setMyInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [expandedTeam, setExpandedTeam] = useState(null);
  const [inviteEmail, setInviteEmail] = useState({});
  const [inviting, setInviting] = useState({});
  const [inviteMsg, setInviteMsg] = useState({});
  const [hackathons, setHackathons] = useState([]);
  const [allHackathons, setAllHackathons] = useState([]);
  const [enrolling, setEnrolling] = useState({});
  const [selectedHackathon, setSelectedHackathon] = useState({});
  const [enrollMsg, setEnrollMsg] = useState({});

  // Browse / Find Teams state
  const [browseList, setBrowseList] = useState([]);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterHackathon, setFilterHackathon] = useState('');
  const [requestingTeamId, setRequestingTeamId] = useState(null);

  async function load() {
    setLoading(true);
    setLoadError('');
    try {
      const [t, openH, allH, invs] = await Promise.all([
        teamService.getMyTeams(),
        hackathonService.getAllHackathons({ status: 'registration_open' }).catch(() => []),
        hackathonService.getAllHackathons().catch(() => []),
        teamService.getMyInvitations().catch(() => []),
      ]);
      setTeams(t);
      setHackathons(openH);
      setAllHackathons(allH);
      setMyInvitations(Array.isArray(invs) ? invs.filter((i) => i.status === 'pending') : []);
      setExpandedTeam((prev) => prev ?? (t[0]?.id || null));
    } catch (err) {
      setLoadError(err.message || 'Failed to load teams.');
    } finally {
      setLoading(false);
    }
  }

  async function loadBrowseTeams() {
    setBrowseLoading(true);
    try {
      const list = await teamService.browseTeams({
        search: searchQuery,
        hackathonId: filterHackathon || undefined,
      });
      setBrowseList(list);
    } catch {
      setBrowseList([]);
    } finally {
      setBrowseLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (activeTab === 'find-teams') {
      loadBrowseTeams();
    }
  }, [activeTab, searchQuery, filterHackathon]);

  async function handleInvite(teamId) {
    const email = inviteEmail[teamId]?.trim();
    if (!email) return;
    setInviting((p) => ({ ...p, [teamId]: true }));
    setInviteMsg((p) => ({ ...p, [teamId]: '' }));
    try {
      await teamService.inviteMember(teamId, email);
      setInviteMsg((p) => ({ ...p, [teamId]: `Invitation sent to ${email}` }));
      setInviteEmail((p) => ({ ...p, [teamId]: '' }));
      await load();
    } catch (err) {
      setInviteMsg((p) => ({ ...p, [teamId]: err.message || 'Failed to send invitation.' }));
    } finally {
      setInviting((p) => ({ ...p, [teamId]: false }));
    }
  }

  async function handleCancelInvite(teamId, inviteId) {
    try {
      await teamService.cancelInvitation(teamId, inviteId);
      toast('Invitation cancelled.', 'info');
      await load();
    } catch (err) {
      toast(err.message || 'Failed to cancel invitation.', 'error');
    }
  }

  async function handleRespondJoinRequest(teamId, requestId, action) {
    try {
      const res = await teamService.respondToJoinRequest(teamId, requestId, action);
      toast(res.message || 'Request updated.', 'success');
      await load();
    } catch (err) {
      toast(err.message || 'Failed to respond to request.', 'error');
    }
  }

  async function handleRespondInvite(inviteId, action) {
    try {
      if (action === 'accept') {
        await teamService.acceptInvitationById(inviteId);
        toast('Joined team successfully!', 'success');
      } else {
        await teamService.rejectInvitationById(inviteId);
        toast('Invitation rejected.', 'info');
      }
      await load();
    } catch (err) {
      toast(err.message || 'Failed to respond to invitation.', 'error');
    }
  }

  async function handleEnroll(teamId) {
    const hackathonId = selectedHackathon[teamId];
    if (!hackathonId) return;
    setEnrolling((p) => ({ ...p, [teamId]: true }));
    setEnrollMsg((p) => ({ ...p, [teamId]: '' }));
    try {
      await teamService.enrollTeam(teamId, hackathonId);
      setEnrollMsg((p) => ({ ...p, [teamId]: 'Enrolled successfully!' }));
      setSelectedHackathon((p) => ({ ...p, [teamId]: '' }));
      await load();
    } catch (err) {
      setEnrollMsg((p) => ({ ...p, [teamId]: err.message || 'Enrollment failed.' }));
    } finally {
      setEnrolling((p) => ({ ...p, [teamId]: false }));
    }
  }

  async function handleRemoveMember(teamId, memberId) {
    if (!window.confirm('Remove this member from the team?')) return;
    try {
      await teamService.removeMember(teamId, memberId);
      await load();
    } catch (err) {
      toast(err.message || 'Failed to remove member.', 'error');
    }
  }

  async function handleDeleteTeam(team) {
    if (!window.confirm(`Delete team "${team.name}"? This removes the team, its members, enrollments and any submissions. This cannot be undone.`)) return;
    try {
      await teamService.deleteTeam(team.id);
      toast('Team deleted.', 'success');
      setExpandedTeam(null);
      await load();
    } catch (err) {
      toast(err.message || 'Failed to delete team.', 'error');
    }
  }

  async function handleRequestJoin(teamId) {
    setRequestingTeamId(teamId);
    try {
      const res = await teamService.requestToJoinTeam(teamId);
      toast(res.message || 'Join request sent!', 'success');
      await loadBrowseTeams();
    } catch (err) {
      toast(err.message || 'Failed to send join request.', 'error');
    } finally {
      setRequestingTeamId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header + Create Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-graphite">Teams</h1>
          <p className="text-sm text-muted">Manage your teams, invite members, or search for available teams to join.</p>
        </div>
        <Link
          to="/participant/teams/create"
          className="inline-flex items-center gap-2 px-4 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg hover:bg-signal-blue/90 transition-colors"
        >
          <PlusCircle className="w-4 h-4" /> Create Team
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border-subtle gap-4">
        <button
          onClick={() => setActiveTab('my-teams')}
          className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'my-teams'
              ? 'border-signal-blue text-signal-blue'
              : 'border-transparent text-muted hover:text-graphite'
          }`}
        >
          My Teams ({teams.length})
        </button>
        <button
          onClick={() => setActiveTab('find-teams')}
          className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'find-teams'
              ? 'border-signal-blue text-signal-blue'
              : 'border-transparent text-muted hover:text-graphite'
          }`}
        >
          <Search className="w-3.5 h-3.5" /> Find Available Teams
        </button>
      </div>

      {activeTab === 'my-teams' && (
        <>
          {myInvitations.length > 0 && (
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-2.5">
              <div className="text-xs font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                <Mail className="w-4 h-4" /> Team Invitations Received ({myInvitations.length})
              </div>
              <div className="space-y-2">
                {myInvitations.map((inv) => (
                  <div key={inv.id} className="bg-white border border-border-subtle rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-graphite">{inv.teamName || inv.team_name}</div>
                      <div className="text-xs text-muted">
                        Invited by <strong>{inv.invitedByName || 'Team Leader'}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleRespondInvite(inv.id, 'accept')}
                        className="flex items-center gap-1 px-3 py-1.5 bg-brand-success text-white text-xs font-semibold rounded-lg hover:bg-brand-success/90"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> Accept
                      </button>
                      <button
                        onClick={() => handleRespondInvite(inv.id, 'reject')}
                        className="flex items-center gap-1 px-3 py-1.5 bg-surface-soft text-red-600 border border-red-200 text-xs font-semibold rounded-lg hover:bg-red-50"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {loadError && (
            <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
              <AlertCircle className="w-4 h-4 shrink-0" /> {loadError}
            </div>
          )}

          {loading ? (
            <div className="text-center py-16 text-muted text-sm">Loading teams…</div>
          ) : teams.length === 0 ? (
            <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center">
              <Users className="w-8 h-8 text-muted mx-auto mb-2" />
              <p className="text-muted text-sm mb-3">You are not part of any team yet.</p>
              <div className="flex justify-center gap-3">
                <Link
                  to="/participant/teams/create"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg"
                >
                  <PlusCircle className="w-4 h-4" /> Create your first team
                </Link>
                <button
                  onClick={() => setActiveTab('find-teams')}
                  className="inline-flex items-center gap-2 px-4 py-2 border border-border-subtle text-graphite text-sm font-medium rounded-lg hover:bg-surface-soft"
                >
                  <Search className="w-4 h-4" /> Find a Team
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {teams.map((team) => {
                const isLeader = team.my_role === 'leader';
                const isExpanded = expandedTeam === team.id;
                return (
                  <div key={team.id} className="bg-surface-white border border-border-subtle rounded-xl shadow-subtle overflow-hidden">
                    <button
                      className="w-full flex items-center justify-between px-5 py-4 hover:bg-surface-soft/50 transition-colors text-left"
                      onClick={() => setExpandedTeam(isExpanded ? null : team.id)}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-signal-blue-light flex items-center justify-center">
                          <Users className="w-4 h-4 text-signal-blue" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-graphite text-sm">{team.name}</span>
                            {isLeader && (
                              <span className="text-[11px] bg-signal-blue-light text-signal-blue px-1.5 py-0.5 rounded font-semibold">Leader</span>
                            )}
                            {team.targetHackathonName && (
                              <span className="text-[11px] bg-purple-50 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded font-medium">
                                For: {team.targetHackathonName}
                              </span>
                            )}
                            <span className="text-xs text-muted">· {team.members?.length || 0} member(s)</span>
                          </div>
                          <div className="text-xs text-muted">{team.description || 'No description'}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-signal-blue font-medium">
                        <span className="hidden sm:inline">{isExpanded ? 'Hide' : 'Manage / Invite'}</span>
                        {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-border-subtle px-5 pb-5 pt-4 space-y-5">
                        {/* Members */}
                        <div>
                          <p className="text-xs font-semibold text-muted uppercase tracking-wider mb-2">
                            Members ({team.members?.length || 0})
                          </p>
                          <div className="space-y-1.5">
                            {team.members?.map((m) => (
                              <div key={m.user_id} className="flex items-center justify-between py-1">
                                <div className="flex items-center gap-2 text-sm">
                                  <span className="w-2 h-2 rounded-full bg-signal-blue" />
                                  <span className="text-graphite">{m.name}</span>
                                  <span className="text-muted text-xs">{m.email}</span>
                                  {m.role === 'leader' && (
                                    <span className="text-xs bg-signal-blue-light text-signal-blue px-1.5 py-0.5 rounded font-semibold">Leader</span>
                                  )}
                                </div>
                                {isLeader && m.role !== 'leader' && (
                                  <button
                                    onClick={() => handleRemoveMember(team.id, m.user_id)}
                                    className="p-1 rounded hover:bg-red-50 text-muted hover:text-red-500 transition-colors"
                                    title="Remove member"
                                  >
                                    <UserMinus className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Incoming Join Requests (leader only) */}
                        {isLeader && team.join_requests?.length > 0 && (
                          <div className="bg-blue-50/60 border border-blue-200 rounded-lg p-3 space-y-2">
                            <p className="text-xs font-semibold text-signal-blue uppercase tracking-wider">
                              Incoming Join Requests ({team.join_requests.length})
                            </p>
                            {team.join_requests.map((req) => (
                              <div key={req.id} className="flex items-center justify-between gap-2 bg-white p-2.5 rounded border border-border-subtle text-xs">
                                <div>
                                  <span className="font-semibold text-graphite">{req.user_name}</span>
                                  <span className="text-muted ml-1.5">({req.user_email})</span>
                                  {req.user_institution && <span className="text-muted ml-1.5">· {req.user_institution}</span>}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => handleRespondJoinRequest(team.id, req.id, 'accept')}
                                    className="flex items-center gap-1 px-2.5 py-1 bg-brand-success text-white rounded font-semibold hover:bg-brand-success/90"
                                  >
                                    <CheckCircle className="w-3.5 h-3.5" /> Accept
                                  </button>
                                  <button
                                    onClick={() => handleRespondJoinRequest(team.id, req.id, 'reject')}
                                    className="flex items-center gap-1 px-2.5 py-1 bg-red-50 text-red-600 border border-red-200 rounded font-semibold hover:bg-red-100"
                                  >
                                    <XCircle className="w-3.5 h-3.5" /> Reject
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Invite Section (leader only) */}
                        {isLeader && (
                          <div>
                            <p className="text-xs font-semibold text-muted uppercase tracking-wider mb-2 flex items-center gap-1.5">
                              <Mail className="w-3.5 h-3.5" /> Invite Member by Email
                            </p>
                            <div className="flex gap-2">
                              <input
                                className={inputClass}
                                type="email"
                                placeholder="Enter teammate's registered email address…"
                                value={inviteEmail[team.id] || ''}
                                onChange={(e) => setInviteEmail((p) => ({ ...p, [team.id]: e.target.value }))}
                              />
                              <button
                                onClick={() => handleInvite(team.id)}
                                disabled={inviting[team.id]}
                                className="px-4 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg hover:bg-signal-blue/90 disabled:opacity-60 transition-colors whitespace-nowrap"
                              >
                                {inviting[team.id] ? 'Sending…' : 'Send Invite'}
                              </button>
                            </div>
                            {inviteMsg[team.id] && (
                              <p className={`text-xs mt-1 ${inviteMsg[team.id].includes('sent') ? 'text-brand-success' : 'text-red-500'}`}>
                                {inviteMsg[team.id]}
                              </p>
                            )}

                            {team.pending_invitations?.length > 0 && (
                              <div className="mt-3 space-y-1">
                                <p className="text-xs text-muted">Pending invitations:</p>
                                {team.pending_invitations.map((inv) => (
                                  <div key={inv.id} className="flex items-center justify-between text-xs py-1 px-2 bg-surface-soft rounded">
                                    <span className="text-graphite">{inv.invitee_email}</span>
                                    <button
                                      onClick={() => handleCancelInvite(team.id, inv.id)}
                                      className="text-red-400 hover:text-red-600 ml-2"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Enroll in Hackathon (leader only) */}
                        {isLeader && (
                          <div>
                            <p className="text-xs font-semibold text-muted uppercase tracking-wider mb-2">Enroll in Hackathon</p>
                            {team.enrollments?.length > 0 && (
                              <div className="mb-2 space-y-1">
                                {team.enrollments.map((e) => (
                                  <div key={e.hackathon_id} className="flex items-center gap-2 text-xs py-1 px-2 bg-green-50 border border-green-200 rounded">
                                    <Trophy className="w-3.5 h-3.5 text-brand-success" />
                                    <span className="text-green-700 font-medium">{e.hackathon_name}</span>
                                    <span className="text-green-600">— Enrolled</span>
                                  </div>
                                ))}
                              </div>
                            )}
                            {hackathons.length > 0 ? (
                              <div className="flex gap-2">
                                <select
                                  className={inputClass}
                                  value={selectedHackathon[team.id] || ''}
                                  onChange={(e) => setSelectedHackathon((p) => ({ ...p, [team.id]: e.target.value }))}
                                >
                                  <option value="">— Select hackathon —</option>
                                  {hackathons
                                    .filter((h) => !team.enrollments?.some((e) => String(e.hackathon_id) === String(h.id)))
                                    .map((h) => (
                                      <option key={h.id} value={h.id}>{h.name}</option>
                                    ))}
                                </select>
                                <button
                                  onClick={() => handleEnroll(team.id)}
                                  disabled={enrolling[team.id] || !selectedHackathon[team.id]}
                                  className="px-4 py-2 bg-brand-success text-white text-sm font-medium rounded-lg hover:bg-brand-success/90 disabled:opacity-60 transition-colors whitespace-nowrap"
                                >
                                  {enrolling[team.id] ? 'Enrolling…' : 'Enroll'}
                                </button>
                              </div>
                            ) : (
                              <p className="text-xs text-muted">No hackathons with open registration right now.</p>
                            )}
                            {enrollMsg[team.id] && (
                              <p className={`text-xs mt-1 ${enrollMsg[team.id].includes('success') ? 'text-brand-success' : 'text-red-500'}`}>
                                {enrollMsg[team.id]}
                              </p>
                            )}
                          </div>
                        )}

                        {isLeader && (
                          <div className="pt-3 border-t border-border-subtle flex justify-end">
                            <button
                              onClick={() => handleDeleteTeam(team)}
                              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete Team
                            </button>
                          </div>
                        )}

                        {!isLeader && team.enrollments?.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-muted uppercase tracking-wider mb-2">Hackathon Enrollments</p>
                            {team.enrollments.map((e) => (
                              <div key={e.hackathon_id} className="flex items-center gap-2 text-xs py-1 px-2 bg-green-50 border border-green-200 rounded">
                                <Trophy className="w-3.5 h-3.5 text-brand-success" />
                                <span className="text-green-700 font-medium">{e.hackathon_name}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Find Available Teams Tab */}
      {activeTab === 'find-teams' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <input
                className="w-full pl-9 pr-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white focus:outline-none focus:ring-2 focus:ring-signal-blue/30"
                placeholder="Search teams by name or description…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <select
              className="px-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white text-graphite"
              value={filterHackathon}
              onChange={(e) => setFilterHackathon(e.target.value)}
            >
              <option value="">All Hackathons</option>
              {allHackathons.map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </select>
          </div>

          {browseLoading ? (
            <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center text-muted text-sm">Searching teams…</div>
          ) : browseList.length === 0 ? (
            <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center">
              <Users className="w-8 h-8 text-muted mx-auto mb-2" />
              <p className="text-muted text-sm">No matching teams found.</p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {browseList.map((t) => (
                <div key={t.id} className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-graphite text-sm">{t.name}</h3>
                      <span className="text-xs px-2 py-0.5 rounded bg-surface-soft border border-border-subtle text-muted">
                        {t.memberCount} member{t.memberCount !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <p className="text-xs text-muted">{t.description || 'No description provided.'}</p>
                    <p className="text-xs text-muted">
                      Leader: <strong className="text-graphite">{t.leaderName}</strong>
                      {t.leaderInstitution && ` · ${t.leaderInstitution}`}
                    </p>
                    {(t.targetHackathonName || t.enrolledHackathons?.length > 0) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {t.targetHackathonName && !t.enrolledHackathons?.some((eh) => String(eh.hackathonId) === String(t.targetHackathonId)) && (
                          <span className="text-[11px] bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded">
                            Target: {t.targetHackathonName}
                          </span>
                        )}
                        {t.enrolledHackathons?.map((eh) => (
                          <span key={eh.hackathonId} className="text-[11px] bg-green-50 text-green-700 border border-green-200 px-2 py-0.5 rounded">
                            Enrolled: {eh.hackathonName}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    {t.isMember ? (
                      <span className="inline-block text-xs font-semibold text-signal-blue bg-signal-blue-light px-3 py-1.5 rounded-lg">
                        Already a Member
                      </span>
                    ) : t.myRequestStatus === 'pending' ? (
                      <span className="inline-block text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
                        Join Request Pending
                      </span>
                    ) : (
                      <button
                        onClick={() => handleRequestJoin(t.id)}
                        disabled={requestingTeamId === t.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-signal-blue text-white text-xs font-semibold rounded-lg hover:bg-signal-blue/90 disabled:opacity-60 transition-colors"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        {requestingTeamId === t.id ? 'Sending…' : 'Request to Join'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
