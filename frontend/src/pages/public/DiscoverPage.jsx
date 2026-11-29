import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import hackathonService from '../../services/hackathonService';
import { Search, Trophy, Calendar, Users } from 'lucide-react';

function StatusBadge({ status }) {
  const map = {
    draft: 'bg-gray-100 text-gray-500',
    published: 'bg-blue-100 text-blue-600',
    registration_open: 'bg-green-100 text-green-700',
    registration_closed: 'bg-amber-100 text-amber-700',
    ongoing: 'bg-purple-100 text-purple-700',
    completed: 'bg-slate-100 text-slate-500',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${map[status] || 'bg-gray-100 text-gray-500'}`}>
      {status?.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) || 'Unknown'}
    </span>
  );
}

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function DiscoverPage() {
  const [hackathons, setHackathons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    setLoading(true);
    hackathonService.getAllHackathons({ search, status: statusFilter })
      .then(setHackathons)
      .catch(() => setHackathons([]))
      .finally(() => setLoading(false));
  }, [search, statusFilter]);

  return (
    <div className="min-h-screen bg-surface-soft">
      <div className="max-w-6xl mx-auto px-4 py-10 space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold text-graphite">Discover Hackathons</h1>
          <p className="text-muted text-sm">Find open hackathons and join with your team.</p>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3 max-w-2xl mx-auto">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              className="w-full pl-9 pr-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white focus:outline-none focus:ring-2 focus:ring-signal-blue/30"
              placeholder="Search hackathons…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="px-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white text-graphite focus:outline-none focus:ring-2 focus:ring-signal-blue/30"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="registration_open">Registration Open</option>
            <option value="ongoing">Ongoing</option>
            <option value="completed">Completed</option>
          </select>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="bg-surface-white border border-border-subtle rounded-xl h-48 animate-pulse" />
            ))}
          </div>
        ) : hackathons.length === 0 ? (
          <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center max-w-sm mx-auto">
            <Trophy className="w-8 h-8 text-muted mx-auto mb-2" />
            <p className="text-muted text-sm">No hackathons found.</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {hackathons.map((h) => (
              <Link
                key={h.id}
                to={`/hackathons/${h.id}`}
                className="bg-surface-white border border-border-subtle rounded-xl overflow-hidden hover:shadow-md hover:border-signal-blue/30 transition-all group"
              >
                <div className="h-28 bg-gradient-to-br from-signal-blue to-purple-600 relative overflow-hidden">
                  {h.bannerUrl && (
                    <img src={h.bannerUrl} alt={h.name} className="w-full h-full object-cover opacity-80" />
                  )}
                  <div className="absolute top-2 right-2">
                    <StatusBadge status={h.publishedStatus} />
                  </div>
                </div>
                <div className="p-4 space-y-2">
                  <h3 className="font-semibold text-graphite text-sm group-hover:text-signal-blue transition-colors line-clamp-1">
                    {h.name}
                  </h3>
                  <p className="text-xs text-muted line-clamp-2">{h.shortDescription}</p>
                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-1 text-xs text-muted">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatDate(h.startsAt)}
                    </div>
                    <div className="flex items-center gap-1 text-xs text-muted">
                      <Users className="w-3.5 h-3.5" />
                      {h.minTeamSize}–{h.maxTeamSize}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        <div className="text-center pt-4">
          <Link to="/login" className="text-signal-blue text-sm hover:underline">
            Log in to register for a hackathon →
          </Link>
        </div>
      </div>
    </div>
  );
}
