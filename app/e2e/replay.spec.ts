// Mastered's board replay, in the browser: every skill's replay plays and ends on a stamp (reduced motion: the
// still frames), and with motion on it takes 2 to 4 seconds and only transform and opacity move.
import { expect, test, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';
import { IDS, N } from '../src/engine';

async function open(page: Page, id: string, reduced: boolean) {
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await page.goto('./');
  await page.waitForFunction(() => !!localStorage.getItem('gsnext.save'));
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1);
  s.app.welcomed = true;
  Object.assign(s.learn.lessons[id] ?? {}, { mastered: true, passed: true, applyDone: ['x'] });
  s.rev += 1;
  await page.evaluate((j) => {
    localStorage.setItem('gsnext.save', j);
  }, JSON.stringify(s));
  await page.goto('about:blank');
  await page.goto(`./#/learn/${id}/mastered`);
  await page.locator('#screen-title').waitFor({ state: 'attached' });
}

test('every skill replays and ends on its stamp (still frames)', async ({ page }, info) => {
  test.skip(!/chromium-phone|webkit-phone/.test(info.project.name), 'one phone per engine is enough');
  test.setTimeout(150_000);
  for (let t = 0; t < N; t++) {
    const id = IDS[t] ?? '';
    await open(page, id, true);
    await expect(page.locator('.mst-replay .rp.is-stamped'), id).toBeVisible({ timeout: 8000 });
    await expect(page.locator('.mst-replay .rp-stamp'), id).toHaveCount(1);
    // the explanation and the shelf are there, and the buttons work from the start
    await expect(page.locator('.mst-lead'), id).not.toBeEmpty();
    // (Corner and Center marks are a side branch, in no level, so they have no shelf)
    if (id !== 'corner' && id !== 'center') await expect(page.locator('.mst-shelf-row li.is-this'), id).toHaveCount(1);
  }
});

test('with motion on a replay takes 2 to 4 seconds, and the fills and lines are layers that fade', async ({
  page,
}, info) => {
  test.skip(!/chromium-phone/.test(info.project.name), 'timing on one engine');
  await open(page, 'xwing', false);
  const t0 = Date.now();
  await expect(page.locator('.mst-replay .rp.is-stamped')).toBeVisible({ timeout: 6000 });
  const took = Date.now() - t0;
  expect(took).toBeGreaterThan(1500);
  expect(took).toBeLessThan(4600);
  // nothing in the board animates a layout property
  const bad = await page.evaluate(() =>
    document
      .getAnimations()
      .flatMap((a) => (a.effect as KeyframeEffect | null)?.getKeyframes() ?? [])
      .flatMap((k) => Object.keys(k))
      .filter((p) => /^(width|height|top|left|right|bottom|margin|padding|fontSize)/.test(p)),
  );
  expect(bad).toEqual([]);
});
