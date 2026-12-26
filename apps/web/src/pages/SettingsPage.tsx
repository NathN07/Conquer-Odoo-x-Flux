import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings } from 'lucide-react';
import { Badge, Button, Input, SolidCard, StatePanel } from '../components/ui/primitives';
import { fetchReferenceData, formatSupabaseError, type OwnerSettingsRow } from '../lib/queries';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth-context';

function SettingsForm({
  settings,
  isOwner,
  userId,
  onSaved,
}: {
  settings: OwnerSettingsRow;
  isOwner: boolean;
  userId: string | null;
  onSaved: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [rotavatorRs, setRotavatorRs] = useState(
    String(settings.tractor_rotavator_rate_paise_per_hour / 100),
  );
  const [seedDrillRs, setSeedDrillRs] = useState(
    String(settings.seed_drill_rate_paise_per_acre / 100),
  );
  const [harvesterRs, setHarvesterRs] = useState(
    String(settings.combine_harvester_rate_paise_per_acre / 100),
  );
  const [reaperRs, setReaperRs] = useState(
    String(settings.straw_reaper_rate_paise_per_acre / 100),
  );
  const [toolRs, setToolRs] = useState(String(settings.small_tool_rate_paise_per_day / 100));
  const [depositRs, setDepositRs] = useState(String(settings.small_tool_deposit_paise / 100));
  const [lateFeeRs, setLateFeeRs] = useState(
    String(settings.small_tool_late_fee_paise_per_day / 100),
  );
  const [groupDiscountPct, setGroupDiscountPct] = useState(String(settings.group_discount_percent));
  const [operatorPayRs, setOperatorPayRs] = useState(
    String(settings.operator_default_hourly_pay_paise / 100),
  );
  const [stuckChargePct, setStuckChargePct] = useState(
    String(settings.stuck_time_charge_percent),
  );
  const [travelBufferMin, setTravelBufferMin] = useState(
    String(settings.default_travel_buffer_minutes),
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!supabase) throw new Error('Supabase not configured');
      const { error } = await supabase
        .from('owner_settings')
        .update({
          tractor_rotavator_rate_paise_per_hour: Math.round(Number(rotavatorRs) * 100),
          seed_drill_rate_paise_per_acre: Math.round(Number(seedDrillRs) * 100),
          combine_harvester_rate_paise_per_acre: Math.round(Number(harvesterRs) * 100),
          straw_reaper_rate_paise_per_acre: Math.round(Number(reaperRs) * 100),
          small_tool_rate_paise_per_day: Math.round(Number(toolRs) * 100),
          small_tool_deposit_paise: Math.round(Number(depositRs) * 100),
          small_tool_late_fee_paise_per_day: Math.round(Number(lateFeeRs) * 100),
          group_discount_percent: Number(groupDiscountPct),
          operator_default_hourly_pay_paise: Math.round(Number(operatorPayRs) * 100),
          stuck_time_charge_percent: Number(stuckChargePct),
          default_travel_buffer_minutes: Number(travelBufferMin),
          updated_at: new Date().toISOString(),
          updated_by: userId,
        })
        .eq('id', 1);
      if (error) throw error;
    },
    onSuccess: () => {
      onSaved('Owner settings saved. Existing confirmed bookings keep their frozen rates.');
      void queryClient.invalidateQueries({ queryKey: ['reference-data'] });
    },
    onError: (err) => onSaved(formatSupabaseError(err)),
  });

  return (
    <SolidCard className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold mb-1">Tractor + Rotavator (₹/hr)</label>
          <Input type="number" value={rotavatorRs} onChange={(e) => setRotavatorRs(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Seed Drill (₹/acre)</label>
          <Input type="number" value={seedDrillRs} onChange={(e) => setSeedDrillRs(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Combine Harvester (₹/acre)</label>
          <Input type="number" value={harvesterRs} onChange={(e) => setHarvesterRs(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">
            Straw Reaper (₹/acre) — Demo Default
          </label>
          <Input type="number" value={reaperRs} onChange={(e) => setReaperRs(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Small Tool Rate (₹/day)</label>
          <Input type="number" value={toolRs} onChange={(e) => setToolRs(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Small Tool Deposit (₹)</label>
          <Input type="number" value={depositRs} onChange={(e) => setDepositRs(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">
            Small Tool Late Fee (₹/day) — Demo Default
          </label>
          <Input type="number" value={lateFeeRs} onChange={(e) => setLateFeeRs(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">
            Farmer Group Discount (%) — Demo Default
          </label>
          <Input
            type="number"
            value={groupDiscountPct}
            onChange={(e) => setGroupDiscountPct(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">
            Operator Default Pay (₹/hr) — Demo Default
          </label>
          <Input
            type="number"
            value={operatorPayRs}
            onChange={(e) => setOperatorPayRs(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">
            Stuck Time Charge (%) — Demo Default
          </label>
          <Input
            type="number"
            value={stuckChargePct}
            onChange={(e) => setStuckChargePct(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Default Travel Buffer (min)</label>
          <Input
            type="number"
            value={travelBufferMin}
            onChange={(e) => setTravelBufferMin(e.target.value)}
          />
        </div>
      </div>

      <div className="flex justify-end">
        <Button onClick={() => saveMutation.mutate()} disabled={!isOwner || saveMutation.isPending}>
          Save Owner Settings
        </Button>
      </div>
    </SolidCard>
  );
}

export function SettingsPage() {
  const { staffProfile, user } = useAuth();
  const refQuery = useQuery({
    queryKey: ['reference-data'],
    queryFn: fetchReferenceData,
    enabled: isSupabaseConfigured,
  });
  const [notice, setNotice] = useState<string | null>(null);

  if (!isSupabaseConfigured) {
    return (
      <StatePanel
        kind="empty"
        title="Connect Supabase to edit Owner Settings"
        message="Rates and demo assumptions (reaper rate, operator pay, group discount, late fee, stuck-time %) are stored in owner_settings with owner-only RLS update."
      />
    );
  }

  if (refQuery.isLoading || !refQuery.data) {
    return (
      <StatePanel
        kind="loading"
        title="Loading Owner Settings"
        message="Fetching rates and district bigha factors..."
      />
    );
  }

  const isOwner = staffProfile?.role === 'owner';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Settings className="h-5 w-5 text-[#1B4D3E]" />
            Owner Settings & Assumptions
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            Configurable rates & operational defaults. Confirmed bookings freeze the rate at booking time.
          </p>
        </div>
        <Badge tone={isOwner ? 'mint' : 'amber'}>
          {isOwner ? 'Owner Write Enabled' : 'Read-Only (Owner Required)'}
        </Badge>
      </div>

      {notice ? (
        <SolidCard className="border-l-4 border-l-[#1B4D3E] py-3">
          <p className="text-sm font-medium">{notice}</p>
        </SolidCard>
      ) : null}

      <SettingsForm
        key={JSON.stringify(refQuery.data.settings)}
        settings={refQuery.data.settings}
        isOwner={isOwner}
        userId={user?.id ?? null}
        onSaved={setNotice}
      />

      <SolidCard>
        <h3 className="text-base font-semibold mb-3">District Bigha-to-Acre Factors</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {refQuery.data.districts.map((d) => (
            <div
              key={d.id}
              className="rounded-xl border border-[var(--border-solid)] p-3 flex justify-between"
            >
              <div>
                <div className="font-semibold">{d.name_en}</div>
                <div className="text-xs text-[var(--text-muted)]">{d.name_hi}</div>
              </div>
              <Badge tone="mint">1 bigha = {d.bigha_to_acre_factor} acre</Badge>
            </div>
          ))}
        </div>
      </SolidCard>
    </div>
  );
}
