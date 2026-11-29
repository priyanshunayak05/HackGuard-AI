import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { LogOut, Menu, User } from 'lucide-react';

export default function Header({ title, subtitle, onMenuClick }) {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="sticky top-0 z-30 h-14 bg-surface-white border-b border-border-subtle px-4 sm:px-6 flex items-center justify-between">
      {/* Left: Mobile menu + Title */}
      <div className="flex items-center gap-3">
        {/* Mobile hamburger */}
        {onMenuClick && (
          <button
            onClick={onMenuClick}
            className="lg:hidden p-1.5 rounded-md text-muted hover:bg-surface-soft transition-colors"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <div>
          <h1 className="text-sm font-semibold text-graphite tracking-tight">
            {title || 'HackGuard AI'}
            {subtitle && (
              <span className="text-xs font-normal text-muted ml-2 hidden md:inline">
                / {subtitle}
              </span>
            )}
          </h1>
        </div>
      </div>

      {/* Right: User info + Logout */}
      <div className="flex items-center gap-3">
        {/* User badge */}
        <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-surface-soft border border-border-subtle">
          <div className="w-5 h-5 rounded-full bg-signal-blue-light flex items-center justify-center">
            <User className="w-3 h-3 text-signal-blue" />
          </div>
          <div className="text-right">
            <div className="text-xs font-semibold text-graphite leading-tight">
              {user?.name || 'User'}
            </div>
            <div className="text-[10px] text-muted leading-tight capitalize">
              {role === 'admin' ? 'Admin / Organizer' : 'Participant'}
            </div>
          </div>
        </div>

        {/* Logout button */}
        <button
          onClick={handleLogout}
          title="Log out"
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-red-500 border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}
