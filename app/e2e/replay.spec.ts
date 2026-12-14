// Mastered's board replay, in the browser: every skill's replay plays and ends on its outcome (reduced motion: the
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

// the patterns that prove a number; the rest only erase notes (Strong links: ties two squares), so stamp nothing
const STAMPS = ['scan', 'notes', 'nakedsingle', 'hiddensingle', 'corner', 'center'];

test('every skill replays and ends on what its pattern proves (still frames)', async ({ page }, info) => {
  test.skip(!/chromium-phone|webkit-phone/.test(info.project.name), 'one phone per engine is enough');
  test.setTimeout(150_000);
  for (let t = 0; t < N; t++) {
    const id = IDS[t] ?? '';
    await open(page, id, true);
    await expect(page.locator('.mst-replay .rp.is-stamped'), id).toBeVisible({ timeout: 8000 });
    await expect(page.locator('.mst-replay .rp-stamp'), id).toHaveCount(STAMPS.includes(id) ? 1 : 0);
    await expect(page.locator('.mst-replay .rp-ring').first(), id).toBeAttached();
    // the board's name says what was proved; no explanation line and no Replay button
    await expect(page.locator('.mst-replay .rp'), id).toHaveAttribute('aria-label', /, replayed on a board\. .+\./);
    await expect(page.locator('.mst-lead'), id).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Replay' }), id).toHaveCount(0);
    // (Corner and Center marks are a side branch, in no level, so they have no shelf)
    if (id !== 'corner' && id !== 'center') await expect(page.locator('.mst-shelf-row li.is-this'), id).toHaveCount(1);
  }
});

test('the shelf names every skill, wrapping between words only, with no ticks (320, 375, 402)', async ({
  page,
}, info) => {
  test.skip(!/chromium-phone|webkit-phone/.test(info.project.name), 'one phone per engine is enough');
  test.setTimeout(90_000);
  for (const id of ['scan', 'nakedsubset', 'strong', 'xyzwing', 'together']) {
    await page.setViewportSize({ width: 402, height: 874 });
    await open(page, id, true);
    for (const [w, h] of [
      [320, 568],
      [375, 667],
      [402, 874],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      const bad = await page.locator('.mst-name > span').evaluateAll((els) =>
        els.flatMap((e) => {
          const word = e.getBoundingClientRect();
          const column = (e.closest('li') as HTMLElement).getBoundingClientRect();
          // a word on one line, inside its own column (2px of slack each side)
          const ok = e.getClientRects().length === 1 && word.left >= column.left - 2 && word.right <= column.right + 2;
          return ok ? [] : [`${e.textContent ?? ''} ${String(word.width)} in ${String(column.width)}`];
        }),
      );
      expect(bad, `${id} at ${String(w)}`).toEqual([]);
      const tick = await page
        .locator('.mst-shelf-row li.is-done .mst-tile')
        .first()
        .evaluate((e) => getComputedStyle(e, '::after').content);
      expect(tick).toBe('none');
    }
  }
});

// Codex C4: a skill name that wraps keeps one mint block behind its ink letters
test('a wrapped skill name stays on its mint block in the dark', async ({ page }, info) => {
  test.skip(!/chromium-phone|webkit-phone/.test(info.project.name), 'one phone per engine is enough');
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const id of ['xwing', 'nakedsubset']) {
    for (const [w, h] of [
      [375, 667],
      [874, 402],
      [402, 874],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      await open(page, id, true);
      const mark = page.locator('.mst-mk');
      expect(await mark.evaluate((e) => e.getClientRects().length), `${id} ${String(w)}`).toBe(1);
    }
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
