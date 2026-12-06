import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Gift,
  PackagePlus,
  Store,
  TicketCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useSSE } from '../hooks/useSSE.js';
import { Countdown } from '../components/Countdown.jsx';

const CATEGORIES = ['Bakery', 'Dairy', 'Produce', 'Packaged', 'Ready meals'];

function toLocalInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function StatusBadge({ status }) {
  const styles = {
    active: 'bg-emerald-100 text-emerald-800',
    donation: 'bg-amber-100 text-amber-800',
    'sold-out': 'bg-slate-200 text-slate-800',
    expired: 'bg-red-100 text-red-700',
    reserved: 'bg-amber-100 text-amber-800',
    collected: 'bg-emerald-100 text-emerald-800',
    cancelled: 'bg-slate-200 text-slate-600',
    offered: 'bg-amber-100 text-amber-800',
    claimed: 'bg-emerald-100 text-emerald-800',
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${
        styles[status] || 'bg-slate-100 text-slate-700'
      }`}
    >
      {status}
    </span>
  );
}

export function StoreDashboard() {
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [listings, setListings] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [codeInputs, setCodeInputs] = useState({});
  const [confirmingId, setConfirmingId] = useState(null);

  // Form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Bakery');
  const [quantity, setQuantity] = useState(6);
  const [unit, setUnit] = useState('packs');
  const [weightKg, setWeightKg] = useState(0.5);
  const [originalPrice, setOriginalPrice] = useState(8.0);
  const [minPrice, setMinPrice] = useState(2.0);
  const [floorDiscountPct, setFloorDiscountPct] = useState(80);
  const [expiryAt, setExpiryAt] = useState(() =>
    toLocalInputValue(Date.now() + 6 * 60 * 60 * 1000)
  );
  const [donationCutoffAt, setDonationCutoffAt] = useState(() =>
    toLocalInputValue(Date.now() + 4 * 60 * 60 * 1000)
  );

  const loadDashboard = useCallback(async () => {
    if (!user || user.role !== 'store') {
      setLoading(false);
      return;
    }
    try {
      const [itemsRes, resRes, donRes] = await Promise.all([
        apiFetch('/api/stores/mine/items'),
        apiFetch('/api/reservations/store'),
        apiFetch('/api/donations/store'),
      ]);
      setListings(itemsRes.items || []);
      setReservations(resRes.reservations || []);
      setDonations(donRes.donations || []);
    } catch (err) {
      showToast(err.message || 'Failed to load store dashboard', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    if (!authLoading) {
      loadDashboard();
    }
  }, [authLoading, loadDashboard]);

  useSSE((evt) => {
    if (evt.type === 'item_update' || evt.type === 'donation_update') {
      loadDashboard();
    }
  });

  const handleCreateItem = async (e) => {
    e.preventDefault();
    const expDate = new Date(expiryAt);
    const cutDate = new Date(donationCutoffAt);
    if (expDate <= new Date()) {
      showToast('Expiry date/time must be in the future', 'error');
      return;
    }
    if (cutDate >= expDate) {
      showToast('Donation cutoff must be earlier than expiry time', 'error');
      return;
    }
    if (Number(minPrice) > Number(originalPrice)) {
      showToast('Minimum price must be <= original price', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/api/items', {
        method: 'POST',
        body: JSON.stringify({
          name,
          category,
          quantity: Number(quantity),
          unit,
          weightKg: Number(weightKg),
          originalPrice: Number(originalPrice),
          minPrice: Number(minPrice),
          floorDiscountPct: Number(floorDiscountPct),
          expiryAt: expDate.toISOString(),
          donationCutoffAt: cutDate.toISOString(),
        }),
      });
      showToast('Listing published to dynamic marketplace!', 'success');
      setName('');
      await loadDashboard();
    } catch (err) {
      showToast(err.message || 'Could not create listing', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPickup = async (reservationId) => {
    const code = (codeInputs[reservationId] || '').trim();
    if (!/^\d{4}$/.test(code)) {
      showToast('Enter the buyer’s 4-digit pickup code', 'error');
      return;
    }
    setConfirmingId(reservationId);
    try {
      await apiFetch(`/api/reservations/${reservationId}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ pickupCode: code }),
      });
      showToast('Pickup confirmed and recorded in impact stats!', 'success');
      await loadDashboard();
    } catch (err) {
      showToast(err.message || 'Pickup confirmation failed', 'error');
    } finally {
      setConfirmingId(null);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 space-y-6">
        <div className="h-40 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!user || user.role !== 'store') {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Store className="h-12 w-12 text-emerald-700 mx-auto mb-3" />
        <h2 className="text-2xl font-bold text-slate-900">Store Access Only</h2>
        <p className="mt-2 text-sm text-slate-600">
          Sign in with a Store account (e.g. <code>store@shelflife.test</code>) to
          manage surplus listings and verify buyer pickup codes.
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
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900">
          Store Operations Dashboard
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {user.organization || user.name} — publish near-expiry batches, confirm
          buyer pickups, and track NGO donations.
        </p>
      </div>

      {/* Add-Item Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-2 text-emerald-900 font-bold text-lg">
            <PackagePlus className="h-5 w-5" />
            <span>Add Surplus Food Listing</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setExpiryAt(toLocalInputValue(Date.now() + 2 * 60 * 60 * 1000));
              setDonationCutoffAt(toLocalInputValue(Date.now() + 2 * 60 * 1000));
              showToast('Set quick test window: 2 min cutoff, 2h expiry', 'info');
            }}
            className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 hover:bg-amber-100 cursor-pointer"
          >
            Quick-fill 2 min cutoff (demo test)
          </button>
        </div>

        <form
          onSubmit={handleCreateItem}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Item Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Whole Wheat Baguette Bundle"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:border-emerald-600 focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Quantity
              </label>
              <input
                type="number"
                min={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Unit
              </label>
              <input
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="packs"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Weight per Unit (kg)
            </label>
            <input
              type="number"
              step="0.05"
              min="0.05"
              required
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Original Price ($)
            </label>
            <input
              type="number"
              step="0.01"
              min="0.1"
              required
              value={originalPrice}
              onChange={(e) => setOriginalPrice(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Minimum Floor Price ($)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Floor Discount Cap (%)
            </label>
            <input
              type="number"
              min="0"
              max="99"
              required
              value={floorDiscountPct}
              onChange={(e) => setFloorDiscountPct(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Donation Cutoff Time (auto-transfers unsold stock to NGOs)
            </label>
            <input
              type="datetime-local"
              required
              value={donationCutoffAt}
              onChange={(e) => setDonationCutoffAt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Expiry Time
            </label>
            <input
              type="datetime-local"
              required
              value={expiryAt}
              onChange={(e) => setExpiryAt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-800 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Publishing...' : 'Publish Listing'}
            </button>
          </div>
        </form>
      </section>

      {/* Incoming Reservations */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-lg mb-4">
          <TicketCheck className="h-5 w-5 text-emerald-700" />
          <h2>Incoming Buyer Reservations</h2>
        </div>

        {reservations.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            No buyer reservations yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 pr-4">Item</th>
                  <th className="py-3 pr-4">Buyer</th>
                  <th className="py-3 pr-4">Qty</th>
                  <th className="py-3 pr-4">Locked Price</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Confirm Pickup</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reservations.map((r) => (
                  <tr key={r._id}>
                    <td className="py-3.5 pr-4 font-semibold text-slate-900">
                      {r.item?.name || 'Item'}
                    </td>
                    <td className="py-3.5 pr-4 text-slate-600">
                      {r.buyer?.name || r.buyer?.email}
                    </td>
                    <td className="py-3.5 pr-4">{r.qty}</td>
                    <td className="py-3.5 pr-4 font-semibold">
                      ${r.lockedPrice.toFixed(2)}
                    </td>
                    <td className="py-3.5 pr-4">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="py-3.5 text-right">
                      {r.status === 'reserved' ? (
                        <div className="inline-flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={4}
                            placeholder="4-digit code"
                            value={codeInputs[r._id] || ''}
                            onChange={(e) =>
                              setCodeInputs((prev) => ({
                                ...prev,
                                [r._id]: e.target.value,
                              }))
                            }
                            className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono text-center"
                          />
                          <button
                            type="button"
                            disabled={confirmingId === r._id}
                            onClick={() => handleConfirmPickup(r._id)}
                            className="rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-50 cursor-pointer"
                          >
                            {confirmingId === r._id ? '...' : 'Confirm'}
                          </button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-semibold">
                          <CheckCircle2 className="h-4 w-4" />
                          Verified
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* My Listings */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900 mb-4">My Store Listings</h2>
        {listings.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            You haven&apos;t listed any surplus items yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 pr-4">Item</th>
                  <th className="py-3 pr-4">Category</th>
                  <th className="py-3 pr-4">Stock</th>
                  <th className="py-3 pr-4">Current / Orig</th>
                  <th className="py-3 pr-4">Expiry</th>
                  <th className="py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {listings.map((item) => (
                  <tr key={item._id}>
                    <td className="py-3.5 pr-4 font-semibold text-emerald-900">
                      <Link to={`/items/${item._id}`} className="hover:underline">
                        {item.name}
                      </Link>
                    </td>
                    <td className="py-3.5 pr-4 text-slate-600">{item.category}</td>
                    <td className="py-3.5 pr-4">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="py-3.5 pr-4">
                      <span className="font-bold text-slate-900">
                        ${item.currentPrice.toFixed(2)}
                      </span>{' '}
                      <span className="text-xs text-slate-400">
                        / ${item.originalPrice.toFixed(2)}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4">
                      <Countdown targetDate={item.expiryAt} />
                    </td>
                    <td className="py-3.5">
                      <StatusBadge status={item.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Donations History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-lg mb-4">
          <Gift className="h-5 w-5 text-amber-600" />
          <h2>My Donation History</h2>
        </div>

        {donations.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            No items have passed their donation cutoff yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 pr-4">Item</th>
                  <th className="py-3 pr-4">Qty</th>
                  <th className="py-3 pr-4">Total Weight</th>
                  <th className="py-3 pr-4">Claimed By NGO</th>
                  <th className="py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {donations.map((d) => (
                  <tr key={d._id}>
                    <td className="py-3.5 pr-4 font-semibold text-slate-900">
                      {d.item?.name || 'Bundle'}
                    </td>
                    <td className="py-3.5 pr-4">
                      {d.qty} {d.item?.unit || 'units'}
                    </td>
                    <td className="py-3.5 pr-4 font-medium">{d.weightKg} kg</td>
                    <td className="py-3.5 pr-4 text-slate-600">
                      {d.ngo ? d.ngo.organization || d.ngo.name : 'Awaiting NGO claim'}
                    </td>
                    <td className="py-3.5">
                      <StatusBadge status={d.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
