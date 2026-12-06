import { useCallback, useEffect, useState } from 'react';
import {
  Gift,
  Scale,
  ShoppingBag,
  Store,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../lib/api.js';
import { useSSE } from '../hooks/useSSE.js';
import { useToast } from '../context/ToastContext.jsx';
import { StatSkeleton } from '../components/Skeletons.jsx';

export function Impact() {
  const { showToast } = useToast();
  const [impact, setImpact] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadImpact = useCallback(async () => {
    try {
      const data = await apiFetch('/api/impact');
      setImpact(data);
    } catch (err) {
      showToast(err.message || 'Failed to load impact stats', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadImpact();
  }, [loadImpact]);

  useSSE((evt) => {
    if (evt.type === 'item_update' || evt.type === 'donation_update') {
      loadImpact();
    }
  });

  const cards = impact
    ? [
        {
          title: 'Kg Rescued',
          value: `${impact.kgRescued} kg`,
          sub: `${impact.kgFromSales} kg retail + ${impact.kgFromDonations} kg NGO`,
          icon: Scale,
          color: 'text-emerald-700',
        },
        {
          title: 'Meals Enabled',
          value: impact.mealsEnabled,
          sub: 'Calculated at 0.4 kg per meal',
          icon: Utensils,
          color: 'text-amber-600',
        },
        {
          title: 'Revenue Recovered',
          value: `$${impact.revenueRecovered.toFixed(2)}`,
          sub: `${impact.unitsSold} discounted units collected`,
          icon: TrendingUp,
          color: 'text-emerald-700',
        },
        {
          title: 'Active Stock',
          value: `${impact.activeStock} units`,
          sub: `${impact.activeListings} live store listings`,
          icon: ShoppingBag,
          color: 'text-emerald-700',
        },
        {
          title: 'Donation Bundles',
          value: impact.donationBundles,
          sub: `${impact.offeredBundles} offered • ${impact.claimedBundles} claimed`,
          icon: Gift,
          color: 'text-amber-600',
        },
        {
          title: 'Participating Stores',
          value: impact.participatingStores,
          sub: 'Neighborhood grocers onboarded',
          icon: Store,
          color: 'text-emerald-700',
        },
      ]
    : [];

  const chartData = impact
    ? [
        { name: 'Kg Rescued', value: impact.kgRescued, fill: '#065f46' },
        { name: 'Meals Enabled', value: impact.mealsEnabled, fill: '#d97706' },
        { name: 'Revenue ($)', value: impact.revenueRecovered, fill: '#047857' },
        { name: 'Active Stock', value: impact.activeStock, fill: '#10b981' },
        { name: 'Bundles', value: impact.donationBundles, fill: '#f59e0b' },
        { name: 'Stores', value: impact.participatingStores, fill: '#064e3b' },
      ]
    : [];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900">
          Platform Impact &amp; SDG Telemetry
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Computed live via MongoDB aggregation pipelines across collected reservations,
          NGO donations, and active inventory.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[...Array(6)].map((_, i) => (
            <StatSkeleton key={i} />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {cards.map(({ title, value, sub, icon: Icon, color }) => (
              <div
                key={title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {title}
                  </span>
                  <Icon className={`h-5 w-5 ${color}`} />
                </div>
                <div className="text-3xl font-extrabold text-slate-900">{value}</div>
                <p className="mt-1 text-xs text-slate-500">{sub}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
            <h2 className="text-lg font-bold text-slate-900 mb-1">
              Food Rescue Metrics Breakdown
            </h2>
            <p className="text-xs text-slate-500 mb-6">
              Live snapshot of rescued volume, meals enabled, recovered store value, and
              active supply.
            </p>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
