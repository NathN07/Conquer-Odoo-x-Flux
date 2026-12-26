import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { StatePanel } from './components/ui/primitives';
import { AuthProvider } from './lib/auth';
import { useAuth } from './lib/auth-context';
import { I18nProvider } from './lib/i18n';
import { isSupabaseConfigured } from './lib/supabase';
import { ThemeProvider } from './lib/theme';
import { BillingPage } from './pages/BillingPage';
import { DashboardPage } from './pages/DashboardPage';
import { InboxPage } from './pages/InboxPage';
import { JobCardPage } from './pages/JobCardPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { SchedulerPage } from './pages/SchedulerPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignInPage } from './pages/SignInPage';
import { ToolsPage } from './pages/ToolsPage';
import { WhatsAppPage } from './pages/WhatsAppPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function AppRoutes() {
  const { user, staffProfile, loading } = useAuth();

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

  const role = staffProfile?.role;
  const homePath =
    role === 'operator' ? '/job-card' : role === 'mechanic' ? '/maintenance' : '/';

  return (
    <AppShell>
      <Routes>
        <Route
          path="/"
          element={homePath !== '/' ? <Navigate to={homePath} replace /> : <DashboardPage />}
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
          element={role === 'operator' || role === 'mechanic' ? <Navigate to={homePath} replace /> : <SettingsPage />}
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
