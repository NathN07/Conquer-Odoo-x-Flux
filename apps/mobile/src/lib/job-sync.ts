import { removeOfflineJob, type OfflineJobPayload } from './offline-queue';
import { supabase } from './supabase';

export async function uploadFieldPhotoMobile(bookingId: string, localUri: string): Promise<string> {
  if (!supabase) throw new Error('Supabase not configured');
  const response = await fetch(localUri);
  const arrayBuffer = await response.arrayBuffer();
  const ext = localUri.split('.').pop()?.split('?')[0] || 'jpg';
  const path = `${bookingId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('job-photos').upload(path, arrayBuffer, {
    contentType: ext.toLowerCase() === 'png' ? 'image/png' : 'image/jpeg',
    upsert: true,
  });
  if (error) throw error;
  return path;
}

export async function submitJobCardLive(
  payload: OfflineJobPayload,
  syncedFromOffline = false,
): Promise<'billed' | 'review'> {
  if (!supabase) throw new Error('Supabase not configured');

  let photoPath: string | null = null;
  if (payload.localPhotoUri) {
    photoPath = await uploadFieldPhotoMobile(payload.bookingId, payload.localPhotoUri);
  }

  const needsReview = payload.disputeFlag || payload.stuckMinutes > 0;
  const { data: jc, error: jcErr } = await supabase
    .from('job_cards')
    .upsert(
      {
        booking_id: payload.bookingId,
        operator_id: payload.operatorId,
        machine_id: payload.machineId,
        hour_meter_start: payload.hourMeterStart,
        hour_meter_end: payload.hourMeterEnd,
        stuck_minutes: payload.stuckMinutes,
        stuck_reason: payload.stuckReason,
        actual_acres: payload.actualAcres,
        photo_url: photoPath,
        confirmation_method: payload.signatureDataUrl ? 'signature' : 'pending',
        farmer_signature_data_url: payload.signatureDataUrl,
        confirmed_at: payload.signatureDataUrl ? new Date().toISOString() : null,
        dispute_flag: payload.disputeFlag,
        dispute_reason: payload.disputeReason,
        manager_review_status: needsReview ? 'pending' : 'not_needed',
        synced_from_offline: syncedFromOffline,
        offline_client_id: payload.offlineClientId,
        status: needsReview ? 'disputed' : 'completed',
      },
      { onConflict: 'booking_id' },
    )
    .select('id')
    .single();

  if (jcErr) throw jcErr;

  if (payload.dieselLiters && payload.dieselLiters > 0) {
    const { error: dieselErr } = await supabase.from('diesel_logs').insert({
      machine_id: payload.machineId,
      job_card_id: jc.id,
      operator_id: payload.operatorId,
      liters: payload.dieselLiters,
      cost_paise: payload.dieselCostPaise ?? 0,
      notes: `Mobile field diesel log (${syncedFromOffline ? 'offline sync' : 'live'})`,
    });
    if (dieselErr) throw dieselErr;
  }

  if (!needsReview) {
    const { error: billErr } = await supabase.rpc('generate_bill_for_job_card', {
      p_job_card_id: jc.id,
    });
    if (billErr) throw billErr;
    return 'billed';
  }

  return 'review';
}

export async function flushOfflineQueue(
  items: OfflineJobPayload[],
): Promise<{ synced: number; failed: number }> {
  let synced = 0;
  let failed = 0;
  for (const item of items) {
    try {
      await submitJobCardLive(item, true);
      removeOfflineJob(item.offlineClientId);
      synced += 1;
    } catch {
      failed += 1;
    }
  }
  return { synced, failed };
}
