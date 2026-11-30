import React, { useEffect, useState } from 'react';
import submissionService from '../../services/submissionService';
import { ShieldCheck, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import SubmissionLLMPanel from '../../components/llm/SubmissionLLMPanel';

export default function ParticipantResults() {
  const [submissions, setSubmissions] = useState([]);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    submissionService.getMySubmissions()
      .then(async (subs) => {
        setSubmissions(subs);
        const first = subs.find((s) => s.isPublished) || subs.find((s) => s.status === 'evaluated');
        if (first) {
          const detail = await submissionService.getSubmissionDetail(first.id);
          setSelectedDetail(detail);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function selectSub(id) {
    const detail = await submissionService.getSubmissionDetail(id);
    setSelectedDetail(detail);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold text-graphite">Evaluation Results</h1>
        <p className="text-sm text-muted">View automated AI evaluation reports and final published scores.</p>
      </div>

      {loading ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center text-muted text-sm">Loading…</div>
      ) : submissions.length === 0 ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center">
          <ShieldCheck className="w-8 h-8 text-muted mx-auto mb-2" />
          <p className="text-muted text-sm">No submissions found. Submit your repository first.</p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-5">
          {/* Submission list */}
          <div className="space-y-2">
            {submissions.map((s) => (
              <button
                key={s.id}
                onClick={() => selectSub(s.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors ${
                  selectedDetail?.submission?.id === s.id
                    ? 'bg-signal-blue-light/50 border-signal-blue'
                    : 'bg-surface-white border-border-subtle hover:bg-surface-soft'
                }`}
              >
                <div className="font-semibold text-sm text-graphite">{s.projectTitle}</div>
                <div className="text-xs text-muted mt-0.5">{s.hackathonName} · {s.teamName}</div>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className={s.isPublished ? 'text-brand-success font-semibold' : 'text-amber-600 font-semibold'}>
                    {s.isPublished ? 'Published' : 'Awaiting Publish'}
                  </span>
                  {s.isPublished && s.finalScore !== null ? (
                    <span className="font-bold text-graphite">{s.finalScore} / 100</span>
                  ) : s.aiTotalScore !== null ? (
                    <span className="font-bold text-graphite">AI: {s.aiTotalScore} / 100</span>
                  ) : null}
                </div>
              </button>
            ))}
          </div>

          {/* Detail Report */}
          <div className="lg:col-span-2">
            {!selectedDetail ? (
              <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center text-muted text-sm">
                Select a submission to view its evaluation report.
              </div>
            ) : !selectedDetail.submission.isPublished && selectedDetail.submission.aiTotalScore === null ? (
              <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center space-y-2">
                <Clock className="w-8 h-8 text-amber-500 mx-auto" />
                <h3 className="font-semibold text-graphite text-sm">Evaluation not finished yet</h3>
                <p className="text-xs text-muted max-w-md mx-auto">
                  The score and report will appear here as soon as the evaluation completes.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle flex items-center justify-between">
                  <div>
                    <h2 className="font-bold text-graphite text-base">{selectedDetail.submission.projectTitle}</h2>
                    <p className="text-xs text-muted">{selectedDetail.submission.hackathonName}</p>
                    {selectedDetail.submission.adminFeedback && (
                      <p className="text-xs text-graphite mt-2 bg-surface-soft p-2.5 rounded border border-border-subtle">
                        <strong>Organizer Feedback:</strong> {selectedDetail.submission.adminFeedback}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    {selectedDetail.submission.isPublished ? (
                      <>
                        <div className="text-xs text-muted uppercase font-semibold">Final Score</div>
                        <div className="text-3xl font-bold text-signal-blue">{selectedDetail.submission.finalScore} <span className="text-sm text-muted">/ 100</span></div>
                        <div className="text-xs text-muted">AI Score: {selectedDetail.submission.aiTotalScore}</div>
                      </>
                    ) : (
                      <>
                        <div className="text-xs text-muted uppercase font-semibold">AI Score (provisional)</div>
                        <div className="text-3xl font-bold text-signal-blue">{selectedDetail.submission.aiTotalScore} <span className="text-sm text-muted">/ 100</span></div>
                        <div className="text-xs text-amber-600 font-semibold">Final score after organizer publishes</div>
                      </>
                    )}
                  </div>
                </div>

                {/* AI agent report + PDF / image tool results */}
                {selectedDetail.llm && <SubmissionLLMPanel llm={selectedDetail.llm} />}

                {/* Criteria Breakdown */}
                <div className="space-y-3">
                  {selectedDetail.reports.map((r) => (
                    <div key={r.id} className="bg-surface-white border border-border-subtle rounded-xl p-4 shadow-subtle space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-semibold text-sm text-graphite">{r.criterionName}</span>
                          <span className="ml-2 text-xs text-muted">Weight: {r.weight}%</span>
                        </div>
                        <span className="font-bold text-sm text-graphite">
                          {r.finalScore} / {r.maxMarks}
                          {r.maxMarks - r.finalScore > 0.05 && (
                            <span className="ml-2 text-xs font-semibold text-red-600">
                              −{(r.maxMarks - r.finalScore).toFixed(1)} lost
                            </span>
                          )}
                        </span>
                      </div>
                      {r.summary && <p className="text-xs text-muted">{r.summary}</p>}
                      {r.strengths?.length > 0 && (
                        <div className="text-xs text-green-700 space-y-0.5">
                          {r.strengths.map((st, idx) => (
                            <div key={idx} className="flex items-start gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {st}
                            </div>
                          ))}
                        </div>
                      )}
                      {r.issues?.length > 0 && (
                        <div className="text-xs text-amber-700 space-y-0.5">
                          <div className="font-semibold">Why marks were deducted:</div>
                          {r.issues.map((iss, idx) => (
                            <div key={idx} className="flex items-start gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> {iss}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
