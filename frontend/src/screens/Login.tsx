import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Delete, ArrowRight, LogIn, Shield, AlertTriangle, X } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Button } from '../components/ui';
import { ApiError, LOGIN_NOTICE_KEY } from '../api/client';
import clsx from 'clsx';
import { isNativeApp } from '../utils/native';

type LoginMode = 'select' | 'pin' | 'password' | 'admin';

export function Login() {
  const { staff, loginWithPin, loginWithPassword, loginAsAdmin, bootstrapError } = useStore();
  const navigate = useNavigate();

  // Message left by the redirect after a session expired. It clears itself after 3 seconds.
  const [notice, setNotice] = useState<string | null>(() => sessionStorage.getItem(LOGIN_NOTICE_KEY));
  const dismissNotice = () => {
    sessionStorage.removeItem(LOGIN_NOTICE_KEY);
    setNotice(null);
    useStore.setState({ bootstrapError: null });
  };
  const bannerMessage = bootstrapError ?? notice;

  // The "Session expired" banner disappears by itself after 3 seconds. Other messages (e.g. a suspended
  // account) stay until dismissed.
  useEffect(() => {
    if (!bannerMessage?.startsWith('Session expired')) return;
    const timer = window.setTimeout(dismissNotice, 3000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bannerMessage]);

  const [mode, setMode] = useState<LoginMode>(!isNativeApp && staff.length > 0 ? 'select' : 'password');
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Password login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Admin login state
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const selectedStaff = staff.find((s) => s.id === selectedStaffId);

  const handlePinPress = (digit: string) => {
    if (pin.length < 6) {
      setPin(pin + digit);
      setError('');
    }
  };

  const handleDelete = () => {
    setPin(pin.slice(0, -1));
    setError('');
  };

  const handlePinSubmit = async () => {
    if (!selectedStaffId || pin.length < 4) {
      setError('PIN must be at least 4 digits');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await loginWithPin(selectedStaffId, pin);
      navigate('/');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Login failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier || !password) return;
    setLoading(true);
    setError('');
    try {
      await loginWithPassword(identifier, password);
      sessionStorage.removeItem(LOGIN_NOTICE_KEY);
      useStore.setState({ bootstrapError: null });
      navigate('/');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError('Login failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminEmail || !adminPassword) return;
    setLoading(true);
    setError('');
    try {
      await loginAsAdmin(adminEmail, adminPassword);
      useStore.setState({ bootstrapError: null });
      navigate('/admin');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError('Admin login failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  // ── Staff selection screen ────────────────────────────────────────────────
  if (mode === 'select') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-brand-900 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="inline-block bg-white rounded-2xl px-5 py-3 mb-3 shadow-lg">
              <img src={`${import.meta.env.BASE_URL}logo.png`} alt="MunimJiPos" className="h-14 w-auto" />
            </div>
            <h1 className="sr-only">MunimJiPos</h1>
            <p className="text-slate-400 mt-2">Behtar Hisaab, Bada Vyapar</p>
            <p className="text-sm text-slate-300 mt-3">{useStore.getState().outlet?.name ?? 'Your Business'}</p>
          </div>

          {bannerMessage && <NoticeBanner message={bannerMessage} onDismiss={dismissNotice} />}

          <div className="bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 p-6">
            <p className="text-sm font-medium text-slate-300 mb-4">Select your profile</p>
            <div className="space-y-2">
              {staff.map((s) => (
                <button
                  key={s.id}
                  onClick={() => { setSelectedStaffId(s.id); setMode('pin'); setPin(''); setError(''); }}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-brand-400 transition-all text-left"
                >
                  <div className="w-10 h-10 rounded-full bg-brand-600 flex items-center justify-center text-white font-semibold text-sm">
                    {s.full_name.charAt(0)}
                  </div>
                  <div className="flex-1">
                    <p className="text-white font-medium text-sm">{s.full_name}</p>
                    <p className="text-slate-400 text-xs capitalize">{s.role}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500" />
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => setMode('password')}
            className="w-full mt-4 text-center text-xs text-slate-500 hover:text-slate-300 transition-colors py-2"
          >
            Sign in with email / mobile instead
          </button>
          <button
            onClick={() => setMode('admin')}
            className="w-full text-center text-xs text-slate-600 hover:text-slate-400 transition-colors py-1"
          >
            <Shield className="w-3 h-3 inline mr-1" /> Super Admin
          </button>
        </div>
      </div>
    );
  }

  // ── PIN entry screen ──────────────────────────────────────────────────────
  if (mode === 'pin') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-brand-900 flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <button
              onClick={() => { setMode('select'); setPin(''); setError(''); }}
              className="text-slate-400 text-sm hover:text-white mb-4"
            >
              ← Back to profiles
            </button>
            <div className="inline-flex w-20 h-20 rounded-full bg-brand-600 items-center justify-center mb-3 shadow-lg">
              <span className="text-2xl font-bold text-white">{selectedStaff?.full_name.charAt(0)}</span>
            </div>
            <h2 className="text-xl font-bold text-white">{selectedStaff?.full_name}</h2>
            <p className="text-slate-400 text-sm capitalize">{selectedStaff?.role}</p>
          </div>

          <div className="bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 p-6">
            {/* PIN dots */}
            <div className="flex justify-center gap-3 mb-6">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className={clsx(
                    'w-3.5 h-3.5 rounded-full transition-all',
                    i < pin.length ? 'bg-brand-500 scale-110' : 'bg-white/20',
                  )}
                />
              ))}
            </div>

            {error && <p className="text-red-400 text-sm text-center mb-4">{error}</p>}

            {/* Keypad */}
            <div className="grid grid-cols-3 gap-3">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  onClick={() => handlePinPress(d)}
                  disabled={loading}
                  className="h-14 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white text-xl font-semibold transition-all active:scale-95 disabled:opacity-50"
                >
                  {d}
                </button>
              ))}
              <button
                onClick={handleDelete}
                disabled={loading}
                className="h-14 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-400 flex items-center justify-center transition-all active:scale-95"
              >
                <Delete className="w-5 h-5" />
              </button>
              <button
                onClick={() => handlePinPress('0')}
                disabled={loading}
                className="h-14 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white text-xl font-semibold transition-all active:scale-95 disabled:opacity-50"
              >
                0
              </button>
              <button
                onClick={handlePinSubmit}
                disabled={loading || pin.length < 4}
                className="h-14 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  'OK'
                )}
              </button>
            </div>
          </div>

          <button
            onClick={() => setMode('password')}
            className="w-full mt-4 text-center text-xs text-slate-500 hover:text-slate-300 transition-colors py-2"
          >
            Sign in with email / mobile instead
          </button>
          <button
            onClick={() => setMode('admin')}
            className="w-full text-center text-xs text-slate-600 hover:text-slate-400 transition-colors py-1"
          >
            <Shield className="w-3 h-3 inline mr-1" /> Super Admin
          </button>
        </div>
      </div>
    );
  }

  // ── Password / email login ─────────────────────────────────────────────────
  if (mode === 'password') {
    return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-brand-900 flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-block bg-white rounded-2xl px-5 py-3 mb-3 shadow-lg">
              <img src={`${import.meta.env.BASE_URL}logo.png`} alt="MunimJiPos" className="h-14 w-auto" />
            </div>
            <h1 className="sr-only">MunimJiPos</h1>
          <p className="text-slate-400 mt-1">Behtar Hisaab, Bada Vyapar</p>
        </div>

        {bannerMessage && <NoticeBanner message={bannerMessage} onDismiss={dismissNotice} />}

        <div className="bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 p-6">
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-300 mb-1.5 block">Email or Mobile</label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com or +919..."
                className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-brand-400"
                autoFocus
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-300 mb-1.5 block">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-brand-400"
              />
            </div>

            {error && <p className="text-red-400 text-sm">{error}</p>}

            <Button
              type="submit"
              className="w-full"
              disabled={loading || !identifier || !password}
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <LogIn className="w-4 h-4" /> Sign In
                </>
              )}
            </Button>
          </form>
        </div>

        {!isNativeApp && (
        <div className="flex items-center gap-2 mt-4">
          {staff.length > 0 && (
            <button
              onClick={() => setMode('select')}
              className="flex-1 text-center text-xs text-slate-500 hover:text-slate-300 transition-colors py-2"
            >
              ← Back to PIN login
            </button>
          )}
          <button
            onClick={() => setMode('admin')}
            className="flex-1 text-center text-xs text-slate-500 hover:text-slate-300 transition-colors py-2"
          >
            <Shield className="w-3 h-3 inline mr-1" /> Super Admin
          </button>
        </div>
        )}
      </div>
    </div>
    );
  }

  // ── Super Admin login ─────────────────────────────────────────────────
  if (mode === 'admin') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-brand-900 flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="inline-flex w-16 h-16 rounded-2xl bg-slate-700 items-center justify-center mb-4 shadow-lg">
              <Shield className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">MunimJiPos</h1>
            <p className="text-slate-400 mt-1">Super Admin</p>
          </div>

          <div className="bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 p-6">
            <form onSubmit={handleAdminSubmit} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-300 mb-1.5 block">Admin Email</label>
                <input
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@myposs.dev"
                  className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-brand-400"
                  autoFocus
                />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-300 mb-1.5 block">Password</label>
                <input
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-brand-400"
                />
              </div>

              {error && <p className="text-red-400 text-sm">{error}</p>}

              <Button
                type="submit"
                className="w-full"
                disabled={loading || !adminEmail || !adminPassword}
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Shield className="w-4 h-4" /> Admin Login
                  </>
                )}
              </Button>
            </form>
          </div>

          <button
            onClick={() => setMode(staff.length > 0 ? 'select' : 'password')}
            className="w-full mt-4 text-center text-xs text-slate-500 hover:text-slate-300 transition-colors py-2"
          >
            ← Back to staff login
          </button>
        </div>
      </div>
    );
  }
}

function NoticeBanner({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div role="alert" className="mb-4 bg-red-500/20 border border-red-500/40 rounded-xl p-4 flex items-start gap-3">
      <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
      <p className="flex-1 text-red-300 text-sm">{message}</p>
      <button onClick={onDismiss} aria-label="Dismiss" className="text-red-300 hover:text-white shrink-0">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
