import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Leaf,
  Menu,
  X,
  ShoppingBag,
  Store,
  HeartHandshake,
  BarChart3,
  Ticket,
  LogOut,
  LogIn,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export function Navbar() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    showToast('Signed out of ShelfLife', 'info');
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    `inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-emerald-800 text-white'
        : 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-900'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-emerald-100 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-emerald-900 font-bold text-lg tracking-tight"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-800 text-white shadow-xs">
              <Leaf className="h-5 w-5" />
            </span>
            <span>ShelfLife</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            <NavLink to="/market" className={navLinkClass}>
              <ShoppingBag className="h-4 w-4" />
              Marketplace
            </NavLink>
            <NavLink to="/impact" className={navLinkClass}>
              <BarChart3 className="h-4 w-4" />
              Impact
            </NavLink>
            {user?.role === 'buyer' && (
              <NavLink to="/reservations" className={navLinkClass}>
                <Ticket className="h-4 w-4" />
                My Pickups
              </NavLink>
            )}
            {user?.role === 'store' && (
              <NavLink to="/store" className={navLinkClass}>
                <Store className="h-4 w-4" />
                Store Dashboard
              </NavLink>
            )}
            {user?.role === 'ngo' && (
              <NavLink to="/ngo" className={navLinkClass}>
                <HeartHandshake className="h-4 w-4" />
                NGO Board
              </NavLink>
            )}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <>
                <div className="text-right leading-tight">
                  <div className="text-sm font-semibold text-slate-900">{user.name}</div>
                  <div className="text-xs uppercase tracking-wider font-semibold text-emerald-700">
                    {user.role}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 transition-colors shadow-xs"
              >
                <LogIn className="h-4 w-4" />
                Sign In
              </Link>
            )}
          </div>

          <button
            type="button"
            className="md:hidden rounded-lg p-2 text-slate-700 hover:bg-slate-100"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-100 bg-white px-4 py-3 space-y-1">
          <NavLink
            to="/market"
            className={navLinkClass}
            onClick={() => setMobileOpen(false)}
          >
            <ShoppingBag className="h-4 w-4" />
            Marketplace
          </NavLink>
          <NavLink
            to="/impact"
            className={navLinkClass}
            onClick={() => setMobileOpen(false)}
          >
            <BarChart3 className="h-4 w-4" />
            Impact
          </NavLink>
          {user?.role === 'buyer' && (
            <NavLink
              to="/reservations"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              <Ticket className="h-4 w-4" />
              My Pickups
            </NavLink>
          )}
          {user?.role === 'store' && (
            <NavLink
              to="/store"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              <Store className="h-4 w-4" />
              Store Dashboard
            </NavLink>
          )}
          {user?.role === 'ngo' && (
            <NavLink
              to="/ngo"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              <HeartHandshake className="h-4 w-4" />
              NGO Board
            </NavLink>
          )}

          <div className="pt-2 border-t border-slate-100">
            {user ? (
              <div className="flex items-center justify-between py-1">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{user.name}</div>
                  <div className="text-xs uppercase text-emerald-700 font-semibold">
                    {user.role}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            ) : (
              <Link
                to="/auth"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white"
              >
                <LogIn className="h-4 w-4" />
                Sign In / Register
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
