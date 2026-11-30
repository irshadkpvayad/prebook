import React, { useMemo, useState } from 'react';
import type { Booking } from '../../types';
import { toDate, formatCurrency } from '../../utils/dateUtils';

interface DayPoint {
  dateKey: string;
  label: string;
  bookingsCount: number;
  copiesCount: number;
  revenue: number;
}

export const BookingsLineChart: React.FC<{ bookings: Booking[] }> = ({
  bookings,
}) => {
  const [daysRange, setDaysRange] = useState<14 | 30>(14);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = useMemo<DayPoint[]>(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const map = new Map<string, DayPoint>();
    for (let i = daysRange - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
      }).format(d);
      map.set(key, {
        dateKey: key,
        label,
        bookingsCount: 0,
        copiesCount: 0,
        revenue: 0,
      });
    }

    for (const b of bookings) {
      const d = toDate(b.createdAt);
      if (!d) continue;
      const localDay = new Date(d);
      localDay.setHours(0, 0, 0, 0);
      const key = localDay.toISOString().slice(0, 10);
      const bucket = map.get(key);
      if (bucket) {
        bucket.bookingsCount += 1;
        bucket.copiesCount += Number(b.copies || 0);
        if (b.paymentStatus !== 'rejected') {
          bucket.revenue += Number(b.totalAmount || 0);
        }
      }
    }

    return Array.from(map.values());
  }, [bookings, daysRange]);

  const maxVal = Math.max(
    4,
    ...series.map((p) => p.bookingsCount)
  );

  const width = 760;
  const height = 240;
  const padLeft = 40;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const points = series.map((pt, idx) => {
    const x =
      series.length > 1
        ? padLeft + (idx / (series.length - 1)) * chartW
        : padLeft + chartW / 2;
    const y = padTop + chartH - (pt.bookingsCount / maxVal) * chartH;
    return { ...pt, x, y };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(
          padTop + chartH
        ).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + chartH).toFixed(
          1
        )} Z`
      : '';

  const yTicks = [0, Math.round(maxVal / 2), maxVal];
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Bookings Per Day
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Daily pre-booking submissions over the last {daysRange} days
          </p>
        </div>
        <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setDaysRange(14)}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
              daysRange === 14
                ? 'bg-white text-[#0F766E] shadow-xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            14 Days
          </button>
          <button
            type="button"
            onClick={() => setDaysRange(30)}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
              daysRange === 30
                ? 'bg-white text-[#0F766E] shadow-xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            30 Days
          </button>
        </div>
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[520px] h-60 select-none"
          role="img"
          aria-label="Bookings per day line chart"
        >
          <defs>
            <linearGradient id="bookingsAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0D9488" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0D9488" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Y Labels */}
          {yTicks.map((tick) => {
            const y = padTop + chartH - (tick / maxVal) * chartH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[11px] tabular-nums"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Area & Line */}
          {areaPath && <path d={areaPath} fill="url(#bookingsAreaGrad)" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#0D9488"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* X-axis Labels */}
          {points.map((pt, idx) => {
            const step = daysRange === 14 ? 2 : 5;
            if (idx % step !== 0 && idx !== points.length - 1) return null;
            return (
              <text
                key={pt.dateKey}
                x={pt.x}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-400 text-[10px]"
              >
                {pt.label}
              </text>
            );
          })}

          {/* Interactive Hover Points */}
          {points.map((pt, idx) => (
            <g key={pt.dateKey}>
              {hoveredIdx === idx && (
                <line
                  x1={pt.x}
                  y1={padTop}
                  x2={pt.x}
                  y2={padTop + chartH}
                  stroke="#99F6E4"
                  strokeWidth="1.5"
                />
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hoveredIdx === idx ? 5 : 3}
                fill={hoveredIdx === idx ? '#0F766E' : '#0D9488'}
                stroke="#FFFFFF"
                strokeWidth="2"
              />
              <rect
                x={pt.x - chartW / points.length / 2}
                y={padTop}
                width={Math.max(16, chartW / points.length)}
                height={chartH + 10}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          ))}
        </svg>

        {activePoint && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 px-3.5 py-2 rounded-lg bg-teal-50/70 border border-teal-100 text-xs text-slate-700">
            <span className="font-semibold text-[#0F766E]">
              {activePoint.label} ({activePoint.dateKey})
            </span>
            <div className="flex items-center gap-4 tabular-nums">
              <span>
                Bookings: <strong>{activePoint.bookingsCount}</strong>
              </span>
              <span>
                Copies: <strong>{activePoint.copiesCount}</strong>
              </span>
              <span>
                Revenue: <strong>{formatCurrency(activePoint.revenue)}</strong>
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
