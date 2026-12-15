import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicLayout } from './components/public/PublicLayout';
import { AuthProvider } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';
import { ToastProvider } from './context/ToastContext';
import { testConnection } from './lib/firebase';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminsPage } from './pages/admin/AdminsPage';
import { BookingsPage } from './pages/admin/BookingsPage';
import { CampusesPage } from './pages/admin/CampusesPage';
import { ClassesPage } from './pages/admin/ClassesPage';
import { DashboardPage } from './pages/admin/DashboardPage';
import { DepartmentsPage } from './pages/admin/DepartmentsPage';
import { PaymentSettingsPage } from './pages/admin/PaymentSettingsPage';
import { PricingSettingsPage } from './pages/admin/PricingSettingsPage';
import { SiteContentPage } from './pages/admin/SiteContentPage';
import { StepContentPage } from './pages/admin/StepContentPage';
import { StudentsPage } from './pages/admin/StudentsPage';
import { DhiuPrebookPage } from './pages/public/DhiuPrebookPage';
import { HomePage } from './pages/public/HomePage';
import { NotFoundPage } from './pages/public/NotFoundPage';
import { PrebookWizardPage } from './pages/public/PrebookWizardPage';

export default function App() {
  useEffect(() => {
    testConnection();
  }, []);

  return (
    <ErrorBoundary>
      <ToastProvider>
        <SettingsProvider>
          <AuthProvider>
            <Routes>
              {/* Public Routes */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<PrebookWizardPage />} />
                <Route path="/dhiu" element={<DhiuPrebookPage />} />
                <Route path="/home" element={<HomePage />} />
                <Route path="/prebook" element={<Navigate to="/" replace />} />
                <Route path="/prebook/*" element={<Navigate to="/" replace />} />
              </Route>

              {/* Admin Authentication */}
              <Route path="/admin/login" element={<AdminLoginPage />} />

              {/* Protected Admin Console */}
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="bookings" element={<BookingsPage />} />
                <Route path="campuses" element={<CampusesPage />} />
                <Route path="classes" element={<ClassesPage />} />
                <Route path="departments" element={<DepartmentsPage />} />
                <Route path="students" element={<StudentsPage />} />
                <Route path="pricing" element={<PricingSettingsPage />} />
                <Route path="content" element={<StepContentPage />} />
                <Route path="payment" element={<PaymentSettingsPage />} />
                <Route path="site" element={<SiteContentPage />} />
                <Route path="admins" element={<AdminsPage />} />
              </Route>

              {/* 404 Not Found */}
              <Route element={<PublicLayout />}>
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </AuthProvider>
        </SettingsProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
