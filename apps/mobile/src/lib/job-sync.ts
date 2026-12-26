import { File } from 'expo-file-system';
import { removeOfflineJobByBooking, type OfflineJobPayload } from './offline-queue';
import { supabase } from './supabase';
import { base64ToUint8Array, formatMobileError } from './sync-utils';

export { isRealNetworkError, formatMobileError } from './sync-utils';

export async function uploadFieldPhotoMobile(
  bookingId: string,
  localUri: string | null,
  base64?: string | null,
): Promise<string | null> {
  if (!supabase) throw new Error('Supabase not configured');
  if (!localUri && !base64) return null;

  let bytes: Uint8Array;
  if (base64) {
    bytes = base64ToUint8Array(base64);
  } else if (localUri) {
    const file = new File(localUri);
    if (!file.exists) {
      throw new Error(
        'Cached photo file no longer exists on phone. Please re-attach the field photo and submit again.',
      );
    }
    const buf = await file.arrayBuffer();
    bytes = new Uint8Array(buf);
  } else {
    return null;
  }

  const ext = localUri?.split('.').pop()?.split('?')[0]?.toLowerCase() || 'jpg';
  const safeExt = ext === 'png' ? 'png' : 'jpg';
  const path = `${bookingId}/field-photo.${safeExt}`;

  const { error } = await supabase.storage.from('job-photos').upload(path, bytes, {
    contentType: safeExt === 'png' ? 'image/png' : 'image/jpeg',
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
  if (payload.localPhotoUri || payload.localPhotoBase64) {
    photoPath = await uploadFieldPhotoMobile(
      payload.bookingId,
      payload.localPhotoUri,
      payload.localPhotoBase64,
    );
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
    const { error: dieselErr } = await supabase.from('diesel_logs').upsert(
      {
        machine_id: payload.machineId,
        job_card_id: jc.id,
        operator_id: payload.operatorId,
        liters: payload.dieselLiters,
        cost_paise: payload.dieselCostPaise ?? 0,
        offline_client_id: `diesel-${payload.bookingId}`,
        notes: `Mobile field diesel log (${syncedFromOffline ? 'offline sync' : 'live'})`,
      },
      { onConflict: 'offline_client_id', ignoreDuplicates: true },
    );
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
): Promise<{ synced: number; failed: number; errors: string[] }> {
  let synced = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const item of items) {
    try {
      await submitJobCardLive(item, true);
      removeOfflineJobByBooking(item.bookingId);
      synced += 1;
    } catch (err) {
      failed += 1;
      errors.push(formatMobileError(err));
    }
  }
  return { synced, failed, errors };
}
