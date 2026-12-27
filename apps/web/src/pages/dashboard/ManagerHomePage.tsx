import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ClipboardCheck, Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LiveMapAndWeather } from '../../components/dashboard/LiveMapAndWeather';
import { SevenDayScheduleCalendar } from '../../components/dashboard/SevenDayScheduleCalendar';
import { Badge, PageHeaderBand, SolidCard, StatePanel } from '../../components/ui/primitives';
import { useI18n } from '../../lib/i18n-context';
import {
  fetchBookingRequests,
  fetchBookings,
  fetchJobCards,
  formatSupabaseError,
} from '../../lib/queries';
import { isSupabaseConfigured } from '../../lib/supabase';

export function ManagerHomePage() {
  const { lang } = useI18n();
  const requestsQuery = useQuery({
    queryKey: ['booking-requests'],
    queryFn: fetchBookingRequests,
    enabled: isSupabaseConfigured,
  });
  const bookingsQuery = useQuery({
    queryKey: ['bookings'],
    queryFn: fetchBookings,
    enabled: isSupabaseConfigured,
  });
  const jobCardsQuery = useQuery({
    queryKey: ['job-cards'],
    queryFn: fetchJobCards,
    enabled: isSupabaseConfigured,
  });

  if (requestsQuery.isLoading || bookingsQuery.isLoading || jobCardsQuery.isLoading) {
    return <StatePanel kind="loading" title={lang === 'hi' ? 'लोड हो रहा है...' : 'Loading...'} message="" />;
  }

  if (requestsQuery.error || bookingsQuery.error || jobCardsQuery.error) {
    return (
      <StatePanel
        kind="error"
        title="Error"
        message={formatSupabaseError(requestsQuery.error || bookingsQuery.error || jobCardsQuery.error)}
      />
    );
  }

  const newRequests = (requestsQuery.data ?? []).filter((r) => r.status === 'new');
  const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const todayBookings = (bookingsQuery.data ?? []).filter(
    (b) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
        new Date(b.scheduled_start),
      ) === todayIso && b.status !== 'cancelled',
  );
  const pendingReviews = (jobCardsQuery.data ?? []).filter(
    (j) => j.manager_review_status === 'pending',
  );

  return (
    <div className="space-y-6">
      <PageHeaderBand
        title={lang === 'hi' ? 'प्रबंधक होम' : 'Manager Home'}
        subtitle={
          lang === 'hi'
            ? 'आज के अनुरोध, शेड्यूल और लंबित जॉब कार्ड समीक्षाएँ।'
            : "Today's requests, schedule, and pending job card reviews."
        }
        icon={<CalendarClock className="h-6 w-6" />}
      />

      <div className="grid gap-4 md:grid-cols-3">
        <SolidCard className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[var(--text-muted)]">
              {lang === 'hi' ? 'नए अनुरोध' : 'Open Requests'}
            </span>
            <Inbox className="h-4 w-4 text-[#1B4D3E]" />
          </div>
          <div className="text-3xl font-black">{newRequests.length}</div>
          <Link to="/inbox" className="text-xs font-bold text-[#1B4D3E] hover:underline">
            {lang === 'hi' ? 'इनबॉक्स खोलें →' : 'Open Request Inbox →'}
          </Link>
        </SolidCard>

        <SolidCard className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[var(--text-muted)]">
              {lang === 'hi' ? 'आज का शेड्यूल' : "Today's Schedule"}
            </span>
            <CalendarClock className="h-4 w-4 text-[#1B4D3E]" />
          </div>
          <div className="text-3xl font-black">{todayBookings.length}</div>
          <Link to="/scheduler" className="text-xs font-bold text-[#1B4D3E] hover:underline">
            {lang === 'hi' ? 'शेड्यूलर खोलें →' : 'Open Scheduler →'}
          </Link>
        </SolidCard>

        <SolidCard className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[var(--text-muted)]">
              {lang === 'hi' ? 'लंबित समीक्षा' : 'Pending Reviews'}
            </span>
            <ClipboardCheck className="h-4 w-4 text-[#D97706]" />
          </div>
          <div className="text-3xl font-black text-[#D97706]">{pendingReviews.length}</div>
          <Link to="/job-card" className="text-xs font-bold text-[#1B4D3E] hover:underline">
            {lang === 'hi' ? 'जॉब कार्ड देखें →' : 'Review Job Cards →'}
          </Link>
        </SolidCard>
      </div>

      <SolidCard className="space-y-3">
        <h2 className="text-base font-extrabold">
          {lang === 'hi' ? 'आज की बुकिंग' : "Today's Scheduled Jobs"}
        </h2>
        {todayBookings.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            {lang === 'hi' ? 'आज के लिए कोई बुकिंग नहीं है।' : 'No bookings scheduled for today.'}
          </p>
        ) : (
          <div className="space-y-2">
            {todayBookings.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] p-3 text-sm"
              >
                <div>
                  <span className="font-bold">{b.service_type}</span> ·{' '}
                  <span className="text-xs text-[var(--text-muted)]">
                    {new Date(b.scheduled_start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <Badge tone="mint">{b.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </SolidCard>

      <SevenDayScheduleCalendar
        bookings={bookingsQuery.data ?? []}
        requests={requestsQuery.data ?? []}
      />

      <LiveMapAndWeather />
    </div>
  );
}
