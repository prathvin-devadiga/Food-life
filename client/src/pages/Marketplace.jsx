import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Radio,
  Search,
  Sparkles,
  Store,
  Tag,
  TrendingDown,
} from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useSSE } from '../hooks/useSSE.js';
import { useToast } from '../context/ToastContext.jsx';
import { Countdown } from '../components/Countdown.jsx';
import { CardSkeleton } from '../components/Skeletons.jsx';

const CATEGORIES = ['All', 'Bakery', 'Dairy', 'Produce', 'Packaged', 'Ready meals'];

export function Marketplace() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [coords, setCoords] = useState(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [flashedIds, setFlashedIds] = useState({});
  const flashTimers = useRef({});

  const fetchItems = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (category !== 'All') params.set('category', category);
      if (search.trim()) params.set('search', search.trim());
      if (coords) {
        params.set('lat', String(coords.lat));
        params.set('lng', String(coords.lng));
      }
      const queryStr = params.toString();
      const data = await apiFetch(`/api/items${queryStr ? `?${queryStr}` : ''}`);
      setItems(data.items || []);
    } catch (err) {
      showToast(err.message || 'Failed to load marketplace items', 'error');
    } finally {
      setLoading(false);
    }
  }, [category, search, coords, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchItems();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchItems]);

  const triggerFlash = useCallback((itemId) => {
    setFlashedIds((prev) => ({ ...prev, [itemId]: true }));
    if (flashTimers.current[itemId]) {
      clearTimeout(flashTimers.current[itemId]);
    }
    flashTimers.current[itemId] = setTimeout(() => {
      setFlashedIds((prev) => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
    }, 1250);
  }, []);

  const { connected } = useSSE((evt) => {
    if (evt.type !== 'item_update' || !evt.itemId) return;

    setItems((prev) => {
      const idx = prev.findIndex((it) => it._id === evt.itemId);
      if (idx === -1) {
        // Newly listed item -> refetch to respect filters/populates
        if (evt.status === 'active') {
          fetchItems();
        }
        return prev;
      }

      if (evt.status === 'expired' || evt.status === 'sold-out') {
        return prev.filter((it) => it._id !== evt.itemId);
      }

      const updated = [...prev];
      updated[idx] = {
        ...updated[idx],
        currentPrice:
          evt.currentPrice !== undefined ? evt.currentPrice : updated[idx].currentPrice,
        quantity: evt.quantity !== undefined ? evt.quantity : updated[idx].quantity,
        status: evt.status || updated[idx].status,
      };
      return updated;
    });

    triggerFlash(evt.itemId);
  });

  const handleSortNearest = () => {
    if (coords) {
      setCoords(null);
      showToast('Cleared location sort — showing soonest expiring first', 'info');
      return;
    }

    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser', 'error');
      return;
    }

    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setGeoLoading(false);
        showToast('Sorted by nearest store using your location', 'success');
      },
      () => {
        setGeoLoading(false);
        showToast('Location permission denied — keeping expiry sort', 'error');
      },
      { timeout: 6000 }
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800 mb-2">
            <Radio
              className={`h-3.5 w-3.5 ${
                connected ? 'text-emerald-600 animate-pulse' : 'text-slate-400'
              }`}
            />
            {connected ? 'Live SSE Price Stream Connected' : 'Connecting to Live Stream...'}
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900">
            Live Rescue Marketplace
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Prices tick down automatically every minute as expiry approaches. Reserve
            to lock your price immediately.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSortNearest}
          disabled={geoLoading}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
            coords
              ? 'bg-emerald-800 text-white hover:bg-emerald-900'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <MapPin className="h-4 w-4" />
          {geoLoading
            ? 'Locating...'
            : coords
            ? 'Sorted by Nearest (Clear)'
            : 'Sort by Nearest'}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:border-emerald-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search items (e.g. sourdough, yogurt)..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(6)].map((_, idx) => (
            <CardSkeleton key={idx} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Sparkles className="h-10 w-10 text-emerald-600 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-900">
            No matching rescue listings right now
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Try clearing your category or search filter, or check back as local stores
            add new surplus batches.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => {
            const discountPct =
              item.originalPrice > 0
                ? Math.round(
                    ((item.originalPrice - item.currentPrice) / item.originalPrice) * 100
                  )
                : 0;
            const isDonation = item.status === 'donation';
            const isFlashing = Boolean(flashedIds[item._id]);

            return (
              <Link
                key={item._id}
                to={`/items/${item._id}`}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-emerald-500 hover:shadow-md transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                      <Tag className="h-3 w-3" />
                      {item.category}
                    </span>

                    {isDonation ? (
                      <span className="inline-flex items-center rounded-full bg-emerald-800 px-2.5 py-1 text-xs font-bold text-white">
                        NGO Donation Pool
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                        <TrendingDown className="h-3 w-3" />
                        -{discountPct}% OFF
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-bold text-slate-900 group-hover:text-emerald-800 transition-colors">
                    {item.name}
                  </h2>

                  <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <Store className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {item.store?.organization || item.store?.name || 'Local Grocer'}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <Countdown targetDate={item.expiryAt} label="Expires" />
                    <span className="text-xs font-medium text-slate-500">
                      • {item.quantity} {item.unit} left
                    </span>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-baseline justify-between">
                  <div
                    className={`flex items-baseline gap-2 rounded-lg px-1.5 py-0.5 -ml-1.5 ${
                      isFlashing ? 'animate-price-flash' : ''
                    }`}
                  >
                    {isDonation ? (
                      <span className="text-lg font-extrabold text-emerald-800">
                        Free for NGOs
                      </span>
                    ) : (
                      <>
                        <span className="text-2xl font-extrabold text-emerald-900">
                          ${item.currentPrice.toFixed(2)}
                        </span>
                        <span className="text-sm text-slate-400 line-through">
                          ${item.originalPrice.toFixed(2)}
                        </span>
                      </>
                    )}
                  </div>
                  <span className="text-xs font-semibold text-emerald-700 group-hover:translate-x-0.5 transition-transform">
                    View curve →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
