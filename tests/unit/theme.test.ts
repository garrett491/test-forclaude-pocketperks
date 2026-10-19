import { describe, it, expect } from 'vitest';
import { themeCss, resolveTheme } from '../../src/lib/theme';

describe('themeCss', () => {
  it('writes nothing when nothing has been changed, so the site looks exactly as built', () => {
    expect(themeCss(resolveTheme({}))).toBe('');
    expect(themeCss(resolveTheme(undefined))).toBe('');
  });

  it('writes only what changed, with enough weight to beat the built-in styles', () => {
    const css = themeCss(resolveTheme({ page_bg: 'green-500', density: 'roomy' }));
    expect(css.startsWith(':root:root {')).toBe(true);
    expect(css).toContain('--pp-bg: #56A837;');
    expect(css).toContain('--pp-space-4: 1.180rem;');
    expect(css).not.toContain('--pp-text-sm');
    expect(css).not.toContain('--pp-footer-bg');
  });

  it('scales text sizes when the text size changes', () => {
    const css = themeCss(resolveTheme({ text_scale: 110 }));
    expect(css).toContain('--pp-text-base: 1.100rem;');
  });
});
