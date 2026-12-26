import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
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
import { OverviewPage } from './pages/OverviewPage';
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
  const { user, loading } = useAuth();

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

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/inbox" element={<InboxPage />} />
        <Route path="/scheduler" element={<SchedulerPage />} />
        <Route path="/job-card" element={<JobCardPage />} />
        <Route path="/billing" element={<BillingPage />} />
        <Route path="/tools" element={<ToolsPage />} />
        <Route
          path="/maintenance"
          element={<OverviewPage sectionTitle="Fleet & Maintenance (Phase 5)" />}
        />
        <Route path="/whatsapp" element={<WhatsAppPage />} />
        <Route path="/settings" element={<SettingsPage />} />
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
