import React, { useEffect, useState } from 'react';
import hackathonService from '../../services/hackathonService';
import { Plus, Edit2, Trash2, SlidersHorizontal, AlertCircle } from 'lucide-react';

const inputClass = "w-full px-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white text-graphite focus:outline-none focus:ring-2 focus:ring-signal-blue/30 focus:border-signal-blue transition";

const defaultForm = { name: '', description: '', weight: '', maxMarks: '' };

export default function AdminEvaluationCriteria() {
  const [hackathons, setHackathons] = useState([]);
  const [selectedHackathon, setSelectedHackathon] = useState('');
  const [criteria, setCriteria] = useState([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Load admin's hackathons for the selector
  useEffect(() => {
    hackathonService.getMyHackathons()
      .then(setHackathons)
      .catch(() => setHackathons([]));
  }, []);

  // Load criteria when hackathon changes
  useEffect(() => {
    if (!selectedHackathon) return;
    setLoading(true);
    hackathonService.getCriteria(selectedHackathon)
      .then(setCriteria)
      .catch(() => setCriteria([]))
      .finally(() => setLoading(false));
  }, [selectedHackathon]);

  function startEdit(c) {
    setEditingId(c.id);
    setForm({ name: c.name, description: c.description || '', weight: c.weight, maxMarks: c.maxMarks });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(defaultForm);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!selectedHackathon) return;
    setSaving(true);
    setError('');
    const payload = {
      name: form.name,
      description: form.description,
      weight: parseFloat(form.weight),
      maxMarks: parseFloat(form.maxMarks),
    };
    try {
      if (editingId) {
        await hackathonService.updateCriterion(selectedHackathon, editingId, payload);
      } else {
        await hackathonService.addCriterion(selectedHackathon, payload);
      }
      const updated = await hackathonService.getCriteria(selectedHackathon);
      setCriteria(updated);
      cancelEdit();
    } catch (err) {
      setError(err.message || 'Failed to save.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(criterionId) {
    if (!window.confirm('Delete this criterion?')) return;
    try {
      await hackathonService.deleteCriterion(selectedHackathon, criterionId);
      setCriteria((prev) => prev.filter((c) => c.id !== criterionId));
    } catch {
      alert('Failed to delete.');
    }
  }

  const totalWeight = criteria.reduce((sum, c) => sum + parseFloat(c.weight || 0), 0);

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-lg font-bold text-graphite">Evaluation Criteria</h1>
        <p className="text-sm text-muted">Configure scoring criteria for each hackathon.</p>
      </div>

      {/* Hackathon Selector */}
      <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
        <label className="block text-xs font-semibold text-graphite mb-1">Select Hackathon</label>
        <select
          className={inputClass}
          value={selectedHackathon}
          onChange={(e) => setSelectedHackathon(e.target.value)}
        >
          <option value="">— Choose a hackathon —</option>
          {hackathons.map((h) => (
            <option key={h.id} value={h.id}>{h.name}</option>
          ))}
        </select>
      </div>

      {selectedHackathon && (
        <>
          {/* Total weight indicator */}
          {criteria.length > 0 && (
            <div className={`flex items-center gap-2 text-sm px-4 py-2 rounded-lg border ${
              Math.abs(totalWeight - 100) < 1
                ? 'bg-green-50 border-green-200 text-green-700'
                : 'bg-amber-50 border-amber-200 text-amber-700'
            }`}>
              <AlertCircle className="w-4 h-4 shrink-0" />
              Total weight: <strong>{totalWeight.toFixed(1)}%</strong>
              {Math.abs(totalWeight - 100) >= 1 && ' — Weights should sum to 100%'}
            </div>
          )}

          {/* Criteria Table */}
          {loading ? (
            <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center text-muted text-sm animate-pulse">Loading…</div>
          ) : criteria.length === 0 ? (
            <div className="bg-surface-white border border-border-subtle rounded-xl p-8 text-center">
              <SlidersHorizontal className="w-8 h-8 text-muted mx-auto mb-2" />
              <p className="text-muted text-sm">No criteria yet. Add one below.</p>
            </div>
          ) : (
            <div className="bg-surface-white border border-border-subtle rounded-xl overflow-hidden shadow-subtle">
              <table className="min-w-full divide-y divide-border-subtle text-sm">
                <thead className="bg-surface-soft">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Criterion</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Weight %</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase tracking-wider">Max Marks</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-muted uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {criteria.map((c) => (
                    <tr key={c.id} className="hover:bg-surface-soft/50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-medium text-graphite">{c.name}</div>
                        {c.description && <div className="text-xs text-muted">{c.description}</div>}
                      </td>
                      <td className="px-4 py-3 text-muted">{c.weight}%</td>
                      <td className="px-4 py-3 text-muted">{c.maxMarks}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => startEdit(c)} className="p-1.5 rounded hover:bg-surface-subtle text-muted hover:text-graphite">
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleDelete(c.id)} className="p-1.5 rounded hover:bg-red-50 text-muted hover:text-red-500">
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

          {/* Add / Edit Form */}
          <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-4">
            <h2 className="text-sm font-semibold text-graphite flex items-center gap-2">
              <Plus className="w-4 h-4" />
              {editingId ? 'Edit Criterion' : 'Add Criterion'}
            </h2>
            {error && <p className="text-xs text-red-500">{error}</p>}
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-graphite mb-1">Name *</label>
                <input className={inputClass} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-graphite mb-1">Description</label>
                <input className={inputClass} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-graphite mb-1">Weight % *</label>
                  <input className={inputClass} type="number" min="0" max="100" step="0.1" value={form.weight} onChange={(e) => setForm((f) => ({ ...f, weight: e.target.value }))} required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-graphite mb-1">Max Marks *</label>
                  <input className={inputClass} type="number" min="0" value={form.maxMarks} onChange={(e) => setForm((f) => ({ ...f, maxMarks: e.target.value }))} required />
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg hover:bg-signal-blue/90 disabled:opacity-60 transition-colors"
                >
                  {saving ? 'Saving…' : editingId ? 'Update' : 'Add Criterion'}
                </button>
                {editingId && (
                  <button type="button" onClick={cancelEdit} className="px-4 py-2 text-sm text-muted border border-border-subtle rounded-lg hover:bg-surface-soft">
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
