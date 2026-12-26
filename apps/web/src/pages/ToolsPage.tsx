import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_OWNER_SETTINGS,
  calculateToolLateDaysIst,
  calculateToolSettlementIst,
  formatInrFromPaise,
} from '@dharti/shared';
import { AlertTriangle, CheckCircle2, Hammer, RotateCcw } from 'lucide-react';
import { Badge, Button, GlassCard, Input, SolidCard, StatePanel } from '../components/ui/primitives';
import {
  fetchFarmersAndFields,
  fetchReferenceData,
  fetchToolsAndRentals,
  formatSupabaseError,
  type ToolRentalRow,
} from '../lib/queries';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export function ToolsPage() {
  const queryClient = useQueryClient();

  const toolsQuery = useQuery({
    queryKey: ['tools-rentals'],
    queryFn: fetchToolsAndRentals,
    enabled: isSupabaseConfigured,
  });
  const farmersQuery = useQuery({
    queryKey: ['farmers-fields'],
    queryFn: fetchFarmersAndFields,
    enabled: isSupabaseConfigured,
  });
  const refQuery = useQuery({
    queryKey: ['reference-data'],
    queryFn: fetchReferenceData,
    enabled: isSupabaseConfigured,
  });

  // Checkout state
  const [selectedToolId, setSelectedToolId] = useState('');
  const [selectedFarmerId, setSelectedFarmerId] = useState('');
  const [expectedDays, setExpectedDays] = useState('1');
  const [checkoutCondition, setCheckoutCondition] = useState('Good - fully charged & tested');
  const [checkoutNotes, setCheckoutNotes] = useState('');

  // Checkin state
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activeCheckin, setActiveCheckin] = useState<ToolRentalRow | null>(null);
  const [returnCondition, setReturnCondition] = useState('Good - clean & working');
  const [damageRupees, setDamageRupees] = useState('0');
  const [markDamaged, setMarkDamaged] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const settings = refQuery.data?.settings;
  const dailyRatePaise =
    settings?.small_tool_rate_paise_per_day ?? DEFAULT_OWNER_SETTINGS.smallToolRatePaisePerDay;
  const depositPaise =
    settings?.small_tool_deposit_paise ?? DEFAULT_OWNER_SETTINGS.smallToolDepositPaise;
  const lateFeePaisePerDay =
    settings?.small_tool_late_fee_paise_per_day ?? DEFAULT_OWNER_SETTINGS.smallToolLateFeePaisePerDay;

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      if (!supabase) throw new Error('Supabase not configured');
      if (!selectedToolId || !selectedFarmerId) {
        throw new Error('Select an available tool and a farmer');
      }
      const { error } = await supabase.rpc('checkout_small_tool', {
        p_tool_id: selectedToolId,
        p_farmer_id: selectedFarmerId,
        p_expected_days: Math.max(1, Number(expectedDays) || 1),
        p_checkout_condition: checkoutCondition,
        p_notes: checkoutNotes.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setSelectedToolId('');
      setCheckoutNotes('');
      setNotice(
        `Tool checked out with ${formatInrFromPaise(depositPaise)} deposit & Hindi WhatsApp receipt logged.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['tools-rentals'] });
      void queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] });
    },
    onError: (err) => setNotice(formatSupabaseError(err)),
  });

  const checkinMutation = useMutation({
    mutationFn: async () => {
      if (!supabase || !activeCheckin) return;
      const damagePaise = Math.max(0, Math.round((Number(damageRupees) || 0) * 100));
      const { data, error } = await supabase.rpc('checkin_small_tool', {
        p_rental_id: activeCheckin.id,
        p_return_condition: returnCondition,
        p_damage_deduction_paise: damagePaise,
        p_mark_tool_damaged: markDamaged,
        p_notes: null,
      });
      if (error) throw error;
      return data as {
        late_days: number;
        rental_charge_paise: number;
        late_charge_paise: number;
        damage_deduction_paise: number;
        refund_paise: number;
        balance_due_paise: number;
      };
    },
    onSuccess: (res) => {
      setActiveCheckin(null);
      setDamageRupees('0');
      setMarkDamaged(false);
      if (res) {
        setNotice(
          `Checked in: Rent ${formatInrFromPaise(res.rental_charge_paise)}, Late (${res.late_days}d) ${formatInrFromPaise(res.late_charge_paise)}, Damage ${formatInrFromPaise(res.damage_deduction_paise)}, Refund ${formatInrFromPaise(res.refund_paise)}${res.balance_due_paise > 0 ? `, Balance Due ${formatInrFromPaise(res.balance_due_paise)}` : ''}.`,
        );
      }
      void queryClient.invalidateQueries({ queryKey: ['tools-rentals'] });
      void queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] });
    },
    onError: (err) => setNotice(formatSupabaseError(err)),
  });

  const checkinPreview = useMemo(() => {
    if (!activeCheckin) return null;
    return calculateToolSettlementIst({
      checkedOutAt: activeCheckin.checked_out_at,
      dueBackAt: activeCheckin.due_back_at,
      returnedAt: nowMs,
      dailyRatePaise: activeCheckin.daily_rate_paise,
      depositPaise: activeCheckin.deposit_paise,
      lateFeePaisePerDay: activeCheckin.late_fee_paise_per_day,
      damageDeductionPaise: Math.max(0, Math.round((Number(damageRupees) || 0) * 100)),
    });
  }, [activeCheckin, damageRupees, nowMs]);

  if (!isSupabaseConfigured) {
    return (
      <StatePanel
        kind="empty"
        title="Connect Supabase for Small Tools Desk"
        message={`Track battery sprayers and water pumps (${formatInrFromPaise(dailyRatePaise)}/day, ${formatInrFromPaise(depositPaise)} deposit, late fees, and damage deductions).`}
      />
    );
  }

  if (toolsQuery.isLoading || farmersQuery.isLoading || refQuery.isLoading) {
    return (
      <StatePanel
        kind="loading"
        title="Loading Small Tools Desk"
        message="Fetching store inventory, owner rates, and active rentals..."
      />
    );
  }

  if (toolsQuery.isError) {
    return <StatePanel kind="error" title="Error" message={formatSupabaseError(toolsQuery.error)} />;
  }

  const tools = toolsQuery.data?.tools ?? [];
  const rentals = toolsQuery.data?.rentals ?? [];
  const availableTools = tools.filter((t) => t.status === 'available');
  const openRentals = rentals.filter((r) => r.status === 'checked_out' || r.status === 'overdue');
  const lateRentals = openRentals.filter(
    (r) => calculateToolLateDaysIst(r.due_back_at, nowMs) > 0,
  );
  const returnedRentals = rentals.filter((r) => r.status === 'returned');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Hammer className="h-5 w-5 text-[#1B4D3E]" />
            Small Tools Desk (Battery Sprayers & Water Pumps)
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            {formatInrFromPaise(dailyRatePaise)}/day · {formatInrFromPaise(depositPaise)} deposit ·{' '}
            {formatInrFromPaise(lateFeePaisePerDay)}/day late fee
          </p>
        </div>
        <div className="flex gap-2">
          <Badge tone="mint">{availableTools.length} Available</Badge>
          <Badge tone="amber">{openRentals.length} Checked Out</Badge>
          <Badge tone={lateRentals.length > 0 ? 'red' : 'mint'}>{lateRentals.length} Late</Badge>
        </div>
      </div>

      {notice ? (
        <SolidCard className="border-l-4 border-l-[#1B4D3E] py-3">
          <p className="text-sm font-medium">{notice}</p>
        </SolidCard>
      ) : null}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <GlassCard>
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Deposits Held</div>
          <div className="mt-1 text-2xl font-extrabold">
            {formatInrFromPaise(openRentals.reduce((sum, r) => sum + r.deposit_paise, 0))}
          </div>
        </GlassCard>
        <GlassCard>
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Tools Out Now</div>
          <div className="mt-1 text-2xl font-extrabold">{openRentals.length}</div>
        </GlassCard>
        <GlassCard className={lateRentals.length > 0 ? 'border-amber-500/60' : ''}>
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Overdue Tools</div>
          <div className="mt-1 text-2xl font-extrabold text-[#D97706]">{lateRentals.length}</div>
        </GlassCard>
      </div>

      {/* Checkout Form */}
      <SolidCard className="space-y-4">
        <h3 className="text-base font-semibold">Check Out Tool (with Deposit & Condition)</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Available Tool</label>
            <select
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
              value={selectedToolId}
              onChange={(e) => setSelectedToolId(e.target.value)}
            >
              <option value="">Select tool...</option>
              {availableTools.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} — {t.name_en} ({formatInrFromPaise(dailyRatePaise)}/day)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Farmer</label>
            <select
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
              value={selectedFarmerId}
              onChange={(e) => setSelectedFarmerId(e.target.value)}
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
            <label className="block text-xs font-semibold mb-1">Expected Days</label>
            <Input
              type="number"
              min="1"
              value={expectedDays}
              onChange={(e) => setExpectedDays(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Checkout Condition</label>
            <Input value={checkoutCondition} onChange={(e) => setCheckoutCondition(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Input
            className="sm:max-w-md"
            placeholder="Optional notes (e.g. extra nozzle included)"
            value={checkoutNotes}
            onChange={(e) => setCheckoutNotes(e.target.value)}
          />
          <Button onClick={() => checkoutMutation.mutate()} disabled={checkoutMutation.isPending}>
            Check Out Tool ({formatInrFromPaise(depositPaise)} Deposit)
          </Button>
        </div>
      </SolidCard>

      {/* Check-In Settlement Modal/Panel */}
      {activeCheckin && checkinPreview ? (
        <SolidCard className="border-2 border-[#D97706] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-[#D97706]" />
              Check In & Deposit Settlement: {activeCheckin.tools?.code} (
              {activeCheckin.farmers?.full_name})
            </h3>
            <Button variant="ghost" size="sm" onClick={() => setActiveCheckin(null)}>
              Cancel
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Return Condition</label>
              <Input value={returnCondition} onChange={(e) => setReturnCondition(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Damage Deduction (₹)</label>
              <Input
                type="number"
                min="0"
                value={damageRupees}
                onChange={(e) => setDamageRupees(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 pt-5 text-sm font-medium">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[#D97706]"
                checked={markDamaged}
                onChange={(e) => setMarkDamaged(e.target.checked)}
              />
              Mark tool damaged (needs repair)
            </label>
          </div>

          <div className="rounded-xl bg-[#F2FBF7] dark:bg-[#112920] border border-[var(--border-solid)] p-4 grid gap-2 sm:grid-cols-5 text-sm">
            <div>
              <div className="text-xs text-[var(--text-muted)]">Base Rental</div>
              <div className="font-bold">{formatInrFromPaise(checkinPreview.rentalChargePaise)}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">
                Late ({checkinPreview.lateDays} day{checkinPreview.lateDays === 1 ? '' : 's'})
              </div>
              <div className="font-bold text-[#D97706]">
                {formatInrFromPaise(checkinPreview.lateChargePaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">Damage Deduction</div>
              <div className="font-bold text-red-600">
                {formatInrFromPaise(checkinPreview.damageDeductionPaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">Deposit Refund</div>
              <div className="font-extrabold text-[#1B4D3E] dark:text-[#4BB08E]">
                {formatInrFromPaise(checkinPreview.refundPaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">Extra Due</div>
              <div className="font-extrabold text-red-600">
                {formatInrFromPaise(checkinPreview.balanceDuePaise)}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button onClick={() => checkinMutation.mutate()} disabled={checkinMutation.isPending}>
              <CheckCircle2 className="h-4 w-4" />
              Confirm Check-In & Log Hindi Receipt
            </Button>
          </div>
        </SolidCard>
      ) : null}

      {/* Who Has Which Tool & Who Is Late */}
      <SolidCard className="overflow-x-auto">
        <h3 className="text-base font-semibold mb-3">
          Who Has Which Tool & Who Is Late ({openRentals.length})
        </h3>
        {openRentals.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">All tools are currently in the store.</p>
        ) : (
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-solid)] text-xs uppercase text-[var(--text-muted)]">
                <th className="py-2 pr-3">Tool</th>
                <th className="py-2 pr-3">Farmer & Village</th>
                <th className="py-2 pr-3">Checked Out / Due</th>
                <th className="py-2 pr-3">Condition</th>
                <th className="py-2 pr-3">Late Status</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {openRentals.map((r) => {
                const lateDays = calculateToolLateDaysIst(r.due_back_at, nowMs);
                return (
                  <tr key={r.id} className="border-b border-[var(--border-solid)]/60">
                    <td className="py-3 pr-3 font-semibold">
                      {r.tools?.code} · {r.tools?.name_en}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="font-semibold">{r.farmers?.full_name}</div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {r.farmers?.phone} · {r.farmers?.villages?.name_en}
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-xs">
                      <div>
                        Out:{' '}
                        {new Date(r.checked_out_at).toLocaleDateString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                        })}
                      </div>
                      <div>
                        Due:{' '}
                        {new Date(r.due_back_at).toLocaleDateString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                        })}
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-xs">{r.checkout_condition}</td>
                    <td className="py-3 pr-3">
                      {lateDays > 0 ? (
                        <Badge tone="red">
                          <AlertTriangle className="h-3 w-3" />
                          {lateDays} day(s) late
                        </Badge>
                      ) : (
                        <Badge tone="mint">On Time</Badge>
                      )}
                    </td>
                    <td className="py-3">
                      <Button
                        size="sm"
                        variant={lateDays > 0 ? 'amber' : 'primary'}
                        onClick={() => {
                          setNowMs(Date.now());
                          setActiveCheckin(r);
                        }}
                      >
                        Check In & Settle
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </SolidCard>

      {/* Returned Settlements History */}
      {returnedRentals.length > 0 ? (
        <SolidCard className="overflow-x-auto">
          <h3 className="text-base font-semibold mb-3">Itemised Return & Deposit Settlements</h3>
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-solid)] text-xs uppercase text-[var(--text-muted)]">
                <th className="py-2 pr-3">Tool</th>
                <th className="py-2 pr-3">Farmer</th>
                <th className="py-2 pr-3">Rent</th>
                <th className="py-2 pr-3">Late Fee</th>
                <th className="py-2 pr-3">Damage</th>
                <th className="py-2 pr-3">Refund</th>
                <th className="py-2">Extra Due</th>
              </tr>
            </thead>
            <tbody>
              {returnedRentals.map((r) => (
                <tr key={r.id} className="border-b border-[var(--border-solid)]/60">
                  <td className="py-2.5 pr-3 font-medium">{r.tools?.code}</td>
                  <td className="py-2.5 pr-3">{r.farmers?.full_name}</td>
                  <td className="py-2.5 pr-3">{formatInrFromPaise(r.rental_charge_paise)}</td>
                  <td className="py-2.5 pr-3">{formatInrFromPaise(r.late_charge_paise)}</td>
                  <td className="py-2.5 pr-3">{formatInrFromPaise(r.damage_deduction_paise)}</td>
                  <td className="py-2.5 pr-3 font-bold text-[#1B4D3E] dark:text-[#4BB08E]">
                    {formatInrFromPaise(r.refund_paise)}
                  </td>
                  <td className="py-2.5 font-bold text-red-600">
                    {r.balance_due_paise > 0 ? formatInrFromPaise(r.balance_due_paise) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </SolidCard>
      ) : null}
    </div>
  );
}
