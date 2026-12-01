import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ShieldAlert,
  Mail,
  Lock,
  User as UserIcon,
  ArrowRight,
  AlertCircle,
  PlusCircle,
  BrainCircuit,
  Activity,
  CheckCircle2
} from 'lucide-react';
import Button from '../components/Button';
import Input from '../components/Input';
import { useAuth } from '../context/AuthContext';

export const Login = () => {
  const [isSignUp, setIsSignUp] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');

  const { login, register, loading } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');

    if (isSignUp) {
      if (!name.trim()) {
        setLocalError('Please enter your full name');
        return;
      }
      const res = await register(name, email, password, 'Engineer');
      if (res.success) {
        navigate('/dashboard');
      } else {
        setLocalError(res.message);
      }
    } else {
      const res = await login(email, password);
      if (res.success) {
        navigate('/dashboard');
      } else {
        setLocalError(res.message);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0f17] flex flex-col justify-between p-6 md:p-12">
      {/* Top Navigation Bar */}
      <header className="w-full max-w-6xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 text-indigo-400" />
          <span className="text-lg font-medium tracking-tight text-slate-100">
            Sentinel<span className="text-indigo-400">AI</span>
          </span>
        </div>

        <Link to="/report">
          <Button variant="outline" size="sm" icon={PlusCircle}>
            Public incident report
          </Button>
        </Link>
      </header>

      {/* Main Centered Split Container */}
      <main className="w-full max-w-6xl mx-auto my-auto py-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="glass-panel rounded-2xl p-8 md:p-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center"
        >
          {/* Left Column: Product-specific Headline + Frictionless Form */}
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl font-medium tracking-tight text-slate-100 leading-tight">
                {isSignUp
                  ? 'Turn raw alerts into a verified root-cause chain'
                  : 'Trace production outages from signal to root cause'}
              </h1>
              <p className="text-sm text-slate-400 leading-relaxed">
                {isSignUp
                  ? 'Create an engineer account to normalize telemetry, detect anomalies, and inspect correlated evidence.'
                  : 'Sign in to inspect live telemetry anomalies, sequential evidence chains, and grounded root cause analysis.'}
              </p>
            </div>

            {localError && (
              <div className="p-3 rounded-lg bg-red-950/40 text-red-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{localError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {isSignUp && (
                <Input
                  label="Full Name"
                  type="text"
                  icon={UserIcon}
                  placeholder="Alex Vance"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              )}

              <Input
                label="Work Email"
                type="email"
                icon={Mail}
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <Input
                label="Password"
                type="password"
                icon={Lock}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full mt-2"
                icon={ArrowRight}
                disabled={loading}
              >
                {loading
                  ? (isSignUp ? 'Creating Account...' : 'Signing In...')
                  : (isSignUp ? 'Continue' : 'Sign In')}
              </Button>
            </form>

            <div className="space-y-3 pt-2 text-xs text-slate-400">
              {isSignUp ? (
                <p>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => { setIsSignUp(false); setLocalError(''); }}
                    className="text-indigo-400 hover:text-indigo-300 font-semibold underline cursor-pointer"
                  >
                    Sign in
                  </button>
                </p>
              ) : (
                <p>
                  New to SentinelAI?{' '}
                  <button
                    type="button"
                    onClick={() => { setIsSignUp(true); setLocalError(''); }}
                    className="text-indigo-400 hover:text-indigo-300 font-semibold underline cursor-pointer"
                  >
                    Create account
                  </button>
                </p>
              )}

              <p className="text-slate-500">
                Need to flag an outage without signing in?{' '}
                <Link
                  to="/report"
                  className="text-slate-300 hover:text-indigo-400 underline transition-colors"
                >
                  Report an incident
                </Link>
              </p>
            </div>
          </div>

          {/* Right Column: Single Bright Product Moment */}
          <div className="lg:col-span-7 hidden md:block">
            <div className="relative rounded-2xl bg-slate-900/90 border border-white/[0.08] p-8 overflow-hidden min-h-[400px] flex items-center justify-center">
              {/* Main Preview Window */}
              <div className="w-full max-w-lg bg-[#0b0f17] border border-white/[0.08] rounded-xl p-6 space-y-4 relative z-10 translate-x-4 -translate-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-indigo-400" />
                    <span className="text-sm font-medium text-slate-100">Live incident stream</span>
                  </div>
                  <span className="text-xs font-mono text-emerald-400 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    Connected
                  </span>
                </div>

                {/* Preview Table Rows */}
                <div className="space-y-2 text-xs">
                  <div className="grid grid-cols-12 text-slate-500 font-medium px-2 pb-1">
                    <span className="col-span-6">Incident</span>
                    <span className="col-span-3">Severity</span>
                    <span className="col-span-3 text-right">Status</span>
                  </div>

                  <div className="grid grid-cols-12 items-center bg-slate-900/70 rounded-lg px-3 py-2">
                    <span className="col-span-6 font-medium text-slate-200 truncate">Auth gateway 504 timeout</span>
                    <span className="col-span-3 text-red-400 font-medium">Critical</span>
                    <span className="col-span-3 text-right text-indigo-400">Investigating</span>
                  </div>

                  <div className="grid grid-cols-12 items-center bg-slate-900/50 rounded-lg px-3 py-2">
                    <span className="col-span-6 font-medium text-slate-300 truncate">DB connection pool exhaustion</span>
                    <span className="col-span-3 text-orange-400 font-medium">High</span>
                    <span className="col-span-3 text-right text-sky-400">Mitigated</span>
                  </div>

                  <div className="grid grid-cols-12 items-center bg-slate-900/40 rounded-lg px-3 py-2">
                    <span className="col-span-6 font-medium text-slate-400 truncate">CDN cache miss increase</span>
                    <span className="col-span-3 text-blue-400 font-medium">Low</span>
                    <span className="col-span-3 text-right text-emerald-400 flex items-center justify-end gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Resolved
                    </span>
                  </div>
                </div>
              </div>

              {/* Floating AI Synthesis Card */}
              <div className="absolute bottom-6 left-6 w-72 bg-slate-900 border border-indigo-500/30 rounded-xl p-4 shadow-xl space-y-2 z-20">
                <div className="flex items-center gap-2 text-indigo-400">
                  <BrainCircuit className="w-4 h-4" />
                  <span className="text-xs font-medium text-slate-100">Evidence chain correlated</span>
                </div>
                <p className="text-xs text-slate-300 bg-slate-950/80 rounded-lg p-3 leading-relaxed">
                  DB connections reached 295/300 before query latency and API errors spiked.
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-mono text-emerald-400 font-medium">Deterministic + AI</span>
                  <span className="text-xs font-medium text-indigo-400">Inspect chain</span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </main>

      {/* Minimal Footer */}
      <footer className="w-full max-w-6xl mx-auto text-left text-xs text-slate-500">
        SentinelAI incident intelligence platform
      </footer>
    </div>
  );
};

export default Login;
