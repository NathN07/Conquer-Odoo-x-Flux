const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').replace(/[^A-Za-z0-9+/=]/g, '');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const byteLength = (clean.length * 3) / 4 - padding;
  const bytes = new Uint8Array(byteLength);

  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const e1 = BASE64_CHARS.indexOf(clean[i] ?? 'A');
    const e2 = BASE64_CHARS.indexOf(clean[i + 1] ?? 'A');
    const e3 = BASE64_CHARS.indexOf(clean[i + 2] ?? '=');
    const e4 = BASE64_CHARS.indexOf(clean[i + 3] ?? '=');

    const n = (e1 << 18) | (e2 << 12) | ((e3 === -1 ? 0 : e3) << 6) | (e4 === -1 ? 0 : e4);
    if (p < byteLength) bytes[p++] = (n >> 16) & 255;
    if (p < byteLength && clean[i + 2] !== '=') bytes[p++] = (n >> 8) & 255;
    if (p < byteLength && clean[i + 3] !== '=') bytes[p++] = n & 255;
  }
  return bytes;
}

export function isRealNetworkError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {
    name?: string;
    message?: string;
    code?: string;
    status?: number;
    statusCode?: number | string;
  };
  // Any Supabase / Postgres / Storage HTTP error means the phone IS online and reached the server
  if (e.code || e.status || e.statusCode) {
    return false;
  }
  const msg = (e.message ?? '').toLowerCase();
  return (
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('network error') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('unable to resolve host') ||
    e.name === 'AbortError'
  );
}

export function formatMobileError(err: unknown): string {
  if (!err || typeof err !== 'object') return String(err || 'Unknown error');
  const e = err as { code?: string; message?: string; details?: string; hint?: string };
  const parts = [e.message, e.details, e.hint].filter(Boolean);
  const text = parts.join(' — ') || 'Request failed';
  return e.code ? `[${e.code}] ${text}` : text;
}
