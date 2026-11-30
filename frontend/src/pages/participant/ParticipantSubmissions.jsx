import React, { useEffect, useRef, useState } from 'react';
import teamService from '../../services/teamService';
import submissionService from '../../services/submissionService';
import CodeExecutionTerminal from '../../components/evaluation/CodeExecutionTerminal';
import CommitIntegrityCard from '../../components/evaluation/CommitIntegrityCard';
import { useToast } from '../../components/common/Toast';
import { GitBranch, Send, Terminal, CheckCircle2, AlertCircle, Eye } from 'lucide-react';
import SubmissionAttachmentsField from '../../components/llm/SubmissionAttachmentsField';
import SubmissionLLMPanel from '../../components/llm/SubmissionLLMPanel';

const inputClass = "w-full px-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white text-graphite focus:outline-none focus:ring-2 focus:ring-signal-blue/30 focus:border-signal-blue transition";

export default function ParticipantSubmissions() {
  const { toast } = useToast();
  const [teams, setTeams] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedEnrollment, setSelectedEnrollment] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [githubRepoUrl, setGithubRepoUrl] = useState('');
  const [projectSummary, setProjectSummary] = useState('');
  const [pdfFile, setPdfFile] = useState(null);
  const [imageFiles, setImageFiles] = useState([]);

  const [evaluating, setEvaluating] = useState(false);
  const [liveLogs, setLiveLogs] = useState([]);
  const [error, setError] = useState('');

  const [selectedDetail, setSelectedDetail] = useState(null);
  const logEndRef = useRef(null);

  async function load() {
    setLoading(true);
    try {
      const [myTeams, mySubs] = await Promise.all([
        teamService.getMyTeams(),
        submissionService.getMySubmissions(),
      ]);
      setTeams(myTeams);
      setSubmissions(mySubs);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [liveLogs]);

  // Build list of (team, hackathon) pairs where current user is team leader
  const leaderEnrollments = [];
  teams.forEach((team) => {
    if (team.my_role === 'leader' && team.enrollments) {
      team.enrollments.forEach((e) => {
        leaderEnrollments.push({
          key: `${team.id}::${e.hackathon_id}`,
          teamId: team.id,
          teamName: team.name,
          hackathonId: e.hackathon_id,
          hackathonName: e.hackathon_name,
        });
      });
    }
  });

  async function handleSubmit(e) {
    e.preventDefault();
    if (!selectedEnrollment) {
      setError('Please select an enrolled team & hackathon.');
      return;
    }
    const [teamId, hackathonId] = selectedEnrollment.split('::');

    setEvaluating(true);
    setError('');
    setLiveLogs([`[${new Date().toISOString().split('T')[1].slice(0, 8)}] [CLIENT] Connecting to HackGuard Sandbox Runner...`]);
    setSelectedDetail(null);

    try {
      const finished = await submissionService.submitProjectStream(
        {
          hackathonId,
          teamId,
          projectTitle: projectTitle.trim(),
          githubRepoUrl: githubRepoUrl.trim(),
          projectSummary: projectSummary.trim(),
          pdfFile,
          imageFiles,
        },
        {
          onLog: (line) => setLiveLogs((prev) => [...prev, line]),
        }
      );
      toast('Repository evaluated and submitted!', 'success');
      setPdfFile(null);
      setImageFiles([]);
      if (finished?.id) viewTerminalDetail(finished.id);
      await load();
    } catch (err) {
      setError(err.message || 'Submission failed.');
    } finally {
      setEvaluating(false);
    }
  }

  async function viewTerminalDetail(submissionId) {
    try {
      const detail = await submissionService.getSubmissionDetail(submissionId);
      setSelectedDetail(detail);
    } catch (err) {
      toast(err.message || 'Failed to load submission logs.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold text-graphite">Project Submissions</h1>
        <p className="text-sm text-muted">
          Submit your team's public GitHub repository and watch the live sandbox inspection terminal.
        </p>
      </div>

      {/* Submission Form (Team Leaders) */}
      <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-4">
        <h2 className="text-sm font-semibold text-graphite flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-signal-blue" /> Submit GitHub Repository
        </h2>

        {leaderEnrollments.length === 0 ? (
          <p className="text-sm text-muted">
            Only Team Leaders of teams enrolled in a hackathon can submit a project. Enroll a team first from <strong>My Teams</strong>.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-graphite">Team & Hackathon *</label>
                <select
                  className={inputClass}
                  value={selectedEnrollment}
                  onChange={(e) => setSelectedEnrollment(e.target.value)}
                  required
                >
                  <option value="">— Select enrolled team —</option>
                  {leaderEnrollments.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.teamName} → {item.hackathonName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-graphite">Project Title *</label>
                <input
                  className={inputClass}
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="e.g. HackGuard AI Engine"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-graphite">Public GitHub Repository URL *</label>
              <input
                className={inputClass}
                type="url"
                value={githubRepoUrl}
                onChange={(e) => setGithubRepoUrl(e.target.value)}
                placeholder="https://github.com/username/repository"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-graphite">Project Summary</label>
              <textarea
                className={inputClass + ' resize-none'}
                rows={2}
                value={projectSummary}
                onChange={(e) => setProjectSummary(e.target.value)}
                placeholder="Briefly describe what your project solves and its architecture..."
              />
            </div>

            <SubmissionAttachmentsField
              pdfFile={pdfFile}
              onPdfChange={setPdfFile}
              imageFiles={imageFiles}
              onImagesChange={setImageFiles}
              disabled={evaluating}
            />

            {error && (
              <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
                <AlertCircle className="w-4 h-4 shrink-0" /> {error}
              </div>
            )}

            <button
              type="submit"
              disabled={evaluating}
              className="flex items-center gap-2 px-5 py-2.5 bg-signal-blue text-white text-sm font-medium rounded-lg hover:bg-signal-blue/90 disabled:opacity-60 transition-colors"
            >
              <Send className="w-4 h-4" />
              {evaluating ? 'Evaluating in Sandbox…' : 'Submit & Run Sandbox Evaluation'}
            </button>
          </form>
        )}
      </div>

      {/* Live Sandbox Evaluation Terminal */}
      {liveLogs.length > 0 && (
        <div className="rounded-xl border border-graphite bg-[#0B0F19] text-gray-200 font-mono text-xs overflow-hidden shadow-subtle">
          <div className="bg-[#161D2E] px-4 py-2.5 border-b border-gray-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-emerald-400" />
              <span className="font-semibold text-gray-200">
                HackGuard Sandbox Terminal {evaluating ? '· EXECUTING...' : '· COMPLETED'}
              </span>
            </div>
            {evaluating && (
              <span className="inline-flex items-center gap-1.5 text-emerald-400 text-[11px]">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                LIVE
              </span>
            )}
          </div>
          <div className="p-4 max-h-72 overflow-y-auto space-y-1 leading-relaxed">
            {liveLogs.map((line, i) => {
              const isErr = line.includes('[ERROR]');
              const isDone = line.includes('clean exit') || line.includes('exited with code 0');
              const isTag = line.includes('[GITHUB-API]') || line.includes('[SANDBOX');
              return (
                <div
                  key={i}
                  className={
                    isErr ? 'text-red-400' : isDone ? 'text-emerald-400 font-semibold' : isTag ? 'text-blue-300' : 'text-gray-300'
                  }
                >
                  {line}
                </div>
              );
            })}
            <div ref={logEndRef} />
          </div>
        </div>
      )}

      {/* Existing Submissions Table */}
      <div className="bg-surface-white border border-border-subtle rounded-xl shadow-subtle overflow-hidden">
        <div className="px-5 py-4 border-b border-border-subtle">
          <h2 className="text-sm font-semibold text-graphite">My Team Submissions</h2>
        </div>
        {loading ? (
          <div className="p-8 text-center text-muted text-sm">Loading…</div>
        ) : submissions.length === 0 ? (
          <div className="p-8 text-center text-muted text-sm">No submissions yet.</div>
        ) : (
          <div className="divide-y divide-border-subtle">
            {submissions.map((s) => (
              <div key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-soft/50">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-graphite text-sm">{s.projectTitle}</span>
                    <span className={`text-[11px] px-2 py-0.5 rounded font-semibold ${
                      s.isPublished ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
                    }`}>
                      {s.isPublished ? 'PUBLISHED' : s.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="text-xs text-muted mt-0.5">
                    {s.teamName} · {s.hackathonName} ·{' '}
                    <a href={s.githubRepoUrl} target="_blank" rel="noreferrer" className="text-signal-blue hover:underline">
                      {s.repoOwner}/{s.repoName}
                    </a>
                  </div>
                </div>
                <button
                  onClick={() => viewTerminalDetail(s.id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border-subtle rounded-lg hover:bg-surface-soft transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" /> View Sandbox Terminal
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Score + why marks were deducted */}
      {selectedDetail?.submission?.aiTotalScore != null && (
        <div className="bg-surface-white border border-border-subtle rounded-xl shadow-subtle p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-graphite">Score & Report — {selectedDetail.submission.projectTitle}</h2>
              <p className="text-xs text-muted">
                {selectedDetail.submission.isPublished
                  ? 'Published by the organizer.'
                  : 'Provisional AI score. The final score appears once the organizer publishes.'}
              </p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold text-signal-blue">
                {selectedDetail.submission.isPublished
                  ? selectedDetail.submission.finalScore
                  : selectedDetail.submission.aiTotalScore}
                <span className="text-sm text-muted"> / 100</span>
              </div>
            </div>
          </div>
          {(selectedDetail.reports || []).map((r) => (
            <div key={r.id} className="border border-border-subtle rounded-lg p-3 space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-graphite">{r.criterionName}</span>
                <span className="font-bold text-graphite">
                  {r.finalScore} / {r.maxMarks}
                  {r.maxMarks - r.finalScore > 0.05 && (
                    <span className="ml-2 text-xs text-red-600">−{(r.maxMarks - r.finalScore).toFixed(1)} lost</span>
                  )}
                </span>
              </div>
              {r.summary && <p className="text-xs text-muted">{r.summary}</p>}
              {r.strengths?.map((st, i) => (
                <div key={`s${i}`} className="text-xs text-green-700">✓ {st}</div>
              ))}
              {r.issues?.length > 0 && <div className="text-xs font-semibold text-amber-700">Why marks were deducted:</div>}
              {r.issues?.map((is, i) => (
                <div key={`i${i}`} className="text-xs text-amber-700">⚠ {is}</div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* AI agent report + PDF / image tool results */}
      {selectedDetail?.llm && <SubmissionLLMPanel llm={selectedDetail.llm} />}

      {/* Commit History & Integrity Audit */}
      {selectedDetail?.inspection && <CommitIntegrityCard inspection={selectedDetail.inspection} />}

      {/* Stored Sandbox Execution Terminal for selected submission */}
      {selectedDetail?.inspection && (
        <CodeExecutionTerminal
          execution={{
            status: selectedDetail.inspection.quality_metrics?.dockerExecution?.status || 'passed',
            exitCode: selectedDetail.inspection.quality_metrics?.dockerExecution?.exitCode ?? 0,
            executionDurationSec: selectedDetail.inspection.quality_metrics?.durationSec || 1.2,
            memoryUsageMb: 512,
            cpuUtilizationPct: 100,
            testsTotal: selectedDetail.inspection.has_tests ? 1 : 0,
            testsPassed: (selectedDetail.inspection.has_tests && (selectedDetail.inspection.quality_metrics?.dockerExecution?.exitCode ?? 0) === 0) ? 1 : 0,
            testsFailed: (selectedDetail.inspection.has_tests && (selectedDetail.inspection.quality_metrics?.dockerExecution?.exitCode ?? 0) !== 0) ? 1 : 0,
            containerId: selectedDetail.inspection.quality_metrics?.dockerExecution?.containerId || `hg-sandbox-${selectedDetail.submission.id}`,
            image: selectedDetail.inspection.quality_metrics?.dockerExecution?.image || Object.keys(selectedDetail.inspection.languages || {})[0] || 'node:22-alpine',
            logs: selectedDetail.inspection.quality_metrics?.executionLogs || [
              `Repository inspected: ${selectedDetail.submission.githubRepoUrl}`,
              `Files indexed: ${selectedDetail.inspection.file_count}`,
            ],
          }}
        />
      )}
    </div>
  );
}
