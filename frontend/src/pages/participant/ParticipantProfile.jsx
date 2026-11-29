import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import apiClient from '../../services/api';
import { useToast } from '../../components/common/Toast';
import { Mail, Phone, Building, User, Save } from 'lucide-react';

const inputClass = "w-full px-3 py-2 text-sm border border-border-subtle rounded-lg bg-surface-white text-graphite focus:outline-none focus:ring-2 focus:ring-signal-blue/30 focus:border-signal-blue transition";

export default function ParticipantProfile() {
  const { user, updateUser } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [institution, setInstitution] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setPhone(user.phone || '');
      setInstitution(user.institution || '');
    }
  }, [user]);

  if (!user) {
    return <div className="text-center py-16 text-muted text-sm">Loading profile…</div>;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await apiClient.put('/auth/profile', { name, phone, institution });
      if (res.user) {
        updateUser(res.user);
      }
      toast('Profile updated successfully.', 'success');
    } catch (err) {
      setError(err.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 max-w-lg">
      <div>
        <h1 className="text-lg font-bold text-graphite">My Profile</h1>
        <p className="text-sm text-muted">Manage your participant account details.</p>
      </div>

      <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle space-y-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-signal-blue-light flex items-center justify-center text-signal-blue text-2xl font-bold">
            {user.name?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <div>
            <div className="text-base font-semibold text-graphite">{user.name}</div>
            <div className="text-xs text-muted flex items-center gap-1.5 mt-0.5">
              <Mail className="w-3.5 h-3.5" /> {user.email}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="border-t border-border-subtle pt-4 space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-graphite flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-muted" /> Full Name *
            </label>
            <input
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={120}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-graphite flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-muted" /> Phone Number
            </label>
            <input
              className={inputClass}
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={30}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-graphite flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5 text-muted" /> College / Institution
            </label>
            <input
              className={inputClass}
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              maxLength={200}
            />
          </div>

          {error && (
            <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-lg p-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg hover:bg-signal-blue/90 disabled:opacity-60 transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}
