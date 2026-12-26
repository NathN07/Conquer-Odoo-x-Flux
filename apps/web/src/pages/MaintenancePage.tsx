import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { formatInrFromPaise } from '@dharti/shared';
import { AlertTriangle, ArrowRight, CheckCircle2, Package, Sprout, Wrench } from 'lucide-react';
import { Badge, Button, GlassCard, Input, SolidCard, StatePanel } from '../components/ui/primitives';
import {
  fetchBookingRequests,
  fetchMaintenanceData,
  fetchReferenceData,
  formatSupabaseError,
} from '../lib/queries';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export function MaintenancePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const refQuery = useQuery({
    queryKey: ['reference-data'],
    queryFn: fetchReferenceData,
    enabled: isSupabaseConfigured,
  });
  const maintQuery = useQuery({
    queryKey: ['maintenance-data'],
    queryFn: fetchMaintenanceData,
    enabled: isSupabaseConfigured,
  });
  const requestsQuery = useQuery({
    queryKey: ['booking-requests'],
    queryFn: fetchBookingRequests,
    enabled: isSupabaseConfigured,
  });

  // Breakdown form state
  const [bdMachineId, setBdMachineId] = useState('');
  const [bdSeverity, setBdSeverity] = useState<'high' | 'critical' | 'medium'>('high');
  const [bdDesc, setBdDesc] = useState('');

  // Service / Repair form state
  const [srvMachineId, setSrvMachineId] = useState('');
  const [srvType, setSrvType] = useState<'scheduled_service' | 'repair' | 'pre_season_check'>(
    'scheduled_service',
  );
  const [srvPartId, setSrvPartId] = useState('');
  const [srvPartQty, setSrvPartQty] = useState('1');
  const [srvCostRs, setSrvCostRs] = useState('1500');
  const [srvNotes, setSrvNotes] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const reportBreakdownMutation = useMutation({
    mutationFn: async () => {
      if (!supabase) throw new Error('Supabase not configured');
      if (!bdMachineId || !bdDesc.trim()) throw new Error('Select a machine and describe the breakdown');
      const { data, error } = await supabase.rpc('report_machine_breakdown', {
        p_machine_id: bdMachineId,
        p_booking_id: null,
        p_description: bdDesc.trim(),
        p_severity: bdSeverity,
      });
      if (error) throw error;
      return data as {
        mechanic_notified: boolean;
        waiting_farmers_notified: number;
      };
    },
    onSuccess: (res) => {
      setBdDesc('');
      setNotice(
        `Breakdown logged! Mechanic notified: ${res.mechanic_notified ? 'Yes' : 'No'} · Waiting farmers alerted via simulated Hindi WhatsApp: ${res.waiting_farmers_notified}.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['maintenance-data'] });
      void queryClient.invalidateQueries({ queryKey: ['reference-data'] });
      void queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] });
    },
    onError: (err) => setNotice(formatSupabaseError(err)),
  });

  const completeServiceMutation = useMutation({
    mutationFn: async () => {
      if (!supabase) throw new Error('Supabase not configured');
      if (!srvMachineId) throw new Error('Select a machine to service or repair');
      const { error } = await supabase.rpc('complete_machine_service', {
        p_machine_id: srvMachineId,
        p_service_type: srvType,
        p_spare_part_id: srvPartId || null,
        p_spare_qty: srvPartId ? Math.max(1, Number(srvPartQty) || 1) : 0,
        p_cost_paise: Math.max(0, Math.round((Number(srvCostRs) || 0) * 100)),
        p_notes: srvNotes.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setSrvMachineId('');
      setSrvPartId('');
      setSrvNotes('');
      setNotice('Service/repair logged, spare stock updated, and machine returned to fleet.');
      void queryClient.invalidateQueries({ queryKey: ['maintenance-data'] });
      void queryClient.invalidateQueries({ queryKey: ['reference-data'] });
    },
    onError: (err) => setNotice(formatSupabaseError(err)),
  });

  const restockMutation = useMutation({
    mutationFn: async ({ id, nextQty }: { id: string; nextQty: number }) => {
      if (!supabase) return;
      const { error } = await supabase
        .from('spare_parts')
        .update({ quantity_in_stock: nextQty })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      setNotice('Spare part stock updated.');
      void queryClient.invalidateQueries({ queryKey: ['maintenance-data'] });
    },
    onError: (err) => setNotice(formatSupabaseError(err)),
  });

  if (!isSupabaseConfigured) {
    return (
      <StatePanel
        kind="empty"
        title="Connect Supabase for Fleet & Maintenance"
        message="Monitor engine-hour service alerts, spare parts inventory, breakdowns, and post-harvest straw reaper follow-ups."
      />
    );
  }

  if (refQuery.isLoading || maintQuery.isLoading) {
    return <StatePanel kind="loading" title="Loading Fleet & Maintenance" message="Checking engine hours, spares, and breakdowns..." />;
  }

  const machines = refQuery.data?.machines ?? [];
  const spareParts = maintQuery.data?.spareParts ?? [];
  const breakdowns = maintQuery.data?.breakdowns ?? [];
  const reaperRequests = (requestsQuery.data ?? []).filter(
    (r) => r.service_type === 'straw_reaper' || r.source === 'auto_reaper',
  );

  const serviceDueMachines = machines.filter(
    (m) => Number(m.current_engine_hours) - Number(m.last_service_hours) >= Number(m.service_interval_hours),
  );
  const lowStockParts = spareParts.filter((p) => p.quantity_in_stock <= p.reorder_threshold);
  const openBreakdowns = breakdowns.filter((b) => b.status !== 'resolved');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Wrench className="h-5 w-5 text-[#1B4D3E]" />
            Fleet Maintenance, Breakdowns & Reaper Follow-Up
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            Engine-hour service intervals, pre-season spares, instant breakdown alerts, and post-harvest straw reaper queue.
          </p>
        </div>
        <div className="flex gap-2">
          <Badge tone={serviceDueMachines.length > 0 ? 'amber' : 'mint'}>
            {serviceDueMachines.length} Service Due
          </Badge>
          <Badge tone={openBreakdowns.length > 0 ? 'red' : 'mint'}>
            {openBreakdowns.length} Open Breakdowns
          </Badge>
          <Badge tone={lowStockParts.length > 0 ? 'amber' : 'mint'}>
            {lowStockParts.length} Low Spares
          </Badge>
        </div>
      </div>

      {notice ? (
        <SolidCard className="border-l-4 border-l-[#1B4D3E] py-3">
          <p className="text-sm font-medium">{notice}</p>
        </SolidCard>
      ) : null}

      {/* Engine-Hour Service Alerts */}
      <SolidCard className="overflow-x-auto">
        <h3 className="text-base font-semibold mb-3">
          Engine-Hour Service Status ({serviceDueMachines.length} Overdue / Due Now)
        </h3>
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-solid)] text-xs uppercase text-[var(--text-muted)]">
              <th className="py-2 pr-3">Machine</th>
              <th className="py-2 pr-3">Engine Hours</th>
              <th className="py-2 pr-3">Since Last Service</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">Action</th>
            </tr>
          </thead>
          <tbody>
            {machines
              .filter((m) => m.category === 'tractor' || m.category === 'combine_harvester')
              .map((m) => {
                const since = Math.round((Number(m.current_engine_hours) - Number(m.last_service_hours)) * 10) / 10;
                const due = since >= Number(m.service_interval_hours);
                return (
                  <tr key={m.id} className="border-b border-[var(--border-solid)]/60">
                    <td className="py-2.5 pr-3 font-semibold">
                      {m.code} · {m.name}
                    </td>
                    <td className="py-2.5 pr-3">{m.current_engine_hours} h</td>
                    <td className="py-2.5 pr-3">
                      <span className={due ? 'font-bold text-red-600' : ''}>
                        {since} h / {m.service_interval_hours} h
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        tone={
                          m.status === 'breakdown'
                            ? 'red'
                            : due
                              ? 'amber'
                              : 'mint'
                        }
                      >
                        {m.status === 'breakdown' ? 'BREAKDOWN' : due ? 'SERVICE DUE' : m.status}
                      </Badge>
                    </td>
                    <td className="py-2.5">
                      <Button
                        size="sm"
                        variant={due ? 'amber' : 'secondary'}
                        onClick={() => {
                          setSrvMachineId(m.id);
                          setSrvType('scheduled_service');
                        }}
                      >
                        Log Service
                      </Button>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </SolidCard>

      {/* Report Breakdown + Log Service */}
      <div className="grid gap-6 lg:grid-cols-2">
        <SolidCard className="space-y-3 border-red-500/30">
          <h3 className="text-base font-semibold flex items-center gap-2 text-red-700 dark:text-red-400">
            <AlertTriangle className="h-4 w-4" />
            Report Breakdown (Notifies Mechanic & Waiting Farmers)
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              className="min-h-[44px] rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
              value={bdMachineId}
              onChange={(e) => setBdMachineId(e.target.value)}
            >
              <option value="">Select machine...</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.name}
                </option>
              ))}
            </select>
            <select
              className="min-h-[44px] rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
              value={bdSeverity}
              onChange={(e) => setBdSeverity(e.target.value as 'high' | 'critical' | 'medium')}
            >
              <option value="high">High Severity</option>
              <option value="critical">Critical (Mid-field Stop)</option>
              <option value="medium">Medium</option>
            </select>
          </div>
          <Input
            placeholder="e.g. Snapped main drive V-belt mid-field"
            value={bdDesc}
            onChange={(e) => setBdDesc(e.target.value)}
          />
          <Button
            variant="danger"
            onClick={() => reportBreakdownMutation.mutate()}
            disabled={reportBreakdownMutation.isPending}
          >
            Report Breakdown & Alert via WhatsApp
          </Button>
        </SolidCard>

        <SolidCard className="space-y-3">
          <h3 className="text-base font-semibold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#1B4D3E]" />
            Complete Service / Repair
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              className="min-h-[44px] rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
              value={srvMachineId}
              onChange={(e) => setSrvMachineId(e.target.value)}
            >
              <option value="">Select machine...</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.status}
                </option>
              ))}
            </select>
            <select
              className="min-h-[44px] rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
              value={srvType}
              onChange={(e) =>
                setSrvType(e.target.value as 'scheduled_service' | 'repair' | 'pre_season_check')
              }
            >
              <option value="scheduled_service">Scheduled Service (resets hours)</option>
              <option value="repair">Breakdown Repair</option>
              <option value="pre_season_check">Pre-Season Check</option>
            </select>
            <select
              className="min-h-[44px] rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
              value={srvPartId}
              onChange={(e) => setSrvPartId(e.target.value)}
            >
              <option value="">No spare part consumed</option>
              {spareParts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.part_code} ({p.quantity_in_stock} in stock)
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <Input
                type="number"
                min="1"
                placeholder="Qty"
                value={srvPartQty}
                onChange={(e) => setSrvPartQty(e.target.value)}
              />
              <Input
                type="number"
                min="0"
                placeholder="Cost ₹"
                value={srvCostRs}
                onChange={(e) => setSrvCostRs(e.target.value)}
              />
            </div>
          </div>
          <Input
            placeholder="Mechanic notes (parts replaced, oil changed...)"
            value={srvNotes}
            onChange={(e) => setSrvNotes(e.target.value)}
          />
          <Button
            onClick={() => completeServiceMutation.mutate()}
            disabled={completeServiceMutation.isPending}
          >
            Log Service & Mark Machine Available
          </Button>
        </SolidCard>
      </div>

      {/* Open Breakdowns */}
      {openBreakdowns.length > 0 ? (
        <GlassCard className="border-red-500/40 space-y-2">
          <h3 className="text-base font-semibold text-red-700 dark:text-red-300">
            Active Breakdowns ({openBreakdowns.length})
          </h3>
          {openBreakdowns.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] p-3"
            >
              <div>
                <div className="font-semibold">
                  {b.machines?.code} — {b.description}
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  Severity: {b.severity} · Reported {new Date(b.reported_at).toLocaleString('en-IN')}
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setSrvMachineId(b.machine_id);
                  setSrvType('repair');
                }}
              >
                Resolve Repair
              </Button>
            </div>
          ))}
        </GlassCard>
      ) : null}

      {/* Pre-Season Spare Parts Stock */}
      <SolidCard className="overflow-x-auto">
        <h3 className="text-base font-semibold flex items-center gap-2 mb-3">
          <Package className="h-4 w-4 text-[#1B4D3E]" />
          Spare Parts Stock (Pre-Season Readiness)
        </h3>
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-solid)] text-xs uppercase text-[var(--text-muted)]">
              <th className="py-2 pr-3">Part Code</th>
              <th className="py-2 pr-3">Name</th>
              <th className="py-2 pr-3">Stock / Min</th>
              <th className="py-2 pr-3">Unit Cost</th>
              <th className="py-2">Restock</th>
            </tr>
          </thead>
          <tbody>
            {spareParts.map((p) => {
              const low = p.quantity_in_stock <= p.reorder_threshold;
              return (
                <tr key={p.id} className="border-b border-[var(--border-solid)]/60">
                  <td className="py-2.5 pr-3 font-mono font-semibold">{p.part_code}</td>
                  <td className="py-2.5 pr-3">
                    <div>{p.name_en}</div>
                    <div className="text-xs text-[var(--text-muted)]">{p.name_hi}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <Badge tone={low ? 'red' : 'mint'}>
                      {p.quantity_in_stock} / min {p.reorder_threshold}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-3">{formatInrFromPaise(p.unit_cost_paise)}</td>
                  <td className="py-2.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        restockMutation.mutate({ id: p.id, nextQty: p.quantity_in_stock + 2 })
                      }
                    >
                      +2 Stock
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </SolidCard>

      {/* Post-Harvest Straw Reaper Follow-Up List */}
      <SolidCard className="overflow-x-auto">
        <h3 className="text-base font-semibold flex items-center gap-2 mb-3">
          <Sprout className="h-4 w-4 text-[#1B4D3E]" />
          Post-Harvest Straw Reaper Follow-Ups (Stubble Burning Prevention)
        </h3>
        {reaperRequests.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            No straw reaper follow-ups queued yet. Completing a combine harvester job creates one automatically.
          </p>
        ) : (
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-solid)] text-xs uppercase text-[var(--text-muted)]">
                <th className="py-2 pr-3">Farmer</th>
                <th className="py-2 pr-3">Village & Acres</th>
                <th className="py-2 pr-3">Notes</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {reaperRequests.map((r) => (
                <tr key={r.id} className="border-b border-[var(--border-solid)]/60">
                  <td className="py-2.5 pr-3 font-semibold">{r.caller_name}</td>
                  <td className="py-2.5 pr-3">
                    {r.villages?.name_en} · {r.computed_acres} acres
                  </td>
                  <td className="py-2.5 pr-3 text-xs text-[var(--text-muted)]">{r.notes}</td>
                  <td className="py-2.5 pr-3">
                    <Badge tone={r.status === 'scheduled' ? 'mint' : 'amber'}>{r.status}</Badge>
                  </td>
                  <td className="py-2.5">
                    {r.status === 'new' || r.status === 'triaged' ? (
                      <Button
                        size="sm"
                        onClick={() => navigate(`/scheduler?requestId=${r.id}`)}
                      >
                        Schedule Reaper <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">Scheduled</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SolidCard>
    </div>
  );
}
