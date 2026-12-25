// A round of Practice stays in one place (F7): the board and Hint are where they were, from the warm-up to the last
// question, whatever kind each one is and whatever it says.
import { expect, test, type Page } from '@playwright/test';
import { helpButton } from './round-end';
import { lesson, noConsoleErrors, open } from './stage-screens';

noConsoleErrors();

const at = (page: Page, what: string) =>
  page.locator(what).evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width) };
  });
const board = (page: Page) => at(page, '.ask .board');
/** Its right end: Hint, Where?, Show me and Do it aren't as wide as each other. */
const hint = async (page: Page) => {
  const r = await at(page, '.ask [data-lesson-key="hint"]');
  return { right: r.x + r.w, y: r.y };
};

const SIZES = [
  [320, 568],
  [375, 667],
  [402, 778],
  [844, 390],
  [1280, 800],
] as const;
const ROUNDS = SIZES.flatMap(([w, h]) => [
  { w, h, id: 'hiddensingle', text: 'default' as const },
  { w, h, id: 'xwing', text: 'default' as const },
  // the smallest phone has no room for Bigger text's longest words: the board is lower for those
  ...(w === 320 ? [] : [{ w, h, id: 'notes', text: 'bigger' as const }]),
]);

for (const { w, h, id, text } of ROUNDS)
  test(`${String(w)}x${String(h)}, ${id}, ${text} text: the board and Hint stay in one place for the whole round (F7)`, async ({
    page,
    viewport,
  }) => {
    test.skip((viewport?.width ?? 0) > 900, 'the sizes are set here: once is enough');
    test.setTimeout(45_000);
    await page.setViewportSize({ width: w, height: h });
    await open(page, `learn/${id}/practice`, 'light', (s) => {
      s.settings.textSize = text;
      s.learn.sessions = {};
      lesson(s, id, { seen: true, learned: true, warm: false });
    });
    await expect(page.locator('.ask .board')).toBeVisible();
    const [b, k] = [await board(page), await hint(page)];
    const same = async (what: string) => {
      await expect(page.locator('.teach-probe')).toHaveCount(0);
      expect(await board(page), `${what}: the board`).toEqual(b);
      if (await helpButton(page).count()) expect(await hint(page), `${what}: Hint`).toEqual(k);
    };
    // the warm-up, then the round to its end, each question with all its help
    let q = 0;
    for (; q < 20 && (await page.locator('.ask .board').count()); q++) {
      await same(`question ${String(q + 1)}`);
      for (let n = 0; n < 6 && (await helpButton(page).count()); n++) {
        await helpButton(page).click();
        await same(`question ${String(q + 1)}, help ${String(n + 1)}`);
      }
      await page.locator('.ask-foot [data-lesson-key="main"]').click();
      // a tap this soon after Next would be the second half of a double tap
      await page.waitForTimeout(400);
    }
    expect(q, 'questions').toBeGreaterThan(6);
  });
