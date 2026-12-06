import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Package,
  ShieldCheck,
  Store,
  Ticket,
  TrendingDown,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useSSE } from '../hooks/useSSE.js';
import { Countdown } from '../components/Countdown.jsx';

function computeClientProjectedPrice(item, atMs) {
  const listedMs = new Date(item.listedAt).getTime();
  const expiryMs = new Date(item.expiryAt).getTime();
  const duration = expiryMs - listedMs;
  const elapsed =
    duration <= 0 ? 1 : Math.min(Math.max((atMs - listedMs) / duration, 0), 1);
  const discount = Math.min(item.floorDiscountPct ?? 80, elapsed * 100);
  const raw = item.originalPrice * (1 - discount / 100);
  return Math.max(item.minPrice, Math.round(raw * 100) / 100);
}

function formatClock(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ItemDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [reserving, setReserving] = useState(false);
  const [confirmedReservation, setConfirmedReservation] = useState(null);

  const loadItem = useCallback(async () => {
    try {
      const data = await apiFetch(`/api/items/${id}`);
      setItem(data.item);
    } catch (err) {
      showToast(err.message || 'Could not load item', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    loadItem();
  }, [loadItem]);

  useSSE((evt) => {
    if (evt.type === 'item_update' && evt.itemId === id) {
      setItem((prev) => {
        if (!prev) return prev;
        const nextHistory =
          evt.currentPrice !== undefined
            ? [...(prev.priceHistory || []), { at: evt.at || new Date(), price: evt.currentPrice }]
            : prev.priceHistory;
        return {
          ...prev,
          currentPrice:
            evt.currentPrice !== undefined ? evt.currentPrice : prev.currentPrice,
          quantity: evt.quantity !== undefined ? evt.quantity : prev.quantity,
          status: evt.status || prev.status,
          priceHistory: nextHistory,
        };
      });
    }
  });

  const chartData = useMemo(() => {
    if (!item) return [];
    const points = [];
    const history = item.priceHistory || [];

    for (const pt of history) {
      const ms = new Date(pt.at).getTime();
      points.push({
        timeMs: ms,
        label: formatClock(ms),
        actualPrice: pt.price,
        projectedPrice: null,
      });
    }

    const nowMs = Date.now();
    const expiryMs = new Date(item.expiryAt).getTime();

    // Bridge last actual point into projected series
    if (points.length > 0) {
      points[points.length - 1].projectedPrice = points[points.length - 1].actualPrice;
    } else {
      points.push({
        timeMs: nowMs,
        label: formatClock(nowMs),
        actualPrice: item.currentPrice,
        projectedPrice: item.currentPrice,
      });
    }

    if (expiryMs > nowMs) {
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        const ms = nowMs + ((expiryMs - nowMs) * i) / steps;
        points.push({
          timeMs: ms,
          label: formatClock(ms),
          actualPrice: null,
          projectedPrice: computeClientProjectedPrice(item, ms),
        });
      }
    }

    return points;
  }, [item]);

  const handleReserve = async () => {
    setReserving(true);
    try {
      const data = await apiFetch(`/api/items/${id}/reserve`, {
        method: 'POST',
        body: JSON.stringify({ qty }),
      });
      setConfirmedReservation(data.reservation);
      setItem((prev) =>
        prev
          ? {
              ...prev,
              quantity: Math.max(0, prev.quantity - qty),
              status: prev.quantity - qty <= 0 ? 'sold-out' : prev.status,
            }
          : prev
      );
      showToast(`Reserved! Pickup code: ${data.pickupCode}`, 'success');
    } catch (err) {
      showToast(err.message || 'Reservation failed', 'error');
    } finally {
      setReserving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="h-96 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h2 className="text-2xl font-bold text-slate-900">Item not found</h2>
        <Link
          to="/market"
          className="mt-4 inline-flex items-center gap-2 text-emerald-800 font-semibold"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Marketplace
        </Link>
      </div>
    );
  }

  const discountPct =
    item.originalPrice > 0
      ? Math.round(((item.originalPrice - item.currentPrice) / item.originalPrice) * 100)
      : 0;

  const canReserve =
    item.status === 'active' &&
    item.quantity > 0 &&
    new Date(item.donationCutoffAt) > new Date() &&
    new Date(item.expiryAt) > new Date();

  const cutoffLabel = formatClock(new Date(item.donationCutoffAt).getTime());

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <Link
        to="/market"
        className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 hover:text-emerald-950"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Marketplace
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Info + Price Decay Chart */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800">
                {item.category}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                <TrendingDown className="h-3.5 w-3.5" />
                -{discountPct}% off original
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              {item.name}
            </h1>

            <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Store className="h-4 w-4 text-emerald-700" />
                {item.store?.organization || item.store?.name}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Package className="h-4 w-4 text-emerald-700" />
                {item.weightKg} kg / {item.unit}
              </span>
            </div>

            <div className="mt-6 flex flex-wrap gap-4 text-sm">
              <div className="rounded-xl bg-stone-50 border border-slate-200 px-4 py-2.5">
                <Countdown targetDate={item.expiryAt} label="Expires in" />
              </div>
              <div className="rounded-xl bg-amber-50/60 border border-amber-200 px-4 py-2.5">
                <Countdown
                  targetDate={item.donationCutoffAt}
                  label="NGO donation cutoff"
                />
              </div>
            </div>
          </div>

          {/* Recharts Price Decay Curve */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Live Price-Decay Curve
                </h2>
                <p className="text-xs text-slate-500">
                  Recorded price history (solid green) and projected linear decay to
                  floor price (dashed amber).
                </p>
              </div>
              <div className="text-xs text-slate-500">
                Floor price: <strong className="text-slate-800">${item.minPrice.toFixed(2)}</strong>
              </div>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    domain={[0, Math.ceil(item.originalPrice * 1.1)]}
                    tickFormatter={(v) => `$${v}`}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <Tooltip
                    formatter={(val, name) => [
                      `$${Number(val).toFixed(2)}`,
                      name === 'actualPrice' ? 'Recorded Price' : 'Projected Price',
                    ]}
                  />
                  <ReferenceLine
                    y={item.minPrice}
                    stroke="#d97706"
                    strokeDasharray="4 4"
                    label={{
                      value: `Min $${item.minPrice.toFixed(2)}`,
                      position: 'insideBottomRight',
                      fill: '#b45309',
                      fontSize: 11,
                    }}
                  />
                  <ReferenceLine
                    x={cutoffLabel}
                    stroke="#047857"
                    strokeDasharray="3 3"
                  />
                  <Line
                    type="monotone"
                    dataKey="actualPrice"
                    stroke="#065f46"
                    strokeWidth={3}
                    dot={{ r: 3, fill: '#065f46' }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="projectedPrice"
                    stroke="#d97706"
                    strokeWidth={2.5}
                    strokeDasharray="6 4"
                    dot={false}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Right: Reservation Box */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm sticky top-24">
            <div className="flex items-baseline gap-3">
              <span className="text-4xl font-extrabold text-emerald-900">
                ${item.currentPrice.toFixed(2)}
              </span>
              <span className="text-lg text-slate-400 line-through">
                ${item.originalPrice.toFixed(2)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              per {item.unit} • {item.quantity} remaining in stock
            </p>

            {canReserve ? (
              <div className="mt-6 space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Quantity ({item.unit})
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="h-10 w-10 rounded-lg border border-slate-200 text-lg font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={item.quantity}
                      value={qty}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        if (!Number.isNaN(v)) {
                          setQty(Math.min(Math.max(1, v), item.quantity));
                        }
                      }}
                      className="w-20 rounded-lg border border-slate-200 py-2 text-center font-bold text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.min(item.quantity, q + 1))}
                      className="h-10 w-10 rounded-lg border border-slate-200 text-lg font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-emerald-50 p-3.5 text-sm flex items-center justify-between">
                  <span className="text-emerald-900 font-medium">Locked total</span>
                  <span className="text-lg font-extrabold text-emerald-950">
                    ${(item.currentPrice * qty).toFixed(2)}
                  </span>
                </div>

                {!user ? (
                  <Link
                    to="/auth"
                    className="block w-full rounded-xl bg-emerald-800 px-5 py-3.5 text-center text-sm font-bold text-white hover:bg-emerald-900 transition-colors"
                  >
                    Sign in as Buyer to Reserve
                  </Link>
                ) : user.role !== 'buyer' ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    Signed in as <strong>{user.role}</strong>. Switch to a Buyer
                    account to reserve retail items.
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={reserving}
                    onClick={handleReserve}
                    className="w-full rounded-xl bg-emerald-800 px-5 py-3.5 text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-60 transition-colors cursor-pointer shadow-xs"
                  >
                    {reserving ? 'Locking Price & Stock...' : 'Reserve Now & Get Pickup Code'}
                  </button>
                )}

                <div className="flex items-start gap-2 text-xs text-slate-500">
                  <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    Atomic reservation holds stock for 2 hours. Unclaimed reservations
                    expire automatically via MongoDB TTL.
                  </span>
                </div>
              </div>
            ) : (
              <div className="mt-6 rounded-xl bg-slate-100 p-4 text-sm text-slate-700">
                Status: <strong className="uppercase">{item.status}</strong>. This item
                is not currently available for retail reservation.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pickup Code Confirmation Dialog */}
      {confirmedReservation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="relative w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl">
            <button
              type="button"
              onClick={() => setConfirmedReservation(null)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 mb-4">
              <CheckCircle2 className="h-7 w-7" />
            </div>

            <h3 className="text-xl font-extrabold text-slate-900">
              Reservation Confirmed!
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Show this 4-digit pickup code at{' '}
              <strong>
                {confirmedReservation.store?.organization ||
                  confirmedReservation.store?.name}
              </strong>{' '}
              within 2 hours.
            </p>

            <div className="my-6 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50 py-5 text-center">
              <div className="text-xs font-bold uppercase tracking-widest text-emerald-700 mb-1">
                Pickup Code
              </div>
              <div className="text-5xl font-mono font-black tracking-[0.25em] text-emerald-950">
                {confirmedReservation.pickupCode}
              </div>
            </div>

            <div className="space-y-1.5 text-sm text-slate-700 mb-6">
              <div className="flex justify-between">
                <span>Item</span>
                <strong>{confirmedReservation.item?.name || item.name}</strong>
              </div>
              <div className="flex justify-between">
                <span>Quantity</span>
                <strong>{confirmedReservation.qty}</strong>
              </div>
              <div className="flex justify-between">
                <span>Locked Unit Price</span>
                <strong>${confirmedReservation.lockedPrice.toFixed(2)}</strong>
              </div>
            </div>

            <div className="flex gap-3">
              <Link
                to="/reservations"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
              >
                <Ticket className="h-4 w-4" />
                View My Pickups
              </Link>
              <button
                type="button"
                onClick={() => setConfirmedReservation(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
