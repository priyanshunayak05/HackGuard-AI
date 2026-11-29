import React, { useEffect, useState } from 'react';
import hackathonService from '../../services/hackathonService';
import submissionService from '../../services/submissionService';
import { ShieldAlert, ShieldCheck, ExternalLink, RefreshCw, AlertTriangle } from 'lucide-react';

export default function AdminPlagiarismReview() {
  const [hackathons, setHackathons] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    hackathonService.getMyHackathons().then((list) => {
      setHackathons(list);
      if (list.length > 0) setSelectedId(String(list[0].id));
    });
  }, []);

  async function loadPlagiarism(id) {
    if (!id) return;
    setLoading(true);
    try {
      const res = await submissionService.getHackathonPlagiarism(id);
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlagiarism(selectedId);
  }, [selectedId]);

  const pairs = data?.pairs || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-graphite">Cross-Team Plagiarism & Similarity Check</h1>
          <p className="text-sm text-muted">
            Deterministic structural comparison of file trees, dependencies, and code token shingles across hackathon submissions.
          </p>
        </div>
        {selectedId && (
          <button
            onClick={() => loadPlagiarism(selectedId)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-border-subtle rounded-lg bg-surface-white hover:bg-surface-soft disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Re-scan Pairs
          </button>
        )}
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

      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-surface-white border border-border-subtle rounded-xl p-4 shadow-subtle">
            <div className="text-xs text-muted uppercase font-semibold">Evaluated Submissions</div>
            <div className="text-2xl font-bold text-graphite mt-1">{data.submissionCount}</div>
          </div>
          <div className="bg-surface-white border border-border-subtle rounded-xl p-4 shadow-subtle">
            <div className="text-xs text-muted uppercase font-semibold">Pairs Compared</div>
            <div className="text-2xl font-bold text-graphite mt-1">{data.totalPairsCompared}</div>
          </div>
          <div className="bg-surface-white border border-border-subtle rounded-xl p-4 shadow-subtle">
            <div className="text-xs text-muted uppercase font-semibold">Flagged (&ge; 30% Match)</div>
            <div className={`text-2xl font-bold mt-1 ${data.flaggedCount > 0 ? 'text-red-600' : 'text-brand-success'}`}>
              {data.flaggedCount}
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center text-muted text-sm">
          Comparing repository fingerprints…
        </div>
      ) : pairs.length === 0 ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center">
          <ShieldCheck className="w-8 h-8 text-muted mx-auto mb-2" />
          <p className="text-muted text-sm">
            At least 2 evaluated submissions are required in a hackathon to run cross-team similarity checks.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {pairs.map((p) => (
            <div
              key={p.id}
              className={`bg-surface-white border rounded-xl p-5 shadow-subtle space-y-3 ${
                p.flagged ? 'border-red-300 bg-red-50/20' : 'border-border-subtle'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {p.flagged ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700">
                      <AlertTriangle className="w-3.5 h-3.5" /> Flagged
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-700">
                      <ShieldCheck className="w-3.5 h-3.5" /> Clean
                    </span>
                  )}
                  <span className="text-sm font-bold text-graphite">
                    {p.submissionA.teamName} vs {p.submissionB.teamName}
                  </span>
                </div>
                <div className={`text-lg font-mono font-bold ${p.flagged ? 'text-red-600' : 'text-graphite'}`}>
                  {p.similarityPct}% Similarity
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-surface-soft border border-border-subtle">
                  <div className="font-semibold text-graphite">{p.submissionA.projectTitle}</div>
                  <a href={p.submissionA.githubRepoUrl} target="_blank" rel="noreferrer" className="text-signal-blue inline-flex items-center gap-1 hover:underline mt-0.5">
                    {p.submissionA.githubRepoUrl} <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="p-3 rounded-lg bg-surface-soft border border-border-subtle">
                  <div className="font-semibold text-graphite">{p.submissionB.projectTitle}</div>
                  <a href={p.submissionB.githubRepoUrl} target="_blank" rel="noreferrer" className="text-signal-blue inline-flex items-center gap-1 hover:underline mt-0.5">
                    {p.submissionB.githubRepoUrl} <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 text-xs text-muted">
                <span>Code Token Overlap: <strong className="text-graphite">{p.breakdown.codeTokenOverlapPct}%</strong></span>
                <span>File Tree Overlap: <strong className="text-graphite">{p.breakdown.fileTreeOverlapPct}%</strong></span>
                <span>Dependency Overlap: <strong className="text-graphite">{p.breakdown.dependencyOverlapPct}%</strong></span>
              </div>

              {p.reasons.length > 0 && (
                <ul className="list-disc list-inside text-xs text-slate-deep space-y-0.5">
                  {p.reasons.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
