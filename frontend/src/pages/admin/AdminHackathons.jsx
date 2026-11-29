import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import hackathonService from '../../services/hackathonService';
import { PlusCircle, Edit2, Trash2, Eye } from 'lucide-react';

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'registration_open', label: 'Registration Open' },
  { value: 'registration_closed', label: 'Registration Closed' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
];

const STATUS_STYLES = {
  draft: 'bg-gray-100 text-gray-600 border-gray-200',
  published: 'bg-blue-50 text-blue-700 border-blue-200',
  registration_open: 'bg-green-50 text-green-700 border-green-200',
  registration_closed: 'bg-amber-50 text-amber-700 border-amber-200',
  ongoing: 'bg-purple-50 text-purple-700 border-purple-200',
  completed: 'bg-slate-100 text-slate-600 border-slate-200',
};

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function AdminHackathons() {
  const [hackathons, setHackathons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await hackathonService.getMyHackathons();
      setHackathons(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to load hackathons.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleStatusChange(hackathonId, nextStatus) {
    setUpdatingId(hackathonId);
    try {
      await hackathonService.updatePublishedStatus(hackathonId, nextStatus);
      setHackathons((prev) =>
        prev.map((h) => (h.id === hackathonId ? { ...h, publishedStatus: nextStatus } : h))
      );
    } catch (err) {
      alert(err.message || 'Failed to update status.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this hackathon? This cannot be undone.')) return;
    try {
      await hackathonService.deleteHackathon(id);
      setHackathons((prev) => prev.filter((h) => h.id !== id));
    } catch (err) {
      alert(err.message || 'Failed to delete hackathon.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-graphite">My Hackathons</h1>
          <p className="text-sm text-muted">Manage hackathons you have created.</p>
        </div>
        <Link
          to="/admin/hackathons/create"
          className="flex items-center gap-2 px-4 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg hover:bg-signal-blue/90 transition-colors"
        >
          <PlusCircle className="w-4 h-4" />
          Create Hackathon
        </Link>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      {loading ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center text-muted text-sm animate-pulse">
          Loading…
        </div>
      ) : hackathons.length === 0 ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center">
          <p className="text-muted text-sm mb-3">No hackathons created yet.</p>
          <Link
            to="/admin/hackathons/create"
            className="inline-flex items-center gap-2 px-4 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg"
          >
            <PlusCircle className="w-4 h-4" /> Create your first hackathon
          </Link>
        </div>
      ) : (
        <div className="bg-surface-white border border-border-subtle rounded-xl overflow-x-auto shadow-subtle">
          <table className="min-w-full divide-y divide-border-subtle text-sm">
            <thead className="bg-surface-soft">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Name</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Start</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">End</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Teams</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-muted uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {hackathons.map((h) => (
                <tr key={h.id} className="hover:bg-surface-soft/50 transition-colors">
                  <td className="px-4 py-3 font-medium text-graphite">{h.name}</td>
                  <td className="px-4 py-3">
                    <select
                      value={h.publishedStatus || 'draft'}
                      disabled={updatingId === h.id}
                      onChange={(e) => handleStatusChange(h.id, e.target.value)}
                      className={`text-xs font-semibold px-2 py-1 rounded border cursor-pointer focus:outline-none ${STATUS_STYLES[h.publishedStatus] || 'bg-gray-100 text-gray-600 border-gray-200'}`}
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value} className="bg-white text-graphite">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-muted">{formatDate(h.startsAt)}</td>
                  <td className="px-4 py-3 text-muted">{formatDate(h.endsAt)}</td>
                  <td className="px-4 py-3 text-muted">{h.totalRegistrations ?? 0}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        to={`/admin/hackathons/${h.id}`}
                        className="p-1.5 rounded hover:bg-surface-subtle text-muted hover:text-graphite transition-colors"
                        title="View Details"
                      >
                        <Eye className="w-4 h-4" />
                      </Link>
                      <Link
                        to={`/admin/hackathons/${h.id}/edit`}
                        className="p-1.5 rounded hover:bg-surface-subtle text-muted hover:text-graphite transition-colors"
                        title="Edit"
                      >
                        <Edit2 className="w-4 h-4" />
                      </Link>
                      <button
                        onClick={() => handleDelete(h.id)}
                        className="p-1.5 rounded hover:bg-red-50 text-muted hover:text-red-500 transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
