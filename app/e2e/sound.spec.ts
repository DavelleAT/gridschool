// The Tune sounds in the built app: loaded only when Sound is on, the right one for each moment, nothing given away with
// Show mistakes off, and awake again after the audio stops. What's heard is matched with the drawing itself, to the sample.
import { expect, test, type Page } from '@playwright/test';
import { savePlay, startPlay } from '../src/engine';
import { freshSave } from '../src/save/model';
import type { SoundName } from '../src/ui/sound';
import { draw, type Ask } from '../src/ui/tune/tune';
import { contexts, heard, listen, loudest, type Started } from './ears';
import { noConsoleErrors } from './stage-screens';

test.skip(({ browserName }) => browserName !== 'chromium', 'WebKit has no sound to listen to here');
noConsoleErrors();

const DEMO_ROW = [4, 3, 9, 5, 2, 7, 8, 1, 6];
const is = (got: Started | undefined, name: SoundName, of: Partial<Ask> = {}): boolean => {
  if (!got) return false;
  // a tap is any of its four takes
  return (name === 'tap' ? [0, 1, 2, 3] : [0]).some((take) => {
    const x = draw({ name, n: 0, step: 0, row: [], take, ...of }, got.rate);
    return x.length === got.samples.length && x.every((v, i) => v === got.samples[i]);
  });
};
/** Does this, then the one sound it made. */
async function one(page: Page, act: () => Promise<void>): Promise<Started | undefined> {
  await act();
  await expect.poll(() => page.evaluate(() => window.ears.started.length)).toBe(1);
  return (await heard(page))[0];
}
const key = (page: Page, n: number) => () => page.keyboard.press(String(n));
const square = (page: Page, i: number) => () => page.locator(`.board [data-i="${String(i)}"]`).click();

/** The first Easy puzzle open, with these numbers in it. */
async function play(page: Page, b: (given: number[], solution: number[]) => number[], settings: object) {
  const g = await startPlay(0, 0, 'free');
  const s = freshSave();
  s.app.welcomed = true;
  Object.assign(s.settings, { sound: true, ...settings });
  s.play.cur[0] = 0;
  s.play.n[0] = 1;
  s.play.level = 0;
  s.play.games['play:0:0'] = savePlay({ ...g, elapsed: 60_000, data: { ...g.data, b: b(g.given, g.solution) } });
  await listen(page);
  await page.addInitScript((v) => {
    localStorage.setItem('gsnext.save', localStorage.getItem('gsnext.save') ?? v);
  }, JSON.stringify(s));
  await page.goto('./#/play/game');
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await expect(page.locator('.board')).toBeVisible();
  return g;
}
/** Row 1 with only its first two gaps left; the rest of the board as it came. */
const rowNearlyDone = (given: number[], solution: number[]) => {
  const gaps = given.flatMap((n, i) => (n ? [] : [i])).slice(0, 2);
  return given.map((n, i) => (i < 9 && !gaps.includes(i) ? (solution[i] ?? 0) : n));
};

test('off, nothing is loaded or made; turned on, it plays two right numbers and a finished row', async ({ page }) => {
  const loaded: string[] = [];
  page.on('request', (r) => {
    if (/\/(player|worker|tune)-/.test(r.url()) && !r.serviceWorker()) loaded.push(r.url());
  });
  await listen(page);
  await page.goto('./#/settings');
  const sound = page.getByRole('switch', { name: 'Sound' });
  await expect(sound).toHaveAttribute('aria-checked', 'false');
  // this browser is no iPhone or iPad
  await expect(page.getByText('Off in silent mode')).toHaveCount(0);
  await page.getByRole('switch', { name: 'Show timer' }).click();
  await page.waitForTimeout(200);
  expect(await contexts(page)).toEqual([]);
  expect(loaded).toEqual([]);

  await sound.click();
  await expect.poll(() => page.evaluate(() => window.ears.started.length)).toBe(3);
  const [a, b, c] = await heard(page);
  expect(is(a, 'right', { n: 3 })).toBe(true);
  expect(is(b, 'right', { n: 5, step: 1 })).toBe(true);
  expect(is(c, 'unit', { row: DEMO_ROW })).toBe(true);
  expect((b?.at ?? 0) - (a?.at ?? 0)).toBeCloseTo(0.3, 2);
  expect((c?.at ?? 0) - (b?.at ?? 0)).toBeCloseTo(0.3, 2);
  expect(loaded.length).toBeGreaterThan(0);

  await sound.click();
  await page.waitForTimeout(200);
  expect(await heard(page)).toEqual([]);
});

test('each moment has its own sound: a square, wrong, right, a finished row with its nine numbers', async ({
  page,
}) => {
  const g = await play(page, rowNearlyDone, { showMistakes: true });
  const [i = 0, j = 0] = g.given.flatMap((n, k) => (n ? [] : [k]));
  const [n = 0, m = 0] = [g.solution[i], g.solution[j]];
  expect(is(await one(page, square(page, i)), 'tap')).toBe(true);
  expect(is(await one(page, key(page, m)), 'wrong', { n: m })).toBe(true);
  expect(is(await one(page, key(page, n)), 'right', { n })).toBe(true);
  await one(page, square(page, j));
  expect(is(await one(page, key(page, m)), 'unit', { row: g.solution.slice(0, 9) })).toBe(true);
});

test('Show mistakes off: wrong sounds exactly like right, and a full row with a repeat isn’t finished', async ({
  page,
}) => {
  const g = await play(page, rowNearlyDone, { showMistakes: false });
  const [i = 0, j = 0] = g.given.flatMap((n, k) => (n ? [] : [k]));
  const m = g.solution[j] ?? 0;
  await one(page, square(page, i));
  const wrong = await one(page, key(page, m));
  expect(is(wrong, 'place', { n: m })).toBe(true);
  // the row is full now, with two of them
  await one(page, square(page, j));
  const right = await one(page, key(page, m));
  expect(right?.samples).toEqual(wrong?.samples);
});

test('Solved plays your number last, and a tap on the board ends it', async ({ page }) => {
  const g = await play(page, (given, solution) => solution.map((n, i) => (i === given.lastIndexOf(0) ? 0 : n)), {});
  const i = g.given.lastIndexOf(0),
    n = g.solution[i] ?? 0;
  await one(page, square(page, i));
  await page.evaluate(() => (window.ears.record = true));
  expect(is(await one(page, key(page, n)), 'best', { n })).toBe(true);
  await expect(page.locator('.is-solved').first()).toBeVisible();
  await page.waitForTimeout(500);
  expect(await loudest(page)).toBeGreaterThan(0.01);
  expect(is(await one(page, square(page, 0)), 'tap')).toBe(true);
  await page.waitForTimeout(400);
  await loudest(page);
  await page.waitForTimeout(300);
  expect(await loudest(page)).toBe(0);
});

test('the audio stopped under it wakes at the next tap', async ({ page }) => {
  const g = await play(page, (given) => given, {});
  const i = g.given.indexOf(0);
  await one(page, square(page, i));
  await page.evaluate(() => window.ears.contexts[0]?.suspend());
  expect(await contexts(page)).toEqual(['suspended']);
  expect(is(await one(page, square(page, i + 1)), 'tap')).toBe(true);
  expect(await contexts(page)).toEqual(['running']);
});

test('stopped mid-phrase, the rest is gone: waking later doesn’t play it', async ({ page }) => {
  await listen(page);
  await page.goto('./#/settings');
  await page.getByRole('switch', { name: 'Sound' }).click();
  await expect.poll(() => page.evaluate(() => window.ears.started.length)).toBe(3);
  await page.evaluate(() => window.ears.contexts[0]?.suspend());
  await page.waitForTimeout(500);
  await page.evaluate(() => (window.ears.record = true));
  await page.getByRole('switch', { name: 'Show timer' }).click();
  await expect.poll(() => contexts(page)).toEqual(['running']);
  await page.waitForTimeout(1000);
  expect(await loudest(page)).toBe(0);
});

test('thirty quick numbers: never too loud, and no clicks', async ({ page }) => {
  await play(page, (given) => given, { showMistakes: false });
  const g = await startPlay(0, 0, 'free');
  await one(page, square(page, g.given.indexOf(0)));
  await page.waitForTimeout(300);
  await page.evaluate(() => (window.ears.record = true));
  for (let k = 0; k < 30; k++) {
    await page.keyboard.press(String((k % 9) + 1));
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(500);
  const { peak, jump, count } = await page.evaluate(() => {
    const x = window.ears.out.flatMap((part) => [...part]);
    return {
      peak: x.reduce((m, v) => Math.max(m, Math.abs(v)), 0),
      jump: x.reduce((m, v, i) => Math.max(m, Math.abs(v - (x[i - 1] ?? 0))), 0),
      count: window.ears.started.length,
    };
  });
  expect(count).toBeGreaterThanOrEqual(25);
  expect(peak).toBeGreaterThan(0.01);
  expect(peak).toBeLessThan(0.9);
  // the highest note at that peak moves this much between two samples; a click would jump further
  expect(jump).toBeLessThan(peak * 0.25);
});
