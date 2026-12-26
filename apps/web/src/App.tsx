import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { I18nProvider } from './lib/i18n';
import { ThemeProvider } from './lib/theme';
import { OverviewPage } from './pages/OverviewPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <AppShell>
              <Routes>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/inbox" element={<OverviewPage sectionTitle="Request Inbox (Phase 2)" />} />
                <Route
                  path="/scheduler"
                  element={<OverviewPage sectionTitle="Scheduler & Fair Queue (Phase 2)" />}
                />
                <Route
                  path="/job-card"
                  element={<OverviewPage sectionTitle="Operator Job Card — Sunlight View (Phase 2)" />}
                />
                <Route path="/billing" element={<OverviewPage sectionTitle="Bills & Dues (Phase 2)" />} />
                <Route path="/tools" element={<OverviewPage sectionTitle="Small Tools Desk (Phase 4)" />} />
                <Route
                  path="/maintenance"
                  element={<OverviewPage sectionTitle="Fleet & Maintenance (Phase 5)" />}
                />
                <Route
                  path="/whatsapp"
                  element={<OverviewPage sectionTitle="WhatsApp Simulate Log (Phase 2)" />}
                />
                <Route
                  path="/settings"
                  element={<OverviewPage sectionTitle="Owner Settings (Phase 2)" />}
                />
              </Routes>
            </AppShell>
          </BrowserRouter>
        </QueryClientProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

export default App;
