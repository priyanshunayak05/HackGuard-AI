import React, { useState } from 'react';
import {
  FileText,
  Sparkles,
  X,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  ExternalLink,
} from 'lucide-react';
import Button from '../common/Button';
import { useToast } from '../common/Toast';
import { evaluatePdf } from '../../services/llmService';
import FileDropzone from './FileDropzone';
import useObjectUrl from './useObjectUrl';
import { formatBytes } from './fileUtils';

const MAX_PDF_BYTES = 10 * 1024 * 1024;

const inputClass =
  'w-full px-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white text-graphite focus:outline-none focus:ring-2 focus:ring-signal-blue/30 focus:border-signal-blue transition';

function barColor(pct) {
  if (pct >= 80) return 'bg-brand-success';
  if (pct >= 60) return 'bg-signal-blue';
  return 'bg-brand-warning';
}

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

export default function PdfEvaluatorPanel() {
  const { toast } = useToast();
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [focus, setFocus] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const previewUrl = useObjectUrl(file);

  function chooseFile(next) {
    setFile(next);
    setResult(null);
    setError('');
  }

  async function handleEvaluate() {
    if (!file) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await evaluatePdf(file, { title: title.trim(), focus: focus.trim() });
      setResult(res.result);
      toast('PDF evaluated.', 'success');
    } catch (err) {
      setError(err.message || 'Evaluation failed.');
    } finally {
      setLoading(false);
    }
  }

  const evaluation = result?.evaluation;

  return (
    <section className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-5">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-lg bg-signal-blue-light border border-blue-200/60 text-signal-blue flex items-center justify-center shrink-0">
          <FileText className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-graphite">PDF Evaluator</h2>
          <p className="text-xs text-muted mt-0.5">
            Upload a PDF. The text is read and scored against a rubric by the Groq model.
          </p>
        </div>
      </div>

      {!file ? (
        <FileDropzone
          accept="application/pdf,.pdf"
          maxBytes={MAX_PDF_BYTES}
          title="Drop a PDF here or click to choose"
          hint="PDF only, up to 10 MB"
          onFile={chooseFile}
          onReject={(message) => toast(message, 'error')}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-surface-soft border border-border-subtle">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-signal-blue shrink-0" />
              <span className="text-xs font-medium text-graphite truncate">{file.name}</span>
              <span className="text-[11px] text-muted font-mono shrink-0">{formatBytes(file.size)}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {previewUrl && (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1.5 text-muted hover:text-graphite transition-colors"
                  title="Open in a new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
              <button
                type="button"
                onClick={() => chooseFile(null)}
                disabled={loading}
                className="p-1.5 text-muted hover:text-red-500 transition-colors disabled:opacity-50"
                title="Remove file"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {previewUrl && (
            <iframe
              src={previewUrl}
              title="Uploaded PDF preview"
              className="w-full h-[420px] rounded-lg border border-border-subtle bg-surface-soft"
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-graphite">Document title (optional)</label>
              <input
                className={inputClass}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder="e.g. Project proposal"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-graphite">Focus (optional)</label>
              <input
                className={inputClass}
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                maxLength={300}
                placeholder="e.g. Is the architecture clear?"
              />
            </div>
          </div>

          <Button icon={Sparkles} loading={loading} onClick={handleEvaluate}>
            {loading ? 'Evaluating…' : 'Evaluate PDF'}
          </Button>
        </div>
      )}

      {error && (
        <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-lg p-2.5">{error}</p>
      )}

      {result && evaluation && (
        <div className="border-t border-border-subtle pt-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                  result.mode === 'llm'
                    ? 'bg-indigo-50 border-indigo-200 text-brand-ai'
                    : 'bg-surface-soft border-border-subtle text-slate-deep'
                }`}
              >
                {result.mode === 'llm' ? `AI · ${result.model}` : 'Rule-based'}
              </span>
              <span className="text-[11px] text-muted font-mono">
                {result.file.pages} page(s) · {result.file.words} words
                {result.file.truncated ? ' · long text shortened for the model' : ''}
              </span>
            </div>

            <div className="flex items-baseline gap-2 bg-surface-soft border border-border-subtle rounded-lg px-4 py-2 self-start sm:self-auto">
              <span className="text-xs text-muted font-medium uppercase font-mono">Score:</span>
              <span className="text-2xl font-bold font-mono text-graphite tabular-nums">
                {evaluation.overallScore.toFixed(1)}
              </span>
              <span className="text-xs text-muted font-mono">/ 100</span>
            </div>
          </div>

          {result.warning && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
              {result.warning}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {evaluation.criteria.map((c) => {
              const pct = Math.round((c.score / c.max) * 100);
              return (
                <div key={c.name} className="p-3.5 bg-surface-soft/60 border border-border-subtle rounded-lg space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-graphite">{c.name}</span>
                    <span className="font-mono font-semibold text-graphite tabular-nums">
                      {c.score.toFixed(1)} / {c.max}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-border-subtle rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${barColor(pct)}`} style={{ width: `${pct}%` }} />
                  </div>
                  {c.comment && <p className="text-[11px] text-muted leading-relaxed">{c.comment}</p>}
                </div>
              );
            })}
          </div>

          {evaluation.summary && (
            <div className="p-4 bg-blue-50/40 border border-blue-200/60 rounded-lg space-y-1.5">
              <div className="text-xs font-bold text-slate-deep uppercase tracking-wider font-mono">Summary</div>
              <p className="text-xs text-slate-deep leading-relaxed">{evaluation.summary}</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <BulletList
              title="Strengths"
              icon={CheckCircle2}
              tone="text-brand-success"
              dot="bg-brand-success"
              items={evaluation.strengths}
            />
            <BulletList
              title="Weaknesses"
              icon={AlertTriangle}
              tone="text-brand-warning"
              dot="bg-brand-warning"
              items={evaluation.weaknesses}
            />
          </div>

          <BulletList
            title="Suggestions"
            icon={Lightbulb}
            tone="text-brand-ai"
            dot="bg-brand-ai"
            items={evaluation.suggestions}
          />

          <details className="border border-border-subtle rounded-lg p-3 bg-surface-subtle/60">
            <summary className="text-xs font-semibold text-graphite cursor-pointer">
              Text read from the PDF
            </summary>
            <pre className="mt-2 text-[11px] text-slate-deep font-mono whitespace-pre-wrap break-words max-h-60 overflow-y-auto">
              {result.extractedTextPreview}
            </pre>
          </details>
        </div>
      )}
    </section>
  );
}
