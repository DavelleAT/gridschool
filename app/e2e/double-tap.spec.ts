// A double tap on Next (or whatever brings the next question) is one tap: it never answers, hints at or skips what comes
// after it. Two real taps 125ms apart in the same place, as a quick thumb makes them. A key isn't slowed, and held down
// it presses once.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { CHECKPOINTS, S, startSpot, type DrillKind, type SavedPracticeRound, type Technique } from '../src/engine';
import { spotSettingsOf } from '../src/screens/learn/spotSettings';
import { helpButton, lastAnswered, onward, roundOn, showAnswer } from './round-end';
import { MASTERED, PASSED, button, cell, lesson, noConsoleErrors, open, readSave } from './stage-screens';

noConsoleErrors();

/** Longer than a double tap: the next press is on purpose. */
const pause = (page: Page) => page.waitForTimeout(450);

async function doubleTap(page: Page, el: Locator, across = 0.5) {
  await pause(page);
  const box = await el.boundingBox();
  if (!box) throw new Error('nothing to tap');
  const [x, y] = [box.x + box.width * across, box.y + box.height / 2];
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const tap = () => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const t0 = Date.now();
  await tap();
  await page.waitForTimeout(Math.max(0, 125 - (Date.now() - t0)));
  await tap();
  await pause(page);
}
const question = (page: Page, n: number, of: number) =>
  page.getByRole('img', { name: `Question ${String(n)} of ${String(of)}` });
const round = async (page: Page, id: string) =>
  (await readSave(page)).learn.sessions[`drill:${id}:drill`] as SavedPracticeRound;

for (const { id, plan } of CHECKPOINTS) {
  const of = plan.length;
  test(`the ${id} check: every question after a double tap on Next is still open`, async ({ page }) => {
    test.setTimeout(45_000);
    await open(page, `learn/checkpoint/${id}`, 'light', (s) => {
      s.learn.sessions[`checkpoint:${id}`] = { best: 0, of };
    });
    for (let n = 1; n <= of; n++) {
      await expect(question(page, n, of)).toBeVisible();
      await expect(helpButton(page)).toHaveText('Not sure');
      await expect(onward(page)).toHaveCount(0);
      await helpButton(page).click();
      await doubleTap(page, onward(page));
    }
    // See results was the last: its page is up, and nothing on it was pressed
    await expect(page.getByRole('heading', { level: 1, name: `0 of ${String(of)} right.` })).toBeVisible();
    await expect(page).toHaveURL(/checkpoint/);
  });
}

// one for each thing Next can turn into: the pad's tenth key, a reason, No and Yes, a skill, and the one button
const KINDS: [string, Technique, DrillKind][] = [
  ['nakedsingle', S.NAKED_SINGLE, 'place'],
  ['pointing', S.POINTING, 'cut'],
  ['pointing', S.POINTING, 'explain'],
  ['notes', S.NOTES, 'notes'],
  ['hiddensingle', S.HIDDEN_SINGLE, 'find'],
];
for (const [id, t, kind] of KINDS)
  test(`Practice, ${id} ${kind}: Next and Try another bring one question, not touched yet`, async ({ page }) => {
    const first = { state: 'open', tries: 0, hint: 0 };
    await open(page, `learn/${id}/practice`, 'light', (s) => {
      lesson(s, id, { ...PASSED, passed: false });
      s.learn.sessions[`drill:${id}:drill`] = roundOn(t, kind);
    });
    await showAnswer(page);
    await doubleTap(page, button(page, 'Try another'));
    await expect.poll(async () => (await round(page, id)).cur).toMatchObject(first);
    expect((await round(page, id)).i).toBe(0);
    await showAnswer(page);
    await doubleTap(page, onward(page));
    await expect.poll(async () => (await round(page, id)).i).toBe(1);
    expect((await round(page, id)).cur).toMatchObject(first);
  });

test('the round end: See results, then Next, each open one page', async ({ page }) => {
  await open(page, 'learn/hiddensingle/practice', 'light', (s) => {
    lesson(s, 'hiddensingle', { ...PASSED, passed: false, applied: true, applyDone: ['x', 'y', 'z'] });
    s.learn.sessions['drill:hiddensingle:drill'] = lastAnswered(['first', 'first', 'first', 'first', 'first']);
  });
  await doubleTap(page, button(page, 'See results'));
  await expect(page.getByRole('heading', { level: 1, name: /right first time/ })).toBeVisible();
  await expect(page).toHaveURL(/practice$/);
  await doubleTap(page, button(page, 'Next'));
  await expect(page.getByRole('heading', { level: 1, name: /You’ve mastered/ })).toBeVisible();
  await expect(page).toHaveURL(/mastered$/);
  // and its own Next opens the lesson on its first step
  await doubleTap(page, page.getByRole('link', { name: /^Next: / }));
  await expect(page.getByRole('img', { name: /^Step 1 of/ })).toBeVisible();
});

test('the warm-up: Next, Skip and the way in from Watch', async ({ page }) => {
  const warm = async () => (await readSave(page)).learn.sessions['warm:pointing'] as { steps?: object } | undefined;
  await open(page, 'learn/pointing/practice', 'light', (s) => {
    lesson(s, 'pointing', { seen: true, learned: true, step: 1, stage: 'drill' });
  });
  await showAnswer(page);
  await doubleTap(page, onward(page));
  await expect(page.getByRole('img', { name: /^Warm-up, 2 of/ })).toBeVisible();
  await expect(onward(page)).toHaveCount(0);
  expect(Object.keys((await warm())?.steps ?? {})).toEqual(['1']);
  await doubleTap(page, button(page, 'Skip the warm-up'));
  await expect(question(page, 1, 6)).toBeVisible();
  expect((await round(page, 'pointing')).cur).toMatchObject({ state: 'open', tries: 0, hint: 0 });
});

test('Watch: the last step’s button opens the warm-up, not touched', async ({ page }) => {
  await open(page, 'learn/pointing/watch', 'light', (s) => {
    lesson(s, 'pointing', { seen: true });
  });
  const next = page.locator('.teach-foot [data-lesson-key="main"]');
  const steps = Number(/of (\d+)/.exec((await page.locator('.ui-steps').getAttribute('aria-label')) ?? '')?.[1]);
  for (let k = 1; k < steps; k++) await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('img', { name: `Step ${String(steps)} of ${String(steps)}` })).toBeVisible();
  await doubleTap(page, next);
  await expect(page.getByRole('img', { name: /^Warm-up, 1 of/ })).toBeVisible();
  await expect(helpButton(page)).toHaveText('Hint');
  expect((await readSave(page)).learn.sessions['warm:pointing']).toBeUndefined();
});

test('How sudoku works: Next never picks a number on the step after it', async ({ page }) => {
  await open(page, 'intro/3');
  const asked = (await page.locator('.ask-said').textContent()) ?? '';
  await open(page, 'intro/2');
  // tapped over each of the numbers that will be there
  for (const at of [0.15, 0.5, 0.85]) {
    await doubleTap(page, button(page, 'Next'), at);
    await expect(page).toHaveURL(/intro\/3$/);
    await expect(page.locator('.intro-pick').first()).toBeVisible();
    await expect(page.locator('.ask-said')).toHaveText(asked);
    await page.goBack();
    await expect(page).toHaveURL(/intro\/2$/);
  }
});

test('Spot: Next opens the offer of the next speed, or one board, and presses nothing on it', async ({ page }) => {
  const spot = async () => spotSettingsOf(await readSave(page)).skills[S.XWING];
  await open(page, 'learn/xwing/spot', 'light', (s) => {
    lesson(s, 'xwing', { ...MASTERED, spot: { level: 1, best: 1, streak: 2, n: 0, prev: '', spent: -1 } });
  });
  await expect.poll(async () => (await spot())?.seen?.n).toBe(0);
  const { run } = startSpot(S.XWING, spotSettingsOf(await readSave(page)), 0);
  for (const i of 'enough' in run ? [] : (run.task.x.move?.key ?? [])) await cell(page, i).click();
  await doubleTap(page, button(page, 'Next question'));
  await expect(button(page, 'Start speed 2')).toBeVisible();
  // the third in a row's board is still the one it's over
  expect((await spot())?.n).toBe(0);
  const untouched = async (n: number) => {
    await expect.poll(async () => (await spot())?.n).toBe(n);
    expect((await spot())?.ans, 'no hint and no answer').toBeUndefined();
    await expect(helpButton(page)).toHaveText('Hint');
  };
  await doubleTap(page, button(page, 'Start speed 2'));
  await untouched(1);
  for (let k = 0; k < 4; k++) await helpButton(page).click();
  await doubleTap(page, button(page, 'Next question'));
  await untouched(2);
});

test('keys: Enter twice on purpose counts twice, held down it counts once', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a laptop’s keyboard');
  const spot = async () => spotSettingsOf(await readSave(page)).skills[S.XWING];
  await open(page, 'learn/xwing/spot');
  await helpButton(page).focus();
  // Hint, Where?, Show me, Do it, Next, and the next board's Hint, as fast as the keys go
  for (let k = 0; k < 6; k++) await page.keyboard.press('Enter');
  await expect.poll(async () => (await spot())?.n).toBe(1);
  await expect.poll(async () => (await spot())?.ans?.hint).toBe(1);
  // Where?, Show me, Do it, then Next held down
  for (let k = 0; k < 3; k++) await page.keyboard.press('Enter');
  await expect(button(page, 'Next question')).toBeFocused();
  for (let k = 0; k < 8; k++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect.poll(async () => (await spot())?.n).toBe(2);
  await pause(page);
  expect((await spot())?.ans, 'no hint and no answer').toBeUndefined();
});
