import React from 'react';
import {
  Sparkles,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Lightbulb,
  Database,
} from 'lucide-react';

function BulletList({ title, icon: Icon, tone, dot, items }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="border border-border-subtle rounded-lg p-4 bg-surface-white space-y-2.5">
      <div className={`text-xs font-bold uppercase tracking-wider font-mono flex items-center gap-1.5 ${tone}`}>
        <Icon className="w-4 h-4" />
        <span>{title}</span>
      </div>
      <ul className="space-y-2 text-xs text-graphite">
        {items.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2">
            <span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${dot}`} />
            <span className="leading-relaxed">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PdfResult({ attachment }) {
  const r = attachment.result || {};
  const evaluation = r.evaluation;
  return (
    <div className="border border-border-subtle rounded-lg p-3.5 bg-surface-white space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-signal-blue shrink-0" />
          <span className="text-xs font-semibold text-graphite truncate">{attachment.fileName}</span>
        </div>
        {attachment.status === 'processed' && evaluation && (
          <span className="text-xs font-mono text-graphite">
            PDF tool score: <strong>{evaluation.overallScore}</strong> / 100
            <span className="text-muted"> ({r.mode === 'llm' ? 'AI' : 'rule-based'})</span>
          </span>
        )}
      </div>

      {attachment.status !== 'processed' ? (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
          Could not read this PDF: {attachment.error || 'unknown error'}
        </p>
      ) : (
        <>
          <p className="text-[11px] text-muted font-mono">
            {r.file?.pages} page(s) · {r.file?.words} words
          </p>
          {evaluation?.summary && <p className="text-xs text-slate-deep leading-relaxed">{evaluation.summary}</p>}
          <details className="rounded border border-border-subtle bg-surface-subtle/60 p-2.5">
            <summary className="text-xs font-semibold text-graphite cursor-pointer">Text read from the PDF</summary>
            <pre className="mt-2 text-[11px] text-slate-deep font-mono whitespace-pre-wrap break-words max-h-60 overflow-y-auto">
              {r.extractedText || r.extractedTextPreview}
            </pre>
          </details>
        </>
      )}
    </div>
  );
}

const RELEVANCE_STYLES = {
  relevant: { label: 'Relevant', className: 'bg-green-100 text-green-700' },
  partly_relevant: { label: 'Partly relevant', className: 'bg-amber-100 text-amber-800' },
  irrelevant: { label: 'Not relevant', className: 'bg-red-100 text-red-700' },
  unclear: { label: 'Unclear', className: 'bg-gray-100 text-gray-600' },
};

// The agent's verdict on whether each uploaded file relates to the hackathon and the project.
function AttachmentChecks({ checks }) {
  if (!Array.isArray(checks) || checks.length === 0) return null;
  return (
    <div className="border border-border-subtle rounded-lg p-4 bg-surface-white space-y-2.5">
      <div className="text-xs font-bold uppercase tracking-wider font-mono text-slate-deep">
        Attachment relevance
      </div>
      <ul className="space-y-2">
        {checks.map((check, idx) => {
          const style = RELEVANCE_STYLES[check.relevance] || RELEVANCE_STYLES.unclear;
          const Icon = check.kind === 'pdf' ? FileText : ImageIcon;
          return (
            <li key={idx} className="flex flex-wrap items-start gap-2 text-xs">
              <Icon className="w-4 h-4 text-muted shrink-0 mt-0.5" />
              <span className="font-mono text-[11px] text-graphite break-all">{check.name}</span>
              <span className={`px-2 py-0.5 rounded font-semibold text-[11px] ${style.className}`}>{style.label}</span>
              {check.note && <span className="text-muted leading-relaxed basis-full pl-6">{check.note}</span>}
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] text-muted">Files that are not relevant are ignored when scoring and never add marks.</p>
    </div>
  );
}

export default function SubmissionLLMPanel({ llm, isAdmin = false }) {
  if (!llm) return null;

  const { available, attachments = [], aiReport } = llm;
  const pdfs = attachments.filter((a) => a.kind === 'pdf');
  const images = attachments.filter((a) => a.kind === 'image');
  const out = aiReport?.output || {};

  if (available === false) {
    return isAdmin ? (
      <div className="flex items-start gap-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
        <Database className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          The AI report tables are missing. In the backend folder run{' '}
          <code className="font-mono">node --env-file=.env scripts/run-phase3-migration.mjs</code>.
        </span>
      </div>
    ) : null;
  }

  return (
    <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-5">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-200 text-brand-ai flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-graphite">AI Agent Evaluation</h3>
          <p className="text-xs text-muted mt-0.5">
            The agent scored this submission from the GitHub inspection, the PDF text and the image descriptions.
          </p>
        </div>
      </div>

      {/* Agent report */}
      {aiReport ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                aiReport.mode === 'llm'
                  ? 'bg-indigo-50 border-indigo-200 text-brand-ai'
                  : 'bg-surface-soft border-border-subtle text-slate-deep'
              }`}
            >
              {aiReport.mode === 'llm' ? `AI agent · ${aiReport.model}` : 'Rule-based'}
            </span>
            {aiReport.promptVersion && (
              <span className="text-[11px] text-muted font-mono">prompt {aiReport.promptVersion}</span>
            )}
            {isAdmin && out.baselineTotal !== undefined && (
              <span className="text-[11px] text-muted font-mono">
                rule-based baseline {out.baselineTotal} / 100 · final {out.finalTotal} / 100
              </span>
            )}
          </div>

          {aiReport.warning && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
              {aiReport.warning}
            </p>
          )}

          {out.overallSummary && (
            <div className="p-4 bg-blue-50/40 border border-blue-200/60 rounded-lg space-y-1.5">
              <div className="text-xs font-bold text-slate-deep uppercase tracking-wider font-mono">Summary</div>
              <p className="text-xs text-slate-deep leading-relaxed">{out.overallSummary}</p>
            </div>
          )}

          <AttachmentChecks checks={out.attachmentChecks} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <BulletList
              title="Strengths"
              icon={CheckCircle2}
              tone="text-brand-success"
              dot="bg-brand-success"
              items={out.strengths}
            />
            <BulletList
              title="Weaknesses"
              icon={AlertTriangle}
              tone="text-brand-warning"
              dot="bg-brand-warning"
              items={out.weaknesses}
            />
          </div>
          <BulletList
            title="Integrity notes"
            icon={ShieldAlert}
            tone="text-brand-danger"
            dot="bg-brand-danger"
            items={out.integrityNotes}
          />
          <BulletList
            title="Suggestions"
            icon={Lightbulb}
            tone="text-brand-ai"
            dot="bg-brand-ai"
            items={out.suggestions}
          />
        </div>
      ) : (
        <p className="text-xs text-muted">
          {isAdmin
            ? 'No AI agent report is saved for this submission yet. Use "Re-run AI Evaluation".'
            : 'The AI agent report is shown here once the organizers publish the results.'}
        </p>
      )}

      {/* Tool results */}
      <div className="border-t border-border-subtle pt-4 space-y-3">
        <div className="text-xs font-bold text-graphite uppercase tracking-wider font-mono">
          Tool results from your uploads
        </div>

        {pdfs.length === 0 && images.length === 0 && (
          <p className="text-xs text-muted">No PDF or images were attached to this submission.</p>
        )}

        {pdfs.map((a) => (
          <PdfResult key={a.id} attachment={a} />
        ))}

        {images.length > 0 && (
          <div className="border border-border-subtle rounded-lg p-3.5 bg-surface-white space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-graphite">
              <ImageIcon className="w-4 h-4 text-brand-ai" /> Image to text
            </div>
            <ul className="space-y-2">
              {images.map((a) => (
                <li key={a.id} className="text-xs text-slate-deep leading-relaxed">
                  <span className="font-mono text-[11px] text-muted">{a.fileName}</span>
                  <div>
                    {a.status === 'processed' ? (
                      a.result?.caption
                    ) : (
                      <span className="text-amber-800">Could not describe this image: {a.error || 'unknown error'}</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-[11px] text-muted">Uploaded files are not stored; only the text the tools produced is saved.</p>
      </div>

      {/* Exact agent input (admin) */}
      {isAdmin && aiReport?.agentInput && (
        <details className="border border-border-subtle rounded-lg p-3 bg-surface-subtle/60">
          <summary className="text-xs font-semibold text-graphite cursor-pointer">
            Exact input sent to the AI agent (GitHub + PDF + image tool outputs)
          </summary>
          <pre className="mt-2 text-[11px] text-slate-deep font-mono whitespace-pre-wrap break-words max-h-96 overflow-y-auto">
            {aiReport.agentInput}
          </pre>
        </details>
      )}
    </div>
  );
}
