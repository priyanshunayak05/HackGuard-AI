import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { getLLMStatus } from '../../services/llmService';
import PdfEvaluatorPanel from '../../components/llm/PdfEvaluatorPanel';
import ImageToTextPanel from '../../components/llm/ImageToTextPanel';

export default function AIToolsPage() {
  const [status, setStatus] = useState(null);

  useEffect(() => {
    let active = true;
    getLLMStatus()
      .then((res) => {
        if (active) setStatus(res.status);
      })
      .catch(() => {
        /* the tools still work; the notice is only a hint */
      });
    return () => {
      active = false;
    };
  }, []);

  const notices = [];
  if (status && !status.groqConfigured) {
    notices.push('GROQ_API_KEY is not set on the server. PDF evaluation will use the rule-based fallback.');
  }
  if (status && !status.huggingFaceConfigured && !status.groqConfigured) {
    notices.push('Neither HF_TOKEN nor GROQ_API_KEY is set on the server. Image to text will not work until one is added.');
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-lg font-bold text-graphite">AI Tools</h1>
        <p className="text-sm text-muted">
          Evaluate a PDF document or turn a photo into text. Files are previewed here and are not stored.
        </p>
      </div>

      {notices.length > 0 && (
        <div className="flex items-start gap-2.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            {notices.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </div>
        </div>
      )}

      <PdfEvaluatorPanel />
      <ImageToTextPanel />
    </div>
  );
}
