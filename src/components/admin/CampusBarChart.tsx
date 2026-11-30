import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import type { Booking } from '../../types';

interface CampusStat {
  key: string;
  campusId: string | null;
  label: string;
  bookingsCount: number;
  copiesCount: number;
}

export const CampusBarChart: React.FC<{ bookings: Booking[] }> = ({
  bookings,
}) => {
  const navigate = useNavigate();

  const { stats, totalStudentBookings } = useMemo(() => {
    const map = new Map<string, CampusStat>();
    let studentCount = 0;

    for (const b of bookings) {
      if (b.isDarulHudaStudent !== true) continue;
      studentCount += 1;
      const key = b.campusId || '__unknown__';
      const label = b.campusName?.trim() || 'Unspecified / Deleted Campus';
      const existing = map.get(key);
      if (existing) {
        existing.bookingsCount += 1;
        existing.copiesCount += Number(b.copies || 0);
      } else {
        map.set(key, {
          key,
          campusId: b.campusId || null,
          label,
          bookingsCount: 1,
          copiesCount: Number(b.copies || 0),
        });
      }
    }

    const sorted = Array.from(map.values())
      .sort((a, b) => b.bookingsCount - a.bookingsCount || b.copiesCount - a.copiesCount)
      .slice(0, 10);

    return { stats: sorted, totalStudentBookings: studentCount };
  }, [bookings]);

  const maxBookings = Math.max(1, ...stats.map((s) => s.bookingsCount));

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Bookings by Campus
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Top {stats.length} campuses across {totalStudentBookings} Darul Huda student booking(s)
          </p>
        </div>
        <Link
          to="/admin/bookings?student=yes"
          className="text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] whitespace-nowrap"
        >
          View all →
        </Link>
      </div>

      {stats.length === 0 ? (
        <div className="py-10 text-center space-y-2">
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Building2 className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-slate-700">
            No campus bookings recorded yet
          </p>
          <p className="text-xs text-[#64748B]">
            Once Darul Huda students select their campus during pre-booking, campus totals will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {stats.map((item) => {
            const pct = Math.max(4, Math.round((item.bookingsCount / maxBookings) * 100));
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  navigate(
                    `/admin/bookings?student=yes&campusId=${encodeURIComponent(
                      item.campusId || '__unknown__'
                    )}`
                  )
                }
                className="w-full text-left group space-y-1.5"
              >
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-slate-800 group-hover:text-[#0F766E] truncate">
                    {item.label}
                  </span>
                  <span className="text-slate-600 tabular-nums shrink-0">
                    <strong className="text-slate-900">{item.bookingsCount}</strong>{' '}
                    booking{item.bookingsCount === 1 ? '' : 's'} ·{' '}
                    {item.copiesCount} cop{item.copiesCount === 1 ? 'y' : 'ies'}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className="h-full rounded-full bg-[#0D9488] group-hover:bg-[#0F766E] transition-all"
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
