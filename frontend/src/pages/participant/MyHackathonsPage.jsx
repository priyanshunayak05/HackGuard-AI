import React, { useEffect, useState } from 'react';
import teamService from '../../services/teamService';
import hackathonService from '../../services/hackathonService';
import { Trophy, Calendar, Users } from 'lucide-react';
import { Link } from 'react-router-dom';

function StatusBadge({ status }) {
  const map = {
    registered: 'bg-green-100 text-green-700',
    disqualified: 'bg-red-100 text-red-600',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${map[status] || 'bg-gray-100 text-gray-500'}`}>
      {status?.toUpperCase() || '—'}
    </span>
  );
}

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function MyHackathonsPage() {
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Load all teams and collect their enrollments
    teamService.getMyTeams()
      .then((teams) => {
        const all = [];
        teams.forEach((team) => {
          if (team.enrollments) {
            team.enrollments.forEach((e) => {
              all.push({ ...e, team_name: team.name, my_role: team.my_role });
            });
          }
        });
        setEnrollments(all);
      })
      .catch(() => setEnrollments([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold text-graphite">My Hackathons</h1>
        <p className="text-sm text-muted">Hackathons your teams are enrolled in.</p>
      </div>

      {loading ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center text-muted text-sm animate-pulse">Loading…</div>
      ) : enrollments.length === 0 ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center">
          <Trophy className="w-8 h-8 text-muted mx-auto mb-2" />
          <p className="text-muted text-sm mb-3">Your teams haven't enrolled in any hackathons yet.</p>
          <Link
            to="/participant/discover"
            className="inline-flex items-center gap-2 px-4 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg"
          >
            Discover Hackathons
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {enrollments.map((e, idx) => (
            <div key={idx} className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-graphite text-sm">{e.hackathon_name}</h3>
                <StatusBadge status={e.status} />
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-muted">
                <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Team: <strong className="text-graphite">{e.team_name}</strong></span>
                <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Enrolled: {formatDate(e.enrolled_at)}</span>
                {e.starts_at && <span>Starts: {formatDate(e.starts_at)}</span>}
                {e.ends_at && <span>Ends: {formatDate(e.ends_at)}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
