import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BrandLogo from '../../components/brand/BrandLogo';
import Input from '../../components/common/Input';
import Button from '../../components/common/Button';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/Toast';
import { ShieldCheck, Code2, ArrowRight } from 'lucide-react';

export default function LoginPage() {
  const { login, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [selectedRole, setSelectedRole] = useState('participant');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const user = await login(email, password);

      // Map backend role to frontend role
      const actualRole = user.role === 'candidate' ? 'participant' : user.role;

      // If the user selected admin but their account is participant, reject
      if (selectedRole === 'admin' && actualRole !== 'admin') {
        logout();
        setError('This account does not have admin access.');
        return;
      }

      if (selectedRole === 'participant' && actualRole !== 'participant') {
        logout();
        setError('Please use the Admin login option for admin accounts.');
        return;
      }

      toast(`Welcome back! Signed in as ${actualRole}.`, 'success');
      navigate(`/${actualRole}`);

    } catch (err) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-soft flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-6">

        {/* Brand */}
        <div className="text-center space-y-2">
          <BrandLogo size="lg" className="justify-center" />
          <h2 className="text-xl font-bold text-graphite tracking-tight">
            Sign In to HackGuard AI
          </h2>
          <p className="text-xs text-muted">
            Hackathon hosting and evaluation platform
          </p>
        </div>

        {/* Form Card */}
        <div className="bg-surface-white border border-border-subtle rounded-xl p-6 sm:p-8 shadow-subtle space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">

            {/* Role selector — only 2 options */}
            <div>
              <label className="text-xs font-semibold text-graphite block mb-1.5">
                Sign in as
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedRole('participant')}
                  className={`p-3 rounded-md border text-xs font-medium transition-colors flex flex-col items-center gap-1 ${
                    selectedRole === 'participant'
                      ? 'bg-blue-50 border-signal-blue text-signal-blue font-semibold'
                      : 'border-border-subtle hover:bg-surface-soft text-muted'
                  }`}
                >
                  <Code2 className="w-4 h-4" />
                  <span>Participant</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRole('admin')}
                  className={`p-3 rounded-md border text-xs font-medium transition-colors flex flex-col items-center gap-1 ${
                    selectedRole === 'admin'
                      ? 'bg-blue-50 border-signal-blue text-signal-blue font-semibold'
                      : 'border-border-subtle hover:bg-surface-soft text-muted'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Admin / Organizer</span>
                </button>
              </div>
            </div>

            <Input
              label="Email Address"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <Input
              label="Password"
              type="password"
              placeholder="Your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            {error && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md p-2.5" role="alert">
                {error}
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              loading={loading}
              icon={ArrowRight}
              iconPosition="right"
            >
              Sign In
            </Button>
          </form>
        </div>

        <div className="text-center text-xs text-muted">
          New to HackGuard?{' '}
          <Link to="/register" className="text-signal-blue hover:underline font-semibold">
            Create a Participant Account
          </Link>
        </div>

        <p className="text-center text-xs text-muted">
          Admin accounts are created by the platform team only.
        </p>
      </div>
    </div>
  );
}
