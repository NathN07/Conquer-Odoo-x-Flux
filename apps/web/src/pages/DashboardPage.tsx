import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DEFAULT_OWNER_SETTINGS, SERVICE_CATALOG, formatInrFromPaise } from '@dharti/shared';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Download, Share2, ShieldCheck, Tractor } from 'lucide-react';
import { Badge, Button, GlassCard, SolidCard, StatePanel } from '../components/ui/primitives';
import {
  fetchBillsAndPayments,
  fetchBookingRequests,
  fetchBookings,
  fetchDieselAndMaintenance,
  fetchJobCards,
  fetchReferenceData,
  formatSupabaseError,
} from '../lib/queries';
import { isSupabaseConfigured } from '../lib/supabase';

export function DashboardPage() {
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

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
    const bills = billsQuery.data?.bills ?? [];
    const bookings = bookingsQuery.data ?? [];
    const machines = refQuery.data?.machines ?? [];
    const diesel = costQuery.data?.dieselLogs ?? [];
    const maint = costQuery.data?.maintenanceLogs ?? [];

    const totalRevenuePaise = bills.reduce((acc, b) => acc + b.total_paise, 0);
    const totalCollectedPaise = bills.reduce((acc, b) => acc + b.paid_paise, 0);
    const totalDuesPaise = bills.reduce((acc, b) => acc + b.balance_paise, 0);

    // Map booking_id -> machine_id for revenue attribution
    const bookingMachineMap = new Map<string, string>();
    for (const b of bookings) {
      bookingMachineMap.set(b.id, b.machine_id);
    }

    const machineStats = machines
      .filter((m) => m.category === 'tractor' || m.category === 'combine_harvester')
      .map((m) => {
        const revPaise = bills
          .filter((b) => bookingMachineMap.get(b.booking_id) === m.id)
          .reduce((acc, b) => acc + b.total_paise, 0);
        const dieselPaise = diesel
          .filter((d) => d.machine_id === m.id)
          .reduce((acc, d) => acc + d.cost_paise, 0);
        const maintPaise = maint
          .filter((x) => x.machine_id === m.id)
          .reduce((acc, x) => acc + x.cost_paise, 0);
        const hoursSinceService = Number(m.current_engine_hours) - Number(m.last_service_hours);
        const serviceDue = hoursSinceService >= Number(m.service_interval_hours);
        return {
          code: m.code,
          name: m.name,
          revenueRs: Math.round(revPaise / 100),
          runningCostRs: Math.round((dieselPaise + maintPaise) / 100),
          hoursSinceService: Math.round(hoursSinceService * 10) / 10,
          serviceInterval: Number(m.service_interval_hours),
          serviceDue,
          status: m.status,
        };
      });

    const villageDuesMap = new Map<string, number>();
    for (const b of bills) {
      if (b.balance_paise <= 0) continue;
      const vName = b.villages?.name_en ?? 'Unknown';
      villageDuesMap.set(vName, (villageDuesMap.get(vName) ?? 0) + b.balance_paise);
    }
    const villageDuesChart = [...villageDuesMap.entries()]
      .map(([village, paise]) => ({ village, duesRs: Math.round(paise / 100) }))
      .sort((a, b) => b.duesRs - a.duesRs);

    return {
      totalRevenuePaise,
      totalCollectedPaise,
      totalDuesPaise,
      machineStats,
      villageDuesChart,
      serviceAlerts: machineStats.filter((m) => m.serviceDue),
    };
  }, [billsQuery.data, bookingsQuery.data, refQuery.data, costQuery.data]);

  if (!isSupabaseConfigured) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Dharti Owner Dashboard</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Live Postgres-backed KPIs will appear here once your new Supabase project is connected (zero hardcoded numbers).
            </p>
          </div>
          <Badge tone="mint">
            <ShieldCheck className="h-3.5 w-3.5" />
            Ready to Link Supabase
          </Badge>
        </div>

        <GlassCard className="border-amber-500/40">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-base">Supabase Project Connection Pending</h3>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Share your new Supabase <code>&lt;PROJECT_REF&gt;</code> and add{' '}
                <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to{' '}
                <code>apps/web/.env.local</code> to activate the live end-to-end demo.
              </p>
            </div>
          </div>
        </GlassCard>

        <SolidCard>
          <h3 className="text-base font-semibold mb-3">
            Canonical Machinery Rates (0% GST · Integer Paise)
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(SERVICE_CATALOG).map(([key, spec]) => (
              <div key={key} className="rounded-xl border border-[var(--border-solid)] p-3.5">
                <div className="text-xs text-[var(--text-muted)]">{spec.labelEn}</div>
                <div className="mt-1 text-lg font-bold">
                  {formatInrFromPaise(spec.ratePaise)} / {spec.unit === 'per_hour' ? 'hr' : 'acre'}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            Small tools: {formatInrFromPaise(DEFAULT_OWNER_SETTINGS.smallToolRatePaisePerDay)}/day +{' '}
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
    return <StatePanel kind="loading" title="Loading Owner Dashboard" message="Aggregating live revenue, dues, and fleet hours..." />;
  }

  if (refQuery.isError || billsQuery.isError) {
    return (
      <StatePanel
        kind="error"
        title="Dashboard Error"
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
    const summary = `Dharti Agri Rentals Summary\nBilled: ${formatInrFromPaise(analytics.totalRevenuePaise)}\nCollected: ${formatInrFromPaise(analytics.totalCollectedPaise)}\nPending Dues: ${formatInrFromPaise(analytics.totalDuesPaise)}\nActive Bookings: ${activeBookingsCount}`;
    await navigator.clipboard.writeText(summary);
    setCopiedMsg('Summary copied to clipboard for sharing.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Owner Dashboard</h2>
          <p className="text-sm text-[var(--text-muted)]">
            Live income, diesel/maintenance cost, pending village dues, and engine-hour alerts from Postgres.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => void handleShareSummary()}>
            <Share2 className="h-4 w-4" />
            Copy Share Summary
          </Button>
          <Button variant="primary" size="sm" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      {copiedMsg ? (
        <SolidCard className="py-2.5 text-sm font-medium border-l-4 border-l-[#1B4D3E]">
          {copiedMsg}
        </SolidCard>
      ) : null}

      {/* Glassmorphic KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GlassCard>
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Total Billed</div>
          <div className="mt-2 text-2xl font-extrabold">
            {formatInrFromPaise(analytics.totalRevenuePaise)}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">0% GST Agri Hire</div>
        </GlassCard>
        <GlassCard>
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Collected</div>
          <div className="mt-2 text-2xl font-extrabold text-[#1B4D3E] dark:text-[#4BB08E]">
            {formatInrFromPaise(analytics.totalCollectedPaise)}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">Cash / UPI / Mandi</div>
        </GlassCard>
        <GlassCard>
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Pending Dues</div>
          <div className="mt-2 text-2xl font-extrabold text-[#D97706]">
            {formatInrFromPaise(analytics.totalDuesPaise)}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            Across {analytics.villageDuesChart.length} village(s)
          </div>
        </GlassCard>
        <GlassCard>
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Queue & Reviews</div>
          <div className="mt-2 text-2xl font-extrabold">{openInbox} open</div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {activeBookingsCount} scheduled · {pendingReviews} review(s)
          </div>
        </GlassCard>
      </div>

      {/* Service Alerts Banner */}
      {analytics.serviceAlerts.length > 0 ? (
        <GlassCard className="border-amber-500/50">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-sm">Engine-Hour Service Due</h3>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {analytics.serviceAlerts
                  .map(
                    (m) =>
                      `${m.code} (${m.hoursSinceService}h / ${m.serviceInterval}h interval)`,
                  )
                  .join(' · ')}
              </p>
            </div>
          </div>
        </GlassCard>
      ) : null}

      {/* Recharts Analytics */}
      <div className="grid gap-6 lg:grid-cols-2">
        <SolidCard>
          <h3 className="text-base font-semibold mb-4 flex items-center gap-2">
            <Tractor className="h-4 w-4 text-[#1B4D3E]" />
            Revenue vs Diesel/Maint Cost per Machine (₹)
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.machineStats}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="code" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="revenueRs" name="Revenue (₹)" fill="#1B4D3E" radius={[6, 6, 0, 0]} />
                <Bar dataKey="runningCostRs" name="Diesel & Maint (₹)" fill="#D97706" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SolidCard>

        <SolidCard>
          <h3 className="text-base font-semibold mb-4">Outstanding Dues by Village (₹)</h3>
          {analytics.villageDuesChart.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No outstanding village dues.</p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.villageDuesChart}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="village" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="duesRs" name="Pending Dues (₹)" fill="#D97706" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SolidCard>
      </div>
    </div>
  );
}
