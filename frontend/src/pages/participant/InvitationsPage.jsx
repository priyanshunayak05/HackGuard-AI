import React, { useEffect, useState } from 'react';
import teamService from '../../services/teamService';
import { useAuth } from '../../context/AuthContext';
import { Mail, CheckCircle, XCircle, RefreshCw, AlertCircle } from 'lucide-react';

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function InvitationsPage() {
  const { user } = useAuth();
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState({});
  const [messages, setMessages] = useState({});

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await teamService.getMyInvitations();
      setInvitations(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to load invitations.');
      setInvitations([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleAction(inviteId, action) {
    setProcessing((p) => ({ ...p, [inviteId]: true }));
    setMessages((p) => ({ ...p, [inviteId]: '' }));
    try {
      if (action === 'accept') {
        await teamService.acceptInvitationById(inviteId);
        setMessages((p) => ({ ...p, [inviteId]: 'Accepted! You are now part of the team.' }));
      } else {
        await teamService.rejectInvitationById(inviteId);
        setMessages((p) => ({ ...p, [inviteId]: 'Invitation rejected.' }));
      }
      await load();
    } catch (err) {
      setMessages((p) => ({ ...p, [inviteId]: err.message || 'Action failed.' }));
    } finally {
      setProcessing((p) => ({ ...p, [inviteId]: false }));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-graphite">Team Invitations</h1>
          <p className="text-sm text-muted">
            Invitations sent to <strong>{user?.email || 'your account'}</strong> appear here.
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border-subtle rounded-lg bg-surface-white hover:bg-surface-soft disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {loading ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center text-muted text-sm animate-pulse">Loading…</div>
      ) : invitations.length === 0 ? (
        <div className="bg-surface-white border border-border-subtle rounded-xl p-10 text-center">
          <Mail className="w-8 h-8 text-muted mx-auto mb-2" />
          <p className="text-muted text-sm">
            No invitations found for <strong>{user?.email}</strong>.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {invitations.map((inv) => (
            <div key={inv.id} className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold text-graphite text-sm">{inv.teamName || inv.team_name}</span>
                    <span className={`text-xs px-2 py-0.5 rounded font-semibold ${
                      inv.status === 'pending' ? 'bg-amber-100 text-amber-700'
                      : inv.status === 'accepted' ? 'bg-green-100 text-green-700'
                      : 'bg-gray-100 text-gray-500'
                    }`}>
                      {inv.status?.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-xs text-muted">
                    Invited by <strong>{inv.invitedByName || inv.inviter_name || 'Team Leader'}</strong>
                    {(inv.expiresAt || inv.expires_at) && ` · Expires ${formatDate(inv.expiresAt || inv.expires_at)}`}
                  </p>
                </div>
                {inv.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleAction(inv.id, 'accept')}
                      disabled={processing[inv.id]}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-success text-white text-xs font-semibold rounded-lg hover:bg-brand-success/90 disabled:opacity-60 transition-colors"
                    >
                      <CheckCircle className="w-3.5 h-3.5" /> Accept
                    </button>
                    <button
                      onClick={() => handleAction(inv.id, 'reject')}
                      disabled={processing[inv.id]}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-soft text-red-500 text-xs font-semibold rounded-lg border border-red-200 hover:bg-red-50 disabled:opacity-60 transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
              {messages[inv.id] && (
                <p className={`text-xs mt-2 ${messages[inv.id].toLowerCase().includes('fail') ? 'text-red-500' : 'text-brand-success'}`}>
                  {messages[inv.id]}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
