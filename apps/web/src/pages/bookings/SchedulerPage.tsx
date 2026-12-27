import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  SERVICE_CATALOG,
  formatInrFromPaise,
  sortFairQueue,
  type ServiceType,
} from '@dharti/shared';
import { AlertTriangle, CalendarCheck, CloudRain, ShieldAlert, ArrowUpCircle } from 'lucide-react';
import { Badge, Button, GlassCard, Input, PageHeaderBand, SolidCard, StatePanel } from '../../components/ui/primitives';
import {
  fetchBookingRequests,
  fetchBookings,
  fetchFarmersAndFields,
  fetchReferenceData,
  formatSupabaseError,
} from '../../lib/queries';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth-context';

export function SchedulerPage() {
  const [searchParams] = useSearchParams();
  const initialRequestId = searchParams.get('requestId') ?? '';
  const initialDateParam = searchParams.get('date') ?? '';
  const initialDateValid = /^\d{4}-\d{2}-\d{2}$/.test(initialDateParam) ? initialDateParam : '';
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const refQuery = useQuery({
    queryKey: ['reference-data'],
    queryFn: fetchReferenceData,
    enabled: isSupabaseConfigured,
  });
  const farmersQuery = useQuery({
    queryKey: ['farmers-fields'],
    queryFn: fetchFarmersAndFields,
    enabled: isSupabaseConfigured,
  });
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

  // Booking form state
  const [selectedRequestId, setSelectedRequestId] = useState(initialRequestId);
  const [farmerId, setFarmerId] = useState('');
  const [fieldId, setFieldId] = useState('');
  const [villageId, setVillageId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [serviceType, setServiceType] = useState<ServiceType>('tractor_rotavator');
  const [machineId, setMachineId] = useState('');
  const [attachmentId, setAttachmentId] = useState('');
  const [operatorId, setOperatorId] = useState('');
  const [startLocal, setStartLocal] = useState(() => {
    if (initialDateValid) return `${initialDateValid}T09:00`;
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(8, 0, 0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [durationHours, setDurationHours] = useState('3');
  const [travelBufferOverride, setTravelBufferOverride] = useState<string | null>(null);
  const travelBufferMins =
    travelBufferOverride ?? String(refQuery.data?.settings?.default_travel_buffer_minutes ?? 30);
  const setTravelBufferMins = (val: string) => setTravelBufferOverride(val);
  const [overrideReason, setOverrideReason] = useState('');
  const [banner, setBanner] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);

  // Manual queue jump state
  const [jumpRequestId, setJumpRequestId] = useState<string | null>(null);
  const [jumpReason, setJumpReason] = useState('');

  // Rain reschedule state
  const [selectedRainIds, setSelectedRainIds] = useState<string[]>([]);
  const [rainShiftHours, setRainShiftHours] = useState('24');
  const [rainReason, setRainReason] = useState('100mm monsoon rain delay');

  // Apply request selection cleanly via event handler or render-time state sync
  const [appliedUrlRequestId, setAppliedUrlRequestId] = useState('');
  const applyRequestSelection = (reqId: string) => {
    setSelectedRequestId(reqId);
    const req = requestsQuery.data?.find((r) => r.id === reqId);
    if (!req) return;
    if (req.farmer_id) setFarmerId(req.farmer_id);
    if (req.field_id) setFieldId(req.field_id);
    if (req.village_id) {
      setVillageId(req.village_id);
      if (req.villages?.default_travel_minutes !== undefined) {
        setTravelBufferMins(String(req.villages.default_travel_minutes));
      }
    }
    if (req.farmer_group_id) setGroupId(req.farmer_group_id);
    setServiceType(req.service_type);
    if (req.requested_date) {
      const slotHour = req.preferred_time_slot?.match(/^(\d{2}:\d{2})/)?.[1] ?? '09:00';
      setStartLocal(`${req.requested_date}T${slotHour}`);
      setCalendarDate(req.requested_date);
    }
  };

  const [calendarDate, setCalendarDate] = useState(() => {
    if (initialDateValid) return initialDateValid;
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
      new Date(Date.now() + 86400000),
    );
  });
  const shiftCalendarDate = (days: number) => {
    const d = new Date(`${calendarDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    setCalendarDate(d.toISOString().slice(0, 10));
  };

  if (initialRequestId && initialRequestId !== appliedUrlRequestId && requestsQuery.data) {
    setAppliedUrlRequestId(initialRequestId);
    applyRequestSelection(initialRequestId);
  }

  const farmerFields = useMemo(
    () => (farmersQuery.data?.fields ?? []).filter((f) => f.farmer_id === farmerId),
    [farmersQuery.data?.fields, farmerId],
  );

  const primaryMachines = useMemo(() => {
    const all = refQuery.data?.machines ?? [];
    if (serviceType === 'combine_harvester') {
      return all.filter((m) => m.category === 'combine_harvester');
    }
    // Tractor + Rotavator, Seed Drill, and Straw Reaper all use a tractor as primary power unit
    return all.filter((m) => m.category === 'tractor');
  }, [refQuery.data?.machines, serviceType]);

  const attachmentMachines = useMemo(() => {
    const all = refQuery.data?.machines ?? [];
    if (serviceType === 'seed_drill') return all.filter((m) => m.category === 'seed_drill');
    if (serviceType === 'straw_reaper') return all.filter((m) => m.category === 'straw_reaper');
    return [];
  }, [refQuery.data?.machines, serviceType]);

  const frozenRatePreview = useMemo(() => {
    const s = refQuery.data?.settings;
    if (!s) return SERVICE_CATALOG[serviceType];
    const map: Record<ServiceType, number> = {
      tractor_rotavator: s.tractor_rotavator_rate_paise_per_hour,
      seed_drill: s.seed_drill_rate_paise_per_acre,
      combine_harvester: s.combine_harvester_rate_paise_per_acre,
      straw_reaper: s.straw_reaper_rate_paise_per_acre,
    };
    return { ...SERVICE_CATALOG[serviceType], ratePaise: map[serviceType] };
  }, [refQuery.data?.settings, serviceType]);

  const createBookingMutation = useMutation({
    mutationFn: async () => {
      if (!supabase) throw new Error('Supabase not configured');
      if (!farmerId || !fieldId || !villageId || !machineId || !operatorId) {
        throw new Error('Select farmer, field, village, machine, and operator');
      }
      if (attachmentMachines.length > 0 && !attachmentId) {
        throw new Error('Select the seed drill or straw reaper implement');
      }

      const start = new Date(startLocal);
      const hrs = Math.max(0.5, Number(durationHours));
      const end = new Date(start.getTime() + hrs * 3600 * 1000);
      const group = refQuery.data?.groups.find((g) => g.id === groupId);
      const discountPct = group ? Number(group.agreed_discount_percent) : 0;

      const { data: booking, error } = await supabase
        .from('bookings')
        .insert({
          request_id: selectedRequestId || null,
          farmer_id: farmerId,
          field_id: fieldId,
          village_id: villageId,
          farmer_group_id: groupId || null,
          service_type: serviceType,
          machine_id: machineId,
          attachment_machine_id: attachmentMachines.length > 0 ? attachmentId : null,
          operator_id: operatorId,
          scheduled_start: start.toISOString(),
          scheduled_end: end.toISOString(),
          travel_buffer_minutes: Number(travelBufferMins) || 30,
          frozen_rate_paise: frozenRatePreview.ratePaise,
          rate_unit: frozenRatePreview.unit,
          group_discount_percent: discountPct,
          status: 'confirmed',
          queue_override_reason: overrideReason.trim() || null,
          created_by: user?.id ?? null,
        })
        .select()
        .single();

      if (error) throw error;

      if (selectedRequestId) {
        await supabase
          .from('booking_requests')
          .update({ status: 'scheduled' })
          .eq('id', selectedRequestId);
      }

      // Log simulated Hindi WhatsApp confirmation
      const farmer = farmersQuery.data?.farmers.find((f) => f.id === farmerId);
      const machine = refQuery.data?.machines.find((m) => m.id === machineId);
      if (farmer) {
        await supabase.from('whatsapp_messages').insert({
          direction: 'outbound',
          mode: 'simulate',
          farmer_id: farmer.id,
          phone: farmer.phone,
          template_name: 'booking_confirmed',
          language: 'hi',
          body_text: `नमस्ते ${farmer.full_name} जी, आपकी ${SERVICE_CATALOG[serviceType].labelHi} बुकिंग कन्फर्म हो गई है। मशीन: ${machine?.code ?? ''}, समय: ${start.toLocaleString('en-IN')}, पक्का रेट: ${formatInrFromPaise(frozenRatePreview.ratePaise)} (0% GST)। - धरती कृषि रेंटल्स`,
          payload: { booking_id: booking.id },
          status: 'simulated',
        });
      }
    },
    onSuccess: () => {
      setBanner({
        kind: 'ok',
        text: 'Booking confirmed with frozen rate & Hindi WhatsApp notification logged (simulate mode).',
      });
      setSelectedRequestId('');
      setOverrideReason('');
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['booking-requests'] });
      void queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] });
    },
    onError: (err) => setBanner({ kind: 'error', text: formatSupabaseError(err) }),
  });

  const queueOverrideMutation = useMutation({
    mutationFn: async () => {
      if (!supabase || !jumpRequestId) return;
      if (jumpReason.trim().length < 3) {
        throw new Error('Audit reason (min 3 characters) is mandatory to jump the queue');
      }
      const { error: upErr } = await supabase
        .from('booking_requests')
        .update({
          manual_rank: 1,
          manual_override_reason: jumpReason.trim(),
          manual_overridden_by: user?.id ?? null,
        })
        .eq('id', jumpRequestId);
      if (upErr) throw upErr;

      const { error: auditErr } = await supabase.from('queue_override_audit').insert({
        request_id: jumpRequestId,
        new_rank: 1,
        reason: jumpReason.trim(),
        overridden_by: user?.id ?? null,
      });
      if (auditErr) throw auditErr;
    },
    onSuccess: () => {
      setJumpRequestId(null);
      setJumpReason('');
      setBanner({ kind: 'ok', text: 'Fair queue override saved and recorded in audit log.' });
      void queryClient.invalidateQueries({ queryKey: ['booking-requests'] });
    },
    onError: (err) => setBanner({ kind: 'error', text: formatSupabaseError(err) }),
  });

  const rainRescheduleMutation = useMutation({
    mutationFn: async () => {
      if (!supabase) throw new Error('Supabase not configured');
      if (selectedRainIds.length === 0) throw new Error('Select at least one booking to reschedule');
      const { data, error } = await supabase.rpc('rain_reschedule_bookings', {
        p_booking_ids: selectedRainIds,
        p_shift_hours: Number(rainShiftHours) || 24,
        p_reason: rainReason.trim(),
      });
      if (error) throw error;
      return data as number;
    },
    onSuccess: (count) => {
      setSelectedRainIds([]);
      setBanner({
        kind: 'ok',
        text: `Rain rescheduled ${count} booking(s) and sent Hindi WhatsApp updates (simulate mode).`,
      });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] });
    },
    onError: (err) => setBanner({ kind: 'error', text: formatSupabaseError(err) }),
  });

  if (!isSupabaseConfigured) {
    return (
      <StatePanel
        kind="empty"
        title="Connect Supabase to use the Scheduler"
        message="Server-side double-booking exclusion constraints (23P01), fair queue overrides, and bulk rain reschedule run directly on Postgres."
      />
    );
  }

  if (refQuery.isLoading || bookingsQuery.isLoading || requestsQuery.isLoading) {
    return <StatePanel kind="loading" title="Loading Scheduler" message="Loading fleet availability and bookings..." />;
  }

  const openRequests = sortFairQueue(
    (requestsQuery.data ?? [])
      .filter((r) => r.status === 'new' || r.status === 'triaged')
      .map((r) => ({
        ...r,
        requestedAt: r.requested_at,
        cropUrgency: r.crop_urgency,
        manualRank: r.manual_rank,
      })),
  );

  const activeBookings = (bookingsQuery.data ?? []).filter(
    (b) => b.status === 'confirmed' || b.status === 'in_progress',
  );

  return (
    <div className="space-y-6">
      <PageHeaderBand
        title="Scheduler, Fair Queue & Rain Reschedule"
        subtitle="Assign machines and operators fairly. Overlapping bookings (including travel time) are automatically prevented."
        icon={<CalendarCheck className="h-6 w-6 text-[#FDE68A]" />}
        right={<Badge tone="mint">Overlap Protection Active</Badge>}
      />

      {banner ? (
        <GlassCard className={banner.kind === 'error' ? 'border-red-500/50' : 'border-emerald-600/40'}>
          <div className="flex items-start gap-2">
            {banner.kind === 'error' ? (
              <ShieldAlert className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            ) : (
              <CalendarCheck className="h-5 w-5 text-[#1B4D3E] shrink-0 mt-0.5" />
            )}
            <p className="text-sm font-medium">{banner.text}</p>
          </div>
        </GlassCard>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Fair Queue Column */}
        <SolidCard className="lg:col-span-1 space-y-3">
          <h3 className="text-base font-semibold">Fair Queue (Pending Requests)</h3>
          {openRequests.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">All inbox requests are scheduled.</p>
          ) : (
            <div className="space-y-2.5">
              {openRequests.map((req, idx) => (
                <div
                  key={req.id}
                  className={`rounded-xl border p-3 ${
                    selectedRequestId === req.id
                      ? 'border-[#1B4D3E] bg-[#E2F5EC]/50 dark:bg-[#18382C]/50'
                      : 'border-[var(--border-solid)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">
                      #{idx + 1} · {req.caller_name}
                    </span>
                    <Badge tone={req.crop_urgency === 3 ? 'red' : 'amber'}>U{req.crop_urgency}</Badge>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    {SERVICE_CATALOG[req.service_type].labelEn} · {req.villages?.name_en ?? 'No village'}
                  </p>
                  {req.manual_override_reason ? (
                    <p className="text-xs text-[#D97706] mt-1">Override: {req.manual_override_reason}</p>
                  ) : null}
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      className="flex-1"
                      onClick={() => applyRequestSelection(req.id)}
                    >
                      Select
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setJumpRequestId(req.id)}
                      title="Manual queue jump (requires audit reason)"
                    >
                      <ArrowUpCircle className="h-3.5 w-3.5" />
                      Jump
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {jumpRequestId ? (
            <div className="rounded-xl border border-[#D97706] bg-[#FEF3C7]/40 dark:bg-[#452408]/40 p-3 space-y-2">
              <p className="text-xs font-bold">Audited Queue Jump Reason (Mandatory)</p>
              <Input
                placeholder="e.g. Crop wilting / Sarpanch emergency"
                value={jumpReason}
                onChange={(e) => setJumpReason(e.target.value)}
              />
              <div className="flex gap-2">
                <Button size="sm" variant="amber" onClick={() => queueOverrideMutation.mutate()}>
                  Confirm Override
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setJumpRequestId(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
        </SolidCard>

        {/* Booking Confirmation Form */}
        <SolidCard className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold">Confirm Booking & Freeze Rate</h3>
            <Badge tone="mint">
              Frozen Rate: {formatInrFromPaise(frozenRatePreview.ratePaise)} /{' '}
              {frozenRatePreview.unit === 'per_hour' ? 'hr' : 'acre'}
            </Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Farmer *</label>
              <select
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
                value={farmerId}
                onChange={(e) => {
                  const f = farmersQuery.data?.farmers.find((x) => x.id === e.target.value);
                  setFarmerId(e.target.value);
                  setFieldId('');
                  if (f) setVillageId(f.village_id);
                }}
              >
                <option value="">Select farmer...</option>
                {(farmersQuery.data?.farmers ?? []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.full_name} ({f.phone})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Field (Saved in Acres) *</label>
              <select
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
                value={fieldId}
                onChange={(e) => setFieldId(e.target.value)}
              >
                <option value="">Select field...</option>
                {farmerFields.map((fld) => (
                  <option key={fld.id} value={fld.id}>
                    {fld.name_label} ({fld.area_acres} ac)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Service *</label>
              <select
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
                value={serviceType}
                onChange={(e) => {
                  setServiceType(e.target.value as ServiceType);
                  setMachineId('');
                  setAttachmentId('');
                }}
              >
                {Object.entries(SERVICE_CATALOG).map(([k, spec]) => (
                  <option key={k} value={k}>
                    {spec.labelEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Primary Machine ({serviceType === 'combine_harvester' ? 'Harvester' : 'Tractor'}) *
              </label>
              <select
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
                value={machineId}
                onChange={(e) => setMachineId(e.target.value)}
              >
                <option value="">Select machine...</option>
                {primaryMachines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {m.name} ({m.status})
                  </option>
                ))}
              </select>
            </div>

            {attachmentMachines.length > 0 ? (
              <div>
                <label className="block text-xs font-semibold mb-1">Implement Attachment *</label>
                <select
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
                  value={attachmentId}
                  onChange={(e) => setAttachmentId(e.target.value)}
                >
                  <option value="">Select implement...</option>
                  {attachmentMachines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold mb-1">Operator *</label>
              <select
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
                value={operatorId}
                onChange={(e) => setOperatorId(e.target.value)}
              >
                <option value="">Select operator...</option>
                {(refQuery.data?.operators ?? []).map((op) => (
                  <option key={op.id} value={op.id} disabled={!op.is_available}>
                    {op.full_name} {op.is_available ? '(Free)' : `(Away: ${op.unavailable_reason})`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Start Date & Time *</label>
              <Input
                type="datetime-local"
                value={startLocal}
                onChange={(e) => setStartLocal(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">Duration (hrs)</label>
                <Input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={durationHours}
                  onChange={(e) => setDurationHours(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Travel Buffer (min)</label>
                <Input
                  type="number"
                  min="0"
                  max="240"
                  value={travelBufferMins}
                  onChange={(e) => setTravelBufferMins(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-[var(--text-muted)]">
              Travel time between villages is automatically included when checking for overlaps.
            </p>
            <Button
              onClick={() => createBookingMutation.mutate()}
              disabled={createBookingMutation.isPending}
            >
              Confirm Booking & Log Hindi WhatsApp
            </Button>
          </div>
        </SolidCard>
      </div>

      {/* Day Schedule Board (06:00 - 20:00) by Machine & Operator */}
      <SolidCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">
              Day Schedule Board (06:00 – 20:00 IST)
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Current IST:{' '}
              {new Date().toLocaleString('en-IN', {
                timeZone: 'Asia/Kolkata',
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}{' '}
              · Click a free slot to prefill booking
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => shiftCalendarDate(-1)}>
              ← Prev
            </Button>
            <Input
              type="date"
              className="w-40"
              value={calendarDate}
              onChange={(e) => setCalendarDate(e.target.value)}
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setCalendarDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()))}
            >
              Today
            </Button>
            <Button size="sm" variant="secondary" onClick={() => shiftCalendarDate(1)}>
              Next →
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-solid)] text-left text-[var(--text-muted)]">
                <th className="py-2 pr-3 min-w-[170px]">Machine / Operator</th>
                {[6, 8, 10, 12, 14, 16, 18].map((hr) => (
                  <th key={hr} className="py-2 px-1.5 text-center min-w-[92px]">
                    {String(hr).padStart(2, '0')}:00–{String(hr + 2).padStart(2, '0')}:00
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(refQuery.data?.machines ?? []).map((m) => {
                const serviceDue =
                  Number(m.current_engine_hours) - Number(m.last_service_hours) >=
                  Number(m.service_interval_hours);
                const dayBookings = (bookingsQuery.data ?? []).filter(
                  (b) =>
                    b.machine_id === m.id &&
                    b.status !== 'cancelled' &&
                    b.scheduled_start?.slice(0, 10) === calendarDate,
                );
                const dayRequests = (requestsQuery.data ?? []).filter(
                  (r) =>
                    (r.status === 'new' || r.status === 'triaged') &&
                    r.requested_date === calendarDate &&
                    ((r.service_type === 'combine_harvester' && m.category === 'combine_harvester') ||
                      (r.service_type !== 'combine_harvester' && m.category === 'tractor')),
                );
                return (
                  <tr key={m.id} className="border-b border-[var(--border-solid)]">
                    <td className="py-2 pr-3 font-semibold">
                      <div>{m.code}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {m.status === 'breakdown'
                          ? 'Breakdown'
                          : serviceDue
                            ? 'Service due'
                            : m.category}
                      </div>
                    </td>
                    {[6, 8, 10, 12, 14, 16, 18].map((hr) => {
                      const slotStartMs = new Date(
                        `${calendarDate}T${String(hr).padStart(2, '0')}:00:00+05:30`,
                      ).getTime();
                      const slotEndMs = slotStartMs + 2 * 3600 * 1000;
                      const matchBk = dayBookings.find((b) => {
                        const buf = (b.travel_buffer_minutes ?? 30) * 60000;
                        const s = new Date(b.scheduled_start).getTime() - buf;
                        const e = new Date(b.scheduled_end).getTime() + buf;
                        return s < slotEndMs && e > slotStartMs;
                      });
                      // Farmer slots are 3 hours (06, 09, 12, 15); columns are 2 hours.
                      const matchReq = dayRequests.find((r) => {
                        const start = Number(r.preferred_time_slot?.slice(0, 2) ?? NaN);
                        return start < hr + 2 && start + 3 > hr;
                      });
                      return (
                        <td key={hr} className="p-1 text-center">
                          {m.status === 'breakdown' || serviceDue ? (
                            <span className="block rounded bg-red-100 dark:bg-red-950/60 px-1.5 py-1 text-[10px] font-bold text-red-800 dark:text-red-200">
                              {m.status === 'breakdown' ? 'Breakdown' : 'Service'}
                            </span>
                          ) : matchBk ? (
                            <span className="block rounded bg-[#1B4D3E] px-1.5 py-1 text-[10px] font-bold text-white">
                              Booked (+buf)
                            </span>
                          ) : matchReq ? (
                            <button
                              type="button"
                              onClick={() => applyRequestSelection(matchReq.id)}
                              className="w-full rounded bg-amber-100 dark:bg-amber-950/60 px-1.5 py-1 text-[10px] font-bold text-amber-900 dark:text-amber-200"
                            >
                              Requested
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (m.category === 'combine_harvester') {
                                  setServiceType('combine_harvester');
                                }
                                setMachineId(m.id);
                                setStartLocal(
                                  `${calendarDate}T${String(hr).padStart(2, '0')}:00`,
                                );
                              }}
                              className="w-full rounded border border-emerald-300 dark:border-emerald-800 px-1.5 py-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                            >
                              Free
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {(refQuery.data?.operators ?? []).map((op) => {
                const dayBookings = (bookingsQuery.data ?? []).filter(
                  (b) =>
                    b.operator_id === op.id &&
                    b.status !== 'cancelled' &&
                    b.scheduled_start?.slice(0, 10) === calendarDate,
                );
                return (
                  <tr key={op.id} className="border-b border-[var(--border-solid)] bg-black/[0.02] dark:bg-white/[0.02]">
                    <td className="py-2 pr-3 font-semibold">
                      <div>{op.full_name}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {op.is_available ? 'Operator · Free' : `Away: ${op.unavailable_reason ?? ''}`}
                      </div>
                    </td>
                    {[6, 8, 10, 12, 14, 16, 18].map((hr) => {
                      const slotStartMs = new Date(
                        `${calendarDate}T${String(hr).padStart(2, '0')}:00:00+05:30`,
                      ).getTime();
                      const slotEndMs = slotStartMs + 2 * 3600 * 1000;
                      const matchBk = dayBookings.find((b) => {
                        const buf = (b.travel_buffer_minutes ?? 30) * 60000;
                        const s = new Date(b.scheduled_start).getTime() - buf;
                        const e = new Date(b.scheduled_end).getTime() + buf;
                        return s < slotEndMs && e > slotStartMs;
                      });
                      return (
                        <td key={hr} className="p-1 text-center">
                          {!op.is_available ? (
                            <span className="block rounded bg-slate-200 dark:bg-slate-800 px-1.5 py-1 text-[10px] text-slate-600 dark:text-slate-300">
                              Away
                            </span>
                          ) : matchBk ? (
                            <span className="block rounded bg-[#1B4D3E] px-1.5 py-1 text-[10px] font-bold text-white">
                              Booked (+buf)
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setOperatorId(op.id);
                                setStartLocal(
                                  `${calendarDate}T${String(hr).padStart(2, '0')}:00`,
                                );
                              }}
                              className="w-full rounded border border-emerald-300 dark:border-emerald-800 px-1.5 py-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                            >
                              Free
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SolidCard>

      {/* Active Schedule & Bulk Rain Reschedule */}
      <SolidCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold flex items-center gap-2">
            <CloudRain className="h-4 w-4 text-[#D97706]" />
            Active Schedule & Bulk Rain Reschedule
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="w-24"
              type="number"
              min="1"
              value={rainShiftHours}
              onChange={(e) => setRainShiftHours(e.target.value)}
              aria-label="Shift hours"
            />
            <span className="text-xs text-[var(--text-muted)]">hrs</span>
            <Input
              className="w-56"
              value={rainReason}
              onChange={(e) => setRainReason(e.target.value)}
              placeholder="Rain reason"
            />
            <Button
              variant="amber"
              size="sm"
              onClick={() => rainRescheduleMutation.mutate()}
              disabled={selectedRainIds.length === 0 || rainRescheduleMutation.isPending}
            >
              Reschedule Selected ({selectedRainIds.length})
            </Button>
          </div>
        </div>

        {activeBookings.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No active confirmed bookings yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-solid)] text-xs uppercase text-[var(--text-muted)]">
                  <th className="py-2 pr-3">Pick</th>
                  <th className="py-2 pr-3">Farmer & Village</th>
                  <th className="py-2 pr-3">Machine & Operator</th>
                  <th className="py-2 pr-3">Window (+Travel)</th>
                  <th className="py-2 pr-3">Frozen Rate</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {activeBookings.map((b) => {
                  const checked = selectedRainIds.includes(b.id);
                  return (
                    <tr key={b.id} className="border-b border-[var(--border-solid)]/60">
                      <td className="py-3 pr-3">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-[#1B4D3E]"
                          checked={checked}
                          onChange={() =>
                            setSelectedRainIds((prev) =>
                              checked ? prev.filter((id) => id !== b.id) : [...prev, b.id],
                            )
                          }
                        />
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-semibold">{b.farmers?.full_name}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {b.villages?.name_en} · {b.fields?.area_acres} ac
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-medium">
                          {b.machines?.code} · {SERVICE_CATALOG[b.service_type].labelEn}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">{b.operator?.full_name}</div>
                      </td>
                      <td className="py-3 pr-3 text-xs">
                        <div>{new Date(b.scheduled_start).toLocaleString('en-IN')}</div>
                        <div className="text-[var(--text-muted)]">
                          to {new Date(b.scheduled_end).toLocaleTimeString('en-IN')} (+{b.travel_buffer_minutes}m travel)
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-semibold">
                        {formatInrFromPaise(b.frozen_rate_paise)}
                        {b.is_rain_rescheduled ? (
                          <div className="text-xs text-[#D97706] flex items-center gap-1 mt-0.5">
                            <AlertTriangle className="h-3 w-3" />
                            Rain shifted
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3">
                        <Badge tone="mint">{b.status}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SolidCard>
    </div>
  );
}
