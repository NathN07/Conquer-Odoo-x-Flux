import { describe, expect, it } from 'vitest';
import { buildSignatureDataUrl } from '../lib/signature-svg';

describe('@dharti/mobile signature helper', () => {
  it('encodes SVG paths into a valid base64 image data URL', () => {
    expect(buildSignatureDataUrl([])).toBeNull();
    const url = buildSignatureDataUrl(['M 10 10 L 50 50']);
    expect(url).toMatch(/^data:image\/svg\+xml;base64,/);
  });
});
