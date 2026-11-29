import React, { useEffect, useState } from 'react';
import adminService from '../../services/adminService';
import { Search, Users } from 'lucide-react';

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function AdminParticipants() {
  const [participants, setParticipants] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminService.getParticipants({ search })
      .then(setParticipants)
      .catch(() => setParticipants([]))
      .finally(() => setLoading(false));
  }, [search]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold text-graphite">Participants</h1>
        <p className="text-sm text-muted">All registered users on the platform.</p>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
        <input
          className="w-full pl-9 pr-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white text-graphite focus:outline-none focus:ring-2 focus:ring-signal-blue/30"
          placeholder="Search by name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center text-muted text-sm animate-pulse">Loading…</div>
      ) : participants.length === 0 ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center">
          <Users className="w-8 h-8 text-muted mx-auto mb-2" />
          <p className="text-muted text-sm">No participants found.</p>
        </div>
      ) : (
        <div className="bg-surface-white border border-border-subtle rounded-xl overflow-hidden shadow-subtle">
          <table className="min-w-full divide-y divide-border-subtle text-sm">
            <thead className="bg-surface-soft">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Name</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Email</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Institution</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Phone</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {participants.map((p) => (
                <tr key={p.id} className="hover:bg-surface-soft/50 transition-colors">
                  <td className="px-4 py-3 font-medium text-graphite">{p.name}</td>
                  <td className="px-4 py-3 text-muted">{p.email}</td>
                  <td className="px-4 py-3 text-muted">{p.institution || '—'}</td>
                  <td className="px-4 py-3 text-muted">{p.phone || '—'}</td>
                  <td className="px-4 py-3 text-muted">{formatDate(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
