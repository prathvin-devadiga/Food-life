import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HeartHandshake, Leaf, MapPin, ShoppingBag, Store } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const DEMO_ACCOUNTS = [
  { label: 'Store Demo', email: 'store@shelflife.test', icon: Store },
  { label: 'Buyer Demo', email: 'buyer@shelflife.test', icon: ShoppingBag },
  { label: 'NGO Demo', email: 'ngo@shelflife.test', icon: HeartHandshake },
];

const ROLES = [
  { value: 'buyer', label: 'Buyer', desc: 'Reserve discounted near-expiry food' },
  { value: 'store', label: 'Store', desc: 'List surplus stock & confirm pickups' },
  { value: 'ngo', label: 'NGO / Food Bank', desc: 'Claim free donation bundles' },
];

export function Auth() {
  const { login, register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState('login');
  const [submitting, setSubmitting] = useState(false);

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state
  const [name, setName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [role, setRole] = useState('buyer');
  const [organization, setOrganization] = useState('');
  const [coords, setCoords] = useState([77.5946, 12.9716]);

  const redirectByRole = (userRole) => {
    if (userRole === 'store') navigate('/store');
    else if (userRole === 'ngo') navigate('/ngo');
    else navigate('/market');
  };

  const handlePrefillDemo = (email) => {
    setTab('login');
    setLoginEmail(email);
    setLoginPassword('Demo123!');
    showToast(`Pre-filled credentials for ${email}`, 'info');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await login(loginEmail, loginPassword);
      showToast(`Welcome back, ${user.name}!`, 'success');
      redirectByRole(user.role);
    } catch (err) {
      showToast(err.message || 'Login failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      showToast('Browser geolocation unavailable', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords([pos.coords.longitude, pos.coords.latitude]);
        showToast('Location captured for your profile', 'success');
      },
      () => {
        showToast('Could not access location — using default coordinates', 'info');
      }
    );
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (regPassword.length < 8) {
      showToast('Password must be at least 8 characters', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const user = await register({
        name,
        email: regEmail,
        password: regPassword,
        role,
        organization,
        location: { type: 'Point', coordinates: coords },
      });
      showToast(`Account created as ${user.role}!`, 'success');
      redirectByRole(user.role);
    } catch (err) {
      showToast(err.message || 'Registration failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="rounded-3xl border border-slate-200 bg-white p-7 sm:p-9 shadow-sm">
        <div className="flex items-center gap-2.5 text-emerald-900 font-bold text-xl mb-6">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-800 text-white">
            <Leaf className="h-5 w-5" />
          </span>
          <span>ShelfLife Access</span>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 mb-6">
          <button
            type="button"
            onClick={() => setTab('login')}
            className={`rounded-lg py-2 text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'login' ? 'bg-white text-emerald-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setTab('register')}
            className={`rounded-lg py-2 text-sm font-semibold transition-colors cursor-pointer ${
              tab === 'register'
                ? 'bg-white text-emerald-900 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            Create Account
          </button>
        </div>

        {tab === 'login' ? (
          <div className="space-y-6">
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-emerald-800 py-3 text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            {/* Pre-fill demo credentials */}
            <div className="border-t border-slate-100 pt-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                Quick-Fill Demo Accounts (password: Demo123!)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {DEMO_ACCOUNTS.map(({ label, email, icon: Icon }) => (
                  <button
                    key={email}
                    type="button"
                    onClick={() => handlePrefillDemo(email)}
                    className="flex flex-col items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    <Icon className="h-4 w-4 text-emerald-700" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Select Your Role
              </label>
              <div className="grid grid-cols-1 gap-2">
                {ROLES.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setRole(r.value)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      role === r.value
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold">{r.label}</div>
                      <div className="text-xs text-slate-500">{r.desc}</div>
                    </div>
                    <span
                      className={`h-4 w-4 rounded-full border-2 ${
                        role === r.value
                          ? 'border-emerald-700 bg-emerald-700'
                          : 'border-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jane Doe"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                {role === 'store'
                  ? 'Store / Grocer Name'
                  : role === 'ngo'
                  ? 'NGO / Food Bank Organization'
                  : 'Organization (optional)'}
              </label>
              <input
                type="text"
                required={role !== 'buyer'}
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder={
                  role === 'store'
                    ? 'FreshMart Corner Store'
                    : role === 'ngo'
                    ? 'City Harvest Relief'
                    : 'Neighborhood Resident'
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Email
              </label>
              <input
                type="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Password (min 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                Coordinates: {coords[1].toFixed(3)}, {coords[0].toFixed(3)}
              </span>
              <button
                type="button"
                onClick={handleUseLocation}
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
              >
                <MapPin className="h-3.5 w-3.5" />
                Use my location
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-emerald-800 py-3 text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
