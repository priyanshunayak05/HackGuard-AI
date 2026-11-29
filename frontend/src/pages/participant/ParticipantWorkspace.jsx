import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import teamService from '../../services/teamService';
import hackathonService from '../../services/hackathonService';
import { FolderGit2, Compass, Mail, Trophy, PlusCircle, ArrowRight } from 'lucide-react';

export default function ParticipantWorkspace() {
  const { user } = useAuth();
  const [teams, setTeams] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [hackathons, setHackathons] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [t, inv, h] = await Promise.all([
          teamService.getMyTeams(),
          teamService.getMyInvitations(),
          hackathonService.getAllHackathons({ status: 'registration_open' }),
        ]);
        setTeams(t);
        setInvitations(inv.filter((i) => i.status === 'pending'));
        setHackathons(h.slice(0, 3));
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const totalJoinRequests = teams.reduce((sum, t) => sum + (t.join_requests?.length || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
        <h1 className="text-lg font-bold text-graphite">Welcome, {user?.name?.split(' ')[0] || 'Participant'} 👋</h1>
        <p className="text-sm text-muted mt-0.5">Here's what's happening with your hackathon journey.</p>
      </div>

      {!loading && totalJoinRequests > 0 && (
        <Link
          to="/participant/teams"
          className="block bg-blue-50 border border-blue-200 rounded-xl p-4 hover:bg-blue-100/70 transition-colors"
        >
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-signal-blue">
              You have {totalJoinRequests} pending team join request{totalJoinRequests !== 1 ? 's' : ''} to review!
            </div>
            <span className="text-xs font-semibold text-signal-blue flex items-center gap-1">
              Review in My Teams <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </Link>
      )}

      {/* Stats */}
      {!loading && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-surface-white border border-border-subtle rounded-xl p-4 shadow-subtle">
            <div className="flex items-center gap-2 text-signal-blue mb-2">
              <FolderGit2 className="w-4 h-4" />
              <span className="text-xs font-semibold uppercase tracking-wider">My Teams</span>
            </div>
            <div className="text-3xl font-bold text-graphite">{teams.length}</div>
          </div>
          <div className="bg-surface-white border border-border-subtle rounded-xl p-4 shadow-subtle">
            <div className="flex items-center gap-2 text-amber-500 mb-2">
              <Mail className="w-4 h-4" />
              <span className="text-xs font-semibold uppercase tracking-wider">Pending Invites</span>
            </div>
            <div className="text-3xl font-bold text-graphite">{invitations.length}</div>
          </div>
          <div className="bg-surface-white border border-border-subtle rounded-xl p-4 shadow-subtle">
            <div className="flex items-center gap-2 text-brand-success mb-2">
              <Trophy className="w-4 h-4" />
              <span className="text-xs font-semibold uppercase tracking-wider">Open Hackathons</span>
            </div>
            <div className="text-3xl font-bold text-graphite">{hackathons.length}</div>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
        <h2 className="text-sm font-semibold text-graphite mb-3">Quick Actions</h2>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/participant/discover"
            className="flex items-center gap-2 px-4 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg hover:bg-signal-blue/90 transition-colors"
          >
            <Compass className="w-4 h-4" /> Discover Hackathons
          </Link>
          <Link
            to="/participant/teams/create"
            className="flex items-center gap-2 px-4 py-2 bg-surface-soft text-graphite text-sm font-medium rounded-lg border border-border-subtle hover:bg-surface-subtle transition-colors"
          >
            <PlusCircle className="w-4 h-4" /> Create Team
          </Link>
          {invitations.length > 0 && (
            <Link
              to="/participant/teams"
              className="flex items-center gap-2 px-4 py-2 bg-amber-50 text-amber-700 text-sm font-medium rounded-lg border border-amber-200 hover:bg-amber-100 transition-colors"
            >
              <Mail className="w-4 h-4" />
              {invitations.length} Pending Invitation{invitations.length !== 1 ? 's' : ''}
            </Link>
          )}
        </div>
      </div>

      {/* Open Hackathons */}
      {!loading && hackathons.length > 0 && (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-graphite">Open for Registration</h2>
            <Link to="/participant/discover" className="text-xs text-signal-blue flex items-center gap-1 hover:underline">
              View all <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="space-y-2">
            {hackathons.map((h) => (
              <Link
                key={h.id}
                to={`/participant/discover/${h.id}`}
                className="flex items-center justify-between p-3 rounded-lg border border-border-subtle hover:bg-surface-soft transition-colors"
              >
                <div>
                  <div className="text-sm font-medium text-graphite">{h.name}</div>
                  <div className="text-xs text-muted">{h.shortDescription}</div>
                </div>
                <ArrowRight className="w-4 h-4 text-muted" />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
