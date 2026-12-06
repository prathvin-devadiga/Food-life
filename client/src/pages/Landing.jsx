import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  HeartHandshake,
  Leaf,
  Scale,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingDown,
  Utensils,
} from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useSSE } from '../hooks/useSSE.js';
import { StatSkeleton } from '../components/Skeletons.jsx';

export function Landing() {
  const [impact, setImpact] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadImpact = useCallback(async () => {
    try {
      const data = await apiFetch('/api/impact');
      setImpact(data);
    } catch {
      // Non-blocking on landing page
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadImpact();
  }, [loadImpact]);

  useSSE((evt) => {
    if (evt.type === 'item_update' || evt.type === 'donation_update') {
      loadImpact();
    }
  });

  return (
    <div className="space-y-20 pb-20">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-800 text-white">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:20px_20px]" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/15 border border-amber-300/30 px-3.5 py-1.5 text-xs font-semibold text-amber-200 mb-6">
              <Sparkles className="h-3.5 w-3.5" />
              Real-Time Dynamic Food Rescue Engine
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-tight">
              Good food. Bad timing.{' '}
              <span className="text-amber-300">Better endings.</span>
            </h1>
            <p className="mt-6 text-lg sm:text-xl text-emerald-100 leading-relaxed max-w-2xl">
              Neighborhood grocers list fresh, near-expiry food whose price decays
              automatically every minute. Shoppers save up to 80%, stores recover lost
              margin, and unsold food auto-transfers to local food banks before it
              ever goes to waste.
            </p>
            <div className="mt-9 flex flex-wrap gap-4">
              <Link
                to="/market"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-base font-bold text-emerald-950 hover:bg-amber-300 transition-colors shadow-lg"
              >
                Explore Live Marketplace
                <ArrowRight className="h-5 w-5" />
              </Link>
              <Link
                to="/auth"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-800/60 px-6 py-3.5 text-base font-semibold text-white hover:bg-emerald-800 transition-colors"
              >
                Join as Store, Buyer, or NGO
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Live Impact Counters */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 -mt-10 relative z-10">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatSkeleton />
            <StatSkeleton />
            <StatSkeleton />
            <StatSkeleton />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between text-emerald-700 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Food Rescued
                </span>
                <Scale className="h-5 w-5" />
              </div>
              <div className="text-3xl font-extrabold text-slate-900">
                {impact?.kgRescued ?? 0} kg
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Diverted from neighborhood landfills
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between text-amber-600 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Meals Enabled
                </span>
                <Utensils className="h-5 w-5" />
              </div>
              <div className="text-3xl font-extrabold text-slate-900">
                {impact?.mealsEnabled ?? 0}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Estimated at 0.4 kg per nutritious meal
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between text-emerald-700 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Revenue Recovered
                </span>
                <TrendingDown className="h-5 w-5" />
              </div>
              <div className="text-3xl font-extrabold text-slate-900">
                ${(impact?.revenueRecovered ?? 0).toFixed(2)}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Returned to local neighborhood stores
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between text-emerald-700 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Active Surplus Stock
                </span>
                <ShoppingBag className="h-5 w-5" />
              </div>
              <div className="text-3xl font-extrabold text-slate-900">
                {impact?.activeStock ?? 0} units
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Across {impact?.participatingStores ?? 0} participating stores
              </p>
            </div>
          </div>
        )}
      </section>

      {/* 3-Step How It Works */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-3xl font-extrabold text-slate-900">
            How Dynamic Food Rescue Works
          </h2>
          <p className="mt-3 text-slate-600">
            An automated pricing and donation lifecycle keeps edible food moving from
            store shelves to plates — never dumpsters.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 mb-5">
              <Store className="h-6 w-6" />
            </div>
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
              Step 1 — List Surplus
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">
              Stores set price bounds &amp; cutoff
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Grocers list near-expiry items with an original price, floor price, expiry
              time, and donation cutoff time.
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-7 shadow-xs">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-700 mb-5">
              <Clock className="h-6 w-6" />
            </div>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-1">
              Step 2 — Price Ticks Down Live
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">
              Buyers lock deals &amp; pick up
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Prices decay linearly every minute and stream live via SSE. Buyers
              reserve atomically and receive a 4-digit pickup code.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 mb-5">
              <HeartHandshake className="h-6 w-6" />
            </div>
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
              Step 3 — Auto-Donate to NGOs
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">
              Zero waste past cutoff
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Any item still unsold at its donation cutoff leaves retail sale and
              appears instantly on the NGO board for one-click claiming.
            </p>
          </div>
        </div>
      </section>

      {/* UN SDG Alignment */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-emerald-950 text-white p-8 sm:p-12">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300 mb-3">
                <Leaf className="h-4 w-4" />
                UN Sustainable Development Goals
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold">
                Aligned with global food security and climate action
              </h2>
              <p className="mt-3 text-emerald-200 text-sm sm:text-base leading-relaxed">
                Every rescued loaf, dairy tub, and meal kit moves the needle on three
                interconnected Sustainable Development Goals.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
              <div className="rounded-2xl bg-white/10 border border-white/15 p-5">
                <span className="inline-block rounded-md bg-amber-400 px-2.5 py-1 text-xs font-extrabold text-emerald-950 mb-3">
                  SDG 12
                </span>
                <h3 className="font-bold text-sm">
                  Responsible Consumption &amp; Production
                </h3>
                <p className="mt-1.5 text-xs text-emerald-100/80">
                  Halving per-capita retail food waste through automated markdowns.
                </p>
              </div>

              <div className="rounded-2xl bg-white/10 border border-white/15 p-5">
                <span className="inline-block rounded-md bg-amber-400 px-2.5 py-1 text-xs font-extrabold text-emerald-950 mb-3">
                  SDG 2
                </span>
                <h3 className="font-bold text-sm">Zero Hunger</h3>
                <p className="mt-1.5 text-xs text-emerald-100/80">
                  Routing unsold edible inventory straight to community food banks.
                </p>
              </div>

              <div className="rounded-2xl bg-white/10 border border-white/15 p-5">
                <span className="inline-block rounded-md bg-amber-400 px-2.5 py-1 text-xs font-extrabold text-emerald-950 mb-3">
                  SDG 1
                </span>
                <h3 className="font-bold text-sm">No Poverty</h3>
                <p className="mt-1.5 text-xs text-emerald-100/80">
                  Expanding affordable access to fresh groceries for local households.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
