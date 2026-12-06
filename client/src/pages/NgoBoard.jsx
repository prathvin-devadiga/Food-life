import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  HeartHandshake,
  Package,
  Scale,
  Store,
} from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useSSE } from '../hooks/useSSE.js';
import { Countdown } from '../components/Countdown.jsx';
import { CardSkeleton } from '../components/Skeletons.jsx';

export function NgoBoard() {
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [available, setAvailable] = useState([]);
  const [myClaims, setMyClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState(null);

  const loadDonations = useCallback(async () => {
    if (!user || user.role !== 'ngo') {
      setLoading(false);
      return;
    }
    try {
      const [availRes, mineRes] = await Promise.all([
        apiFetch('/api/donations/available'),
        apiFetch('/api/donations/mine'),
      ]);
      setAvailable(availRes.donations || []);
      setMyClaims(mineRes.donations || []);
    } catch (err) {
      showToast(err.message || 'Failed to load NGO donation board', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    if (!authLoading) {
      loadDonations();
    }
  }, [authLoading, loadDonations]);

  useSSE((evt) => {
    if (evt.type === 'donation_update') {
      loadDonations();
    }
  });

  const handleClaim = async (donationId) => {
    setClaimingId(donationId);
    try {
      const res = await apiFetch(`/api/donations/${donationId}/claim`, {
        method: 'POST',
      });
      showToast('Donation bundle claimed! Coordinate pickup with the store.', 'success');
      setAvailable((prev) => prev.filter((d) => d._id !== donationId));
      setMyClaims((prev) => [res.donation, ...prev]);
    } catch (err) {
      showToast(err.message || 'Could not claim bundle', 'error');
      await loadDonations();
    } finally {
      setClaimingId(null);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (!user || user.role !== 'ngo') {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <HeartHandshake className="h-12 w-12 text-emerald-700 mx-auto mb-3" />
        <h2 className="text-2xl font-bold text-slate-900">NGO / Food Bank Access Only</h2>
        <p className="mt-2 text-sm text-slate-600">
          Sign in with an NGO account (e.g. <code>ngo@shelflife.test</code>) to view
          and claim surplus food donation bundles.
        </p>
        <Link
          to="/auth"
          className="mt-6 inline-flex rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
        >
          Go to Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900">
          NGO Food Rescue Board
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {user.organization || user.name} — one-click atomic claiming for surplus
          store bundles past their retail donation cutoff.
        </p>
      </div>

      {/* Available Donation Bundles */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">
          Available Donation Bundles ({available.length})
        </h2>

        {available.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <HeartHandshake className="h-9 w-9 text-emerald-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">
              All currently offered bundles have been claimed.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              New bundles appear here automatically when items pass their donation cutoff.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {available.map((bundle) => {
              const isClaimed = bundle.status !== 'offered';
              return (
                <div
                  key={bundle._id}
                  className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                        Free NGO Bundle
                      </span>
                      {bundle.item?.expiryAt && (
                        <Countdown targetDate={bundle.item.expiryAt} label="Expires" />
                      )}
                    </div>

                    <h3 className="text-lg font-bold text-slate-900">
                      {bundle.item?.name || 'Surplus Food Bundle'}
                    </h3>

                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <Store className="h-3.5 w-3.5" />
                      <span>
                        {bundle.store?.organization || bundle.store?.name || 'Partner Store'}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-stone-50 p-3 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <Package className="h-4 w-4 text-emerald-700" />
                        <span>
                          <strong>{bundle.qty}</strong> {bundle.item?.unit || 'units'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <Scale className="h-4 w-4 text-emerald-700" />
                        <span>
                          <strong>{bundle.weightKg}</strong> kg total
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isClaimed || claimingId === bundle._id}
                    onClick={() => handleClaim(bundle._id)}
                    className="mt-5 w-full rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-900 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {claimingId === bundle._id
                      ? 'Claiming...'
                      : isClaimed
                      ? 'Claimed'
                      : 'Claim Donation Bundle'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Claimed by Me */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">
          Claimed by My Organization ({myClaims.length})
        </h2>

        {myClaims.length === 0 ? (
          <p className="text-sm text-slate-500">No claimed bundles yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {myClaims.map((bundle) => (
              <div
                key={bundle._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Claimed
                  </span>
                  <span className="text-xs text-slate-500">
                    {bundle.weightKg} kg • {bundle.qty} {bundle.item?.unit || 'units'}
                  </span>
                </div>
                <h3 className="font-bold text-slate-900">
                  {bundle.item?.name || 'Surplus Bundle'}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  From: {bundle.store?.organization || bundle.store?.name}
                </p>
                <button
                  type="button"
                  disabled
                  className="mt-4 w-full rounded-xl bg-slate-100 py-2.5 text-xs font-bold text-slate-500 cursor-not-allowed"
                >
                  Claimed
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
