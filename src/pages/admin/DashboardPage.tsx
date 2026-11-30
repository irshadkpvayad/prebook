import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  IndianRupee,
  Package,
  Truck,
} from 'lucide-react';
import { BookingsLineChart } from '../../components/admin/BookingsLineChart';
import { CampusBarChart } from '../../components/admin/CampusBarChart';
import { useBookings } from '../../hooks/useBookings';
import { formatCurrency, formatDateTime } from '../../utils/dateUtils';

export const DashboardPage: React.FC = () => {
  const { bookings, loading } = useBookings();

  const metrics = useMemo(() => {
    let totalCopies = 0;
    let totalRevenue = 0;
    let pendingPayments = 0;
    let verifiedPayments = 0;
    let postalCount = 0;
    let pickupCount = 0;
    let studentCount = 0;
    let nonStudentCount = 0;
    let studentCopies = 0;
    let nonStudentCopies = 0;

    for (const b of bookings) {
      const copies = Number(b.copies || 0);
      totalCopies += copies;
      if (b.paymentStatus !== 'rejected') {
        totalRevenue += Number(b.totalAmount || 0);
      }
      if (b.paymentStatus === 'pending') pendingPayments += 1;
      if (b.paymentStatus === 'verified' || b.paymentStatus === 'paid') {
        verifiedPayments += 1;
      }
      if (b.deliveryMethod === 'postal') postalCount += 1;
      else pickupCount += 1;

      if (b.isDarulHudaStudent === true) {
        studentCount += 1;
        studentCopies += copies;
      } else if (b.isDarulHudaStudent === false) {
        nonStudentCount += 1;
        nonStudentCopies += copies;
      }
    }

    return {
      totalBookings: bookings.length,
      totalCopies,
      totalRevenue,
      pendingPayments,
      verifiedPayments,
      postalCount,
      pickupCount,
      studentCount,
      nonStudentCount,
      studentCopies,
      nonStudentCopies,
    };
  }, [bookings]);

  const recentBookings = bookings.slice(0, 8);

  const cards = [
    {
      label: 'Total Bookings',
      value: metrics.totalBookings.toLocaleString('en-IN'),
      sub: 'All recorded orders',
      icon: Package,
      accent: 'text-[#0D9488] bg-teal-50',
    },
    {
      label: 'Total Copies',
      value: metrics.totalCopies.toLocaleString('en-IN'),
      sub: 'Reserved Al-HUDA copies',
      icon: BookOpen,
      accent: 'text-[#0F766E] bg-teal-50',
    },
    {
      label: 'Total Revenue',
      value: formatCurrency(metrics.totalRevenue),
      sub: 'Excludes rejected orders',
      icon: IndianRupee,
      accent: 'text-[#16A34A] bg-green-50',
    },
    {
      label: 'Pending Payments',
      value: metrics.pendingPayments.toLocaleString('en-IN'),
      sub: 'Awaiting verification',
      icon: Clock,
      accent: 'text-[#F59E0B] bg-amber-50',
    },
    {
      label: 'Verified / Paid',
      value: metrics.verifiedPayments.toLocaleString('en-IN'),
      sub: 'Confirmed payments',
      icon: CheckCircle2,
      accent: 'text-[#16A34A] bg-green-50',
    },
    {
      label: 'Postal vs Pickup',
      value: `${metrics.postalCount} / ${metrics.pickupCount}`,
      sub: 'Postal deliveries vs office pickup',
      icon: Truck,
      accent: 'text-[#2563EB] bg-blue-50',
    },
    {
      label: 'Darul Huda Students vs Others',
      value: `${metrics.studentCount} / ${metrics.nonStudentCount}`,
      sub: `${metrics.studentCopies} vs ${metrics.nonStudentCopies} copies`,
      icon: GraduationCap,
      accent: 'text-[#0F766E] bg-teal-50',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Dashboard Overview
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Real-time Al-HUDA pre-booking metrics and activity
          </p>
        </div>
        <Link
          to="/admin/bookings"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition-colors self-start"
        >
          <span>Manage Bookings</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading
          ? Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 animate-pulse"
              >
                <div className="h-4 w-28 bg-slate-200 rounded" />
                <div className="h-8 w-24 bg-slate-200 rounded" />
                <div className="h-3 w-36 bg-slate-100 rounded" />
              </div>
            ))
          : cards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex items-start justify-between gap-4"
                >
                  <div>
                    <div className="text-xs font-medium text-[#64748B]">
                      {card.label}
                    </div>
                    <div className="mt-2 text-2xl font-bold text-[#0F172A] tabular-nums">
                      {card.value}
                    </div>
                    <div className="mt-1 text-xs text-[#64748B]">
                      {card.sub}
                    </div>
                  </div>
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${card.accent}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                </div>
              );
            })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <BookingsLineChart bookings={bookings} />
        </div>
        <div>
          <CampusBarChart bookings={bookings} />
        </div>
      </div>

      {/* Recent Bookings */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Recent Bookings
            </h2>
            <p className="text-xs text-[#64748B]">
              Latest submissions appearing in real time
            </p>
          </div>
          <Link
            to="/admin/bookings"
            className="text-xs font-semibold text-[#0D9488] hover:text-[#0F766E]"
          >
            View all →
          </Link>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-10 bg-slate-100 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : recentBookings.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">
              No bookings recorded yet
            </p>
            <p className="text-xs text-[#64748B]">
              New bookings from the public wizard or manual entries will appear
              here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs font-semibold text-[#64748B] border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Booking ID</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Place</th>
                  <th className="px-5 py-3 text-right">Copies</th>
                  <th className="px-5 py-3 text-right">Total</th>
                  <th className="px-5 py-3">Payment</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-mono-num text-xs font-semibold text-[#0F766E] whitespace-nowrap">
                      {b.bookingId}
                    </td>
                    <td className="px-5 py-3 font-medium text-[#0F172A] whitespace-nowrap">
                      {b.fullName}
                    </td>
                    <td className="px-5 py-3 text-[#64748B] whitespace-nowrap">
                      {b.place}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums font-medium">
                      {b.copies}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums font-semibold text-[#0F172A]">
                      {formatCurrency(b.totalAmount)}
                    </td>
                    <td className="px-5 py-3 capitalize text-[#64748B] whitespace-nowrap">
                      {b.paymentMethod} · {b.deliveryMethod}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <StatusText status={b.paymentStatus} />
                    </td>
                    <td className="px-5 py-3 text-xs text-[#64748B] whitespace-nowrap">
                      {formatDateTime(b.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const StatusText: React.FC<{ status: string }> = ({ status }) => {
  const styles: Record<string, string> = {
    pending: 'text-amber-700 bg-amber-50 border-amber-200',
    verified: 'text-[#16A34A] bg-green-50 border-green-200',
    paid: 'text-[#16A34A] bg-green-50 border-green-200',
    dispatched: 'text-[#2563EB] bg-blue-50 border-blue-200',
    delivered: 'text-[#2563EB] bg-blue-50 border-blue-200',
    collected: 'text-[#2563EB] bg-blue-50 border-blue-200',
    rejected: 'text-[#DC2626] bg-red-50 border-red-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-semibold capitalize ${
        styles[status] || 'text-slate-700 bg-slate-100 border-slate-200'
      }`}
    >
      {status}
    </span>
  );
};
