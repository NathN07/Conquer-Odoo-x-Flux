import { type ServiceType, type VoiceAssistantResponse } from '@dharti/shared';
import { formatMobileError, isRealNetworkError } from './sync-utils';

export interface SlotAvailabilityItem {
  label: string;
  available: boolean;
}

export function getTodayIstIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

export function isSlotSelectableIst(
  slotLabel: string,
  available: boolean,
  dateIso: string,
  now: Date = new Date(),
): boolean {
  if (!available) return false;
  const todayIst = getTodayIstIso(now);
  if (dateIso < todayIst) return false;
  if (dateIso > todayIst) return true;
  const slotStartHour = Number(slotLabel.slice(0, 2));
  const nowIstHour = Number(
    now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }),
  );
  return slotStartHour > nowIstHour;
}

export interface VoicePrefillPlan {
  nextServiceType?: ServiceType;
  nextFieldId?: string;
  nextDate?: string;
  nextSlot?: string;
  clearSlot: boolean;
  slotUnavailable: boolean;
}

export function planVoiceFormPrefill(
  result: VoiceAssistantResponse,
  knownFieldIds: string[],
  slotsForTarget: SlotAvailabilityItem[],
  targetDateIso: string,
  now: Date = new Date(),
): VoicePrefillPlan {
  const todayIst = getTodayIstIso(now);
  const nextServiceType = result.service_type ?? undefined;
  const nextFieldId =
    result.field_id && knownFieldIds.includes(result.field_id) ? result.field_id : undefined;
  const nextDate =
    result.requested_date && result.requested_date >= todayIst ? result.requested_date : undefined;

  let nextSlot: string | undefined;
  let clearSlot = false;
  let slotUnavailable = false;

  if (result.preferred_time_slot) {
    const match = slotsForTarget.find((s) => s.label === result.preferred_time_slot);
    if (match && isSlotSelectableIst(match.label, match.available, targetDateIso, now)) {
      nextSlot = match.label;
    } else if (slotsForTarget.length > 0) {
      clearSlot = true;
      slotUnavailable = true;
    }
  } else if (nextServiceType || nextDate) {
    // Service or date changed cleanly: reset stale slot choice so farmer picks an active slot
    clearSlot = true;
  }

  return {
    nextServiceType,
    nextFieldId,
    nextDate,
    nextSlot,
    clearSlot,
    slotUnavailable,
  };
}

export async function extractVoiceError(
  err: unknown,
  lang: 'hi' | 'en',
): Promise<{ isOffline: boolean; message: string }> {
  const e = err as {
    name?: string;
    message?: string;
    context?: { json?: () => Promise<Record<string, unknown>> };
  };

  if (e?.name === 'FunctionsFetchError' || isRealNetworkError(err)) {
    return {
      isOffline: true,
      message:
        lang === 'hi'
          ? 'इंटरनेट कनेक्शन नहीं है। वॉइस असिस्टेंट के लिए नेटवर्क ज़रूरी है — नीचे फॉर्म से बुकिंग कर सकते हैं।'
          : 'No internet connection. Voice assistant needs internet — you can still use the manual booking form below.',
    };
  }

  if (e?.context && typeof e.context.json === 'function') {
    try {
      const body = await e.context.json();
      if (typeof body?.error === 'string' && body.error.trim()) {
        return { isOffline: false, message: body.error.trim() };
      }
    } catch {
      // Fallback to generic message formatter
    }
  }

  return {
    isOffline: false,
    message: formatMobileError(err),
  };
}
