// "Spot a mix of skills" is a round of six with an ending (C), and a finished skill that's slipping hangs crooked on Learn
// until it's spotted right (D).
import { expect, test, type Page } from '@playwright/test';
import { IDS, S, SPOT_SKILLS, startKeep, startSpot, type Technique } from '../src/engine';
import type { SaveV1 } from '../src/save';
import { localDay } from '../src/save/legacy';
import { nameOf } from '../src/screens/learn/model';
import { mixSkills, spotSettingsOf } from '../src/screens/learn/spotSettings';
import { MASTERED, button, cell, fits, lesson, noConsoleErrors, open, readSave } from './stage-screens';

noConsoleErrors();

const DAY = 86_400_000;
const MANY = SPOT_SKILLS.filter((t) => t !== S.NAKED_SINGLE).slice(0, 8);
const know =
  (skills: readonly Technique[], days = 2) =>
  (s: SaveV1) => {
    for (const t of skills)
      lesson(s, IDS[t] ?? '', { ...MASTERED, attempts: [{ ok: true, time: Date.now() - days * DAY }] });
  };
type Round = { at: number; plan: string[]; got: boolean[]; left?: boolean };
const roundOf = async (page: Page) => (await readSave(page)).learn.sessions.mixround as Round | undefined;
const at = (page: Page, k: number) => expect.poll(async () => (await roundOf(page))?.at).toBe(k);
const onward = (page: Page) =>
  page.locator('.teach-foot').getByRole('button', { name: /^(Next question|Finish|Done)$/ });
const hint = (page: Page) => page.locator('.ask [data-lesson-key="hint"]');

async function tapPattern(page: Page, run: ReturnType<typeof startSpot>['run'] | null) {
  if (!run || 'enough' in run) throw new Error('no question');
  const { move } = run.task.x;
  const put = [S.NAKED_SINGLE, S.HIDDEN_SINGLE].includes(run.t as never) ? move?.put?.[0] : undefined;
  for (const i of put === undefined ? (move?.key ?? []) : [put]) await cell(page, i).click();
  if (await button(page, 'Check').count()) await button(page, 'Check').click();
  await expect(onward(page)).toBeVisible();
}
/** Answers the question on the screen: right, or by asking until it's shown. */
async function answer(page: Page, k: number, right: boolean) {
  await expect(page.getByRole('img', { name: `Question ${String(k + 1)} of 6` })).toBeVisible();
  await at(page, k);
  if (right) {
    const s = await readSave(page);
    await tapPattern(page, startKeep(spotSettingsOf(s), mixSkills(s), new Set(), Date.now(), localDay(new Date())).run);
  } else
    for (let j = 0; j < 5 && !(await onward(page).count()); j++) {
      await hint(page).click();
    }
  await expect.poll(async () => (await roundOf(page))?.got).toHaveLength(k + 1);
}
const rows = (page: Page, kind: 'got' | 'miss') => page.locator(`.mix-end-row.is-${kind}`);

test('six questions, then the ending: a miss opens Spot and comes back; a reload keeps it; Six more starts with it', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await open(page, 'keep', 'light', know(MANY));
  await at(page, 0);
  const { plan } = (await roundOf(page)) as Round;
  expect(new Set(plan).size).toBe(6);
  for (let k = 0; k < 6; k++) {
    await answer(page, k, k !== 2);
    if (k === 3) {
      // halfway: a reload shows the same answered question, and counts it once
      await page.reload();
      await expect(onward(page)).toHaveText('Next question');
      expect((await roundOf(page))?.got).toEqual([true, true, false, true]);
    }
    await expect(onward(page)).toHaveText(k < 5 ? 'Next question' : 'Finish');
    await onward(page).click();
  }
  const ending = page.getByRole('heading', { level: 1, name: '5 of 6 right first time.' });
  await expect(ending).toBeFocused();
  await expect(rows(page, 'got')).toHaveCount(5);
  const missed = rows(page, 'miss').getByRole('link');
  await expect(missed).toHaveCount(1);
  await expect(missed).toHaveAttribute('href', `#/learn/${plan[2] ?? ''}/spot`);
  await fits(page, 'the ending');
  // to Spot and back, by its x
  await missed.click();
  await expect(page.locator('.ask .board')).toBeVisible();
  await button(page, /^(Back to Learn|Close.*)$/).click();
  await expect(ending).toBeVisible();
  await page.reload();
  await expect(ending).toBeVisible();
  expect(await roundOf(page)).toMatchObject({ at: 6, plan });
  await button(page, 'Six more').click();
  await at(page, 0);
  expect((await roundOf(page))?.plan[0]).toBe(plan[2]);
  await expect(page.getByRole('img', { name: 'Question 1 of 6' })).toBeVisible();
});

test('all six right: all green, and Done goes to Today; the mix then opens on a new round', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 'keep', 'light', (s) => {
    know(MANY)(s);
    s.learn.sessions.mixround = {
      day: localDay(new Date()),
      plan: MANY.slice(0, 6).map((t) => IDS[t] ?? ''),
      at: 6,
      got: Array.from({ length: 6 }, () => true),
    };
  });
  await expect(rows(page, 'got')).toHaveCount(6);
  await expect(rows(page, 'miss')).toHaveCount(0);
  await button(page, 'Done').click();
  await expect(page).toHaveURL(/#\/today$/);
  await expect.poll(async () => (await roundOf(page))?.left).toBe(true);
  await page.evaluate(() => {
    location.hash = '#/keep';
  });
  await expect(page.getByRole('img', { name: 'Question 1 of 6' })).toBeVisible();
  await at(page, 0);
});

test('leaving halfway comes back to the same question; two skills take turns, with one row each', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 'keep', 'light', know([S.POINTING, S.XWING]));
  for (let k = 0; k < 6; k++) {
    await answer(page, k, k !== 3);
    await onward(page).click();
    if (k !== 1) continue;
    await at(page, 2);
    const board = await page.locator('.ask .board').textContent();
    await button(page, 'Back to Today').click();
    await expect(page).toHaveURL(/#\/today$/);
    await page.goBack();
    await page.evaluate(() => {
      location.hash = '#/keep';
    });
    await expect(page.getByRole('img', { name: 'Question 3 of 6' })).toBeVisible();
    expect(await page.locator('.ask .board').textContent()).toBe(board);
  }
  const { plan } = (await roundOf(page)) as Round;
  for (const [k, id] of plan.entries()) if (k) expect(id).not.toBe(plan[k - 1]);
  await expect(rows(page, 'got')).toHaveCount(1);
  await expect(rows(page, 'miss')).toHaveCount(1);
});

test.describe('Learn', () => {
  async function learn(page: Page, change: (s: SaveV1) => void) {
    await open(page, 'keep', 'light', change);
    await page.evaluate(() => {
      location.hash = '#/learn';
    });
    await expect(page.locator('.learn')).toBeVisible();
  }
  const crooked = (page: Page) => page.locator('.learn .is-crooked');

  test('nothing slipping: no tile hangs crooked', async ({ page }) => {
    await learn(page, know(MANY));
    await expect(page.locator('.learn-tile').first()).toBeVisible();
    await expect(crooked(page)).toHaveCount(0);
  });

  test('a slipping skill hangs crooked; a tap opens Spot, and one right answer straightens it', async ({ page }) => {
    await learn(page, (s) => {
      know(MANY)(s);
      know([S.XWING], 60)(s);
    });
    const name = nameOf(S.XWING);
    const tile = page.getByRole('button', { name: `${name}, needs practice` });
    await expect(crooked(page)).toHaveCount(1);
    await expect(tile).toBeInViewport({ ratio: 1 });
    await tile.click();
    await expect(page).toHaveURL(/#\/learn\/xwing\/spot$/);
    await expect(page.locator('.ask .board')).toBeVisible();
    await expect.poll(async () => (await readSave(page)).learn.lessons.xwing?.spot?.seen?.n).toBeDefined();
    const s = await readSave(page);
    await tapPattern(page, startSpot(S.XWING, spotSettingsOf(s), 0).run);
    await expect.poll(async () => (await readSave(page)).learn.lessons.xwing?.attempts.length).toBe(2);
    await button(page, /^(Back to Learn|Close.*)$/).click();
    await expect(page).toHaveURL(/#\/learn$/);
    await expect(page.locator('.learn-tile').first()).toBeVisible();
    await expect(crooked(page)).toHaveCount(0);
  });

  test('holding a crooked tile opens its sheet, and letting go doesn’t open Spot; a right click does the same', async ({
    page,
  }) => {
    await learn(page, (s) => {
      know(MANY)(s);
      know([S.XWING], 60)(s);
    });
    const tile = crooked(page);
    const b = await tile.boundingBox();
    if (!b) throw new Error('no tile');
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    await page.mouse.up();
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText(nameOf(S.XWING));
    await expect(page).toHaveURL(/#\/learn$/);
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await tile.click({ button: 'right' });
    await expect(sheet).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await tile.click();
    await expect(page).toHaveURL(/#\/learn\/xwing\/spot$/);
  });

  test('many slipping: three hang, the longest-waiting ones', async ({ page }) => {
    await learn(page, (s) => {
      for (const [k, t] of MANY.entries()) know([t], 40 + k)(s);
    });
    await expect(crooked(page)).toHaveCount(3);
    for (const t of MANY.slice(-3))
      await expect(page.getByRole('button', { name: `${nameOf(t)}, needs practice` })).toHaveCount(1);
  });
});
