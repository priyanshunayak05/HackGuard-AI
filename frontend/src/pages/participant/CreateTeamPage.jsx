import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import teamService from '../../services/teamService';
import hackathonService from '../../services/hackathonService';
import { useToast } from '../../components/common/Toast';
import { Users, ArrowLeft } from 'lucide-react';

const inputClass = "w-full px-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white text-graphite focus:outline-none focus:ring-2 focus:ring-signal-blue/30 focus:border-signal-blue transition";

export default function CreateTeamPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [hackathons, setHackathons] = useState([]);
  const [form, setForm] = useState({ name: '', description: '', logoUrl: '', hackathonId: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    hackathonService.getAllHackathons()
      .then((list) => setHackathons(Array.isArray(list) ? list : []))
      .catch(() => setHackathons([]));
  }, []);

  function set(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('Team name is required.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await teamService.createTeam({
        name: form.name.trim(),
        description: form.description,
        logoUrl: form.logoUrl,
        hackathonId: form.hackathonId || null,
      });
      toast('Team created! You are the team leader.', 'success');
      navigate('/participant/teams');
    } catch (err) {
      setError(err.message || 'Failed to create team.');
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5 max-w-lg">
      <div className="flex items-center gap-3">
        <Link to="/participant/teams" className="text-muted hover:text-graphite">
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-lg font-bold text-graphite">Create a Team</h1>
          <p className="text-sm text-muted">You will automatically become the team leader.</p>
        </div>
      </div>

      {error && (
        <p className="text-sm text-red-500 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>
      )}

      <form onSubmit={handleSubmit} className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-4">
        <div className="flex justify-center mb-2">
          <div className="w-16 h-16 rounded-xl bg-signal-blue-light flex items-center justify-center">
            <Users className="w-8 h-8 text-signal-blue" />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-graphite">Team Name *</label>
          <input
            className={inputClass}
            value={form.name}
            onChange={set('name')}
            placeholder="e.g. Team Nexus"
            required
            maxLength={80}
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-graphite">
            For Hackathon <span className="text-muted font-normal">(optional — helps teammates find you)</span>
          </label>
          <select className={inputClass} value={form.hackathonId} onChange={set('hackathonId')}>
            <option value="">— General / Select later —</option>
            {hackathons.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} ({h.publishedStatus?.replace(/_/g, ' ')})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-graphite">Description</label>
          <textarea
            className={inputClass + " resize-none"}
            rows={3}
            value={form.description}
            onChange={set('description')}
            placeholder="What is your team about?"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-graphite">Logo URL <span className="text-muted font-normal">(optional)</span></label>
          <input
            className={inputClass}
            type="url"
            value={form.logoUrl}
            onChange={set('logoUrl')}
            placeholder="https://…"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 bg-signal-blue text-white text-sm font-semibold rounded-lg hover:bg-signal-blue/90 disabled:opacity-60 transition-colors"
        >
          {loading ? 'Creating…' : 'Create Team'}
        </button>
      </form>
    </div>
  );
}
