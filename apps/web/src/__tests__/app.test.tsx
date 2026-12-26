import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from '../App';

describe('@dharti/web Phase 1 shell', () => {
  it('renders Dharti Agri Rentals shell with canonical non-GST rates', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('Dharti Agri Rentals');
    expect(html).toContain('0% GST');
    expect(html).toContain('Tractor + Rotavator');
    expect(html).toContain('₹1,000');
    expect(html).toContain('₹900');
    expect(html).toContain('₹2,000');
  });
});
