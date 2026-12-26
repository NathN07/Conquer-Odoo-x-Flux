import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

import { App } from '../App';
import { formatSupabaseError } from '../lib/queries';
import { I18nProvider } from '../lib/i18n';
import { ThemeProvider } from '../lib/theme';
import { AuthProvider } from '../lib/auth';
import { WhatsAppPage } from '../pages/WhatsAppPage';
import { InboxPage } from '../pages/InboxPage';

describe('@dharti/web end-to-end demo shell', () => {
  it('renders Owner Dashboard with canonical non-GST rates when Supabase is unconfigured', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('Dharti Agri Rentals');
    expect(html).toContain('Owner Dashboard');
    expect(html).toContain('Tractor + Rotavator');
    expect(html).toContain('₹1,000');
    expect(html).toContain('₹900');
    expect(html).toContain('₹2,000');
    expect(html).not.toContain('P4');
    expect(html).not.toContain('P5');
  });

  it('renders WhatsApp simulate checklist and Inbox unconfigured state cleanly', () => {
    const qc = new QueryClient();
    const wrap = (node: React.ReactNode) =>
      renderToStaticMarkup(
        <ThemeProvider>
          <I18nProvider>
            <AuthProvider>
              <QueryClientProvider client={qc}>
                <MemoryRouter>{node}</MemoryRouter>
              </QueryClientProvider>
            </AuthProvider>
          </I18nProvider>
        </ThemeProvider>,
      );

    const waHtml = wrap(<WhatsAppPage />);
    expect(waHtml).toContain('WHATSAPP_MODE = simulate');
    expect(waHtml).toContain('booking_confirmed');
    expect(waHtml).toContain('rain_reschedule');
    expect(waHtml).toContain('job_otp');

    const inboxHtml = wrap(<InboxPage />);
    expect(inboxHtml).toContain('Connect Supabase to use the Request Inbox');
  });

  it('maps Postgres 23P01 and 42501 error codes to clear operational messages', () => {
    expect(formatSupabaseError({ code: '23P01', message: 'exclusion' })).toContain(
      'Double-booking blocked by server',
    );
    expect(formatSupabaseError({ code: '42501', message: 'rls' })).toContain(
      'Access denied by Row-Level Security',
    );
  });
});
