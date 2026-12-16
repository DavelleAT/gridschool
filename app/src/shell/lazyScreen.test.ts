import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadWhenOnline } from './lazyScreen';

const setOnline = (on: boolean) => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(on);
};

describe('a screen whose code fails to load offline (CI offline test, 12/9)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('waits for the connection and tries again, instead of failing for good', async () => {
    setOnline(false);
    const mod = { default: () => null };
    const load = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'))
      .mockResolvedValue(mod);
    const p = loadWhenOnline(load)();
    await new Promise((r) => setTimeout(r, 10));
    expect(load).toHaveBeenCalledTimes(1);
    setOnline(true);
    window.dispatchEvent(new Event('online'));
    await expect(p).resolves.toBe(mod);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('gives a stalled download a way out', async () => {
    vi.useFakeTimers();
    try {
      setOnline(true);
      const pending = loadWhenOnline(() => new Promise<never>(() => {}))();
      const failed = expect(pending).rejects.toThrow(/Failed to fetch/);
      await vi.advanceTimersByTimeAsync(20000);
      await failed;
    } finally {
      vi.useRealTimers();
    }
  });
  it('online, a failed load is a real error (the error screen shows)', async () => {
    setOnline(true);
    const load = vi.fn().mockRejectedValue(new TypeError('Failed to fetch dynamically imported module'));
    await expect(loadWhenOnline(load)()).rejects.toThrow(/Failed to fetch/);
  });
});
