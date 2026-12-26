import { describe, expect, it } from 'vitest';
import { buildSignatureDataUrl } from '../lib/signature-svg';
import { base64ToUint8Array, formatMobileError, isRealNetworkError } from '../lib/sync-utils';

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
});
