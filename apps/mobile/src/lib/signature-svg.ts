function toBase64(input: string): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
  let output = '';
  let i = 0;
  while (i < input.length) {
    const c1 = input.charCodeAt(i++);
    const c2 = input.charCodeAt(i++);
    const c3 = input.charCodeAt(i++);
    const e1 = c1 >> 2;
    const e2 = ((c1 & 3) << 4) | (c2 >> 4);
    let e3 = ((c2 & 15) << 2) | (c3 >> 6);
    let e4 = c3 & 63;
    if (Number.isNaN(c2)) {
      e3 = 64;
      e4 = 64;
    } else if (Number.isNaN(c3)) {
      e4 = 64;
    }
    output += chars.charAt(e1) + chars.charAt(e2) + chars.charAt(e3) + chars.charAt(e4);
  }
  return output;
}

export function buildSignatureDataUrl(paths: string[]): string | null {
  if (paths.length === 0) return null;
  const pathTags = paths
    .map(
      (d) =>
        `<path d="${d}" stroke="#091712" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    )
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="160" viewBox="0 0 340 160"><rect width="340" height="160" fill="#ffffff"/>${pathTags}</svg>`;
  return `data:image/svg+xml;base64,${toBase64(svg)}`;
}
