import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import hackathonService from '../../services/hackathonService';
import { ArrowLeft, Users, ChevronDown, ChevronRight } from 'lucide-react';

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function AdminHackathonDetail() {
  const { id } = useParams();
  const [hackathon, setHackathon] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedTeam, setExpandedTeam] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const [h, regs] = await Promise.all([
          hackathonService.getHackathonById(id),
          hackathonService.getHackathonRegistrations(id),
        ]);
        setHackathon(h);
        setRegistrations(regs);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  if (loading) {
    return <div className="text-center py-16 text-muted text-sm">Loading…</div>;
  }

  if (!hackathon) {
    return <div className="text-center py-16 text-red-500 text-sm">Hackathon not found.</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link to="/admin/hackathons" className="text-muted hover:text-graphite">
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-lg font-bold text-graphite">{hackathon.name}</h1>
          <p className="text-sm text-muted">{hackathon.shortDescription}</p>
        </div>
      </div>

      {/* Info cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Start Date', value: formatDate(hackathon.startsAt) },
          { label: 'End Date', value: formatDate(hackathon.endsAt) },
          { label: 'Team Size', value: `${hackathon.minTeamSize}–${hackathon.maxTeamSize}` },
          { label: 'Registered Teams', value: registrations.length },
        ].map((item) => (
          <div key={item.label} className="bg-surface-white border border-border-subtle rounded-xl p-4 shadow-subtle">
            <div className="text-xs text-muted mb-1">{item.label}</div>
            <div className="text-xl font-bold text-graphite">{item.value}</div>
          </div>
        ))}
      </div>

      {/* Registered Teams */}
      <div className="bg-surface-white border border-border-subtle rounded-xl shadow-subtle">
        <div className="px-5 py-4 border-b border-border-subtle">
          <h2 className="text-sm font-semibold text-graphite flex items-center gap-2">
            <Users className="w-4 h-4" /> Registered Teams ({registrations.length})
          </h2>
        </div>
        {registrations.length === 0 ? (
          <div className="p-8 text-center text-muted text-sm">No teams enrolled yet.</div>
        ) : (
          <div className="divide-y divide-border-subtle">
            {registrations.map((reg) => (
              <div key={reg.teamId}>
                <button
                  className="w-full flex items-center justify-between px-5 py-3 hover:bg-surface-soft/50 transition-colors text-left"
                  onClick={() => setExpandedTeam(expandedTeam === reg.teamId ? null : reg.teamId)}
                >
                  <div>
                    <span className="font-medium text-graphite text-sm">{reg.teamName}</span>
                    <span className="ml-2 text-xs text-muted">Leader: {reg.leaderName}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted">
                    <span>{formatDate(reg.enrolledAt)}</span>
                    {expandedTeam === reg.teamId
                      ? <ChevronDown className="w-4 h-4" />
                      : <ChevronRight className="w-4 h-4" />}
                  </div>
                </button>
                {expandedTeam === reg.teamId && reg.members && (
                  <div className="px-5 pb-4 bg-surface-soft/30">
                    <p className="text-xs font-semibold text-muted uppercase tracking-wider mb-2">Members</p>
                    <div className="space-y-1">
                      {reg.members.map((m) => (
                        <div key={m.id} className="flex items-center gap-2 text-sm">
                          <span className="w-2 h-2 rounded-full bg-signal-blue" />
                          <span className="text-graphite">{m.name}</span>
                          <span className="text-muted text-xs">{m.email}</span>
                          {m.isLeader && (
                            <span className="text-xs bg-signal-blue-light text-signal-blue px-1.5 py-0.5 rounded font-semibold">Leader</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
