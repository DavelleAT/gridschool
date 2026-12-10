// Readability and design fixes (full review, section 2: D rows). Each test names its row.
import { expect, test, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';
import { S } from '../src/engine';
import { roundOn } from './round-end';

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

test('D6: a yes-or-no question has two equal buttons, so the look never hints the answer', async ({ page }) => {
  await open(page, 'learn/strong/practice', 'light', (s) => {
    Object.assign(s.learn.lessons.strong ?? {}, { warm: true });
    s.learn.sessions['drill:strong:drill'] = roundOn(S.STRONG, 'spot');
  });
  const yes = page.getByRole('button', { name: 'Yes', exact: true });
  const no = page.getByRole('button', { name: 'No', exact: true });
  await expect(yes).toBeVisible();
  expect(await yes.getAttribute('class')).toBe(await no.getAttribute('class'));
  const bg = (l: typeof yes) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await bg(yes)).toBe(await bg(no));
});
