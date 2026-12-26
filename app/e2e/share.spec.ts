// A puzzle sent as a dare: what goes to the share sheet, how it opens, both times at the end, the reply, someone new,
// a friend's time on Today, and links that are older, damaged or made up.
import { expect, test, type Browser, type Page } from '@playwright/test';
import {
  dayPuzzle,
  playPuzzle,
  puzzleCode,
  readDare,
  solutions,
  writeDare,
  type Dare,
  type Solve,
} from '../src/engine';
import { extraName, startExtra } from '../src/save/extraPuzzles';
import { freshSave } from '../src/save/model';
import type { SaveV1 } from '../src/save/types';
import { contrastAA, focusRings, noRunningAnimations, noSideScroll, targets44 } from './play-checks';

test.use({ actionTimeout: 5_000 });
const DAY = '2026-12-25';
const NOON = new Date(2026, 11, 25, 12);

interface Sent {
  url?: string;
  text?: string;
  files?: number;
  kind?: string;
  size?: number;
}
interface Phone {
  fresh?: boolean;
  /** the share sheet: takes pictures, takes only links, or isn't there */
  sheet?: 'all' | 'link' | 'none';
  theme?: 'light' | 'dark';
  change?: (s: SaveV1) => void;
  at?: Date;
}
/** A phone with the app on it, at a link. */
async function phone(page: Page, hash: string, o: Phone = {}) {
  const s = freshSave();
  s.app.welcomed = !o.fresh;
  if (!o.fresh) s.app.intro = 'done';
  s.settings.theme = o.theme ?? 'light';
  o.change?.(s);
  await page.clock.install({ time: o.at ?? NOON });
  await page.emulateMedia({ colorScheme: o.theme ?? 'light', reducedMotion: 'reduce' });
  await page.addInitScript(
    ([v, sheet]) => {
      localStorage.setItem('gsnext.save', localStorage.getItem('gsnext.save') ?? v);
      const w = window as unknown as { sent: Sent[]; closes: boolean };
      w.sent = [];
      w.closes = false;
      const set = (name: string, value: unknown) => {
        Object.defineProperty(navigator, name, { configurable: true, value });
      };
      set('canShare', () => sheet === 'all');
      set(
        'share',
        sheet === 'none'
          ? undefined
          : (d: ShareData) => {
              // Safari's rule: only right after a tap
              if (!navigator.userActivation.isActive) return Promise.reject(new DOMException('', 'NotAllowedError'));
              if (w.closes) return Promise.reject(new DOMException('', 'AbortError'));
              const [f] = d.files ?? [];
              w.sent.push({ ...d, files: d.files?.length ?? 0, kind: f?.type ?? '', size: f?.size ?? 0 });
              return Promise.resolve();
            },
      );
      set('clipboard', {
        writeText: (text: string) => {
          w.sent.push({ url: text, kind: 'copied' });
          return Promise.resolve();
        },
      });
    },
    [JSON.stringify(s), o.sheet ?? 'all'] as const,
  );
  await page.goto('./' + hash);
  await page.evaluate(() => document.fonts.ready);
}
const sent = (page: Page) => page.evaluate(() => (window as unknown as { sent: Sent[] }).sent);
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const title = (page: Page) => page.getByRole('heading', { level: 1 });

/** Every empty square filled by hand, after `secs` on the clock. */
async function solve(page: Page, given: readonly number[], secs = 0, most = 81) {
  await page.locator('.number-pad-key').first().waitFor();
  if (secs) await page.clock.fastForward(secs * 1000);
  const answer = solutions(given, 1)[0] ?? [];
  await page.evaluate(
    async ([g, a, n]) => {
      let left = n;
      for (const cell of document.querySelectorAll<HTMLElement>('[role=grid] [data-i]')) {
        const i = Number(cell.dataset.i);
        if (g[i] || cell.querySelector('.board-digit') || left-- <= 0) continue;
        cell.click();
        await Promise.resolve();
        cell.dispatchEvent(new KeyboardEvent('keydown', { key: String(a[i]), bubbles: true, cancelable: true }));
        await Promise.resolve();
      }
    },
    [given, answer, most] as const,
  );
}
const easy = async () => (await playPuzzle(0, 23)).given;
const theirs = (secs: number, name = 'Maya', hints = 0): Solve => ({ id: 77, secs, hints, name, at: null });
/** A puzzle typed in here, open to play: the way to an ordinary Solved. */
async function mine(page: Page, given: readonly number[], o: Phone = {}) {
  const code = puzzleCode(given.join(''));
  const add = startExtra({ name: extraName(code), kind: 'own', mode: 'coach', now: 1, today: DAY, end: null });
  await phone(page, '#/play/x/' + code, { ...o, change: (s) => Object.assign(s, add(s)) });
  await button(page, 'Keep playing').click();
}
const linkTo = (given: readonly number[], dare: Partial<Dare>) => {
  const code = puzzleCode(given.join(''));
  const extra = writeDare(code, { day: null, by: '', solves: [], ...dare });
  return '#/from/' + code + (extra ? '/' + extra : '');
};
const hashOf = (s: Sent | undefined) => {
  const m = /http\S+?(#\/from\/\S+)$/.exec(s?.url ?? s?.text ?? '');
  return m?.[1] ?? 'no link';
};
const read = (hash: string, given: readonly number[]) => {
  const [, , code = '', extra = ''] = hash.split('/');
  return readDare(code, extra, given.filter((n) => !n).length);
};
const other = async (browser: Browser) => {
  const context = await browser.newContext({
    viewport: { width: 402, height: 812 },
    baseURL: test.info().project.use.baseURL ?? '',
  });
  return { page: await context.newPage(), context };
};

test('a dare goes out, is beaten, comes back, and a third person reads it', async ({ page, browser }) => {
  test.setTimeout(60_000);
  const given = await easy();
  await mine(page, given);
  await solve(page, given, 252);
  await expect(title(page)).toHaveAccessibleName(/^Solved in 4 minutes 1\d seconds/);
  await button(page, 'Send puzzle').click();
  const sheet = page.getByRole('dialog', { name: 'Send puzzle' });
  await expect(sheet.getByRole('img', { name: 'The picture that goes with it' })).toBeVisible();
  await expect(sheet.getByRole('switch', { name: 'My time' })).toBeChecked();
  await sheet.getByRole('textbox', { name: 'Your name' }).fill('José 🎉');
  await expect(sheet.getByRole('textbox')).toHaveValue(/^José ?$/);
  await sheet.getByRole('button', { name: 'Send' }).click();
  await expect.poll(async () => (await sent(page)).length).toBe(1);
  const [first] = await sent(page);
  expect(first).toMatchObject({ files: 1, kind: 'image/png' });
  expect(first?.text).toMatch(/^Beat my 4:1\d http/);
  const dare = hashOf(first);
  // nothing before the # but the app's own address
  expect(first?.text?.split('#')[0]).toMatch(/\/gridschool\/$/);
  expect(read(dare, given)?.solves).toMatchObject([{ name: 'José', hints: 0 }]);
  // asked once
  await button(page, 'Send puzzle').click();
  await expect(sheet.getByRole('switch', { name: 'My time' })).toBeVisible();
  await expect(sheet.getByRole('textbox')).toHaveCount(0);
  await page.keyboard.press('Escape');

  const maya = await other(browser);
  await phone(maya.page, dare);
  await expect(title(maya.page)).toHaveAccessibleName(/^Beat José’s 4 minutes 1\d seconds/);
  await button(maya.page, 'Play this puzzle').click();
  await expect(maya.page.getByText(/^Beat 4:1\d$/)).toBeVisible();
  await solve(maya.page, given, 60);
  await expect(title(maya.page)).toHaveAccessibleName(/^You win\. You 1 minute .*, José 4 minutes/);
  await maya.page.getByRole('textbox', { name: 'Your name' }).fill('Maya');
  await button(maya.page, 'Send yours back').click();
  await expect(button(maya.page, 'New puzzle')).toBeVisible();
  const [back] = await sent(maya.page);
  expect(back).toMatchObject({ files: 1, kind: 'image/png' });
  expect(back?.text).toMatch(/^I got 1:0\d http/);
  const reply = hashOf(back);

  // the reply, on the phone that sent the dare: both times at once
  await page.goto('./' + reply);
  await expect(title(page)).toHaveAccessibleName(/^Maya wins\. You 4 minutes .*, Maya 1 minute/);
  await expect(button(page, 'Send a new one')).toBeVisible();
  // on the phone that answered
  await maya.page.goto('./' + reply);
  await expect(title(maya.page)).toHaveAccessibleName(/^You win\. You 1 minute/);
  // and on anyone else's, no one is You
  const third = await other(browser);
  await phone(third.page, reply, { fresh: true });
  await expect(title(third.page)).toHaveAccessibleName(/^Maya wins\. Maya 1 minute .*, José 4 minutes/);
  await expect(third.page.locator('.stage')).not.toContainText(/\byou\b/i);
  await expect(third.page.locator('.board .board-digit')).toHaveCount(given.filter(Boolean).length);
  await button(third.page, 'Play this puzzle').click();
  await expect(third.page.getByText(/^Beat 1:0\d$/)).toBeVisible();

  // your own dare, opened by you: no one to beat
  await page.goto('./' + dare);
  await expect(page.locator('.stage')).not.toContainText(/Beat|win/);
  await expect(button(page, 'New puzzle')).toBeVisible();
  // one more, in one tap
  await page.goto('./' + reply);
  await button(page, 'Send a new one').click();
  await expect(page.getByRole('grid', { name: 'Sudoku board' })).toBeVisible();
  const next = (await sent(page)).at(-1);
  expect(Object.keys(next ?? {}).filter((k) => next?.[k as keyof Sent])).toEqual(['url']);
  expect(hashOf(next)).not.toContain(puzzleCode(given.join('')));
  await Promise.all([maya.context.close(), third.context.close()]);
});

test('time off, a phone that takes no pictures, one with no share sheet, and a closed sheet', async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000);
  const given = await easy();
  const finish = async (p: Page, sheet: Phone['sheet']) => {
    await mine(p, given, { sheet });
    await solve(p, given, 100);
    await button(p, 'Send puzzle').click();
  };
  const send = (p: Page) => p.getByRole('dialog').getByRole('button', { name: 'Send' });
  await finish(page, 'link');
  await send(page).click();
  await expect.poll(async () => (await sent(page)).length).toBe(1);
  expect((await sent(page))[0]).toMatchObject({ files: 0, url: expect.stringContaining('#/from/') });
  expect(read(hashOf((await sent(page))[0]), given)?.solves).toHaveLength(1);
  // time off: the puzzle alone
  await button(page, 'Send puzzle').click();
  await page.getByRole('switch', { name: 'My time' }).click();
  await send(page).click();
  await expect.poll(async () => (await sent(page)).length).toBe(2);
  expect(hashOf((await sent(page))[1])).toBe(linkTo(given, {}));

  const none = await other(browser);
  await finish(none.page, 'none');
  await send(none.page).click();
  await expect(none.page.getByText('Link copied.')).toBeVisible();
  expect(hashOf((await sent(none.page))[0])).toContain('#/from/');
  await none.context.close();

  const shut = await other(browser);
  await phone(shut.page, linkTo(given, { solves: [theirs(900)] }));
  await button(shut.page, 'Play this puzzle').click();
  await solve(shut.page, given, 100);
  await shut.page.evaluate(() => {
    (window as unknown as { closes: boolean }).closes = true;
  });
  await button(shut.page, 'Send yours back').click();
  await shut.page.clock.runFor(1000);
  // still there to send
  await expect(button(shut.page, 'Send yours back')).toBeVisible();
  await expect(shut.page.getByText('Link copied.')).toHaveCount(0);
  await shut.context.close();
});

test('the ending: lost, a tie, and no winner with a hint; a second go is no race', async ({ page }) => {
  const given = await easy();
  await phone(page, linkTo(given, { solves: [theirs(20)] }));
  await button(page, 'Play this puzzle').click();
  await solve(page, given, 60);
  await expect(title(page)).toHaveAccessibleName(/^Maya wins\. /);
  await button(page, 'Close').click();
  // the same dare again: both times, not another go at it
  await page.goto('./' + linkTo(given, { solves: [theirs(20)] }));
  await expect(title(page)).toHaveAccessibleName(/^Maya wins\. /);
  const own = async () =>
    ((await stored(page)).learn.sessions.dare as { own?: { secs: number }[] } | undefined)?.own?.[0]?.secs ?? 0;
  await expect.poll(own).toBeGreaterThan(59);
  const secs = await own();
  await page.goto('./' + linkTo(given, { solves: [{ ...theirs(secs), id: 78 }] }));
  await expect(title(page)).toHaveAccessibleName(/^A tie\. /);
  await page.goto('./' + linkTo(given, { solves: [{ ...theirs(secs - 5, 'Ola', 1), id: 79 }] }));
  await expect(title(page)).toHaveAccessibleName(/^No winner\. .*Ola .* with a hint\.$/);
});

test('someone new: Welcome after closing, after leaving halfway, and after solving, and the day counts', async ({
  page,
}) => {
  const given = await easy();
  await phone(page, linkTo(given, { solves: [theirs(900)] }), { fresh: true });
  await expect(page.getByRole('link', { name: 'Learn how sudoku works' })).toBeVisible();
  await button(page, 'Close').click();
  await expect(page).toHaveURL(/#\/welcome$/);
  await expect(page.locator('nav.tabbar')).toHaveCount(0);
  await button(page, 'Play Maya’s puzzle').click();
  await solve(page, given, 0, 10);
  await button(page, 'Leave puzzle').click();
  await expect(page).toHaveURL(/#\/welcome$/);
  await button(page, 'Keep playing').click();
  await solve(page, given, 60);
  await expect(title(page)).toHaveAccessibleName(/^You win/);
  await button(page, 'Close').click();
  await expect(page).toHaveURL(/#\/welcome$/);
  await expect(page.getByText('Learn harder ones')).toBeVisible();
  await page.getByText('Learn harder ones').click();
  await page.getByRole('dialog').getByText('Intermediate').click();
  await expect.poll(async () => (await stored(page)).app.welcomed).toBe(true);
  await page.goto('./#/today');
  await expect(page.locator('.today-sq.is-done')).toHaveCount(1);
});

test('the puzzle of the day: the best friend’s time waits on Today, and is gone after midnight', async ({ page }) => {
  const given = await dayPuzzle(DAY);
  const day = (id: number, secs: number, name: string) =>
    linkTo(given, { day: DAY, solves: [{ ...theirs(secs, name), id }] });
  await phone(page, day(1, 300, 'Ola'));
  await expect(page.getByText('Puzzle of the day')).toBeVisible();
  await page.goto('./' + day(2, 238, 'Maya'));
  await expect(title(page)).toHaveAccessibleName(/^Beat Maya’s/);
  await page.goto('./' + day(3, 400, 'Zoe'));
  await expect(title(page)).toHaveAccessibleName(/^Beat Zoe’s/);
  // a day that isn't this puzzle's is only a puzzle someone sent
  await page.goto('./' + linkTo(await easy(), { day: DAY, solves: [theirs(100, 'Eve')] }));
  await expect(title(page)).toHaveAccessibleName(/Eve/);
  await page.goto('./#/today');
  const row = page.locator('.today-list').getByRole('button', { name: /^Puzzle of the day/ });
  await expect(row).toContainText('Maya 3:58');
  await row.click();
  await expect(title(page)).toHaveAccessibleName(/^Beat Maya’s/);
  await page.goto('./#/today');
  await page.clock.setSystemTime(new Date(2026, 11, 26, 0, 1));
  await page.reload();
  await expect(row).toHaveText('Puzzle of the day');
});

test('a name taken out of a dare since isn’t sent back in the reply', async ({ page }) => {
  const given = await dayPuzzle(DAY);
  const signed = (name: string) => linkTo(given, { day: DAY, solves: [theirs(90, name)] });
  await phone(page, signed('Maya'));
  await expect(title(page)).toHaveAccessibleName(/^Beat Maya’s/);
  await page.goto('./' + signed(''));
  await expect(title(page)).toHaveAccessibleName('Beat 1 minute 30 seconds');
  await button(page, 'Play this puzzle').click();
  await solve(page, given, 60);
  await expect(title(page)).toHaveAccessibleName(/^You win\./);
  await expect(page.locator('.stage')).not.toContainText('Maya');
  await button(page, 'Send yours back').click();
  await expect.poll(async () => (await sent(page)).length).toBe(1);
  expect(read(hashOf((await sent(page))[0]), given)?.solves[0]).toMatchObject({ id: 77, name: '' });
});

test('a link without a time opens the day’s finished puzzle, and starts nothing over', async ({ page }) => {
  const given = await dayPuzzle(DAY);
  await phone(page, linkTo(given, { day: DAY, solves: [theirs(90)] }));
  await button(page, 'Play this puzzle').click();
  await solve(page, given, 60);
  await expect(title(page)).toHaveAccessibleName(/^You win\./);
  await page.goto('./' + linkTo(given, { day: DAY }));
  await button(page, 'Play this puzzle').click();
  await expect(title(page)).toHaveAccessibleName(/^You win\./);
  await page.goto('./#/today');
  await expect(page.locator('.today-list')).toContainText(/Maya 1:30, you 1:0\d/);
  await expect
    .poll(async () => (await stored(page)).learn.sessions['play:extra'] as { solved?: number } | undefined)
    .toMatchObject({ solved: 1 });
});

test('the same from Welcome', async ({ page }) => {
  const given = await dayPuzzle(DAY);
  await phone(page, linkTo(given, { day: DAY, solves: [theirs(90)] }), { fresh: true });
  await button(page, 'Play this puzzle').click();
  await solve(page, given, 60);
  await expect(title(page)).toHaveAccessibleName(/^You win\./);
  await page.goto('./' + linkTo(given, { day: DAY }));
  await expect(button(page, 'Play this puzzle')).toBeVisible();
  await button(page, 'Close').click();
  await button(page, 'Play the puzzle').click();
  await expect(title(page)).toHaveAccessibleName(/^You win\./);
});

for (const from of ['Paused', 'the row'] as const)
  test(`quit from ${from} after hints, a dare is no race from its link again: no winner, and no time to send`, async ({
    page,
  }) => {
    const given = await easy();
    const dare = linkTo(given, { solves: [theirs(100)] });
    await phone(page, dare);
    await button(page, 'Play this puzzle').click();
    await expect(page.getByText(/^Beat 1:40$/)).toBeVisible();
    await page.locator('.number-pad-key').first().waitFor();
    // the coach's own number too on Paused; from the row, a look at the numbers is enough
    for (let k = 0; k < (from === 'Paused' ? 4 : 3); k++) await page.keyboard.press('h');
    if (from === 'Paused') {
      await button(page, 'Pause').click();
      await button(page, 'Quit puzzle').click();
      await page.getByRole('dialog').getByRole('button', { name: 'Yes, quit' }).click();
    } else {
      await page.goto('./#/play');
      await button(page, 'Quit the puzzle sent to you').click();
    }
    await expect(page.locator('.play-resume')).toHaveCount(0);
    await page.goto('./' + dare);
    await button(page, 'Play this puzzle').click();
    await page.locator('.number-pad-key').first().waitFor();
    await expect(page.locator('.stage')).not.toContainText('Beat');
    await page.reload();
    await button(page, 'Keep playing').click();
    await expect(page.locator('.stage')).not.toContainText('Beat');
    await solve(page, given, 60);
    await expect(title(page)).toHaveAccessibleName(/^Solved in 1 minute/);
    await expect(button(page, 'Send yours back')).toHaveCount(0);
    // sent on, it's the puzzle without a time
    await button(page, 'Send puzzle').click();
    await expect(page.getByRole('dialog', { name: 'Send puzzle' })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'My time' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.goto('./' + dare);
    await expect(title(page)).toHaveAccessibleName('Maya sent you an Easy puzzle');
  });

test('someone new who opens their own reply, or the answer to it, still goes in by Welcome', async ({ page }) => {
  const given = await easy();
  await phone(page, linkTo(given, { solves: [theirs(900)] }), { fresh: true });
  await button(page, 'Play this puzzle').click();
  await solve(page, given, 60);
  await button(page, 'Send yours back').click();
  await expect.poll(async () => (await sent(page)).length).toBe(1);
  const reply = hashOf((await sent(page))[0]);
  const mineIs = read(reply, given)?.solves[1];
  if (!mineIs) throw new Error('no solve of mine');
  // from the chat: the app opens afresh
  await page.goto('about:blank');
  await page.goto('./' + reply);
  await expect(title(page)).toHaveAccessibleName(/^You win\./);
  await expect(button(page, 'New puzzle')).toHaveCount(0);
  await button(page, 'Open Gridschool').click();
  await expect(page).toHaveURL(/#\/welcome$/);
  // someone answers your time
  await page.goto('./' + linkTo(given, { solves: [mineIs, { ...theirs(400, 'Ola'), id: 78 }] }));
  await expect(title(page)).toHaveAccessibleName(/^You win\./);
  await expect(button(page, 'Send a new one')).toHaveCount(0);
  // two other people's
  await page.goto('./' + linkTo(given, { solves: [theirs(300), { ...theirs(400, 'Ola'), id: 78 }] }));
  await expect(title(page)).toHaveAccessibleName(/^Maya wins\./);
  await button(page, 'Open Gridschool').click();
  await expect(page).toHaveURL(/#\/welcome$/);
  expect((await stored(page)).app.welcomed).toBeFalsy();
});

for (const [n, at] of [
  [0, 1],
  [23, 0],
] as const)
  test(`Welcome’s New puzzle after Easy ${String(n + 1)} was sent: Easy ${String(at + 1)}`, async ({ page }) => {
    const { given } = await playPuzzle(0, n);
    await phone(page, linkTo(given, {}), { fresh: true });
    await button(page, 'Play this puzzle').click();
    await solve(page, given, 60);
    await button(page, 'Close').click();
    await button(page, 'New puzzle').click();
    await expect(page.getByRole('grid', { name: 'Sudoku board' })).toBeVisible();
    await expect.poll(async () => (await stored(page)).play.cur[0]).toBe(at);
    const next = (await playPuzzle(0, at)).given;
    await expect(page.locator('.board .board-digit')).toHaveCount(next.filter(Boolean).length);
    expect((await page.locator('.board .board-digit').allTextContents()).join('')).toBe(next.filter(Boolean).join(''));
  });

test('a damaged or made-up extra piece opens the plain puzzle', async ({ page }) => {
  const given = await easy();
  const good = linkTo(given, { solves: [theirs(252, 'Maya')] });
  await phone(page, good);
  await expect(title(page)).toHaveAccessibleName(/^Beat Maya’s/);
  const plain = good.split('/').slice(0, 3).join('/');
  for (const bad of [
    good.slice(0, -4),
    good + 'x',
    plain + '/dzzzz',
    plain + '/%E0%A4%A',
    plain + '/<b>x</b>',
    plain + '/d' + 'A'.repeat(5000),
  ]) {
    await page.goto('about:blank');
    await page.goto('./' + bad);
    await expect(title(page), bad.slice(0, 120)).toHaveText('Someone sent you an Easy puzzle');
    await expect(button(page, 'Play this puzzle')).toBeVisible();
  }
});

test('the name in Settings', async ({ page }) => {
  await phone(page, '#/settings');
  await page.getByRole('button', { name: /^Your name/ }).click();
  await page.getByRole('textbox', { name: 'Your name' }).fill('Bartholomew the Great');
  await expect(page.getByRole('textbox')).toHaveValue('Bartholomew ');
  await button(page, 'Done').click();
  await expect(page.getByRole('button', { name: /^Your name/ })).toContainText('Bartholomew');
  await page.reload();
  await expect(page.getByRole('button', { name: /^Your name/ })).toContainText('Bartholomew');
});

for (const theme of ['light', 'dark'] as const)
  test(`contrast, 44px targets, focus and motion, ${theme}`, async ({ page }) => {
    test.setTimeout(60_000);
    const given = await easy();
    const check = async () => {
      await page.clock.runFor(2000);
      await noSideScroll(page);
      await contrastAA(page);
      await targets44(page);
      await noRunningAnimations(page);
    };
    await phone(page, linkTo(given, { solves: [theirs(900, 'Maya', 2)] }), { fresh: true, theme });
    await check();
    expect(await focusRings(page)).toEqual(['Close', 'Play this puzzle', 'Learn how sudoku works']);
    await button(page, 'Play this puzzle').click();
    await solve(page, given, 60);
    await expect(title(page)).toHaveAccessibleName(/^You win/);
    await check();
    expect(await focusRings(page)).toEqual(['Close', 'Row 1, column 1, 5, given', 'Your name', 'Send yours back']);
    await button(page, 'Close').click();
    await expect(page).toHaveURL(/#\/welcome$/);
    await check();
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1;
      s.app.welcomed = true;
      localStorage.setItem('gsnext.save', JSON.stringify(s));
    });
    await page.goto('about:blank');
    await page.goto('./' + linkTo(given, { solves: [theirs(20, ''), { ...theirs(30, ''), id: 78 }] }));
    await expect(title(page)).toHaveAccessibleName(/^Sender wins/);
    await check();
  });
