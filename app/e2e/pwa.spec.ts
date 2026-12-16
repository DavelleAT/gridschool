import { expect, test } from '@playwright/test';
import { manifestIdentity, type ManifestLike } from './manifest-identity';

// Offline support since the switch (plan step 8): the app's worker is /gridschool/sw.js (the old app's address), it
// keeps gsapp-* caches, deletes the old app's gridschool-* ones, and never touches any other cache on the origin.
// The manifest keeps the old app's identity, so installed apps update in place. (The switch itself, with the old
// app, its worker and a rollback, is switch.spec.ts.)
test.describe('offline support', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'checked once, in Chromium');

  test('the worker is scoped to /gridschool/, keeps gsapp-* caches, clears the old app’s and nobody else’s', async ({
    page,
    baseURL,
  }) => {
    // the old app's cache goes; another site's on the origin, and the retired preview's, stay
    await page.goto('./');
    await page.evaluate(async () => {
      await caches.open('gridschool-v55');
      await caches.open('other-site-cache');
      await caches.open('gsnext-0123456789ab');
    });
    await page.reload();
    const info = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller)
        await new Promise((resolve) => {
          navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
        });
      return { scope: reg.scope, keys: await caches.keys() };
    });
    expect(info.scope).toBe(baseURL);
    expect(new URL(info.scope).pathname).toBe('/gridschool/');
    expect(info.keys).not.toContain('gridschool-v55');
    expect(info.keys).toContain('other-site-cache');
    expect(info.keys).toContain('gsnext-0123456789ab');
    const own = info.keys.filter((k) => k.startsWith('gsapp-'));
    expect(own).toHaveLength(1);
    expect(own[0]).toMatch(/^gsapp-[0-9a-f]{12}$/);
  });

  test('the manifest keeps the old app’s id, start and scope (installed apps update in place)', async ({
    page,
    request,
  }) => {
    await page.goto('./');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBe('/gridschool/manifest.webmanifest');
    const res = await request.get(href ?? '');
    expect(res.ok()).toBe(true);
    const m = (await res.json()) as ManifestLike & { name: string };
    // the live manifest (legacy-v55) has no id: its id is its start URL, https://<host>/gridschool/. An explicit id
    // resolves against the start URL's ORIGIN, so "./" would be https://<host>/, another app to Chrome (review B1).
    const me = manifestIdentity(m, res.url());
    const root = new URL('/gridschool/', res.url()).href;
    expect(me).toEqual({ id: root, start: root, scope: root, short: 'Gridschool', explicitId: false });
    expect(m.short_name).toBe('Gridschool');
    expect(m.name).toBe('Gridschool: learn sudoku techniques');
  });

  test('unlisted downloads and query variants never enter the offline cache', async ({ page }) => {
    await page.goto('./');
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const urls = await page.evaluate(async () => {
      const paths = ['icons/og-v2.png', 'manifest.webmanifest?other=1'];
      for (const path of paths) if (!(await fetch(path)).ok) throw new Error(path);
      const keys = await caches.keys();
      const cache = await caches.open(keys.find((k) => k.startsWith('gsapp-')) ?? 'missing');
      return (await cache.keys()).map((req) => req.url);
    });
    expect(urls.some((url) => url.endsWith('manifest.webmanifest'))).toBe(true);
    expect(urls.filter((url) => /og-v2|other=1/.test(url))).toEqual([]);
  });
  test('opens offline after the first visit', async ({ page, context }) => {
    await page.goto('./#/today');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller)
        await new Promise((resolve) => {
          navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
        });
    });
    await page.reload(); // now controlled by the worker
    await context.setOffline(true);
    await page.reload();
    // Today's title is the date (the Alive direction)
    await expect(
      page.getByRole('heading', { level: 1, name: /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, [A-Z][a-z]+ \d+$/ }),
    ).toBeVisible();
    await page.goto('./#/learn');
    await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
    await context.setOffline(false);
  });

  test('the link preview card is there, and not kept offline', async ({ page, request }) => {
    await page.goto('./');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      'https://davelleat.github.io/gridschool/icons/og-v2.png',
    );
    expect((await request.get('icons/og-v2.png')).ok()).toBe(true);
    const sw = await (await request.get('sw.js')).text();
    expect(sw).not.toMatch(/UiGallery|TokensPage/);
    expect(sw).not.toContain('og-v2.png');
    expect(sw).not.toContain('"next/');
  });
});

test.describe('missing downloads', () => {
  test.use({ serviceWorkers: 'block' });
  for (const lesson of [true, false]) {
    test(lesson ? 'retry a lesson download' : 'retry a puzzle download', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const file = lesson ? /\/scan-[^/]+\.js$/ : /\/play-library-[^/]+\.js$/;
      await page.route(file, (r) => r.abort());
      await page.goto(lesson ? './#/learn/scan/watch' : './#/play');
      if (!lesson) await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
      const retry = page.getByRole('button', { name: 'Try again' });
      await expect(retry).toBeVisible();
      await page.unroute(file);
      await retry.click();
      if (!lesson) await page.getByRole('button', { name: 'Keep playing' }).click();
      await expect(page.locator('.board').first()).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
});
