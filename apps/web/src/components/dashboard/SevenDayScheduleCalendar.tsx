import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SERVICE_CATALOG } from '@dharti/shared';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Plus } from 'lucide-react';
import { Badge, Button, SolidCard } from '../ui/primitives';
import { useI18n } from '../../lib/i18n-context';
import type { BookingRequestRow, BookingRow } from '../../lib/queries';

function toIstDateKey(input: string | Date): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date);
}

function parseIsoParts(isoDate: string): [number, number, number] {
  const parts = isoDate.split('-').map(Number);
  return [parts[0] ?? 2026, parts[1] ?? 1, parts[2] ?? 1];
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = parseIsoParts(isoDate);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function formatIstTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatDayHeader(isoDate: string, lang: 'en' | 'hi'): { weekday: string; dayMonth: string } {
  const [y, m, d] = parseIsoParts(isoDate);
  const dt = new Date(Date.UTC(y, m - 1, d, 6, 0, 0));
  const locale = lang === 'hi' ? 'hi-IN' : 'en-IN';
  return {
    weekday: dt.toLocaleDateString(locale, { weekday: 'short', timeZone: 'Asia/Kolkata' }),
    dayMonth: dt.toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }),
  };
}

interface SevenDayScheduleCalendarProps {
  bookings: BookingRow[];
  requests?: BookingRequestRow[];
}

export function SevenDayScheduleCalendar({
  bookings,
  requests = [],
}: SevenDayScheduleCalendarProps) {
  const { lang } = useI18n();
  const todayIst = toIstDateKey(new Date());
  const [windowStartIso, setWindowStartIso] = useState(todayIst);
  const [viewMode, setViewMode] = useState<'all' | 'confirmed' | 'requests'>('all');

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(windowStartIso, i)),
    [windowStartIso],
  );

  const groupedByDay = useMemo(() => {
    const activeBookings = bookings.filter((b) => b.status !== 'cancelled');
    const openRequests = requests.filter((r) => r.status === 'new' || r.status === 'triaged');

    return days.map((dayIso) => {
      const dayBookings = activeBookings
        .filter((b) => toIstDateKey(b.scheduled_start) === dayIso)
        .sort((a, b) => a.scheduled_start.localeCompare(b.scheduled_start));
      const dayRequests = openRequests.filter((r) => r.requested_date === dayIso);
      return {
        dayIso,
        dayBookings,
        dayRequests,
      };
    });
  }, [days, bookings, requests]);

  const totalConfirmed = groupedByDay.reduce((sum, d) => sum + d.dayBookings.length, 0);
  const totalRequests = groupedByDay.reduce((sum, d) => sum + d.dayRequests.length, 0);

  return (
    <SolidCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#1B4D3E] dark:text-[#4BB08E]" />
            {lang === 'hi' ? 'अगले 7 दिनों का कैलेंडर शेड्यूल' : 'Next 7 Days Schedule Calendar'}
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            {lang === 'hi'
              ? `${totalConfirmed} पक्की बुकिंग · ${totalRequests} लंबित अनुरोध (IST)`
              : `${totalConfirmed} scheduled job(s) · ${totalRequests} pending request(s) (IST)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--border-solid)] p-0.5 text-xs">
            {(
              [
                { id: 'all', en: 'All', hi: 'सभी' },
                { id: 'confirmed', en: 'Booked', hi: 'बुकिंग' },
                { id: 'requests', en: 'Requests', hi: 'अनुरोध' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                  viewMode === tab.id
                    ? 'bg-[#1B4D3E] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {lang === 'hi' ? tab.hi : tab.en}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setWindowStartIso((prev) => addDaysIso(prev, -7))}
              aria-label="Previous 7 days"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setWindowStartIso(todayIst)}
            >
              {lang === 'hi' ? 'आज से' : 'Today'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setWindowStartIso((prev) => addDaysIso(prev, 7))}
              aria-label="Next 7 days"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
        {groupedByDay.map(({ dayIso, dayBookings, dayRequests }) => {
          const isToday = dayIso === todayIst;
          const { weekday, dayMonth } = formatDayHeader(dayIso, lang);
          const visibleBookings = viewMode === 'requests' ? [] : dayBookings;
          const visibleRequests = viewMode === 'confirmed' ? [] : dayRequests;
          const hasItems = visibleBookings.length > 0 || visibleRequests.length > 0;

          return (
            <div
              key={dayIso}
              className={`flex flex-col rounded-2xl border p-3 transition ${
                isToday
                  ? 'border-[#1B4D3E] bg-[#EEF8F3]/70 dark:border-[#4BB08E] dark:bg-[#1B4D3E]/15'
                  : 'border-[var(--border-solid)] bg-black/[0.015] dark:bg-white/[0.02]'
              }`}
            >
              <div className="mb-2.5 flex items-start justify-between gap-1 border-b border-[var(--border-solid)] pb-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                      {weekday}
                    </span>
                    {isToday ? (
                      <Badge tone="mint">{lang === 'hi' ? 'आज' : 'Today'}</Badge>
                    ) : null}
                  </div>
                  <div className="text-sm font-black">{dayMonth}</div>
                </div>
                <Link
                  to={`/scheduler?date=${dayIso}`}
                  className="inline-flex items-center gap-0.5 rounded-lg bg-[#1B4D3E]/10 px-2 py-1 text-[11px] font-bold text-[#1B4D3E] hover:bg-[#1B4D3E]/20 dark:bg-[#4BB08E]/20 dark:text-[#6EE7B7]"
                  title={lang === 'hi' ? 'शेड्यूलर में दिन खोलें' : 'Open day in Scheduler'}
                >
                  <Plus className="h-3 w-3" />
                  {dayBookings.length + dayRequests.length > 0 ? dayBookings.length : ''}
                </Link>
              </div>

              {!hasItems ? (
                <Link
                  to={`/scheduler?date=${dayIso}`}
                  className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-solid)] px-2 py-4 text-center text-[11px] text-[var(--text-muted)] hover:border-[#1B4D3E]/50 hover:text-[#1B4D3E]"
                >
                  <span>{lang === 'hi' ? 'कोई काम नहीं' : 'Free day'}</span>
                  <span className="mt-0.5 font-semibold">+ {lang === 'hi' ? 'बुक करें' : 'Schedule'}</span>
                </Link>
              ) : (
                <div className="space-y-2">
                  {visibleBookings.map((b) => {
                    const svcLabel =
                      lang === 'hi'
                        ? SERVICE_CATALOG[b.service_type].labelHi
                        : SERVICE_CATALOG[b.service_type].labelEn;
                    const tone =
                      b.status === 'completed'
                        ? 'mint'
                        : b.status === 'in_progress' || b.status === 'rescheduled'
                          ? 'amber'
                          : 'slate';
                    return (
                      <Link
                        key={b.id}
                        to={`/scheduler?date=${dayIso}`}
                        className="block rounded-xl border border-[var(--border-solid)] bg-[var(--surface-solid)] p-2 text-xs shadow-xs transition hover:border-[#1B4D3E]"
                      >
                        <div className="flex items-center justify-between gap-1 font-bold text-[#1B4D3E] dark:text-[#6EE7B7]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatIstTime(b.scheduled_start)}–{formatIstTime(b.scheduled_end)}
                          </span>
                          <Badge tone={tone}>{b.status}</Badge>
                        </div>
                        <div className="mt-1 font-bold truncate" title={svcLabel}>
                          {svcLabel}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                          {b.farmers?.full_name ?? 'Farmer'}
                          {b.villages ? ` · ${lang === 'hi' ? b.villages.name_hi : b.villages.name_en}` : ''}
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-1 text-[10px] font-semibold text-[var(--text-muted)]">
                          <span>{b.machines?.code ?? '—'}</span>
                          <span className="truncate">{b.operator?.full_name ?? ''}</span>
                        </div>
                      </Link>
                    );
                  })}

                  {visibleRequests.map((r) => {
                    const svcLabel =
                      lang === 'hi'
                        ? SERVICE_CATALOG[r.service_type].labelHi
                        : SERVICE_CATALOG[r.service_type].labelEn;
                    return (
                      <Link
                        key={r.id}
                        to={`/scheduler?requestId=${r.id}`}
                        className="block rounded-xl border border-dashed border-[#D97706]/60 bg-[#FFFBEB] dark:bg-[#451A03]/30 p-2 text-xs transition hover:border-[#D97706]"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold text-[#B45309] dark:text-[#FCD34D]">
                            {r.preferred_time_slot ?? (lang === 'hi' ? 'समय अनिर्दिष्ट' : 'Any time')}
                          </span>
                          <Badge tone="amber">{lang === 'hi' ? 'अनुरोध' : 'Req'}</Badge>
                        </div>
                        <div className="mt-1 font-bold truncate">{r.caller_name}</div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">{svcLabel}</div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </SolidCard>
  );
}
