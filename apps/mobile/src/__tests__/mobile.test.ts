import { describe, expect, it } from 'vitest';
import { buildSignatureDataUrl } from '../lib/signature-svg';
import { base64ToUint8Array, formatMobileError, isRealNetworkError } from '../lib/sync-utils';
import { extractVoiceError, planVoiceFormPrefill } from '../lib/voice-assistant';

describe('@dharti/mobile operator helpers', () => {
  it('encodes SVG paths into a valid base64 image data URL', () => {
    expect(buildSignatureDataUrl([])).toBeNull();
    const url = buildSignatureDataUrl(['M 10 10 L 50 50']);
    expect(url).toMatch(/^data:image\/svg\+xml;base64,/);
  });

  it('decodes base64 photo payloads cleanly into Uint8Array without fetch()', () => {
    const png1x1Base64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const bytes = base64ToUint8Array(png1x1Base64);
    expect(bytes[0]).toBe(0x89);
    expect(bytes[1]).toBe(0x50);
    expect(bytes[2]).toBe(0x4e);
    expect(bytes[3]).toBe(0x47);
  });

  it('distinguishes real network failures from Supabase/Postgres/Storage errors', () => {
    expect(isRealNetworkError(new TypeError('Network request failed'))).toBe(true);
    expect(isRealNetworkError({ code: '42501', message: 'row-level security violation' })).toBe(
      false,
    );
    expect(isRealNetworkError({ statusCode: '403', message: 'new row violates policy' })).toBe(
      false,
    );
    expect(formatMobileError({ code: '42501', message: 'RLS blocked' })).toBe(
      '[42501] RLS blocked',
    );
  });

  it('prefills only valid owned fields and available slots without mutating unknown values', () => {
    const knownField = '11111111-1111-4111-8111-111111111111';
    const foreignField = '22222222-2222-4222-8222-222222222222';
    const now = new Date('2026-12-27T07:30:00+05:30');

    const plan = planVoiceFormPrefill(
      {
        transcript: 'Kal subah 10 baje tractor chahiye',
        service_type: 'tractor_rotavator',
        requested_date: '2026-12-28',
        preferred_time_slot: '09:00 - 12:00',
        field_id: foreignField,
        reply: 'Form filled.',
      },
      [knownField],
      [
        { label: '06:00 - 09:00', available: true },
        { label: '09:00 - 12:00', available: true },
      ],
      '2026-12-28',
      now,
    );

    expect(plan.nextServiceType).toBe('tractor_rotavator');
    expect(plan.nextDate).toBe('2026-12-28');
    expect(plan.nextFieldId).toBeUndefined();
    expect(plan.nextSlot).toBe('09:00 - 12:00');
    expect(plan.slotUnavailable).toBe(false);
  });

  it('detects offline fetch error vs HTTP error cleanly in voice assistant helper', async () => {
    const offline = await extractVoiceError(new TypeError('Network request failed'), 'en');
    expect(offline.isOffline).toBe(true);
    expect(offline.message).toContain('manual booking form');

    const rateLimited = await extractVoiceError(
      {
        name: 'FunctionsHttpError',
        message: 'Edge Function returned a non-2xx status code',
        context: { json: async () => ({ error: 'Too many voice requests.' }) },
      },
      'en',
    );
    expect(rateLimited.isOffline).toBe(false);
    expect(rateLimited.message).toBe('Too many voice requests.');
  });
});
