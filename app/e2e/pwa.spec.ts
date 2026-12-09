import { expect, test } from '@playwright/test';

// The service worker and manifest must stay inside /gridschool/next/ and never touch the live app's caches.
test.describe('offline support', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'checked once, in Chromium');

  test('the worker is scoped to /gridschool/next/ and uses gsnext-* caches only', async ({ page, baseURL }) => {
    // a cache the live app would own must survive the new worker's clean-up
    await page.goto('./');
    await page.evaluate(async () => {
      await caches.open('gridschool-v55');
    });
    const info = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      // let install and activate finish
      await new Promise((r) => setTimeout(r, 300));
      return { scope: reg.scope, keys: await caches.keys() };
    });
    expect(info.scope).toBe(baseURL);
    expect(new URL(info.scope).pathname).toBe('/gridschool/next/');
    const own = info.keys.filter((k) => k !== 'gridschool-v55');
    expect(own.length).toBeGreaterThan(0);
    for (const k of own) expect(k).toMatch(/^gsnext-[0-9a-f]{12}$/);
    expect(info.keys).toContain('gridschool-v55');
  });

  test('the worker cannot be registered for the live app’s scope', async ({ page }) => {
    await page.goto('./');
    const error = await page.evaluate(async () => {
      try {
        await navigator.serviceWorker.register('/gridschool/next/sw.js', { scope: '/gridschool/' });
        return 'registered';
      } catch (e) {
        return (e as Error).name;
      }
    });
    expect(error).toBe('SecurityError');
  });

  test('the manifest is scoped to /gridschool/next/', async ({ page, request }) => {
    await page.goto('./');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBe('/gridschool/next/manifest.webmanifest');
    const res = await request.get(href ?? '');
    expect(res.ok()).toBe(true);
    const m = (await res.json()) as { scope: string; start_url: string; id: string };
    const abs = (u: string) => new URL(u, res.url()).pathname;
    expect(abs(m.scope)).toBe('/gridschool/next/');
    expect(abs(m.start_url)).toBe('/gridschool/next/');
    expect(abs(m.id)).toBe('/gridschool/next/');
  });

  test('opens offline after the first visit', async ({ page, context }) => {
    await page.goto('./#/today');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      await new Promise((r) => setTimeout(r, 300));
    });
    await page.reload(); // now controlled by the worker
    await context.setOffline(true);
    await page.reload();
    // Today's title is a greeting; with no progress yet it reads "Welcome!"
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome!' })).toBeVisible();
    await page.goto('./#/learn');
    await expect(page.getByRole('heading', { level: 1, name: 'Your path' })).toBeVisible();
    await context.setOffline(false);
  });
});
