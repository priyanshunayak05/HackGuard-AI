import React from 'react';
import { GitCommit, ShieldCheck, AlertTriangle, Container } from 'lucide-react';

export default function CommitIntegrityCard({ inspection }) {
  if (!inspection) return null;

  const commitAudit = inspection.quality_metrics?.commitAudit || inspection.repo_metadata?.commitAudit;
  const docker = inspection.quality_metrics?.dockerExecution;

  if (!commitAudit && !docker) return null;

  const integrityScore = commitAudit?.integrityScore ?? 100;
  const flags = commitAudit?.flags || [];
  const dockerStatus = docker?.status || 'skipped';
  const durationLabel = docker?.durationMs
    ? `${docker.durationMs}ms`
    : `${docker?.executionDurationSec ?? 0}s`;

  const dockerBadge =
    dockerStatus === 'passed'
      ? 'bg-green-100 text-green-700'
      : dockerStatus === 'failed'
      ? 'bg-red-100 text-red-700'
      : 'bg-amber-100 text-amber-800';

  return (
    <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitCommit className="w-4 h-4 text-signal-blue" />
          <h3 className="text-sm font-bold text-graphite">Commit History & Sandbox Integrity Audit</h3>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {docker && (
            <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${dockerBadge}`}>
              <Container className="w-3.5 h-3.5" />
              Sandbox: {dockerStatus.toUpperCase()} ({durationLabel})
            </span>
          )}
          {commitAudit && (
            <span
              className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                integrityScore >= 80
                  ? 'bg-green-100 text-green-700'
                  : integrityScore >= 50
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              {integrityScore >= 80 ? <ShieldCheck className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              Integrity: {integrityScore}/100
            </span>
          )}
        </div>
      </div>

      {commitAudit && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-surface-soft border border-border-subtle">
              <div className="text-muted">Commits Sampled</div>
              <div className="text-base font-bold text-graphite mt-0.5">{commitAudit.totalCommitsFetched}</div>
            </div>
            <div className="p-3 rounded-lg bg-surface-soft border border-border-subtle">
              <div className="text-muted">Unique Authors</div>
              <div className="text-base font-bold text-graphite mt-0.5">{commitAudit.uniqueAuthorsCount}</div>
            </div>
            <div className="p-3 rounded-lg bg-surface-soft border border-border-subtle">
              <div className="text-muted">Pre-Hackathon Commits</div>
              <div className="text-base font-bold text-graphite mt-0.5">
                {commitAudit.preHackathonCommitsCount} ({commitAudit.preHackathonRatio}%)
              </div>
            </div>
            <div className="p-3 rounded-lg bg-surface-soft border border-border-subtle">
              <div className="text-muted">Single-Commit Dump</div>
              <div className={`text-base font-bold mt-0.5 ${commitAudit.singleCommitDump ? 'text-red-600' : 'text-brand-success'}`}>
                {commitAudit.singleCommitDump ? 'FLAGGED' : 'No'}
              </div>
            </div>
          </div>

          {flags.length > 0 ? (
            <div className="space-y-1.5">
              {flags.map((f, idx) => (
                <div
                  key={idx}
                  className={`flex items-center gap-2 text-xs px-3 py-2 rounded-lg border ${
                    f.severity === 'high'
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    <strong className="uppercase">[{f.severity}]</strong> {f.message}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-brand-success flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              No commit-history anomalies or pre-built repository flags detected.
            </div>
          )}
        </>
      )}
    </div>
  );
}
