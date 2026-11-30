import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import hackathonService from '../../services/hackathonService';
import { Trophy, Calendar, Users, ChevronRight, ChevronLeft, Rocket } from 'lucide-react';
import ResubmissionOption from '../../components/common/ResubmissionOption';

const inputClass = "w-full px-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white text-graphite focus:outline-none focus:ring-2 focus:ring-signal-blue/30 focus:border-signal-blue transition";
const textareaClass = inputClass + " resize-none";

const STEPS = [
  { id: 1, label: 'Basic Info', icon: Trophy },
  { id: 2, label: 'Dates', icon: Calendar },
  { id: 3, label: 'Team Config', icon: Users },
];

const emptyForm = {
  name: '',
  shortDescription: '',
  description: '',
  problemStatement: '',
  rules: '',
  eligibility: '',
  bannerUrl: '',
  organizerInfo: '',
  registrationStartAt: '',
  registrationEndAt: '',
  startsAt: '',
  endsAt: '',
  submissionDeadline: '',
  minTeamSize: 2,
  maxTeamSize: 4,
  allowResubmission: false,
};

export default function CreateHackathonPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function set(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  function next() { setStep((s) => Math.min(s + 1, 3)); }
  function back() { setStep((s) => Math.max(s - 1, 1)); }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await hackathonService.createHackathon(form);
      navigate('/admin/hackathons');
    } catch (err) {
      setError(err.message || 'Failed to create hackathon.');
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-lg font-bold text-graphite">Create Hackathon</h1>
        <p className="text-sm text-muted">Fill in the details to launch a new hackathon.</p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-0">
        {STEPS.map((s, idx) => {
          const Icon = s.icon;
          const active = step === s.id;
          const done = step > s.id;
          return (
            <React.Fragment key={s.id}>
              <div className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                active ? 'bg-signal-blue text-white' : done ? 'text-brand-success' : 'text-muted'
              }`}>
                <Icon className="w-3.5 h-3.5" />
                {s.label}
              </div>
              {idx < STEPS.length - 1 && (
                <ChevronRight className="w-4 h-4 text-muted mx-1" />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {error && <p className="text-sm text-red-500 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>}

      <form onSubmit={handleSubmit}>
        {/* Step 1: Basic Info */}
        {step === 1 && (
          <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-4">
            <h2 className="text-sm font-semibold text-graphite">Basic Information</h2>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-graphite">Hackathon Name *</label>
              <input className={inputClass} value={form.name} onChange={set('name')} required placeholder="e.g. Code for Change 2026" />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-graphite">Short Description *</label>
              <input className={inputClass} value={form.shortDescription} onChange={set('shortDescription')} required placeholder="One-line summary" />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-graphite">Detailed Description</label>
              <textarea className={textareaClass} rows={4} value={form.description} onChange={set('description')} placeholder="Full description shown on the hackathon page" />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-graphite">Problem Statement</label>
              <textarea className={textareaClass} rows={3} value={form.problemStatement} onChange={set('problemStatement')} />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-graphite">Rules & Guidelines</label>
              <textarea className={textareaClass} rows={3} value={form.rules} onChange={set('rules')} />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-graphite">Eligibility Criteria</label>
              <textarea className={textareaClass} rows={2} value={form.eligibility} onChange={set('eligibility')} />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-graphite">Banner Image URL</label>
              <input className={inputClass} type="url" value={form.bannerUrl} onChange={set('bannerUrl')} placeholder="https://…" />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-graphite">Organizer Info</label>
              <input className={inputClass} value={form.organizerInfo} onChange={set('organizerInfo')} placeholder="Your organization / college name" />
            </div>
          </div>
        )}

        {/* Step 2: Dates */}
        {step === 2 && (
          <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-4">
            <h2 className="text-sm font-semibold text-graphite">Dates & Deadlines</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-graphite">Registration Opens</label>
                <input className={inputClass} type="datetime-local" value={form.registrationStartAt} onChange={set('registrationStartAt')} />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-graphite">Registration Closes</label>
                <input className={inputClass} type="datetime-local" value={form.registrationEndAt} onChange={set('registrationEndAt')} />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-graphite">Hackathon Start *</label>
                <input className={inputClass} type="datetime-local" value={form.startsAt} onChange={set('startsAt')} required />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-graphite">Hackathon End *</label>
                <input className={inputClass} type="datetime-local" value={form.endsAt} onChange={set('endsAt')} required />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-graphite">Submission Deadline</label>
                <input className={inputClass} type="datetime-local" value={form.submissionDeadline} onChange={set('submissionDeadline')} />
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Team Config */}
        {step === 3 && (
          <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-4">
            <h2 className="text-sm font-semibold text-graphite">Team Configuration</h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-graphite">Min Team Size</label>
                <input className={inputClass} type="number" min={1} max={10} value={form.minTeamSize} onChange={set('minTeamSize')} />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-graphite">Max Team Size</label>
                <input className={inputClass} type="number" min={1} max={10} value={form.maxTeamSize} onChange={set('maxTeamSize')} />
              </div>
            </div>

            <ResubmissionOption
              value={form.allowResubmission}
              onChange={(value) => setForm((f) => ({ ...f, allowResubmission: value }))}
            />

            {/* Summary */}
            <div className="border border-border-subtle rounded-lg p-4 bg-surface-soft space-y-1 text-sm">
              <p className="font-semibold text-graphite text-xs mb-2 uppercase tracking-wider">Summary</p>
              <p><span className="text-muted">Name:</span> {form.name || '—'}</p>
              <p><span className="text-muted">Start:</span> {form.startsAt ? new Date(form.startsAt).toLocaleString() : '—'}</p>
              <p><span className="text-muted">End:</span> {form.endsAt ? new Date(form.endsAt).toLocaleString() : '—'}</p>
              <p><span className="text-muted">Team size:</span> {form.minTeamSize}–{form.maxTeamSize}</p>
            </div>
          </div>
        )}

        {/* Navigation */}
        <div className="flex justify-between mt-4">
          <button
            type="button"
            onClick={back}
            disabled={step === 1}
            className="flex items-center gap-2 px-4 py-2 text-sm text-muted border border-border-subtle rounded-lg hover:bg-surface-soft disabled:opacity-40 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" /> Back
          </button>
          {step < 3 ? (
            <button
              type="button"
              onClick={next}
              className="flex items-center gap-2 px-4 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg hover:bg-signal-blue/90 transition-colors"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 px-5 py-2 bg-brand-success text-white text-sm font-medium rounded-lg hover:bg-brand-success/90 disabled:opacity-60 transition-colors"
            >
              <Rocket className="w-4 h-4" />
              {loading ? 'Creating…' : 'Create Hackathon'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
