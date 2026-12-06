import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Store, Ticket } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Countdown } from '../components/Countdown.jsx';
import { CardSkeleton } from '../components/Skeletons.jsx';

export function BuyerReservations() {
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadMine = useCallback(async () => {
    if (!user || user.role !== 'buyer') {
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch('/api/reservations/mine');
      setReservations(data.reservations || []);
    } catch (err) {
      showToast(err.message || 'Failed to load reservations', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    if (!authLoading) {
      loadMine();
    }
  }, [authLoading, loadMine]);

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 grid grid-cols-1 md:grid-cols-2 gap-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (!user || user.role !== 'buyer') {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Ticket className="h-12 w-12 text-emerald-700 mx-auto mb-3" />
        <h2 className="text-2xl font-bold text-slate-900">Buyer Account Required</h2>
        <p className="mt-2 text-sm text-slate-600">
          Sign in as a Buyer (e.g. <code>buyer@shelflife.test</code>) to view your
          pickup codes.
        </p>
        <Link
          to="/auth"
          className="mt-6 inline-flex rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Go to Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900">My Pickup Codes</h1>
        <p className="mt-1 text-sm text-slate-600">
          Present your 4-digit pickup code in-store before the 2-hour reservation TTL
          expires.
        </p>
      </div>

      {reservations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Ticket className="h-10 w-10 text-emerald-600 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-900">No reservations yet</h3>
          <p className="mt-1 text-sm text-slate-500">
            Browse the live marketplace to reserve near-expiry items.
          </p>
          <Link
            to="/market"
            className="mt-5 inline-flex rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Browse Marketplace
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {reservations.map((r) => (
            <div
              key={r._id}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                      r.status === 'collected'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {r.status}
                  </span>
                  {r.status === 'reserved' ? (
                    <Countdown targetDate={r.expiresAt} label="Pickup window" />
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      Collected
                    </span>
                  )}
                </div>

                <h3 className="text-lg font-bold text-slate-900">
                  {r.item?.name || 'Reserved Item'}
                </h3>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                  <Store className="h-3.5 w-3.5" />
                  <span>{r.store?.organization || r.store?.name}</span>
                </div>
                <p className="mt-2 text-sm text-slate-700">
                  Qty: <strong>{r.qty}</strong> • Locked Price:{' '}
                  <strong>${r.lockedPrice.toFixed(2)}</strong>
                </p>
              </div>

              <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  Pickup Code
                </span>
                <span className="text-2xl font-mono font-black tracking-widest text-emerald-950">
                  {r.pickupCode}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
