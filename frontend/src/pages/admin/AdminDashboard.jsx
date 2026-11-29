import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import adminService from '../../services/adminService';
import { Trophy, Users, FolderGit2, TrendingUp, PlusCircle, ArrowRight } from 'lucide-react';

function MetricCard({ label, value, icon: Icon, color = 'blue' }) {
  const colorMap = {
    blue: 'text-signal-blue bg-signal-blue-light',
    green: 'text-brand-success bg-green-50',
    purple: 'text-purple-600 bg-purple-50',
    amber: 'text-amber-600 bg-amber-50',
  };
  return (
    <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-muted uppercase tracking-wider">{label}</span>
        <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${colorMap[color]}`}>
          <Icon className="w-4 h-4" />
        </span>
      </div>
      <div className="text-3xl font-bold text-graphite">{value ?? '—'}</div>
    </div>
  );
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminService.getDashboardStats()
      .then((data) => setStats(data))
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
        <h1 className="text-lg font-bold text-graphite">
          Welcome back, {user?.name || 'Admin'}
        </h1>
        <p className="text-sm text-muted mt-0.5">
          Here's an overview of your HackGuard platform.
        </p>
      </div>

      {/* Metrics */}
      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-surface-white border border-border-subtle rounded-xl p-5 h-24 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard label="Total Hackathons" value={stats?.totalHackathons} icon={Trophy} color="blue" />
          <MetricCard label="Active Hackathons" value={stats?.activeHackathons} icon={TrendingUp} color="green" />
          <MetricCard label="Total Users" value={stats?.totalUsers} icon={Users} color="purple" />
          <MetricCard label="Total Teams" value={stats?.totalTeams} icon={FolderGit2} color="amber" />
        </div>
      )}

      {/* Quick Actions */}
      <div className="bg-surface-white border border-border-subtle rounded-xl p-5 shadow-subtle">
        <h2 className="text-sm font-semibold text-graphite mb-4">Quick Actions</h2>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/admin/hackathons/create"
            className="flex items-center gap-2 px-4 py-2 bg-signal-blue text-white text-sm font-medium rounded-lg hover:bg-signal-blue/90 transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            Create Hackathon
          </Link>
          <Link
            to="/admin/hackathons"
            className="flex items-center gap-2 px-4 py-2 bg-surface-soft text-graphite text-sm font-medium rounded-lg border border-border-subtle hover:bg-surface-subtle transition-colors"
          >
            Manage Hackathons
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/admin/participants"
            className="flex items-center gap-2 px-4 py-2 bg-surface-soft text-graphite text-sm font-medium rounded-lg border border-border-subtle hover:bg-surface-subtle transition-colors"
          >
            View Participants
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
