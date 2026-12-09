import { describe, expect, it } from 'vitest';
import { needsIosInstallHelp } from './install';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const base = { userAgent: IPHONE, platform: 'iPhone', maxTouchPoints: 5, displayStandalone: false };

describe('needsIosInstallHelp (hunt B8)', () => {
  it('an iPhone browser: yes', () => {
    expect(needsIosInstallHelp(base)).toBe(true);
  });
  it('an iPad that says it is a Mac with touch: yes', () => {
    expect(needsIosInstallHelp({ ...base, userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel' })).toBe(true);
  });
  it('inside the installed app: no', () => {
    expect(needsIosInstallHelp({ ...base, standalone: true })).toBe(false);
    expect(needsIosInstallHelp({ ...base, displayStandalone: true })).toBe(false);
  });
  it('a laptop or an Android phone: no', () => {
    expect(
      needsIosInstallHelp({ ...base, userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 0 }),
    ).toBe(false);
    expect(
      needsIosInstallHelp({ ...base, userAgent: 'Mozilla/5.0 (Linux; Android 14)', platform: 'Linux armv8l' }),
    ).toBe(false);
  });
});
