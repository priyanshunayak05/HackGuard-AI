import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import hackathonService from '../../services/hackathonService';
import { ArrowLeft, Save } from 'lucide-react';
import ResubmissionOption from '../../components/common/ResubmissionOption';

function Field({ label, error, children }) {
  return (
    <div className="space-y-1">
      <label className="block text-xs font-semibold text-graphite">{label}</label>
      {children}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

const inputClass = "w-full px-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white text-graphite focus:outline-none focus:ring-2 focus:ring-signal-blue/30 focus:border-signal-blue transition";
const textareaClass = inputClass + " resize-none";

export default function EditHackathonPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    hackathonService.getHackathonById(id)
      .then((h) => {
        setForm({
          name: h.name || '',
          shortDescription: h.shortDescription || '',
          description: h.description || '',
          problemStatement: h.problemStatement || '',
          rules: h.rules || '',
          eligibility: h.eligibility || '',
          bannerUrl: h.bannerUrl || '',
          organizerInfo: h.organizerInfo || '',
          registrationStartAt: h.registrationStartAt ? h.registrationStartAt.slice(0, 16) : '',
          registrationEndAt: h.registrationEndAt ? h.registrationEndAt.slice(0, 16) : '',
          startsAt: h.startsAt ? h.startsAt.slice(0, 16) : '',
          endsAt: h.endsAt ? h.endsAt.slice(0, 16) : '',
          submissionDeadline: h.submissionDeadline ? h.submissionDeadline.slice(0, 16) : '',
          minTeamSize: h.minTeamSize || 1,
          maxTeamSize: h.maxTeamSize || 4,
          allowResubmission: Boolean(h.allowResubmission),
        });
      })
      .catch(() => setError('Failed to load hackathon.'))
      .finally(() => setLoading(false));
  }, [id]);

  function set(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await hackathonService.editHackathon(id, form);
      navigate('/admin/hackathons');
    } catch (err) {
      setError(err.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="text-center py-16 text-muted text-sm">Loading…</div>;
  if (!form) return <div className="text-center py-16 text-red-500 text-sm">{error}</div>;

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Link to="/admin/hackathons" className="text-muted hover:text-graphite">
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-lg font-bold text-graphite">Edit Hackathon</h1>
          <p className="text-sm text-muted">Update hackathon details.</p>
        </div>
      </div>

      {error && <p className="text-sm text-red-500 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <section className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-4">
          <h2 className="text-sm font-semibold text-graphite">Basic Information</h2>
          <Field label="Hackathon Name *">
            <input className={inputClass} value={form.name} onChange={set('name')} required />
          </Field>
          <Field label="Short Description *">
            <input className={inputClass} value={form.shortDescription} onChange={set('shortDescription')} required />
          </Field>
          <Field label="Detailed Description">
            <textarea className={textareaClass} rows={4} value={form.description} onChange={set('description')} />
          </Field>
          <Field label="Problem Statement">
            <textarea className={textareaClass} rows={3} value={form.problemStatement} onChange={set('problemStatement')} />
          </Field>
          <Field label="Rules & Guidelines">
            <textarea className={textareaClass} rows={3} value={form.rules} onChange={set('rules')} />
          </Field>
          <Field label="Eligibility Criteria">
            <textarea className={textareaClass} rows={2} value={form.eligibility} onChange={set('eligibility')} />
          </Field>
          <Field label="Banner Image URL">
            <input className={inputClass} type="url" value={form.bannerUrl} onChange={set('bannerUrl')} />
          </Field>
          <Field label="Organizer Info">
            <input className={inputClass} value={form.organizerInfo} onChange={set('organizerInfo')} />
          </Field>
        </section>

        {/* Dates */}
        <section className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-4">
          <h2 className="text-sm font-semibold text-graphite">Dates & Deadlines</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Registration Opens"><input className={inputClass} type="datetime-local" value={form.registrationStartAt} onChange={set('registrationStartAt')} /></Field>
            <Field label="Registration Closes"><input className={inputClass} type="datetime-local" value={form.registrationEndAt} onChange={set('registrationEndAt')} /></Field>
            <Field label="Hackathon Start"><input className={inputClass} type="datetime-local" value={form.startsAt} onChange={set('startsAt')} /></Field>
            <Field label="Hackathon End"><input className={inputClass} type="datetime-local" value={form.endsAt} onChange={set('endsAt')} /></Field>
            <Field label="Submission Deadline"><input className={inputClass} type="datetime-local" value={form.submissionDeadline} onChange={set('submissionDeadline')} /></Field>
          </div>
        </section>

        {/* Team Config */}
        <section className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-4">
          <h2 className="text-sm font-semibold text-graphite">Team Configuration</h2>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Min Team Size">
              <input className={inputClass} type="number" min={1} max={10} value={form.minTeamSize} onChange={set('minTeamSize')} />
            </Field>
            <Field label="Max Team Size">
              <input className={inputClass} type="number" min={1} max={10} value={form.maxTeamSize} onChange={set('maxTeamSize')} />
            </Field>
          </div>
        </section>

        {/* Submissions */}
        <section className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-4">
          <h2 className="text-sm font-semibold text-graphite">Submissions</h2>
          <ResubmissionOption
            value={form.allowResubmission}
            onChange={(value) => setForm((f) => ({ ...f, allowResubmission: value }))}
          />
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg hover:bg-signal-blue/90 disabled:opacity-60 transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
