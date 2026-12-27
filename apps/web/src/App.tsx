import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { StatePanel } from './components/ui/primitives';
import { AuthProvider } from './lib/auth';
import { useAuth } from './lib/auth-context';
import { I18nProvider } from './lib/i18n';
import { isSupabaseConfigured } from './lib/supabase';
import { ThemeProvider } from './lib/theme';
import { BillingPage } from './pages/billing/BillingPage';
import { FarmersPage } from './pages/people/FarmersPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { InboxPage } from './pages/bookings/InboxPage';
import { JobCardPage } from './pages/bookings/JobCardPage';
import { MaintenancePage } from './pages/equipment/MaintenancePage';
import { ManagerHomePage } from './pages/dashboard/ManagerHomePage';
import { SchedulerPage } from './pages/bookings/SchedulerPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { SignInPage } from './pages/auth/SignInPage';
import { StaffPage } from './pages/people/StaffPage';
import { ToolsPage } from './pages/equipment/ToolsPage';
import { WhatsAppPage } from './pages/bookings/WhatsAppPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function AppRoutes() {
  const { user, staffProfile, loading, signOut } = useAuth();

  if (isSupabaseConfigured && loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <StatePanel kind="loading" title="Checking Session" message="Verifying Dharti staff login..." />
      </div>
    );
  }

  if (isSupabaseConfigured && !user) {
    return <SignInPage />;
  }

  if (
    isSupabaseConfigured &&
    user &&
    (!staffProfile || staffProfile.approval_status !== 'approved' || staffProfile.is_active === false)
  ) {
    const statusText =
      staffProfile?.approval_status === 'rejected'
        ? 'Your access request was rejected by the owner.'
        : staffProfile?.is_active === false && staffProfile?.approval_status === 'approved'
          ? 'Your staff account has been deactivated by the owner.'
          : 'Your staff access request is pending owner approval. You have no data access until approved.';
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-md space-y-4">
          <StatePanel kind="empty" title="Access Pending Approval" message={statusText} />
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full rounded-xl bg-[#1B4D3E] px-4 py-2.5 text-sm font-bold text-white"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const role = staffProfile?.role;
  const homePath =
    role === 'operator'
      ? '/job-card'
      : role === 'mechanic'
        ? '/maintenance'
        : role === 'manager' || role === 'staff'
          ? '/manager'
          : '/';

  return (
    <AppShell>
      <Routes>
        <Route
          path="/"
          element={homePath !== '/' ? <Navigate to={homePath} replace /> : <DashboardPage />}
        />
        <Route
          path="/manager"
          element={role === 'operator' || role === 'mechanic' ? <Navigate to={homePath} replace /> : <ManagerHomePage />}
        />
        <Route
          path="/inbox"
          element={role === 'operator' || role === 'mechanic' ? <Navigate to={homePath} replace /> : <InboxPage />}
        />
        <Route
          path="/scheduler"
          element={role === 'operator' || role === 'mechanic' ? <Navigate to={homePath} replace /> : <SchedulerPage />}
        />
        <Route
          path="/job-card"
          element={role === 'mechanic' ? <Navigate to={homePath} replace /> : <JobCardPage />}
        />
        <Route
          path="/billing"
          element={role === 'operator' || role === 'mechanic' ? <Navigate to={homePath} replace /> : <BillingPage />}
        />
        <Route
          path="/farmers"
          element={role === 'operator' || role === 'mechanic' ? <Navigate to={homePath} replace /> : <FarmersPage />}
        />
        <Route
          path="/tools"
          element={role === 'operator' || role === 'mechanic' ? <Navigate to={homePath} replace /> : <ToolsPage />}
        />
        <Route
          path="/maintenance"
          element={role === 'operator' ? <Navigate to={homePath} replace /> : <MaintenancePage />}
        />
        <Route
          path="/whatsapp"
          element={role === 'operator' || role === 'mechanic' ? <Navigate to={homePath} replace /> : <WhatsAppPage />}
        />
        <Route
          path="/settings"
          element={role !== 'owner' ? <Navigate to={homePath} replace /> : <SettingsPage />}
        />
        <Route
          path="/staff"
          element={role !== 'owner' ? <Navigate to={homePath} replace /> : <StaffPage />}
        />
      </Routes>
    </AppShell>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <QueryClientProvider client={queryClient}>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </QueryClientProvider>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

export default App;
