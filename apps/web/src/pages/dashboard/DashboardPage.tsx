import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import { DEFAULT_OWNER_SETTINGS, SERVICE_CATALOG, formatInrFromPaise } from '@dharti/shared';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Inbox,
  IndianRupee,
  Share2,
  Tractor,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { Badge, Button, GlassCard, SolidCard, StatePanel } from '../../components/ui/primitives';
import { LiveMapAndWeather } from '../../components/dashboard/LiveMapAndWeather';
import { SevenDayScheduleCalendar } from '../../components/dashboard/SevenDayScheduleCalendar';
import { useI18n } from '../../lib/i18n-context';
import {
  fetchBillsAndPayments,
  fetchBookingRequests,
  fetchBookings,
  fetchDieselAndMaintenance,
  fetchJobCards,
  fetchReferenceData,
  formatSupabaseError,
} from '../../lib/queries';
import { isSupabaseConfigured } from '../../lib/supabase';

type PeriodFilter = 'today' | 'week' | 'season';

export function DashboardPage() {
  const { lang, t } = useI18n();
  const [period, setPeriod] = useState<PeriodFilter>('season');
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

  const refQuery = useQuery({
    queryKey: ['reference-data'],
    queryFn: fetchReferenceData,
    enabled: isSupabaseConfigured,
  });
  const bookingsQuery = useQuery({
    queryKey: ['bookings'],
    queryFn: fetchBookings,
    enabled: isSupabaseConfigured,
  });
  const requestsQuery = useQuery({
    queryKey: ['booking-requests'],
    queryFn: fetchBookingRequests,
    enabled: isSupabaseConfigured,
  });
  const billsQuery = useQuery({
    queryKey: ['bills-payments'],
    queryFn: fetchBillsAndPayments,
    enabled: isSupabaseConfigured,
  });
  const jobCardsQuery = useQuery({
    queryKey: ['job-cards'],
    queryFn: fetchJobCards,
    enabled: isSupabaseConfigured,
  });
  const costQuery = useQuery({
    queryKey: ['diesel-maint'],
    queryFn: fetchDieselAndMaintenance,
    enabled: isSupabaseConfigured,
  });

  const analytics = useMemo(() => {
    const allBills = billsQuery.data?.bills ?? [];
    const bookings = bookingsQuery.data ?? [];
    const machines = refQuery.data?.machines ?? [];
    const diesel = costQuery.data?.dieselLogs ?? [];
    const maint = costQuery.data?.maintenanceLogs ?? [];

    const cutoffMs =
      period === 'today'
        ? nowMs - 86_400_000
        : period === 'week'
          ? nowMs - 7 * 86_400_000
          : 0;

    const bills =
      cutoffMs === 0
        ? allBills
        : allBills.filter((b) => new Date(b.issued_at).getTime() >= cutoffMs);

    const totalRevenuePaise = bills.reduce((acc, b) => acc + b.total_paise, 0);
    const totalCollectedPaise = bills.reduce((acc, b) => acc + b.paid_paise, 0);
    const totalDuesPaise = allBills.reduce((acc, b) => acc + b.balance_paise, 0);

    const bookingMachineMap = new Map<string, string>();
    const busyMachineIds = new Set<string>();
    for (const b of bookings) {
      bookingMachineMap.set(b.id, b.machine_id);
      if (b.status === 'confirmed' || b.status === 'in_progress') {
        busyMachineIds.add(b.machine_id);
        if (b.attachment_machine_id) busyMachineIds.add(b.attachment_machine_id);
      }
    }

    const machineStats = machines
      .filter((m) => m.category === 'tractor' || m.category === 'combine_harvester')
      .map((m) => {
        const revPaise = bills
          .filter((b) => bookingMachineMap.get(b.booking_id) === m.id)
          .reduce((acc, b) => acc + b.total_paise, 0);
        const dieselPaise = diesel
          .filter(
            (d) =>
              d.machine_id === m.id &&
              (cutoffMs === 0 || new Date(d.filled_at).getTime() >= cutoffMs),
          )
          .reduce((acc, d) => acc + d.cost_paise, 0);
        const maintPaise = maint
          .filter(
            (x) =>
              x.machine_id === m.id &&
              (cutoffMs === 0 || new Date(x.performed_at).getTime() >= cutoffMs),
          )
          .reduce((acc, x) => acc + x.cost_paise, 0);
        const hoursSinceService = Number(m.current_engine_hours) - Number(m.last_service_hours);
        const serviceDue = hoursSinceService >= Number(m.service_interval_hours);
        const isBusy = busyMachineIds.has(m.id);
        const fleetBadge: 'breakdown' | 'service_due' | 'busy' | 'free' =
          m.status === 'breakdown'
            ? 'breakdown'
            : serviceDue
              ? 'service_due'
              : isBusy || m.status !== 'available'
                ? 'busy'
                : 'free';

        return {
          id: m.id,
          code: m.code,
          name: m.name,
          revenueRs: Math.round(revPaise / 100),
          runningCostRs: Math.round((dieselPaise + maintPaise) / 100),
          hoursSinceService: Math.round(hoursSinceService * 10) / 10,
          serviceInterval: Number(m.service_interval_hours),
          serviceDue,
          fleetBadge,
        };
      });

    const villageDuesMap = new Map<string, number>();
    const farmerDuesMap = new Map<
      string,
      { farmerName: string; village: string; phone: string; balancePaise: number }
    >();
    for (const b of allBills) {
      if (b.balance_paise <= 0) continue;
      const vName = (lang === 'hi' ? b.villages?.name_hi : b.villages?.name_en) ?? '—';
      villageDuesMap.set(vName, (villageDuesMap.get(vName) ?? 0) + b.balance_paise);

      const fKey = b.farmer_id;
      const existing = farmerDuesMap.get(fKey) ?? {
        farmerName: b.farmers?.full_name ?? 'Farmer',
        village: vName,
        phone: b.farmers?.phone ?? '',
        balancePaise: 0,
      };
      existing.balancePaise += b.balance_paise;
      farmerDuesMap.set(fKey, existing);
    }

    const villageDuesChart = [...villageDuesMap.entries()]
      .map(([village, paise]) => ({ village, duesRs: Math.round(paise / 100) }))
      .sort((a, b) => b.duesRs - a.duesRs);

    const whoOwesUs = [...farmerDuesMap.values()].sort((a, b) => b.balancePaise - a.balancePaise);

    return {
      totalRevenuePaise,
      totalCollectedPaise,
      totalDuesPaise,
      machineStats,
      villageDuesChart,
      whoOwesUs,
      serviceAlerts: machineStats.filter((m) => m.serviceDue),
      idleCount: machineStats.filter((m) => m.fleetBadge === 'free').length,
    };
  }, [billsQuery.data, bookingsQuery.data, refQuery.data, costQuery.data, lang, period, nowMs]);

  if (!isSupabaseConfigured) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{t('dashTitle')}</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{t('dashSubtitle')}</p>
          </div>
          <Badge tone="mint">{t('noGstNotice')}</Badge>
        </div>

        <GlassCard className="border-amber-500/40">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-base">{t('setupPendingTitle')}</h3>
              <p className="mt-1 text-sm text-[var(--text-muted)]">{t('setupPendingBody')}</p>
            </div>
          </div>
        </GlassCard>

        <SolidCard>
          <h3 className="text-base font-semibold mb-3">{t('rateCardTitle')}</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(SERVICE_CATALOG).map(([key, spec]) => (
              <div key={key} className="rounded-xl border border-[var(--border-solid)] p-3.5">
                <div className="text-xs text-[var(--text-muted)]">
                  {lang === 'hi' ? spec.labelHi : spec.labelEn}
                </div>
                <div className="mt-1 text-lg font-bold">
                  {formatInrFromPaise(spec.ratePaise)} / {spec.unit === 'per_hour' ? 'hr' : 'acre'}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            {formatInrFromPaise(DEFAULT_OWNER_SETTINGS.smallToolRatePaisePerDay)}/day ·{' '}
            {formatInrFromPaise(DEFAULT_OWNER_SETTINGS.smallToolDepositPaise)} deposit
          </p>
        </SolidCard>
      </div>
    );
  }

  if (
    refQuery.isLoading ||
    billsQuery.isLoading ||
    bookingsQuery.isLoading ||
    requestsQuery.isLoading
  ) {
    return <StatePanel kind="loading" title={t('loadingText')} message={t('dashSubtitle')} />;
  }

  if (refQuery.isError || billsQuery.isError) {
    return (
      <StatePanel
        kind="error"
        title={t('errorText')}
        message={formatSupabaseError(refQuery.error || billsQuery.error)}
      />
    );
  }

  const openInbox = (requestsQuery.data ?? []).filter((r) => r.status === 'new').length;
  const pendingReviews = (jobCardsQuery.data ?? []).filter(
    (j) => j.manager_review_status === 'pending',
  ).length;
  const activeBookingsCount = (bookingsQuery.data ?? []).filter(
    (b) => b.status === 'confirmed' || b.status === 'in_progress',
  ).length;

  const handleExportCsv = () => {
    const rows = [
      ['Machine Code', 'Name', 'Revenue (INR)', 'Running Cost (INR)', 'Hours Since Service'],
      ...analytics.machineStats.map((m) => [
        m.code,
        `"${m.name}"`,
        String(m.revenueRs),
        String(m.runningCostRs),
        String(m.hoursSinceService),
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dharti-owner-summary-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShareSummary = async () => {
    const summary = `Dharti Agri Rentals\nBilled: ${formatInrFromPaise(analytics.totalRevenuePaise)}\nCollected: ${formatInrFromPaise(analytics.totalCollectedPaise)}\nMoney Owed: ${formatInrFromPaise(analytics.totalDuesPaise)}\nIdle Machines: ${analytics.idleCount}`;
    await navigator.clipboard.writeText(summary);
    setCopiedMsg(t('dashCopied'));
  };

  return (
    <div className="space-y-6">
      {/* Deep Leaf Green Hero Band */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0A241B] via-[#1B4D3E] to-[#246450] p-6 sm:p-8 text-white shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{t('dashTitle')}</h2>
            <p className="text-sm text-[#C3E8D7] max-w-xl">{t('dashSubtitle')}</p>
            <div className="inline-flex rounded-xl bg-white/10 p-1 backdrop-blur-sm mt-2">
              {(['today', 'week', 'season'] as PeriodFilter[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    period === p ? 'bg-white text-[#0A241B]' : 'text-white/85 hover:text-white'
                  }`}
                >
                  {p === 'today'
                    ? lang === 'hi'
                      ? 'आज'
                      : 'Today'
                    : p === 'week'
                      ? lang === 'hi'
                        ? 'इस सप्ताह'
                        : 'This Week'
                      : lang === 'hi'
                        ? 'इस सीज़न'
                        : 'This Season'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#FDE68A]">
                {lang === 'hi' ? 'कुल बकाया (अब तक)' : 'Total Money Owed (All-Time)'}
              </div>
              <div className="text-4xl sm:text-5xl font-black tracking-tight text-white">
                {formatInrFromPaise(analytics.totalDuesPaise)}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => void handleShareSummary()}>
                <Share2 className="h-4 w-4" />
                {t('dashCopySummary')}
              </Button>
              <Button variant="amber" size="sm" onClick={handleExportCsv}>
                <Download className="h-4 w-4" />
                {t('dashExportCsv')}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => window.print()}>
                {lang === 'hi' ? 'प्रिंट / PDF' : 'Print / PDF'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {copiedMsg ? (
        <SolidCard className="py-2.5 text-sm font-medium border-l-4 border-l-[#1B4D3E]">
          {copiedMsg}
        </SolidCard>
      ) : null}

      {/* Corbel-inspired Tinted KPI Tiles with Mini-Visuals */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          whileHover={{ y: -3 }}
          className="rounded-[22px] bg-[#D6E8F5] dark:bg-[#173042] p-5 text-[#14202a] dark:text-[#e8eef1] shadow-sm flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-75">
              {t('kpiBilled')}
            </span>
            <IndianRupee className="h-4 w-4 opacity-70" />
          </div>
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-2xl font-extrabold tracking-tight">
                {formatInrFromPaise(analytics.totalRevenuePaise)}
              </div>
              <div className="mt-1 text-xs opacity-75">{t('kpiBilledSub')}</div>
            </div>
            <div className="flex h-10 items-end gap-1" aria-hidden="true">
              {[42, 68, 95].map((h, idx) => (
                <span
                  key={idx}
                  className="w-2.5 rounded-sm bg-[#14202a]/20 dark:bg-white/25 overflow-hidden flex items-end"
                  style={{ height: '100%' }}
                >
                  <span
                    className={`w-full rounded-sm ${idx === 2 ? 'bg-[#14202a] dark:bg-[#8ec3ea]' : 'bg-[#14202a]/45 dark:bg-white/50'}`}
                    style={{ height: `${h}%` }}
                  />
                </span>
              ))}
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.12 }}
          whileHover={{ y: -3 }}
          className="rounded-[22px] bg-[#C9EAD9] dark:bg-[#163628] p-5 text-[#14202a] dark:text-[#e8eef1] shadow-sm flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-75">
              {t('kpiCollected')}
            </span>
            <CheckCircle2 className="h-4 w-4 opacity-70" />
          </div>
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-2xl font-extrabold tracking-tight">
                {formatInrFromPaise(analytics.totalCollectedPaise)}
              </div>
              <div className="mt-1 text-xs opacity-75">{t('kpiCollectedSub')}</div>
            </div>
            <svg viewBox="0 0 64 32" className="h-8 w-16 overflow-visible" aria-hidden="true">
              <path
                d="M2 26 L16 20 L28 22 L42 10 L54 13 L62 4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="opacity-80"
              />
              <circle cx="62" cy="4" r="3" fill="currentColor" />
            </svg>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.19 }}
          whileHover={{ y: -3 }}
          className="rounded-[22px] bg-[#F3E5AB] dark:bg-[#3A2F11] p-5 text-[#14202a] dark:text-[#f5eedc] shadow-sm flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-75">
              {t('kpiQueue')}
            </span>
            <Inbox className="h-4 w-4 opacity-70" />
          </div>
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-2xl font-extrabold tracking-tight">{openInbox}</div>
              <div className="mt-1 text-xs opacity-75">
                {lang === 'hi'
                  ? `${activeBookingsCount} तय बुकिंग · ${pendingReviews} जांच बाकी`
                  : `${activeBookingsCount} scheduled · ${pendingReviews} review(s)`}
              </div>
            </div>
            <span className="relative h-10 w-10 flex-none" aria-hidden="true">
              <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90">
                <circle cx="20" cy="20" r="15" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="4.5" />
                <circle
                  cx="20"
                  cy="20"
                  r="15"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={`${Math.min(94, Math.max(20, openInbox * 15))} 100`}
                />
              </svg>
            </span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.26 }}
          whileHover={{ y: -3 }}
          className="rounded-[22px] bg-[#F6C8BA] dark:bg-[#422019] p-5 text-[#14202a] dark:text-[#fceae6] shadow-sm flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-75">
              {lang === 'hi' ? 'सर्विस अलर्ट' : 'Service Due'}
            </span>
            <Wrench className="h-4 w-4 opacity-70" />
          </div>
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-2xl font-extrabold tracking-tight">
                {analytics.serviceAlerts.length}
              </div>
              <div className="mt-1 text-xs opacity-75">
                {analytics.idleCount} {lang === 'hi' ? 'मशीनें खाली' : 'machines free'}
              </div>
            </div>
            <div className="flex h-10 items-end gap-1" aria-hidden="true">
              {[45, 70, 52, 85, 65, 95].map((h, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 rounded-full ${idx === 5 ? 'bg-[#14202a] dark:bg-[#f6b4a3]' : 'bg-[#14202a]/35 dark:bg-white/35'}`}
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          </div>
        </motion.div>
      </div>

      {/* Compact Fleet Status Strip */}
      <SolidCard className="py-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Tractor className="h-4 w-4 text-[#1B4D3E]" />
            {lang === 'hi' ? 'मशीनें' : 'Machines'}
          </h3>
          <span className="text-xs text-[var(--text-muted)]">
            {analytics.idleCount} {lang === 'hi' ? 'खाली' : 'free'} ·{' '}
            {analytics.serviceAlerts.length} {lang === 'hi' ? 'सर्विस बाकी' : 'service due'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {analytics.machineStats.map((m) => (
            <div
              key={m.id}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-solid)] px-3 py-1.5 text-xs font-semibold"
            >
              <span>{m.code}</span>
              <Badge
                tone={
                  m.fleetBadge === 'breakdown'
                    ? 'red'
                    : m.fleetBadge === 'service_due'
                      ? 'amber'
                      : m.fleetBadge === 'free'
                        ? 'mint'
                        : 'slate'
                }
              >
                {m.fleetBadge === 'breakdown'
                  ? 'Breakdown'
                  : m.fleetBadge === 'service_due'
                    ? 'Service due'
                    : m.fleetBadge === 'free'
                      ? 'Free'
                      : 'Busy'}
              </Badge>
            </div>
          ))}
        </div>
      </SolidCard>

      <SevenDayScheduleCalendar
        bookings={bookingsQuery.data ?? []}
        requests={requestsQuery.data ?? []}
      />

      {/* Who Owes Us + Recharts Analytics */}
      <div className="grid gap-6 lg:grid-cols-3">
        <SolidCard className="lg:col-span-1">
          <h3 className="text-base font-semibold mb-3 flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[#D97706]" />
            {t('whoOwesTitle')}
          </h3>
          {analytics.whoOwesUs.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">{t('whoOwesEmpty')}</p>
          ) : (
            <div className="space-y-2.5">
              {analytics.whoOwesUs.slice(0, 6).map((item) => (
                <div
                  key={item.phone || item.farmerName}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-solid)] px-3.5 py-2.5"
                >
                  <div>
                    <div className="font-semibold text-sm">{item.farmerName}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {item.village} {item.phone ? `· ${item.phone}` : ''}
                    </div>
                  </div>
                  <div className="text-base font-extrabold text-[#D97706]">
                    {formatInrFromPaise(item.balancePaise)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SolidCard>

        <SolidCard className="lg:col-span-2">
          <h3 className="text-base font-semibold mb-4 flex items-center gap-2">
            <Tractor className="h-4 w-4 text-[#1B4D3E]" />
            {t('chartMachineTitle')}
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.machineStats}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="code" fontSize={12} />
                <YAxis
                  fontSize={12}
                  tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                />
                <Tooltip
                  formatter={(value) => `₹${Number(value).toLocaleString('en-IN')}`}
                />
                <Legend />
                <Bar dataKey="revenueRs" name="Earnings (₹)" fill="#1B4D3E" radius={[6, 6, 0, 0]} />
                <Bar
                  dataKey="runningCostRs"
                  name="Diesel & Repair (₹)"
                  fill="#D97706"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SolidCard>
      </div>

      <SolidCard>
        <h3 className="text-base font-semibold mb-4">{t('chartVillageTitle')}</h3>
        {analytics.villageDuesChart.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">{t('whoOwesEmpty')}</p>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.villageDuesChart}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="village" fontSize={12} />
                <YAxis
                  fontSize={12}
                  tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                />
                <Tooltip formatter={(value) => `₹${Number(value).toLocaleString('en-IN')}`} />
                <Legend />
                <Bar dataKey="duesRs" name="Pending Dues (₹)" fill="#D97706" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </SolidCard>

      <LiveMapAndWeather />

      {/* Operator Pay, Loan EMIs & Subsidy Tracking */}
      <div className="grid gap-4 lg:grid-cols-2">
        <SolidCard className="space-y-3">
          <h3 className="text-base font-semibold">
            {lang === 'hi' ? 'ऑपरेटर भुगतान (इस महीने)' : 'Operator Pay (this month)'}
          </h3>
          <div className="space-y-2">
            {(refQuery.data?.operators ?? []).map((op) => {
              const opHours = (jobCardsQuery.data ?? [])
                .filter((j) => {
                  const month = new Intl.DateTimeFormat('en-CA', {
                    timeZone: 'Asia/Kolkata',
                    year: 'numeric',
                    month: '2-digit',
                  });
                  return j.operator_id === op.id && month.format(new Date(j.created_at)) === month.format(new Date());
                })
                .reduce((acc, j) => acc + Number(j.computed_hours ?? 0), 0);
              const payPaise = Math.round(opHours * op.hourly_pay_paise);
              return (
                <div key={op.id} className="flex items-center justify-between rounded-xl border border-[var(--border-solid)] px-3 py-2 text-sm">
                  <div>
                    <span className="font-semibold">{op.full_name}</span>
                    <span className="ml-2 text-xs text-[var(--text-muted)]">
                      {opHours.toFixed(1)} hrs × {formatInrFromPaise(op.hourly_pay_paise)}/hr
                    </span>
                  </div>
                  <span className="font-bold text-[#1B4D3E] dark:text-[#4BB08E]">
                    {formatInrFromPaise(payPaise)}
                  </span>
                </div>
              );
            })}
          </div>
        </SolidCard>

        <SolidCard className="space-y-3">
          <h3 className="text-base font-semibold">
            {lang === 'hi' ? 'लोन EMI और सब्सिडी ट्रैकिंग' : 'Machine Loan EMIs & Subsidy Claims'}
          </h3>
          <div className="space-y-2">
            {(refQuery.data?.machines ?? [])
              .filter((m) => m.loan_emi_paise > 0 || m.subsidy_claim_amount_paise > 0)
              .map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-solid)] px-3 py-2 text-sm">
                  <div>
                    <div className="font-semibold">{m.code} · {m.name}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      EMI: {formatInrFromPaise(m.loan_emi_paise)}/mo
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold">
                      {m.subsidy_percent}% Subsidy ({formatInrFromPaise(m.subsidy_claim_amount_paise)})
                    </div>
                    <Badge tone={m.subsidy_status === 'disbursed' ? 'mint' : m.subsidy_status === 'approved' ? 'amber' : 'slate'}>
                      {m.subsidy_status}
                    </Badge>
                  </div>
                </div>
              ))}
          </div>
        </SolidCard>
      </div>
    </div>
  );
}
