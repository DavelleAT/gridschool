// Readability and design fixes (full review, section 2: D rows). Each test names its row.
import { expect, test, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';
import { finishedRound } from './round-end';

type Save = SaveV1;

test.beforeEach(({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  (page as Page & { errors: string[] }).errors = errors;
});
test.afterEach(({ page }) => {
  expect((page as Page & { errors: string[] }).errors, 'console errors').toEqual([]);
});

const readSave = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as Save);

/** Opens the app once (it writes a fresh save), changes the save, then opens the route. */
async function open(page: Page, route: string, theme: 'light' | 'dark' = 'light', mutate?: (s: Save) => void) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.waitForFunction(() => !!localStorage.getItem('gsnext.save'));
  const s = await readSave(page);
  s.settings.theme = theme;
  s.app.welcomed = true;
  mutate?.(s);
  s.rev += 1;
  await page.evaluate(
    ([json, th]) => {
      localStorage.setItem('gsnext.save', json);
      localStorage.setItem('gsnext.theme', th);
    },
    [JSON.stringify(s), theme] as const,
  );
  await page.goto('about:blank');
  await page.goto('./#/' + route);
}

test('D12: Settings is one gear, on Today, at every size; Learn and Play have none (round 6)', async ({ page }) => {
  for (const [width, height] of [
    [1280, 800],
    [402, 874],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const [route, gears] of [
      ['today', 1],
      ['learn', 0],
      ['play', 0],
    ] as const) {
      await open(page, route);
      await expect(page.locator('#screen-title')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Settings' }).locator('visible=true')).toHaveCount(gears);
    }
    // from Play or Learn: Today's tab, then its gear
    await page.locator('.tabbar').getByRole('link', { name: 'Today' }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  }
});

for (const vp of [
  { width: 402, height: 874 },
  { width: 375, height: 667 },
]) {
  test.describe(`D13 at ${String(vp.width)}x${String(vp.height)}`, () => {
    test.use({ viewport: vp });
    test('Practice round end: the headline takes two lines at most', async ({ page }) => {
      await open(page, 'learn/hiddensingle/practice', 'light', (s) => {
        for (const id of ['scan', 'corner', 'nakedsingle', 'hiddensingle'])
          Object.assign(s.learn.lessons[id] ?? {}, { learned: true, drilled: true });
        s.learn.sessions['drill:hiddensingle:drill'] = finishedRound([
          'first',
          'first',
          'later',
          'first',
          'first',
          'first',
        ]);
      });
      const title = page.getByRole('heading', { level: 1, name: '5 of 6 right first time.' });
      await expect(title).toBeVisible();
      const lines = await title.evaluate((e) => e.clientHeight / parseFloat(getComputedStyle(e).lineHeight));
      expect(lines).toBeLessThan(2.5);
    });
  });
}
