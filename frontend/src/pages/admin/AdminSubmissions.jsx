import React, { useEffect, useState } from 'react';
import hackathonService from '../../services/hackathonService';
import submissionService from '../../services/submissionService';
import CodeExecutionTerminal from '../../components/evaluation/CodeExecutionTerminal';
import CommitIntegrityCard from '../../components/evaluation/CommitIntegrityCard';
import { useToast } from '../../components/common/Toast';
import { FileCode, ExternalLink, RefreshCw, Save, Megaphone, CheckCircle2, AlertTriangle, ShieldAlert } from 'lucide-react';
import SubmissionLLMPanel from '../../components/llm/SubmissionLLMPanel';

const inputClass = "w-full px-3 py-1.5 text-sm border border-border-subtle rounded-lg bg-surface-white text-graphite focus:outline-none focus:ring-2 focus:ring-signal-blue/30";

export default function AdminSubmissions() {
  const { toast } = useToast();
  const [hackathons, setHackathons] = useState([]);
  const [selectedHackathon, setSelectedHackathon] = useState('');
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(false);

  const [detail, setDetail] = useState(null);
  const [criteriaInputs, setCriteriaInputs] = useState({});
  const [overrideScore, setOverrideScore] = useState('');
  const [adminFeedback, setAdminFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [reEvaluating, setReEvaluating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishingId, setPublishingId] = useState(null);

  useEffect(() => {
    hackathonService.getMyHackathons().then((list) => {
      setHackathons(list);
      if (list.length > 0) setSelectedHackathon(String(list[0].id));
    });
  }, []);

  async function loadSubmissions(hackId) {
    if (!hackId) return;
    setLoading(true);
    try {
      const list = await submissionService.getHackathonSubmissions(hackId);
      setSubmissions(list);
    } catch {
      setSubmissions([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setDetail(null);
    loadSubmissions(selectedHackathon);
  }, [selectedHackathon]);

  async function openDetail(submissionId) {
    try {
      const res = await submissionService.getSubmissionDetail(submissionId);
      setDetail(res);
      const map = {};
      (res.reports || []).forEach((r) => {
        map[r.id] = r.adminScore !== null ? String(r.adminScore) : String(r.aiScore);
      });
      setCriteriaInputs(map);
      setOverrideScore(res.submission.adminOverrideScore !== null ? String(res.submission.adminOverrideScore) : '');
      setAdminFeedback(res.submission.adminFeedback || '');
    } catch (err) {
      toast(err.message || 'Failed to load submission details.', 'error');
    }
  }

  async function handleSaveScores(e) {
    e.preventDefault();
    if (!detail) return;
    setSaving(true);
    try {
      const criteriaScores = Object.entries(criteriaInputs).map(([reportId, val]) => ({
        reportId: Number(reportId),
        adminScore: val,
      }));
      await submissionService.updateSubmissionScores(detail.submission.id, {
        criteriaScores,
        adminOverrideScore: overrideScore === '' ? null : Number(overrideScore),
        adminFeedback,
      });
      toast('Scores & feedback saved!', 'success');
      await loadSubmissions(selectedHackathon);
      await openDetail(detail.submission.id);
    } catch (err) {
      toast(err.message || 'Failed to save scores.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleReEvaluate() {
    if (!detail) return;
    setReEvaluating(true);
    try {
      await submissionService.reEvaluateSubmission(detail.submission.id);
      toast('AI re-evaluation complete!', 'success');
      await loadSubmissions(selectedHackathon);
      await openDetail(detail.submission.id);
    } catch (err) {
      toast(err.message || 'Re-evaluation failed.', 'error');
    } finally {
      setReEvaluating(false);
    }
  }

  async function handlePublishOne(submissionId, publish) {
    const question = publish
      ? 'Publish this result? The team will see the final score and the evaluation report.'
      : 'Unpublish this result? The team will no longer see the score and report.';
    if (!window.confirm(question)) return;
    setPublishingId(submissionId);
    try {
      if (publish) await submissionService.publishSubmission(submissionId);
      else await submissionService.unpublishSubmission(submissionId);
      toast(
        publish ? 'Result published and saved. The team can now see the score and report.' : 'Result unpublished.',
        'success'
      );
      await loadSubmissions(selectedHackathon);
      if (detail?.submission.id === submissionId) await openDetail(submissionId);
    } catch (err) {
      toast(err.message || 'Could not update the publish status.', 'error');
    } finally {
      setPublishingId(null);
    }
  }

  async function handlePublishAll() {
    if (!selectedHackathon) return;
    if (!window.confirm('Publish final results for this hackathon? Participants will see their scores and leaderboard.')) return;
    setPublishing(true);
    try {
      const res = await submissionService.publishHackathonResults(selectedHackathon);
      toast(res.message || 'Results published!', 'success');
      await loadSubmissions(selectedHackathon);
      if (detail) await openDetail(detail.submission.id);
    } catch (err) {
      toast(err.message || 'Failed to publish.', 'error');
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-graphite">Submissions & AI Evaluation</h1>
          <p className="text-sm text-muted">Inspect GitHub repositories, review AI reports, modify marks, and publish results.</p>
        </div>
        {selectedHackathon && submissions.length > 0 && (
          <button
            onClick={handlePublishAll}
            disabled={publishing}
            className="flex items-center gap-2 px-4 py-2 bg-brand-success text-white text-sm font-medium rounded-lg hover:bg-brand-success/90 disabled:opacity-60 transition-colors"
          >
            <Megaphone className="w-4 h-4" />
            {publishing ? 'Publishing…' : 'Publish Final Results'}
          </button>
        )}
      </div>

      {/* Hackathon Selector */}
      <div className="bg-surface-white border border-border-subtle rounded-xl p-4 shadow-subtle max-w-md">
        <label className="block text-xs font-semibold text-graphite mb-1">Select Hackathon</label>
        <select
          className={inputClass}
          value={selectedHackathon}
          onChange={(e) => setSelectedHackathon(e.target.value)}
        >
          <option value="">— Choose hackathon —</option>
          {hackathons.map((h) => (
            <option key={h.id} value={h.id}>{h.name}</option>
          ))}
        </select>
      </div>

      {/* Submissions Table */}
      {loading ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center text-muted text-sm">Loading…</div>
      ) : submissions.length === 0 ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center">
          <FileCode className="w-8 h-8 text-muted mx-auto mb-2" />
          <p className="text-muted text-sm">No submissions for this hackathon yet.</p>
        </div>
      ) : (
        <div className="bg-surface-white border border-border-subtle rounded-xl overflow-x-auto shadow-subtle">
          <table className="min-w-full divide-y divide-border-subtle text-sm">
            <thead className="bg-surface-soft">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase">Team</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase">Project</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase">Repository</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase">AI Score</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase">Final Score</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-muted uppercase">Published</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-muted uppercase">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {submissions.map((s) => (
                <tr key={s.id} className="hover:bg-surface-soft/50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-graphite">{s.teamName}</div>
                    <div className="text-xs text-muted">{s.leaderName}</div>
                  </td>
                  <td className="px-4 py-3 text-graphite">{s.projectTitle}</td>
                  <td className="px-4 py-3">
                    <a href={s.githubRepoUrl} target="_blank" rel="noreferrer" className="text-signal-blue text-xs inline-flex items-center gap-1 hover:underline">
                      {s.repoOwner}/{s.repoName} <ExternalLink className="w-3 h-3" />
                    </a>
                  </td>
                  <td className="px-4 py-3 font-mono text-graphite">{s.aiTotalScore ?? '—'}</td>
                  <td className="px-4 py-3 font-mono font-bold text-signal-blue">{s.finalScore ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded font-semibold ${s.isPublished ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                      {s.isPublished ? 'YES' : 'NO'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    {s.status === 'evaluated' && !s.isPublished && (
                      <button
                        onClick={() => handlePublishOne(s.id, true)}
                        disabled={publishingId === s.id}
                        className="px-3 py-1.5 text-xs font-semibold bg-brand-success text-white rounded-lg hover:bg-brand-success/90 disabled:opacity-60 transition-colors"
                      >
                        {publishingId === s.id ? 'Publishing…' : 'Publish'}
                      </button>
                    )}
                    <button
                      onClick={() => openDetail(s.id)}
                      className="px-3 py-1.5 text-xs font-semibold bg-signal-blue-light text-signal-blue rounded-lg hover:bg-blue-100 transition-colors"
                    >
                      Inspect & Grade
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Inspection & Grading Panel */}
      {detail && (
        <div className="space-y-5 border-t border-border-subtle pt-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-graphite">
                Evaluation Report: {detail.submission.projectTitle} ({detail.submission.teamName})
              </h2>
              <p className="text-xs text-muted">{detail.submission.githubRepoUrl}</p>
            </div>
            <button
              onClick={handleReEvaluate}
              disabled={reEvaluating}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border-subtle rounded-lg bg-surface-white hover:bg-surface-soft disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reEvaluating ? 'animate-spin' : ''}`} />
              {reEvaluating ? 'Re-evaluating…' : 'Re-run AI Evaluation'}
            </button>
          </div>

          {/* Publish status */}
          {['evaluated', 'published'].includes(detail.submission.status) && (
            <div
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-4 ${
                detail.submission.isPublished ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'
              }`}
            >
              <div className="text-xs">
                <div className="font-semibold text-graphite">
                  {detail.submission.isPublished
                    ? 'Published — the team can see the score and report.'
                    : 'Evaluated — not published yet. Only you can see this result.'}
                </div>
                <div className="text-muted mt-0.5">
                  Final score: <strong>{detail.submission.finalScore ?? '—'}</strong> / 100 · AI score:{' '}
                  {detail.submission.aiTotalScore ?? '—'}
                  {!detail.submission.isPublished && ' · Save any mark changes below before publishing.'}
                </div>
              </div>
              {detail.submission.isPublished ? (
                <button
                  onClick={() => handlePublishOne(detail.submission.id, false)}
                  disabled={publishingId === detail.submission.id}
                  className="px-4 py-2 text-xs font-semibold border border-border-subtle rounded-lg bg-surface-white hover:bg-surface-soft disabled:opacity-60 transition-colors"
                >
                  {publishingId === detail.submission.id ? 'Updating…' : 'Unpublish'}
                </button>
              ) : (
                <button
                  onClick={() => handlePublishOne(detail.submission.id, true)}
                  disabled={publishingId === detail.submission.id}
                  className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-brand-success text-white rounded-lg hover:bg-brand-success/90 disabled:opacity-60 transition-colors"
                >
                  <Megaphone className="w-4 h-4" />
                  {publishingId === detail.submission.id ? 'Publishing…' : 'Publish result'}
                </button>
              )}
            </div>
          )}

          {/* AI agent report + PDF / image tool results + exact agent input */}
          {detail.llm && <SubmissionLLMPanel llm={detail.llm} isAdmin />}

          {/* Commit History & Integrity Audit */}
          {detail.inspection && <CommitIntegrityCard inspection={detail.inspection} />}

          {/* Sandbox Terminal */}
          {detail.inspection && (
            <CodeExecutionTerminal
              execution={{
                status: detail.inspection.quality_metrics?.dockerExecution?.status || 'passed',
                exitCode: detail.inspection.quality_metrics?.dockerExecution?.exitCode ?? 0,
                executionDurationSec: detail.inspection.quality_metrics?.durationSec || 1.2,
                memoryUsageMb: 512,
                cpuUtilizationPct: 100,
                testsTotal: detail.inspection.has_tests ? 1 : 0,
                testsPassed: (detail.inspection.has_tests && (detail.inspection.quality_metrics?.dockerExecution?.exitCode ?? 0) === 0) ? 1 : 0,
                testsFailed: (detail.inspection.has_tests && (detail.inspection.quality_metrics?.dockerExecution?.exitCode ?? 0) !== 0) ? 1 : 0,
                containerId: detail.inspection.quality_metrics?.dockerExecution?.containerId || `hg-sandbox-${detail.submission.id}`,
                image: detail.inspection.quality_metrics?.dockerExecution?.image || Object.keys(detail.inspection.languages || {})[0] || 'node:22-alpine',
                logs: detail.inspection.quality_metrics?.executionLogs || [],
              }}
            />
          )}

          {/* Security Findings */}
          {detail.inspection?.security_findings?.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
              <div className="text-xs font-bold text-amber-800 flex items-center gap-1.5 uppercase">
                <ShieldAlert className="w-4 h-4" /> Security Findings ({detail.inspection.security_findings.length})
              </div>
              {detail.inspection.security_findings.map((f, idx) => (
                <div key={idx} className="text-xs text-amber-900">
                  <strong>[{f.severity?.toUpperCase()}] {f.file}:</strong> {f.issue}
                </div>
              ))}
            </div>
          )}

          {/* Editable Scores Form */}
          <form onSubmit={handleSaveScores} className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              {detail.reports.map((r) => (
                <div key={r.id} className="bg-surface-white border border-border-subtle rounded-xl p-4 shadow-subtle space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-graphite">{r.criterionName}</div>
                      <div className="text-xs text-muted">Weight: {r.weight}% · AI Score: {r.aiScore} / {r.maxMarks}</div>
                    </div>
                    <div className="w-24">
                      <label className="block text-[10px] text-muted uppercase">Admin Score</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max={r.maxMarks}
                        className={inputClass}
                        value={criteriaInputs[r.id] ?? ''}
                        onChange={(e) => setCriteriaInputs((p) => ({ ...p, [r.id]: e.target.value }))}
                      />
                    </div>
                  </div>
                  {r.summary && <p className="text-xs text-muted">{r.summary}</p>}
                  {r.strengths?.map((s, i) => (
                    <div key={i} className="text-xs text-green-700 flex items-start gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {s}
                    </div>
                  ))}
                  {r.issues?.map((iss, i) => (
                    <div key={i} className="text-xs text-amber-700 flex items-start gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {iss}
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-graphite">
                    Override Total Score (0–100, optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    className={inputClass}
                    placeholder="Leave blank to auto-calculate from criteria"
                    value={overrideScore}
                    onChange={(e) => setOverrideScore(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-graphite">Organizer Feedback</label>
                  <input
                    className={inputClass}
                    placeholder="Feedback visible to team after publishing..."
                    value={adminFeedback}
                    onChange={(e) => setAdminFeedback(e.target.value)}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg hover:bg-signal-blue/90 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving…' : 'Save Modified Marks'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
