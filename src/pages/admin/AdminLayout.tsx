import React, { useState } from 'react';
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  useLocation,
} from 'react-router-dom';
import {
  BookCheck,
  Building2,
  CreditCard,
  ExternalLink,
  FileText,
  Globe,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Shield,
  Sliders,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/bookings', label: 'Bookings', icon: BookCheck },
  { to: '/admin/campuses', label: 'Campuses', icon: Building2 },
  { to: '/admin/classes', label: 'Classes', icon: GraduationCap },
  { to: '/admin/departments', label: 'Departments', icon: Layers },
  { to: '/admin/students', label: 'Students', icon: Users },
  { to: '/admin/pricing', label: 'Form & Pricing', icon: Sliders },
  { to: '/admin/content', label: 'Step Content', icon: FileText },
  { to: '/admin/payment', label: 'Payment Settings', icon: CreditCard },
  { to: '/admin/site', label: 'Site Content', icon: Globe },
  { to: '/admin/admins', label: 'Admins', icon: Shield },
];

export const AdminLayout: React.FC = () => {
  const { user, adminProfile, isAdmin, loading, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center text-[#64748B] font-sans">
        <div className="flex items-center gap-3 text-sm font-medium">
          <Loader2 className="w-5 h-5 animate-spin text-[#0D9488]" />
          <span>Verifying administrator session...</span>
        </div>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.end
        ? location.pathname === item.to
        : location.pathname.startsWith(item.to)
    ) || NAV_ITEMS[0];

  const SidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 font-sans">
      <div className="px-5 py-5 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#0D9488] text-white flex items-center justify-center font-bold text-sm shadow-xs">
            AH
          </div>
          <div>
            <div className="text-sm font-bold text-[#0F172A] leading-tight">
              Al-HUDA
            </div>
            <div className="text-[11px] font-medium text-[#64748B]">
              Darul Huda Admin
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Admin navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-teal-50 text-[#0F766E] border-l-4 border-[#0D9488] pl-2.5 font-semibold'
                    : 'text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 space-y-2">
        <Link
          to="/"
          className="flex items-center justify-between px-3.5 py-2 rounded-lg text-xs font-medium text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A] transition-colors"
        >
          <span>Open Pre-booking Site</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>

        <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#0F172A] truncate">
              {adminProfile?.displayName || 'Admin'}
            </div>
            <div className="text-[11px] text-[#64748B] truncate">
              {adminProfile?.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-50 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-[#0F172A] flex font-sans">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-[#64748B] hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] hidden sm:inline">Al-HUDA Admin</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-[#0F172A] truncate">
                {currentNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 hover:border-teal-200 hover:text-[#0F766E] text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
            >
              <span>Public Wizard</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
