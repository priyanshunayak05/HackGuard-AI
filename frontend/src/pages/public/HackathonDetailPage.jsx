import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import hackathonService from '../../services/hackathonService';
import teamService from '../../services/teamService';
import { useAuth } from '../../context/AuthContext';
import PublicNavbar from '../../components/layout/PublicNavbar';
import PublicFooter from '../../components/layout/PublicFooter';
import { Calendar, Users, Trophy, ArrowLeft, FileText, Shield, CheckSquare, Search, UserPlus } from 'lucide-react';

function StatusBadge({ status }) {
  const map = {
    draft: 'bg-gray-100 text-gray-600',
    published: 'bg-blue-100 text-blue-700',
    registration_open: 'bg-green-100 text-green-700',
    registration_closed: 'bg-amber-100 text-amber-700',
    ongoing: 'bg-purple-100 text-purple-700',
    completed: 'bg-slate-100 text-slate-600',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${map[status] || 'bg-gray-100 text-gray-600'}`}>
      {status?.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) || 'Unknown'}
    </span>
  );
}

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function HackathonDetailPage({ embedded = false }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, role } = useAuth();
  const [hackathon, setHackathon] = useState(null);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState('');
  const [enrollMsg, setEnrollMsg] = useState('');
  const [availableTeams, setAvailableTeams] = useState([]);
  const [teamSearch, setTeamSearch] = useState('');
  const [requestingTeamId, setRequestingTeamId] = useState(null);
  const [joinMsg, setJoinMsg] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const h = await hackathonService.getHackathonById(id);
        setHackathon(h);
        if (user && role !== 'admin') {
          const [myTeams, browsed] = await Promise.all([
            teamService.getMyTeams(),
            teamService.browseTeams({ hackathonId: id }),
          ]);
          const eligible = myTeams.filter(
            (t) => t.my_role === 'leader' && !t.enrollments?.some((e) => String(e.hackathon_id) === String(id))
          );
          setTeams(eligible);
          setAvailableTeams(browsed);
        }
      } catch {
        // hackathon not found
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id, user, role]);

  async function handleRequestJoin(teamId) {
    setRequestingTeamId(teamId);
    setJoinMsg('');
    try {
      const res = await teamService.requestToJoinTeam(teamId);
      setJoinMsg(res.message || 'Join request sent!');
      const updated = await teamService.browseTeams({ hackathonId: id });
      setAvailableTeams(updated);
    } catch (err) {
      setJoinMsg(err.message || 'Failed to send request.');
    } finally {
      setRequestingTeamId(null);
    }
  }

  async function handleEnroll() {
    if (!selectedTeam) return;
    setEnrolling(true);
    setEnrollMsg('');
    try {
      await teamService.enrollTeam(selectedTeam, id);
      setEnrollMsg('Successfully enrolled! Check "My Hackathons" for details.');
      setTeams((prev) => prev.filter((t) => String(t.id) !== String(selectedTeam)));
      setSelectedTeam('');
    } catch (err) {
      setEnrollMsg(err.message || 'Enrollment failed.');
    } finally {
      setEnrolling(false);
    }
  }

  const wrap = (content) => {
    if (embedded) {
      return <div className="max-w-5xl mx-auto space-y-6">{content}</div>;
    }
    return (
      <div className="min-h-screen bg-surface-soft flex flex-col">
        <PublicNavbar />
        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
          {content}
        </main>
        <PublicFooter />
      </div>
    );
  };

  if (loading) {
    return wrap(<div className="text-center py-16 text-muted text-sm">Loading hackathon details…</div>);
  }

  if (!hackathon) {
    return wrap(
      <div className="text-center py-16 bg-surface-white border border-border-subtle rounded-xl">
        <p className="text-red-500 text-sm mb-3">Hackathon not found.</p>
        <button onClick={() => navigate(-1)} className="text-signal-blue text-sm hover:underline">Go back</button>
      </div>
    );
  }

  return wrap(
    <>
      <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-muted hover:text-graphite text-sm font-medium">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      {/* Banner */}
      <div className="relative h-52 rounded-xl overflow-hidden bg-gradient-to-br from-signal-blue to-purple-600 shadow-subtle">
        {hackathon.bannerUrl && (
          <img src={hackathon.bannerUrl} alt={hackathon.name} className="w-full h-full object-cover opacity-70" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-graphite/75 via-graphite/20 to-transparent flex items-end p-6">
          <div>
            <StatusBadge status={hackathon.publishedStatus} />
            <h1 className="text-2xl sm:text-3xl font-bold text-white mt-2">{hackathon.name}</h1>
            {hackathon.organizerInfo && (
              <p className="text-white/85 text-sm mt-0.5">Organized by {hackathon.organizerInfo}</p>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-4">
          {hackathon.shortDescription && (
            <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
              <p className="text-sm text-graphite font-medium leading-relaxed">{hackathon.shortDescription}</p>
            </div>
          )}

          {hackathon.description && (
            <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
              <h2 className="text-sm font-semibold text-graphite flex items-center gap-2 mb-3">
                <FileText className="w-4 h-4 text-signal-blue" /> About
              </h2>
              <p className="text-sm text-muted leading-relaxed whitespace-pre-wrap">{hackathon.description}</p>
            </div>
          )}

          {hackathon.problemStatement && (
            <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
              <h2 className="text-sm font-semibold text-graphite flex items-center gap-2 mb-3">
                <Trophy className="w-4 h-4 text-signal-blue" /> Problem Statement
              </h2>
              <p className="text-sm text-muted leading-relaxed whitespace-pre-wrap">{hackathon.problemStatement}</p>
            </div>
          )}

          {hackathon.rules && (
            <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
              <h2 className="text-sm font-semibold text-graphite flex items-center gap-2 mb-3">
                <Shield className="w-4 h-4 text-signal-blue" /> Rules & Guidelines
              </h2>
              <p className="text-sm text-muted leading-relaxed whitespace-pre-wrap">{hackathon.rules}</p>
            </div>
          )}

          {hackathon.eligibility && (
            <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
              <h2 className="text-sm font-semibold text-graphite flex items-center gap-2 mb-3">
                <CheckSquare className="w-4 h-4 text-signal-blue" /> Eligibility
              </h2>
              <p className="text-sm text-muted leading-relaxed whitespace-pre-wrap">{hackathon.eligibility}</p>
            </div>
          )}

          {/* Available Teams for this Hackathon (logged-in participants) */}
          {user && role !== 'admin' && (
            <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-graphite flex items-center gap-2">
                  <Users className="w-4 h-4 text-signal-blue" /> Available Teams ({availableTeams.length})
                </h2>
                <div className="relative sm:w-56">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted" />
                  <input
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-border-subtle rounded-lg bg-surface-soft focus:outline-none focus:ring-2 focus:ring-signal-blue/30"
                    placeholder="Search teams…"
                    value={teamSearch}
                    onChange={(e) => setTeamSearch(e.target.value)}
                  />
                </div>
              </div>
              {joinMsg && <p className="text-xs text-brand-success">{joinMsg}</p>}
              {availableTeams.filter((t) => !teamSearch || t.name.toLowerCase().includes(teamSearch.toLowerCase())).length === 0 ? (
                <p className="text-xs text-muted">No teams enrolled in this hackathon yet.</p>
              ) : (
                <div className="space-y-2">
                  {availableTeams
                    .filter((t) => !teamSearch || t.name.toLowerCase().includes(teamSearch.toLowerCase()))
                    .map((t) => (
                      <div key={t.id} className="flex items-center justify-between p-3 rounded-lg border border-border-subtle bg-surface-soft/50">
                        <div>
                          <div className="text-sm font-semibold text-graphite">{t.name}</div>
                          <div className="text-xs text-muted">
                            Leader: {t.leaderName} · {t.memberCount}/{hackathon.maxTeamSize} members
                          </div>
                        </div>
                        {t.isMember ? (
                          <span className="text-xs font-semibold text-signal-blue">Your Team</span>
                        ) : t.myRequestStatus === 'pending' ? (
                          <span className="text-xs font-semibold text-amber-600">Requested</span>
                        ) : t.memberCount < hackathon.maxTeamSize ? (
                          <button
                            onClick={() => handleRequestJoin(t.id)}
                            disabled={requestingTeamId === t.id}
                            className="flex items-center gap-1 px-2.5 py-1.5 bg-signal-blue text-white text-xs font-semibold rounded-lg hover:bg-signal-blue/90 disabled:opacity-60"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            {requestingTeamId === t.id ? 'Sending…' : 'Request Join'}
                          </button>
                        ) : (
                          <span className="text-xs text-muted">Full</span>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sidebar Info */}
        <div className="space-y-4">
          <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-3">
            <h3 className="text-sm font-semibold text-graphite flex items-center gap-2">
              <Calendar className="w-4 h-4 text-signal-blue" /> Key Dates
            </h3>
            {[
              { label: 'Registration Opens', value: hackathon.registrationStartAt },
              { label: 'Registration Closes', value: hackathon.registrationEndAt },
              { label: 'Hackathon Starts', value: hackathon.startsAt },
              { label: 'Hackathon Ends', value: hackathon.endsAt },
              { label: 'Submission Deadline', value: hackathon.submissionDeadline },
            ].filter((d) => d.value).map((d) => (
              <div key={d.label} className="border-t border-border-subtle pt-2 first:border-t-0 first:pt-0">
                <div className="text-xs text-muted">{d.label}</div>
                <div className="text-sm font-medium text-graphite">{formatDate(d.value)}</div>
              </div>
            ))}
          </div>

          <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
            <h3 className="text-sm font-semibold text-graphite flex items-center gap-2 mb-2">
              <Users className="w-4 h-4 text-signal-blue" /> Team Size
            </h3>
            <div className="text-2xl font-bold text-graphite">{hackathon.minTeamSize}–{hackathon.maxTeamSize}</div>
            <div className="text-xs text-muted">members per team</div>
          </div>

          {user && role !== 'admin' && hackathon.publishedStatus === 'registration_open' && (
            <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-3">
              <h3 className="text-sm font-semibold text-graphite">Enroll Your Team</h3>
              {teams.length > 0 ? (
                <>
                  <select
                    className="w-full px-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white focus:outline-none focus:ring-2 focus:ring-signal-blue/30"
                    value={selectedTeam}
                    onChange={(e) => setSelectedTeam(e.target.value)}
                  >
                    <option value="">— Select team —</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                  <button
                    onClick={handleEnroll}
                    disabled={enrolling || !selectedTeam}
                    className="w-full py-2 bg-brand-success text-white text-sm font-semibold rounded-lg hover:bg-brand-success/90 disabled:opacity-60 transition-colors"
                  >
                    {enrolling ? 'Enrolling…' : 'Enroll Team'}
                  </button>
                </>
              ) : (
                <p className="text-xs text-muted">
                  You need to be a team leader to enroll.{' '}
                  <Link to="/participant/teams/create" className="text-signal-blue hover:underline font-semibold">
                    Create a team
                  </Link>{' '}
                  first.
                </p>
              )}
              {enrollMsg && (
                <p className={`text-xs ${enrollMsg.includes('Successfully') ? 'text-brand-success' : 'text-red-500'}`}>
                  {enrollMsg}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
