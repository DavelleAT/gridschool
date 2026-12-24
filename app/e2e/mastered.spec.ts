// Mastered: the skill's name, its pattern, its level with the next skill lit, and one way on.
import { expect, test } from '@playwright/test';
import { GROUPS, S, T } from '../src/engine';
import { MASTERED, SIZES, fits, lesson, noConsoleErrors, open, readSave } from './stage-screens';

noConsoleErrors();

test.describe('it fits', () => {
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || (viewport?.width ?? 0) > 900,
    'the sizes are set here: once is enough',
  );
  for (const [w, h] of [...SIZES, [667, 375], [568, 320]] as const)
    for (const theme of ['light', 'dark'] as const)
      test(`${String(w)}x${String(h)} ${theme}: the name whole, its pattern, and the way on`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h });
        // the longest name, and one in no level
        for (const id of ['nakedsubset', 'hiddensingle', 'xyzwing', 'corner']) {
          await open(page, `learn/${id}/mastered`, theme, (s) => {
            lesson(s, id, MASTERED);
          });
          await fits(page, id);
          const cut = await page.evaluate(() => {
            const title = document.querySelector('#screen-title');
            const pic = document.querySelector('.mastered-pic svg')?.getBoundingClientRect();
            const r = title?.getBoundingClientRect();
            const close = document.querySelector('.ui-stage-top')?.getBoundingClientRect();
            return {
              wide: (title?.scrollWidth ?? 0) - (title?.clientWidth ?? 0),
              over: !r || r.left < 0 || r.right > innerWidth || r.top < (close?.top ?? 0),
              pic: pic?.width ?? 0,
            };
          });
          expect(cut.wide, `${id}: the name isn't cut`).toBeLessThanOrEqual(1);
          expect(cut.over, `${id}: the name is on screen`).toBe(false);
          expect(cut.pic, `${id}: the pattern shows`).toBeGreaterThan(60);
        }
      });
});

test('one way on: the next skill, passing over ones already mastered (D11, C13)', async ({ page }) => {
  await open(page, 'learn/nakedsubset/mastered', 'light', (s) => {
    for (const id of ['nakedsubset', 'hiddensubset']) lesson(s, id, MASTERED);
  });
  await expect(page.locator('.stage-buttons a')).toHaveCount(1);
  await page.getByRole('link', { name: 'Next: Pointing pairs' }).click();
  await expect(page).toHaveURL(/#\/learn\/pointing$/);
});

test('with every skill mastered the way on is Today', async ({ page }) => {
  await open(page, 'learn/er/mastered', 'dark', (s) => {
    for (const id of Object.keys(s.learn.lessons)) lesson(s, id, MASTERED);
  });
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(page).toHaveURL(/#\/today$/);
});

test('its level says which skills are mastered and which is next, in words too; the next one is lit', async ({
  page,
}) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await open(page, 'learn/xwing/mastered', 'light', (s) => {
    for (const id of ['strong', 'xwing']) lesson(s, id, MASTERED);
  });
  const [level, , skills = []] = GROUPS.find((g) => g[2].includes(S.XWING)) ?? [];
  const items = page.getByRole('list', { name: String(level) }).getByRole('listitem');
  await expect(items).toHaveCount(skills.length);
  await expect(page.locator('.mastered-level .is-mastered')).toHaveCount(2);
  await expect(page.locator('.mastered-level .is-next .sr-only')).toHaveText(`${T[S.SKYSCRAPER]?.name ?? ''}, next`);
  // Corner notes is in no level
  await open(page, 'learn/corner/mastered', 'light', (s) => {
    lesson(s, 'corner', MASTERED);
  });
  await expect(page.locator('.mastered-level')).toHaveCount(0);
});

test('the pattern draws itself the first time only, and the first time is spent once it’s seen', async ({ page }) => {
  await open(page, 'learn/xwing/mastered', 'light', (s) => {
    lesson(s, 'xwing', { ...MASTERED, cheer: true });
  });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^You’ve mastered X-\u2060?Wing\.$/);
  await expect.poll(async () => (await readSave(page)).learn.lessons.xwing?.cheer ?? false).toBe(false);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await expect(page.locator('.mastered-pic svg')).toBeVisible();
  const running = await page
    .locator('.mastered-pic')
    .evaluate((e) => e.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length);
  expect(running).toBe(0);
});
