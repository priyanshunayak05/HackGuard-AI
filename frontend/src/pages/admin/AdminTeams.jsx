import React, { useEffect, useState } from 'react';
import adminService from '../../services/adminService';
import { FolderGit2, Users } from 'lucide-react';

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function AdminTeams() {
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminService.getAllTeams()
      .then(setTeams)
      .catch(() => setTeams([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold text-graphite">All Teams</h1>
        <p className="text-sm text-muted">Teams registered on the platform.</p>
      </div>

      {loading ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center text-muted text-sm animate-pulse">Loading…</div>
      ) : teams.length === 0 ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center">
          <FolderGit2 className="w-8 h-8 text-muted mx-auto mb-2" />
          <p className="text-muted text-sm">No teams yet.</p>
        </div>
      ) : (
        <div className="bg-surface-white border border-border-subtle rounded-xl overflow-hidden shadow-subtle">
          <table className="min-w-full divide-y divide-border-subtle text-sm">
            <thead className="bg-surface-soft">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Team Name</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Leader</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Members</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {teams.map((t) => (
                <tr key={t.id} className="hover:bg-surface-soft/50 transition-colors">
                  <td className="px-4 py-3 font-medium text-graphite">{t.name}</td>
                  <td className="px-4 py-3 text-muted">{t.leaderName || t.leader_name || '—'}</td>
                  <td className="px-4 py-3 text-muted">
                    <div className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {t.memberCount ?? t.member_count ?? '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted">{formatDate(t.createdAt || t.created_at)}</td>                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
