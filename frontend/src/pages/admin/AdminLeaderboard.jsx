import React, { useEffect, useState } from 'react';
import hackathonService from '../../services/hackathonService';
import submissionService from '../../services/submissionService';
import { useToast } from '../../components/common/Toast';
import { Trophy, ExternalLink, Megaphone, Radio } from 'lucide-react';

export default function AdminLeaderboard() {
  const { toast } = useToast();
  const [hackathons, setHackathons] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [livePolling, setLivePolling] = useState(true);

  useEffect(() => {
    hackathonService.getMyHackathons().then((list) => {
      setHackathons(list);
      if (list.length > 0) setSelectedId(String(list[0].id));
    });
  }, []);

  async function loadBoard(id, silent = false) {
    if (!id) return;
    if (!silent) setLoading(true);
    try {
      const res = await submissionService.getHackathonLeaderboard(id);
      setRows(res.leaderboard || []);
    } catch {
      if (!silent) setRows([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    loadBoard(selectedId);
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId || !livePolling) return undefined;
    const timer = setInterval(() => loadBoard(selectedId, true), 15000);
    return () => clearInterval(timer);
  }, [selectedId, livePolling]);

  async function handlePublish() {
    if (!selectedId) return;
    setPublishing(true);
    try {
      const res = await submissionService.publishHackathonResults(selectedId);
      toast(res.message || 'Results published!', 'success');
      await loadBoard(selectedId);
    } catch (err) {
      toast(err.message || 'Failed to publish.', 'error');
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-graphite">Hackathon Leaderboard</h1>
          <p className="text-sm text-muted">Review rankings and publish final results to participants.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setLivePolling((p) => !p)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
              livePolling
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-surface-white text-muted border-border-subtle'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${livePolling ? 'animate-pulse' : ''}`} />
            {livePolling ? 'Live (15s)' : 'Paused'}
          </button>
          {selectedId && rows.length > 0 && (
            <button
              onClick={handlePublish}
              disabled={publishing}
              className="flex items-center gap-2 px-4 py-2 bg-brand-success text-white text-sm font-medium rounded-lg hover:bg-brand-success/90 disabled:opacity-60"
            >
              <Megaphone className="w-4 h-4" />
              {publishing ? 'Publishing…' : 'Publish Final Results'}
            </button>
          )}
        </div>
      </div>

      <div className="bg-surface-white border border-border-subtle rounded-xl p-4 shadow-subtle max-w-md">
        <label className="block text-xs font-semibold text-graphite mb-1">Select Hackathon</label>
        <select
          className="w-full px-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
        >
          <option value="">— Choose hackathon —</option>
          {hackathons.map((h) => (
            <option key={h.id} value={h.id}>{h.name}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center text-muted text-sm">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center">
          <Trophy className="w-8 h-8 text-muted mx-auto mb-2" />
          <p className="text-muted text-sm">No evaluated submissions for this hackathon yet.</p>
        </div>
      ) : (
        <div className="bg-surface-white border border-border-subtle rounded-xl overflow-hidden shadow-subtle">
          <table className="min-w-full divide-y divide-border-subtle text-sm">
            <thead className="bg-surface-soft">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase">Rank</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase">Team</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase">Project</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase">Repository</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-muted uppercase">AI Score</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-muted uppercase">Final Score</th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-muted uppercase">Published</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {rows.map((r) => (
                <tr key={r.submissionId} className="hover:bg-surface-soft/50">
                  <td className="px-4 py-3 font-bold text-graphite">#{r.rank}</td>
                  <td className="px-4 py-3 font-medium text-graphite">{r.teamName}</td>
                  <td className="px-4 py-3 text-muted">{r.projectTitle}</td>
                  <td className="px-4 py-3">
                    <a href={r.githubRepoUrl} target="_blank" rel="noreferrer" className="text-signal-blue text-xs inline-flex items-center gap-1 hover:underline">
                      GitHub <ExternalLink className="w-3 h-3" />
                    </a>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-muted">{r.aiTotalScore}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-signal-blue">{r.finalScore}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded font-semibold ${r.isPublished ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                      {r.isPublished ? 'YES' : 'NO'}
                    </span>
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
