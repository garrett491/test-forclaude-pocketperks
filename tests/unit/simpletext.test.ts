import { describe, it, expect } from 'vitest';
import { renderSimpleText } from '../../src/lib/simpletext';
import { resolvePlans, limitLines, promoLive, DEFAULT_PLANS } from '../../src/lib/plans';

describe('renderSimpleText', () => {
  it('turns headings, paragraphs and bullets into HTML', () => {
    const html = renderSimpleText('## Cookies\nOne cookie.\nSecond line.\n\n- first\n- second\n\nAfter.');
    expect(html).toBe('<h2>Cookies</h2>\n<p>One cookie.<br>Second line.</p>\n<ul><li>first</li><li>second</li></ul>\n<p>After.</p>');
  });

  it('links addresses and written links, but only safe ones', () => {
    const html = renderSimpleText('Email hello@pocketperks.com or see https://example.com/a. [Terms](/terms) [x](javascript:alert(1))');
    expect(html).toContain('<a href="mailto:hello@pocketperks.com">hello@pocketperks.com</a>');
    expect(html).toContain('<a href="https://example.com/a" rel="noopener noreferrer">https://example.com/a</a>.');
    expect(html).toContain('<a href="/terms">Terms</a>');
    expect(html).not.toContain('href="javascript');
  });

  it('never lets typed text become markup', () => {
    const html = renderSimpleText('<script>alert(1)</script>\n## <img src=x onerror=alert(1)>\n- "quoted" & <b>');
    expect(html).not.toMatch(/<script|<img|<b>/);
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&quot;quoted&quot; &amp; &lt;b&gt;');
  });

  it('is empty for empty input', () => {
    expect(renderSimpleText('   \n ')).toBe('');
    expect(renderSimpleText(null)).toBe('');
  });
});

describe('plans', () => {
  it('falls back to the original plans when nothing is saved', () => {
    expect(resolvePlans(undefined)).toEqual(DEFAULT_PLANS);
  });

  it('keeps edits, and ignores nonsense limits', () => {
    const plans = resolvePlans({ tiers: [{ key: 'premium', price: '$99', gallery_limit: 25, deal_limit: -3 }, { key: 'bogus', name: 'x' }] });
    const premium = plans.tiers.find((t) => t.key === 'premium')!;
    expect(premium.price).toBe('$99');
    expect(premium.gallery_limit).toBe(25);
    expect(premium.deal_limit).toBe(3);
    expect(plans.tiers.map((t) => t.key)).toEqual(['standard', 'pro', 'premium']);
  });

  it('writes the limit lines from the limits', () => {
    expect(limitLines(DEFAULT_PLANS.tiers[0])).toEqual(['Up to 2 live deals at a time', '1 photo in your page’s gallery']);
  });

  it('shows a promotion only until it ends', () => {
    const plans = resolvePlans({ promo: { text: 'First month free', ends_at: '2026-10-01T04:00:00Z' } });
    expect(promoLive(plans, new Date('2026-09-30T12:00:00Z'))).toBe(true);
    expect(promoLive(plans, new Date('2026-10-02T12:00:00Z'))).toBe(false);
  });
});
