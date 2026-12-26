import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SERVICE_CATALOG, formatInrFromPaise } from '@dharti/shared';
import { Camera, CheckCircle2, Fuel, KeyRound, SunMedium } from 'lucide-react';
import { SignaturePad } from '../components/SignaturePad';
import { Badge, Button, Input, StatePanel } from '../components/ui/primitives';
import {
  fetchBookings,
  fetchJobCards,
  formatSupabaseError,
  getSignedJobPhotoUrl,
  uploadJobPhoto,
} from '../lib/queries';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export function JobCardPage() {
  const queryClient = useQueryClient();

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

  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [hourStart, setHourStart] = useState('1240.5');
  const [hourEnd, setHourEnd] = useState('1243.5');
  const [actualAcres, setActualAcres] = useState('3.5');
  const [stuckMinutes, setStuckMinutes] = useState('0');
  const [stuckReason, setStuckReason] = useState('');
  const [dieselLiters, setDieselLiters] = useState('');
  const [dieselRupees, setDieselRupees] = useState('');
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [confirmMode, setConfirmMode] = useState<'signature' | 'otp'>('signature');
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [generatedOtpDemo, setGeneratedOtpDemo] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [activeJobCardId, setActiveJobCardId] = useState<string | null>(null);
  const [disputeFlag, setDisputeFlag] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const activeBookings = (bookingsQuery.data ?? []).filter(
    (b) => b.status === 'confirmed' || b.status === 'in_progress',
  );
  const selectedBooking = activeBookings.find((b) => b.id === selectedBookingId);

  const handleSelectBooking = (bookingId: string) => {
    setSelectedBookingId(bookingId);
    const chosen = activeBookings.find((b) => b.id === bookingId);
    if (!chosen) return;
    if (chosen.machines?.current_engine_hours !== undefined) {
      const start = Number(chosen.machines.current_engine_hours);
      setHourStart(String(start));
      setHourEnd(String(start + 3));
    }
    if (chosen.fields?.area_acres !== undefined) {
      setActualAcres(String(chosen.fields.area_acres));
    }
  };

  const handlePhotoSelect = async (file: File | undefined) => {
    if (!file || !selectedBooking) return;
    setUploadingPhoto(true);
    try {
      const path = await uploadJobPhoto(selectedBooking.id, file);
      setPhotoPath(path);
      const signed = await getSignedJobPhotoUrl(path);
      setPhotoPreviewUrl(signed);
      setStatusMsg('Finished field photo uploaded to private Storage.');
    } catch (err) {
      setStatusMsg(formatSupabaseError(err));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const saveDraftAndSendOtpMutation = useMutation({
    mutationFn: async () => {
      if (!supabase || !selectedBooking) throw new Error('Select a booking first');
      const start = Number(hourStart);
      const end = Number(hourEnd);
      const acres = Number(actualAcres);
      if (end < start || acres <= 0) throw new Error('Invalid hour meter or acreage');

      const { data: jc, error } = await supabase
        .from('job_cards')
        .upsert(
          {
            booking_id: selectedBooking.id,
            operator_id: selectedBooking.operator_id,
            machine_id: selectedBooking.machine_id,
            hour_meter_start: start,
            hour_meter_end: end,
            stuck_minutes: Number(stuckMinutes) || 0,
            stuck_reason: stuckReason.trim() || null,
            actual_acres: acres,
            photo_url: photoPath,
            dispute_flag: disputeFlag,
            dispute_reason: disputeReason.trim() || null,
            manager_review_status:
              disputeFlag || Number(stuckMinutes) > 0 ? 'pending' : 'not_needed',
            status: 'awaiting_confirmation',
          },
          { onConflict: 'booking_id' },
        )
        .select()
        .single();
      if (error) throw error;

      setActiveJobCardId(jc.id);
      const { data: otp, error: otpErr } = await supabase.rpc('generate_job_otp', {
        p_job_card_id: jc.id,
      });
      if (otpErr) throw otpErr;
      return otp as string;
    },
    onSuccess: (otp) => {
      setGeneratedOtpDemo(otp);
      setStatusMsg(`Simulated Hindi OTP sent to farmer via WhatsApp (demo code: ${otp}).`);
      void queryClient.invalidateQueries({ queryKey: ['whatsapp-messages'] });
    },
    onError: (err) => setStatusMsg(formatSupabaseError(err)),
  });

  const submitJobCardMutation = useMutation({
    mutationFn: async () => {
      if (!supabase || !selectedBooking) throw new Error('Select a booking first');
      const start = Number(hourStart);
      const end = Number(hourEnd);
      const acres = Number(actualAcres);
      const stuck = Number(stuckMinutes) || 0;
      if (end < start) throw new Error('End hour meter cannot be less than start hour meter');
      if (acres <= 0) throw new Error('Actual acres must be greater than 0');

      const needsReview = disputeFlag || stuck > 0;
      let jobCardId = activeJobCardId;

      if (confirmMode === 'signature') {
        if (!signatureDataUrl) throw new Error('Capture farmer signature on screen first');
        const { data: jc, error } = await supabase
          .from('job_cards')
          .upsert(
            {
              booking_id: selectedBooking.id,
              operator_id: selectedBooking.operator_id,
              machine_id: selectedBooking.machine_id,
              hour_meter_start: start,
              hour_meter_end: end,
              stuck_minutes: stuck,
              stuck_reason: stuckReason.trim() || null,
              actual_acres: acres,
              photo_url: photoPath,
              confirmation_method: 'signature',
              farmer_signature_data_url: signatureDataUrl,
              confirmed_at: new Date().toISOString(),
              dispute_flag: disputeFlag,
              dispute_reason: disputeReason.trim() || null,
              manager_review_status: needsReview ? 'pending' : 'not_needed',
              status: needsReview ? 'disputed' : 'completed',
            },
            { onConflict: 'booking_id' },
          )
          .select()
          .single();
        if (error) throw error;
        jobCardId = jc.id;
      } else {
        if (!jobCardId) throw new Error('Send OTP to farmer first');
        const { data: verified, error: verErr } = await supabase.rpc('verify_job_otp', {
          p_job_card_id: jobCardId,
          p_otp: otpInput,
        });
        if (verErr) throw verErr;
        if (!verified) throw new Error('Incorrect OTP code');
      }

      // Optional diesel fill against machine & job
      const liters = Number(dieselLiters);
      const rupees = Number(dieselRupees);
      if (liters > 0 && jobCardId) {
        const { error: dieselErr } = await supabase.from('diesel_logs').insert({
          machine_id: selectedBooking.machine_id,
          job_card_id: jobCardId,
          operator_id: selectedBooking.operator_id,
          liters,
          cost_paise: Math.round((rupees || 0) * 100),
          notes: `Field diesel log for booking ${selectedBooking.id}`,
        });
        if (dieselErr) throw dieselErr;
      }

      if (!needsReview && jobCardId) {
        const { error: billErr } = await supabase.rpc('generate_bill_for_job_card', {
          p_job_card_id: jobCardId,
        });
        if (billErr) throw billErr;
        return 'completed_with_bill';
      }
      return 'queued_for_manager_review';
    },
    onSuccess: (outcome) => {
      setStatusMsg(
        outcome === 'completed_with_bill'
          ? 'Job card confirmed! Itemised GST-free bill generated and sent via simulated Hindi WhatsApp.'
          : 'Job card saved and flagged for Manager Review (stuck time / dispute) before billing.',
      );
      setSelectedBookingId('');
      setSignatureDataUrl(null);
      setGeneratedOtpDemo(null);
      setOtpInput('');
      setActiveJobCardId(null);
      setPhotoPath(null);
      setPhotoPreviewUrl(null);
      setDieselLiters('');
      setDieselRupees('');
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['job-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['bills-payments'] });
      void queryClient.invalidateQueries({ queryKey: ['booking-requests'] });
    },
    onError: (err) => setStatusMsg(formatSupabaseError(err)),
  });

  if (!isSupabaseConfigured) {
    return (
      <StatePanel
        kind="empty"
        title="Connect Supabase to record Job Cards"
        message="This sunlight-readable mobile web screen uploads field photos, captures farmer signatures/OTPs, logs diesel, and generates bills."
      />
    );
  }

  if (bookingsQuery.isLoading || jobCardsQuery.isLoading) {
    return <StatePanel kind="loading" title="Loading Operator Jobs" message="Fetching assigned bookings..." />;
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Sunlight High-Contrast Header */}
      <div className="sunlight-panel rounded-2xl p-5 shadow-md space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold text-[#091712] flex items-center gap-2">
              <SunMedium className="h-5 w-5 text-[#D97706]" />
              Operator Job Card (Sunlight View)
            </h2>
            <p className="text-xs font-medium text-[#284238]">
              ऑपरेटर जॉब कार्ड · Large touch targets & high-contrast outdoor legibility
            </p>
          </div>
          <Badge tone="mint">0% GST Billing</Badge>
        </div>

        {statusMsg ? (
          <div className="rounded-xl border-2 border-[#1B4D3E] bg-[#E2F5EC] p-3 text-sm font-bold text-[#091712]">
            {statusMsg}
          </div>
        ) : null}

        <div>
          <label className="block text-sm font-bold text-[#091712] mb-1">
            1. Select Assigned Booking / बुकिंग चुनें
          </label>
          <select
            className="min-h-[52px] w-full rounded-xl border-2 border-[#1B4D3E] bg-white px-3 text-base font-semibold text-[#091712]"
            value={selectedBookingId}
            onChange={(e) => handleSelectBooking(e.target.value)}
          >
            <option value="">Choose confirmed job...</option>
            {activeBookings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.machines?.code} · {b.farmers?.full_name} ({b.villages?.name_en}) —{' '}
                {SERVICE_CATALOG[b.service_type].labelEn}
              </option>
            ))}
          </select>
        </div>

        {selectedBooking ? (
          <div className="space-y-4 pt-2 border-t-2 border-[#CFE2D8]">
            <div className="rounded-xl bg-[#F2FBF7] p-3 border border-[#1B4D3E]/30 text-sm text-[#091712]">
              <div>
                <strong>Farmer:</strong> {selectedBooking.farmers?.full_name} ({selectedBooking.farmers?.phone})
              </div>
              <div>
                <strong>Field:</strong> {selectedBooking.fields?.name_label} ({selectedBooking.fields?.area_acres} acres)
              </div>
              <div>
                <strong>Frozen Rate:</strong> {formatInrFromPaise(selectedBooking.frozen_rate_paise)} /{' '}
                {selectedBooking.rate_unit === 'per_hour' ? 'hour' : 'acre'}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#091712] mb-1">Hour Meter Start</label>
                <Input
                  type="number"
                  step="0.1"
                  className="min-h-[52px] border-2 border-[#1B4D3E] bg-white text-[#091712] font-bold"
                  value={hourStart}
                  onChange={(e) => setHourStart(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#091712] mb-1">Hour Meter End</label>
                <Input
                  type="number"
                  step="0.1"
                  className="min-h-[52px] border-2 border-[#1B4D3E] bg-white text-[#091712] font-bold"
                  value={hourEnd}
                  onChange={(e) => setHourEnd(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#091712] mb-1">
                  Actual Acres Covered
                </label>
                <Input
                  type="number"
                  step="0.05"
                  className="min-h-[52px] border-2 border-[#1B4D3E] bg-white text-[#091712] font-bold"
                  value={actualAcres}
                  onChange={(e) => setActualAcres(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#091712] mb-1">
                  Stuck Time (Minutes)
                </label>
                <Input
                  type="number"
                  min="0"
                  className="min-h-[52px] border-2 border-[#1B4D3E] bg-white text-[#091712] font-bold"
                  value={stuckMinutes}
                  onChange={(e) => setStuckMinutes(e.target.value)}
                />
              </div>
            </div>

            {Number(stuckMinutes) > 0 ? (
              <div>
                <label className="block text-xs font-bold text-[#78350F] mb-1">
                  Stuck Reason (triggers Manager Review)
                </label>
                <Input
                  placeholder="e.g. Tractor stuck in wet black soil near bund"
                  className="border-2 border-[#D97706] bg-white text-[#091712]"
                  value={stuckReason}
                  onChange={(e) => setStuckReason(e.target.value)}
                />
              </div>
            ) : null}

            {/* Photo Upload */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#091712]">
                Finished Field Photo / खेत की फोटो
              </label>
              <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#1B4D3E] bg-[#F2FBF7] px-4 py-3 text-sm font-bold text-[#1B4D3E]">
                <Camera className="h-5 w-5" />
                {uploadingPhoto ? 'Uploading...' : photoPath ? 'Replace Field Photo' : 'Take / Upload Field Photo'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => void handlePhotoSelect(e.target.files?.[0])}
                />
              </label>
              {photoPreviewUrl ? (
                <img
                  src={photoPreviewUrl}
                  alt="Completed field"
                  className="h-40 w-full rounded-xl object-cover border border-[#1B4D3E]"
                />
              ) : null}
            </div>

            {/* Diesel Fill Log */}
            <div className="rounded-xl border border-[#1B4D3E]/30 bg-[#F2FBF7] p-3 space-y-2">
              <span className="text-xs font-bold text-[#091712] flex items-center gap-1.5">
                <Fuel className="h-4 w-4 text-[#1B4D3E]" />
                Diesel Fill Against Machine & Job (Optional)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="number"
                  step="0.5"
                  placeholder="Liters (e.g. 15)"
                  className="bg-white text-[#091712]"
                  value={dieselLiters}
                  onChange={(e) => setDieselLiters(e.target.value)}
                />
                <Input
                  type="number"
                  step="1"
                  placeholder="Cost in ₹ (e.g. 1425)"
                  className="bg-white text-[#091712]"
                  value={dieselRupees}
                  onChange={(e) => setDieselRupees(e.target.value)}
                />
              </div>
            </div>

            {/* Farmer Confirmation: Signature OR OTP */}
            <div className="space-y-3 pt-2 border-t-2 border-[#CFE2D8]">
              <div className="flex gap-2">
                <Button
                  size="lg"
                  variant={confirmMode === 'signature' ? 'primary' : 'secondary'}
                  className="flex-1"
                  onClick={() => setConfirmMode('signature')}
                >
                  On-Screen Signature
                </Button>
                <Button
                  size="lg"
                  variant={confirmMode === 'otp' ? 'primary' : 'secondary'}
                  className="flex-1"
                  onClick={() => setConfirmMode('otp')}
                >
                  <KeyRound className="h-4 w-4" />
                  WhatsApp OTP
                </Button>
              </div>

              {confirmMode === 'signature' ? (
                <SignaturePad value={signatureDataUrl} onChange={setSignatureDataUrl} />
              ) : (
                <div className="space-y-2 rounded-xl border border-[#1B4D3E] bg-[#F2FBF7] p-3">
                  <Button
                    size="md"
                    variant="amber"
                    className="w-full"
                    onClick={() => saveDraftAndSendOtpMutation.mutate()}
                    disabled={saveDraftAndSendOtpMutation.isPending}
                  >
                    Send 4-Digit Hindi OTP (Simulate)
                  </Button>
                  {generatedOtpDemo ? (
                    <p className="text-xs font-bold text-[#78350F]">
                      Demo simulated OTP delivered: {generatedOtpDemo} (expires in 15 min)
                    </p>
                  ) : null}
                  <Input
                    maxLength={4}
                    placeholder="Enter 4-digit farmer OTP"
                    className="min-h-[52px] bg-white text-[#091712] text-center text-xl font-bold tracking-widest"
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value)}
                  />
                </div>
              )}
            </div>

            {/* Dispute toggle */}
            <label className="flex items-center gap-2 text-sm font-semibold text-[#091712]">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[#D97706]"
                checked={disputeFlag}
                onChange={(e) => setDisputeFlag(e.target.checked)}
              />
              Farmer disputes area or hours (send to Manager Review)
            </label>
            {disputeFlag ? (
              <Input
                placeholder="Dispute note..."
                className="border-2 border-red-600 bg-white text-[#091712]"
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
              />
            ) : null}

            <Button
              size="lg"
              variant="primary"
              className="w-full"
              onClick={() => submitJobCardMutation.mutate()}
              disabled={submitJobCardMutation.isPending}
            >
              <CheckCircle2 className="h-5 w-5" />
              {disputeFlag || Number(stuckMinutes) > 0
                ? 'Submit for Manager Review'
                : 'Confirm & Generate Itemised Bill'}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
