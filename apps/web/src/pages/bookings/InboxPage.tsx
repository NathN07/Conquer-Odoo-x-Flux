import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  CROP_URGENCY_LABELS,
  SERVICE_CATALOG,
  convertToAcres,
  missedCallQuickEntrySchema,
  sortFairQueue,
  type AreaUnit,
  type CropType,
  type RequestSource,
  type ServiceType,
} from '@dharti/shared';
import { PhoneMissed, Plus, ArrowRight, UserPlus, Inbox } from 'lucide-react';
import { Badge, Button, Input, PageHeaderBand, SolidCard, StatePanel } from '../../components/ui/primitives';
import {
  fetchBookingRequests,
  fetchFarmersAndFields,
  fetchReferenceData,
  formatSupabaseError,
} from '../../lib/queries';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

export function InboxPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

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

  // Quick Missed Call form state
  const [missedPhone, setMissedPhone] = useState('');
  const [missedName, setMissedName] = useState('');
  const [missedVillageId, setMissedVillageId] = useState('');
  const [missedService, setMissedService] = useState<ServiceType>('tractor_rotavator');
  const [missedNotes, setMissedNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Full Request + Returning/New Farmer form state
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [selectedFarmerId, setSelectedFarmerId] = useState('');
  const [selectedFieldId, setSelectedFieldId] = useState('');
  const [newFarmerName, setNewFarmerName] = useState('');
  const [newFarmerPhone, setNewFarmerPhone] = useState('');
  const [newVillageId, setNewVillageId] = useState('');
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [areaValue, setAreaValue] = useState('12');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('bigha');
  const [crop, setCrop] = useState<CropType>('soybean');
  const [urgency, setUrgency] = useState<1 | 2 | 3>(2);
  const [source, setSource] = useState<RequestSource>('call');
  const [serviceType, setServiceType] = useState<ServiceType>('tractor_rotavator');
  const [requestedDate, setRequestedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [groupId, setGroupId] = useState('');
  const [notes, setNotes] = useState('');

  const farmerFields = useMemo(
    () => (farmersQuery.data?.fields ?? []).filter((f) => f.farmer_id === selectedFarmerId),
    [farmersQuery.data?.fields, selectedFarmerId],
  );

  const selectedVillageDistrictFactor = useMemo(() => {
    const vId =
      mode === 'existing'
        ? farmersQuery.data?.farmers.find((f) => f.id === selectedFarmerId)?.village_id
        : newVillageId;
    const village = refQuery.data?.villages.find((v) => v.id === vId);
    const district = refQuery.data?.districts.find((d) => d.id === village?.district_id);
    return Number(district?.bigha_to_acre_factor ?? 0.625);
  }, [mode, farmersQuery.data?.farmers, selectedFarmerId, newVillageId, refQuery.data]);

  const previewAcres = useMemo(() => {
    const n = Number(areaValue);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return convertToAcres(n, areaUnit, selectedVillageDistrictFactor);
  }, [areaValue, areaUnit, selectedVillageDistrictFactor]);

  const missedCallMutation = useMutation({
    mutationFn: async () => {
      if (!supabase) throw new Error('Supabase not configured');
      const parsed = missedCallQuickEntrySchema.parse({
        callerPhone: missedPhone,
        callerName: missedName || undefined,
        villageId: missedVillageId || null,
        serviceType: missedService,
        notes: missedNotes || undefined,
      });
      const { error } = await supabase.from('booking_requests').insert({
        source: 'missed_call',
        caller_phone: parsed.callerPhone,
        caller_name: parsed.callerName || `Missed Call (${parsed.callerPhone})`,
        village_id: parsed.villageId,
        service_type: parsed.serviceType,
        crop: 'soybean',
        crop_urgency: 1,
        notes: parsed.notes || 'Manual missed call entry — callback pending',
        status: 'new',
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMissedPhone('');
      setMissedName('');
      setMissedNotes('');
      setFeedback('Missed call logged to Request Inbox.');
      void queryClient.invalidateQueries({ queryKey: ['booking-requests'] });
    },
    onError: (err) => setFeedback(formatSupabaseError(err)),
  });

  const createRequestMutation = useMutation({
    mutationFn: async () => {
      if (!supabase) throw new Error('Supabase not configured');
      let farmerId = selectedFarmerId;
      let fieldId = selectedFieldId;
      let villageId = '';
      let callerName = '';
      let callerPhone = '';
      let finalAcres = previewAcres;
      let origVal = Number(areaValue);
      let origUnit = areaUnit;

      if (mode === 'existing') {
        const farmer = farmersQuery.data?.farmers.find((f) => f.id === selectedFarmerId);
        if (!farmer) throw new Error('Select a farmer');
        farmerId = farmer.id;
        villageId = farmer.village_id;
        callerName = farmer.full_name;
        callerPhone = farmer.phone;

        const field = farmerFields.find((f) => f.id === selectedFieldId);
        if (!field) throw new Error('Select a saved field');
        fieldId = field.id;
        finalAcres = Number(field.area_acres);
        origVal = Number(field.original_area_value);
        origUnit = field.original_area_unit;
      } else {
        if (!newFarmerName.trim() || !newFarmerPhone.trim() || !newVillageId) {
          throw new Error('Enter farmer name, 10-digit phone, and village');
        }
        const { data: insertedFarmer, error: fErr } = await supabase
          .from('farmers')
          .insert({
            full_name: newFarmerName.trim(),
            phone: newFarmerPhone.trim(),
            village_id: newVillageId,
            preferred_language: 'hi',
          })
          .select()
          .single();
        if (fErr) throw fErr;
        farmerId = insertedFarmer.id;
        villageId = newVillageId;
        callerName = insertedFarmer.full_name;
        callerPhone = insertedFarmer.phone;

        const { data: insertedField, error: fldErr } = await supabase
          .from('fields')
          .insert({
            farmer_id: farmerId,
            village_id: newVillageId,
            name_label: newFieldLabel.trim() || `${newFarmerName.trim()} Plot`,
            area_acres: finalAcres,
            original_area_value: origVal,
            original_area_unit: origUnit,
            crop,
          })
          .select()
          .single();
        if (fldErr) throw fldErr;
        fieldId = insertedField.id;
      }

      const { error: reqErr } = await supabase.from('booking_requests').insert({
        farmer_id: farmerId,
        field_id: fieldId,
        village_id: villageId,
        farmer_group_id: groupId || null,
        source,
        caller_name: callerName,
        caller_phone: callerPhone,
        service_type: serviceType,
        requested_date: requestedDate,
        crop,
        crop_urgency: urgency,
        original_area_value: origVal,
        original_area_unit: origUnit,
        computed_acres: finalAcres,
        notes: notes.trim() || null,
        status: 'new',
      });
      if (reqErr) throw reqErr;
    },
    onSuccess: () => {
      setNotes('');
      setNewFarmerName('');
      setNewFarmerPhone('');
      setNewFieldLabel('');
      setFeedback('Booking request added to Fair Queue.');
      void queryClient.invalidateQueries({ queryKey: ['booking-requests'] });
      void queryClient.invalidateQueries({ queryKey: ['farmers-fields'] });
    },
    onError: (err) => setFeedback(formatSupabaseError(err)),
  });

  if (!isSupabaseConfigured) {
    return (
      <StatePanel
        kind="empty"
        title="Connect Supabase to use the Request Inbox"
        message="Link your new Supabase project and configure apps/web/.env.local to log missed calls, register farmers/fields, and queue requests."
      />
    );
  }

  if (refQuery.isLoading || requestsQuery.isLoading) {
    return <StatePanel kind="loading" title="Loading Request Inbox" message="Fetching farmers, villages, and fair queue..." />;
  }

  if (refQuery.isError || requestsQuery.isError) {
    return (
      <StatePanel
        kind="error"
        title="Failed to load Request Inbox"
        message={formatSupabaseError(refQuery.error || requestsQuery.error)}
      />
    );
  }

  const orderedRequests = sortFairQueue(
    (requestsQuery.data ?? []).map((r) => ({
      ...r,
      requestedAt: r.requested_at,
      cropUrgency: r.crop_urgency,
      manualRank: r.manual_rank,
    })),
  );

  return (
    <div className="space-y-6">
      <PageHeaderBand
        title="Request Inbox & Fair Queue"
        subtitle="Every missed call, phone call, WhatsApp message, and farmer app request enters one fair queue."
        icon={<Inbox className="h-6 w-6 text-[#FDE68A]" />}
        right={
          <Badge tone="mint">
            {orderedRequests.filter((r) => r.status === 'new').length} Open Requests
          </Badge>
        }
      />

      {feedback ? (
        <SolidCard className="border-l-4 border-l-[#D97706] py-3">
          <p className="text-sm font-medium">{feedback}</p>
        </SolidCard>
      ) : null}

      {/* Manual Missed Call Quick Entry */}
      <SolidCard>
        <h3 className="text-base font-semibold flex items-center gap-2 mb-3">
          <PhoneMissed className="h-4 w-4 text-[#D97706]" />
          Quick Missed Call Entry (कोई कॉल न छूटे)
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Input
            placeholder="10-digit Phone *"
            value={missedPhone}
            onChange={(e) => setMissedPhone(e.target.value)}
          />
          <Input
            placeholder="Caller Name (optional)"
            value={missedName}
            onChange={(e) => setMissedName(e.target.value)}
          />
          <select
            className="min-h-[44px] rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
            value={missedVillageId}
            onChange={(e) => setMissedVillageId(e.target.value)}
          >
            <option value="">Village (optional)</option>
            {(refQuery.data?.villages ?? []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.name_en} ({v.name_hi})
              </option>
            ))}
          </select>
          <select
            className="min-h-[44px] rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
            value={missedService}
            onChange={(e) => setMissedService(e.target.value as ServiceType)}
          >
            {Object.entries(SERVICE_CATALOG).map(([k, spec]) => (
              <option key={k} value={k}>
                {spec.labelEn}
              </option>
            ))}
          </select>
          <Button
            variant="amber"
            onClick={() => missedCallMutation.mutate()}
            disabled={missedCallMutation.isPending}
          >
            <PhoneMissed className="h-4 w-4" />
            Log Missed Call
          </Button>
        </div>
      </SolidCard>

      {/* Full Request Form */}
      <SolidCard>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-base font-semibold flex items-center gap-2">
            <Plus className="h-4 w-4 text-[#1B4D3E]" />
            Log Booking Request (Returning or New Farmer)
          </h3>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={mode === 'existing' ? 'primary' : 'secondary'}
              onClick={() => setMode('existing')}
            >
              Returning Farmer
            </Button>
            <Button
              size="sm"
              variant={mode === 'new' ? 'primary' : 'secondary'}
              onClick={() => setMode('new')}
            >
              <UserPlus className="h-3.5 w-3.5" />
              New Farmer + Field
            </Button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {mode === 'existing' ? (
            <>
              <div>
                <label className="block text-xs font-semibold mb-1">Returning Farmer</label>
                <select
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
                  value={selectedFarmerId}
                  onChange={(e) => {
                    setSelectedFarmerId(e.target.value);
                    setSelectedFieldId('');
                  }}
                >
                  <option value="">Select farmer...</option>
                  {(farmersQuery.data?.farmers ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.full_name} ({f.phone}) — {f.villages?.name_en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Saved Field (Acres Canonical)</label>
                <select
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
                  value={selectedFieldId}
                  onChange={(e) => setSelectedFieldId(e.target.value)}
                >
                  <option value="">Select saved field...</option>
                  {farmerFields.map((fld) => (
                    <option key={fld.id} value={fld.id}>
                      {fld.name_label} — {fld.area_acres} acres ({fld.original_area_value}{' '}
                      {fld.original_area_unit})
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold mb-1">Farmer Name *</label>
                <Input value={newFarmerName} onChange={(e) => setNewFarmerName(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">10-Digit Phone *</label>
                <Input value={newFarmerPhone} onChange={(e) => setNewFarmerPhone(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Village *</label>
                <select
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
                  value={newVillageId}
                  onChange={(e) => setNewVillageId(e.target.value)}
                >
                  <option value="">Select village...</option>
                  {(refQuery.data?.villages ?? []).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name_en} ({v.name_hi})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Field Name</label>
                <Input
                  placeholder="e.g. Nala East Plot"
                  value={newFieldLabel}
                  onChange={(e) => setNewFieldLabel(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="block text-xs font-semibold mb-1">Area Value</label>
                  <Input
                    type="number"
                    step="0.1"
                    value={areaValue}
                    onChange={(e) => setAreaValue(e.target.value)}
                  />
                </div>
                <div className="w-28">
                  <label className="block text-xs font-semibold mb-1">Unit</label>
                  <select
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-2 text-sm"
                    value={areaUnit}
                    onChange={(e) => setAreaUnit(e.target.value as AreaUnit)}
                  >
                    <option value="bigha">Bigha</option>
                    <option value="acre">Acre</option>
                  </select>
                </div>
              </div>
              <div className="flex items-end pb-2">
                <Badge tone="mint">
                  Saved as {previewAcres} acres (factor {selectedVillageDistrictFactor})
                </Badge>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">Service Type</label>
            <select
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value as ServiceType)}
            >
              {Object.entries(SERVICE_CATALOG).map(([k, spec]) => (
                <option key={k} value={k}>
                  {spec.labelEn}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Source</label>
            <select
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
              value={source}
              onChange={(e) => setSource(e.target.value as RequestSource)}
            >
              <option value="call">Phone Call</option>
              <option value="whatsapp_text">WhatsApp Text</option>
              <option value="whatsapp_voice">WhatsApp Voice Note</option>
              <option value="walk_in">Walk-In</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Requested Date</label>
            <Input
              type="date"
              value={requestedDate}
              onChange={(e) => setRequestedDate(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Crop & Urgency</label>
            <div className="flex gap-2">
              <select
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-2 text-sm"
                value={crop}
                onChange={(e) => setCrop(e.target.value as CropType)}
              >
                <option value="soybean">Soybean</option>
                <option value="wheat">Wheat</option>
                <option value="other">Other</option>
              </select>
              <select
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-2 text-sm"
                value={urgency}
                onChange={(e) => setUrgency(Number(e.target.value) as 1 | 2 | 3)}
              >
                <option value={1}>1 - Normal</option>
                <option value={2}>2 - High</option>
                <option value={3}>3 - Critical</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Farmer Group (Optional)</label>
            <select
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-solid)] bg-[var(--bg-surface-solid)] px-3 text-sm"
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
            >
              <option value="">Individual booking</option>
              {(refQuery.data?.groups ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.agreed_discount_percent}% off)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Notes</label>
            <Input
              placeholder="Voice note summary or field landmark"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <Button
            onClick={() => createRequestMutation.mutate()}
            disabled={createRequestMutation.isPending}
          >
            Add to Fair Queue
          </Button>
        </div>
      </SolidCard>

      {/* Fair Queue Table */}
      <SolidCard className="overflow-x-auto">
        <h3 className="text-base font-semibold mb-3">
          Live Request Queue (Ordered: Request Time, then Crop Urgency)
        </h3>
        {orderedRequests.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No booking requests yet.</p>
        ) : (
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-solid)] text-xs uppercase text-[var(--text-muted)]">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Source</th>
                <th className="py-2 pr-3">Farmer / Caller</th>
                <th className="py-2 pr-3">Village & Area</th>
                <th className="py-2 pr-3">Service</th>
                <th className="py-2 pr-3">Urgency</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {orderedRequests.map((req, idx) => (
                <tr key={req.id} className="border-b border-[var(--border-solid)]/60">
                  <td className="py-3 pr-3 font-bold">
                    {idx + 1}
                    {req.manual_rank !== null ? (
                      <Badge tone="amber" className="ml-1">
                        Override
                      </Badge>
                    ) : null}
                  </td>
                  <td className="py-3 pr-3">
                    <Badge tone={req.source === 'missed_call' ? 'amber' : 'mint'}>
                      {req.source.replace('_', ' ')}
                    </Badge>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="font-semibold">{req.caller_name}</div>
                    <div className="text-xs text-[var(--text-muted)]">{req.caller_phone}</div>
                  </td>
                  <td className="py-3 pr-3">
                    <div>{req.villages?.name_en ?? 'Unassigned'}</div>
                    {req.computed_acres ? (
                      <div className="text-xs text-[var(--text-muted)]">
                        {req.computed_acres} acres ({req.original_area_value} {req.original_area_unit})
                      </div>
                    ) : null}
                  </td>
                  <td className="py-3 pr-3">
                    <div>{SERVICE_CATALOG[req.service_type].labelEn}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {req.requested_date}
                      {req.preferred_time_slot ? ` · ${req.preferred_time_slot}` : ''}
                    </div>
                  </td>
                  <td className="py-3 pr-3">
                    <Badge tone={req.crop_urgency === 3 ? 'red' : req.crop_urgency === 2 ? 'amber' : 'slate'}>
                      {CROP_URGENCY_LABELS[req.crop_urgency].en}
                    </Badge>
                  </td>
                  <td className="py-3 pr-3">
                    <Badge tone={req.status === 'scheduled' ? 'mint' : 'slate'}>{req.status}</Badge>
                  </td>
                  <td className="py-3">
                    {req.status === 'new' || req.status === 'triaged' ? (
                      <Button
                        size="sm"
                        onClick={() => navigate(`/scheduler?requestId=${req.id}`)}
                      >
                        Schedule <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">—</span>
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
