import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

export function formatTimeRemaining(targetDate, nowMs) {
  const diff = new Date(targetDate).getTime() - nowMs;
  if (diff <= 0) return 'Expired';

  const totalSec = Math.floor(diff / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `${days}d ${remHours}h ${String(mins).padStart(2, '0')}m`;
  }
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function Countdown({ targetDate, label, urgentHours = 3 }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const diffHours = (new Date(targetDate).getTime() - nowMs) / (1000 * 60 * 60);
  const isUrgent = diffHours > 0 && diffHours <= urgentHours;
  const isExpired = diffHours <= 0;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
        isExpired
          ? 'text-red-600'
          : isUrgent
          ? 'text-amber-700 font-semibold'
          : 'text-slate-600'
      }`}
    >
      <Clock className="h-3.5 w-3.5 shrink-0" />
      <span>
        {label ? `${label}: ` : ''}
        {formatTimeRemaining(targetDate, nowMs)}
      </span>
    </span>
  );
}
