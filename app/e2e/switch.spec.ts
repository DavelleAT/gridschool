// The switch (plan step 8), in real browsers, against a local server that serves the sites the way GitHub Pages does
// (e2e/switch/sites.ts: max-age=600, ETags, and a deploy swaps the whole site at once):
//   before = the old app (legacy-v55) at /gridschool/ + the preview at /next/; after = this build; rollback = the
//   old app again, as `deploy.yml -f site=legacy` publishes it.
// Each scenario keeps a tab of the app being replaced open while the other one opens (REVIEW-STEP3's cutover,
// rollback and redeploy scenarios, PLAN step 8 prerequisite), goes through both apps' real service workers, and
// checks that no progress is lost: what the old app saved, its unsaved play clock, a new-app move inside the write
// delay, progress made on a rolled-back old app (REVIEW-STEP3 "New blocker", fixed in ecbbe66) and a puzzle edited in
// two tabs during the handoff (REVIEW-STEP3 "Remaining blocker", fixed in 4bcfed7). Offline opens are checked after
// each deploy. Run after `npm run build`.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { manifestIdentity, type ManifestLike } from './manifest-identity';
import { pagesServer, type PagesServer } from './switch/sites';

// the old app's globals (classic scripts, js/*.js at legacy-v55), used to save through its own code
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the old app reads it (its current screen)
declare let page: string;
declare const progress: { lessons: { at(i: number): { mastered: boolean } }; prefs: { sound: boolean } };

declare const IDS: string[];
declare function save(): void;
declare function tabCanSave(): boolean;
declare function writeProgress(p: unknown): boolean;
declare function startGame(fresh?: boolean): void;
declare function render(): void;

type Save = {
  rev: number;
  settings: { sound: boolean };
  learn: { lessons: Record<string, { mastered?: boolean } | undefined> };
  play: { games: Record<string, { data: { b: number[] }; elapsed: number } | undefined> };
};
type Live = {
  prefs: { sound: boolean };
  lessons: Record<string, { mastered?: boolean } | undefined>;
  sessions: Record<string, { data: { b: number[] }; elapsed: number } | undefined>;
};

/** a returning player's save in the old app (v7, as the live app writes it) */
const SEED = {
  v: 7,
  welcomed: true,
  theme: 'light',
  lessons: { scan: { seen: true, mastered: true, stage: 'drill' }, notes: { seen: true, stage: 'learn' } },
  days: ['2026-12-01', '2026-12-02'],
};

let srv: PagesServer;
test.afterEach(async () => {
  await srv.close();
});

/** every tab's page errors; a scenario ends with none */
function watch(p: Page, errors: string[], name: string): Page {
  p.on('pageerror', (e) => {
    // WebKit reports the preview worker's update check as this error when the page moves on mid-fetch; the app catches it
    if (/^\/localhost:\d+\/\S*\/sw\.js due to access control checks\.$/.test(e.message)) return;
    errors.push(`${name}: ${e.message}`);
  });
  return p;
}

async function seed(ctx: BrowserContext, base: string, entries: Record<string, string>): Promise<void> {
  const p = await ctx.newPage();
  await p.goto(base + 'manifest.webmanifest');
  await p.evaluate((e) => {
    for (const [k, v] of Object.entries(e)) localStorage.setItem(k, v);
  }, entries);
  await p.close();
}

const get = (p: Page, key: string): Promise<string | null> => p.evaluate((k) => localStorage.getItem(k), key);
const json = async <T>(p: Page, key: string): Promise<T> => JSON.parse((await get(p, key)) ?? 'null') as T;
const saveOf = (p: Page) => json<Save>(p, 'gsnext.save');
const liveOf = (p: Page) => json<Live>(p, 'stillgrid-training');
const cacheKeys = (p: Page) => p.evaluate(async () => (await caches.keys()).sort());

/** Which app this tab shows, once it has drawn: never a blank page. */
async function shows(p: Page): Promise<'old' | 'new'> {
  await expect(p.locator('#app > *, #root > *').first()).toBeVisible({ timeout: 15_000 });
  return (await p.locator('#root').count()) ? 'new' : 'old';
}

/** The app's worker is installed and in charge of the origin's caches. */
async function newWorker(p: Page): Promise<void> {
  await expect
    .poll(async () => (await cacheKeys(p)).some((k) => k.startsWith('gsapp-')), { timeout: 20_000 })
    .toBe(true);
  await expect.poll(async () => (await cacheKeys(p)).some((k) => k.startsWith('gridschool-'))).toBe(false);
}

/**
 * Opens the new app the way a player does after a deploy. A tab may show the app it had once more (the browser keeps
 * a page up to 10 minutes, as Pages tells it to, and the old worker serves it); then the next open is the new app.
 * Every open shows a working app. Returns what each open showed.
 */
async function openNew(p: Page, url: string): Promise<string[]> {
  const seen: string[] = [];
  for (let i = 0; i < 3; i++) {
    await p.goto(url);
    seen.push(await shows(p));
    if (seen.at(-1) === 'new') return seen;
    await newWorker(p);
  }
  throw new Error('the new app never opened: ' + seen.join(', '));
}

/** The new app in this tab saves: it holds the old app's tab claim and the switch has run. */
async function newAppSaves(p: Page): Promise<void> {
  await expect
    .poll(async () => [(await get(p, 'gridschool-tab'))?.startsWith('gsnext:'), await get(p, 'gsnext.switched')], {
      timeout: 10_000,
    })
    .toEqual([true, '1']);
}

/** The old app in this tab saves (it holds its own claim). */
async function oldAppSaves(p: Page): Promise<void> {
  await expect.poll(() => p.evaluate(() => tabCanSave()), { timeout: 10_000 }).toBe(true);
}

async function oldWorker(p: Page): Promise<void> {
  await expect.poll(async () => (await cacheKeys(p)).includes('gridschool-v55'), { timeout: 20_000 }).toBe(true);
  await expect
    .poll(() => p.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.scriptURL ?? ''))
    .toMatch(/\/gridschool\/sw\.js$/);
}

async function offlineOpen(ctx: BrowserContext, p: Page): Promise<'old' | 'new'> {
  await ctx.setOffline(true);
  try {
    await p.reload();
    return await shows(p);
  } finally {
    await ctx.setOffline(false);
  }
}

async function setSound(p: Page, on: boolean): Promise<void> {
  await p.goto(p.url().replace(/#.*$/, '') + '#/settings');
  const sw = p.getByRole('switch', { name: /^Sound/ });
  await expect(sw).toBeVisible();
  if ((await sw.getAttribute('aria-checked')) !== String(on)) await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', String(on));
}

const board = (p: Page) => p.getByRole('grid', { name: 'Sudoku board' });

/** A digit in the first empty square of the open puzzle; returns the square's index. */
async function placeDigit(p: Page, nth = 0): Promise<number> {
  const sq = board(p).locator('.board-cell:not(.is-given)').nth(nth);
  await sq.click();
  const i = Number(await sq.getAttribute('data-i'));
  await p.keyboard.press('5');
  await expect(sq).toHaveAttribute('aria-label', /, 5, yours/);
  return i;
}

const firstGame = (s: { play: Save['play'] } | null) => Object.values(s?.play.games ?? {})[0];

test('cutover with an old-app tab open: the new app takes over, keeps everything, and the old tab can’t save', async ({
  context,
}) => {
  const errors: string[] = [];
  srv = await pagesServer('before');
  await seed(context, srv.base, { 'stillgrid-training': JSON.stringify(SEED) });

  // the old app, open in a tab, controlled by its worker; another site on the origin has a cache too
  const A = watch(await context.newPage(), errors, 'old tab');
  await A.goto(srv.base);
  expect(await shows(A)).toBe('old');
  await oldWorker(A);
  await A.evaluate(() => caches.open('other-site-cache'));
  // progress saved through the old app's own code, and a puzzle whose clock runs (saved by the old app only every
  // 15 s, on hide, or when another tab takes over)
  await A.evaluate(() => {
    progress.lessons.at(IDS.indexOf('kite')).mastered = true;
    save();
    page = 'play';
    startGame();
    render();
  });
  await expect.poll(async () => (await liveOf(A)).lessons.kite?.mastered).toBe(true);
  await expect(A.locator('.play-timer-t').first()).toHaveText(/:0[2-9]$/, { timeout: 8000 });

  // deploy
  srv.publish('after');
  const B = watch(await context.newPage(), errors, 'new tab');
  const opens = await openNew(B, srv.base);
  test.info().annotations.push({ type: 'opens after the deploy', description: opens.join(' → ') });
  await newAppSaves(B);

  // everything came over: the old app's progress and its play clock, saved by the old tab as it handed over
  const s = await saveOf(B);
  expect(s.learn.lessons.scan?.mastered).toBe(true);
  expect(s.learn.lessons.kite?.mastered).toBe(true);
  expect(firstGame(s)?.elapsed ?? 0).toBeGreaterThanOrEqual(1000);
  // the live key now holds the new app's save in the old app's format (a rollback keeps it)
  expect((await liveOf(B)).lessons.kite?.mastered).toBe(true);

  // the old tab is under its own cover and its own save path refuses
  await expect(A.locator('.tabcover-layer')).toBeVisible();
  await expect(A.locator('.tabcover-layer')).toContainText('Gridschool is open in another tab.');
  const before = await get(A, 'stillgrid-training');
  const tried = await A.evaluate(() => {
    progress.lessons.at(IDS.indexOf('xwing')).mastered = true;
    return [tabCanSave(), writeProgress(progress)];
  });
  expect(tried).toEqual([false, false]);
  expect(await get(A, 'stillgrid-training')).toBe(before);
  // a new-app change still saves, in both keys
  await setSound(B, true);
  await expect
    .poll(async () => [(await saveOf(B)).settings.sound, (await liveOf(B)).prefs.sound])
    .toEqual([true, true]);
  expect((await saveOf(B)).learn.lessons.xwing?.mastered).toBeFalsy();

  // the new worker: the old app's cache is gone, nobody else's; offline opens the new app with the progress
  await newWorker(B);
  expect(await cacheKeys(B)).toContain('other-site-cache');
  expect(await offlineOpen(context, B)).toBe('new');
  expect((await saveOf(B)).learn.lessons.kite?.mastered).toBe(true);

  // the old tab, opened again (a reload; an installed app reopened): the new app, no blank page, no reload loop
  await A.reload();
  expect(await shows(A)).toBe('new');
  await A.waitForTimeout(1000);
  expect(await shows(A)).toBe('new');
  expect(errors).toEqual([]);
});

test('rollback with a new-app tab open, then the new app again: progress made on each side is kept', async ({
  context,
}) => {
  const errors: string[] = [];
  srv = await pagesServer('after');
  await seed(context, srv.base, { 'stillgrid-training': JSON.stringify(SEED) });

  const A = watch(await context.newPage(), errors, 'new tab');
  await openNew(A, srv.base);
  await newAppSaves(A);
  await newWorker(A);
  await setSound(A, true);
  await A.goto(srv.base + '#/play');
  await A.getByRole('button', { name: 'Start an Easy puzzle' }).click();
  await expect(board(A)).toBeVisible();
  // a move, and the rollback lands inside its write delay
  const sq = await placeDigit(A);

  srv.publish('rollback');
  const B = watch(await context.newPage(), errors, 'old tab');
  await B.goto(srv.base);
  expect(await shows(B)).toBe('old');
  await oldAppSaves(B);
  // the new tab wrote what it had (the move too) to the old app's key before handing over, then stopped saving
  const live = await liveOf(B);
  expect(live.prefs.sound).toBe(true);
  expect(Object.values(live.sessions).some((g) => g?.data.b[sq] === 5)).toBe(true);
  expect(await B.evaluate(() => progress.prefs.sound)).toBe(true);
  await expect(A.getByText('Gridschool is open in another tab.').first()).toBeVisible();
  // the old app's worker is back; the new app's cache stays (the old worker deletes gridschool-* only)
  await oldWorker(B);
  expect((await cacheKeys(B)).some((k) => k.startsWith('gsapp-'))).toBe(true);

  // progress on the rolled-back app, through its own save
  await B.evaluate(() => {
    progress.lessons.at(IDS.indexOf('notes')).mastered = true;
    save();
  });
  await expect.poll(async () => (await liveOf(B)).lessons.notes?.mastered).toBe(true);
  // the covered new tab can't write over it: its keys are off, and a key pressed on its board changes nothing
  const liveText = await get(B, 'stillgrid-training');
  const saveText = await get(B, 'gsnext.save');
  await A.keyboard.press('6');
  await A.waitForTimeout(600);
  expect(await get(B, 'stillgrid-training')).toBe(liveText);
  expect(await get(B, 'gsnext.save')).toBe(saveText);
  // offline, the rolled-back app opens from its own cache with that progress
  expect(await offlineOpen(context, B)).toBe('old');
  expect(await B.evaluate(() => progress.lessons.at(IDS.indexOf('notes')).mastered)).toBe(true);
  await B.reload();
  expect(await shows(B)).toBe('old');
  await oldAppSaves(B);

  // the new app deployed again, the old tab still open
  srv.publish('after');
  const C = watch(await context.newPage(), errors, 'new tab 2');
  const opens = await openNew(C, srv.base);
  test.info().annotations.push({ type: 'opens after the redeploy', description: opens.join(' → ') });
  await newAppSaves(C);
  // the old app's progress won over the older gsnext.save (ecbbe66), the new app's own kept
  let s = await saveOf(C);
  expect(s.learn.lessons.notes?.mastered).toBe(true);
  expect(s.learn.lessons.scan?.mastered).toBe(true);
  expect(s.settings.sound).toBe(true);
  expect(Object.values(s.play.games).some((g) => g?.data.b[sq] === 5)).toBe(true);
  // the review's check: a settings change mirrors the save, and the old app's progress is still there after it
  await setSound(C, false);
  await expect.poll(async () => (await saveOf(C)).settings.sound).toBe(false);
  s = await saveOf(C);
  expect(s.learn.lessons.notes?.mastered).toBe(true);
  expect((await liveOf(C)).lessons.notes?.mastered).toBe(true);
  expect((await liveOf(C)).prefs.sound).toBe(false);
  // the old tab is covered again
  await expect(B.locator('.tabcover-layer')).toBeVisible();

  // the first new tab, open since before the rollback and never reloaded: "Use this tab" takes the save back, and it
  // goes on from the newest save
  await A.getByRole('button', { name: 'Use this tab' }).click();
  await expect(A.getByRole('button', { name: 'Use this tab' })).toHaveCount(0);
  await setSound(A, true);
  await expect.poll(async () => (await saveOf(A)).settings.sound).toBe(true);
  expect((await saveOf(A)).learn.lessons.notes?.mastered).toBe(true);
  expect((await liveOf(A)).lessons.notes?.mastered).toBe(true);
  await expect(C.getByText('Gridschool is open in another tab.').first()).toBeVisible();

  // the new worker again: the old cache gone, offline opens the new app
  await newWorker(C);
  expect(await offlineOpen(context, A)).toBe('new');
  expect((await saveOf(A)).learn.lessons.notes?.mastered).toBe(true);
  expect(errors).toEqual([]);
});

test('remaining blocker: a puzzle edited in a second tab during the handoff never erases the first tab’s move', async ({
  context,
}) => {
  const errors: string[] = [];
  srv = await pagesServer('after');
  await seed(context, srv.base, { 'stillgrid-training': JSON.stringify(SEED) });
  const A = watch(await context.newPage(), errors, 'tab A');
  // tab A answers other tabs a little late (a busy phone), so tab B spends a while starting on the older board
  await A.addInitScript(() => {
    const add = window.addEventListener.bind(window);
    window.addEventListener = ((type: string, fn: EventListener, o?: boolean | AddEventListenerOptions) => {
      if (type !== 'storage') {
        add(type, fn, o);
        return;
      }
      add(
        type,
        (e: Event) => {
          setTimeout(() => {
            fn(e);
          }, 150);
        },
        o,
      );
    }) as typeof window.addEventListener;
  });
  await openNew(A, srv.base + '#/play');
  await newAppSaves(A);
  await A.getByRole('button', { name: 'Start an Easy puzzle' }).click();
  await expect(board(A)).toBeVisible();
  await expect.poll(async () => firstGame(await saveOf(A))).toBeTruthy();
  // A's move, still inside its write delay when B opens the same puzzle
  const a = await placeDigit(A, 0);
  const B = watch(await context.newPage(), errors, 'tab B');
  await B.goto(srv.base + '#/play');
  // B tries to move as early as it can: on the board it loaded before it saves
  const cont = B.getByRole('button', { name: /^Continue your Easy puzzle/ });
  await cont.click();
  await expect(board(B)).toBeVisible();
  const sqB = board(B).locator('.board-cell:not(.is-given)').nth(1);
  await sqB.click();
  await B.keyboard.press('7');
  // once B saves, it shows A's move, and its own goes on top
  await newAppSaves(B);
  await expect(board(B).locator(`[data-i="${String(a)}"]`)).toHaveAttribute('aria-label', /, 5, yours/);
  await placeDigit(B, 2);
  await B.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  const g = firstGame(await saveOf(B));
  expect(g?.data.b[a]).toBe(5);
  expect(errors).toEqual([]);
});

test('the preview at /next/ after the switch: its players land on the same screen at /gridschool/, its worker and caches go, the save stays', async ({
  context,
}) => {
  const errors: string[] = [];
  srv = await pagesServer('before');
  await seed(context, srv.base, { 'stillgrid-training': JSON.stringify(SEED) });
  // a preview player: the preview's worker and cache, progress made in the preview
  const P = watch(await context.newPage(), errors, 'preview');
  await P.goto(srv.base + 'next/#/settings');
  await expect(P.locator('#root > *').first()).toBeVisible();
  await expect
    .poll(async () => (await cacheKeys(P)).some((k) => k.startsWith('gsnext-')), { timeout: 20_000 })
    .toBe(true);
  await setSound(P, true);
  await expect.poll(async () => (await saveOf(P)).settings.sound).toBe(true);
  expect(await get(P, 'gsnext.switched')).toBeNull();

  srv.publish('after');
  // the player comes back later (a new visit, not a hash change in the open page)
  await P.goto('about:blank');
  await P.goto(srv.base + 'next/#/learn');
  // Chromium checks the preview's worker for an update and the new one moves the page at once. WebKit may show the
  // preview the browser kept (up to 10 minutes, as Pages says) without checking: then opening /gridschool/ (the
  // installed app, a bookmark) asks the preview's worker to update, and that moves the preview page too.
  const moved = await expect(P)
    .toHaveURL(srv.base + '#/learn', { timeout: 8_000 })
    .then(() => true)
    .catch(() => false);
  test.info().annotations.push({ type: 'preview page moved by itself', description: String(moved) });
  if (!moved) {
    const Q = watch(await context.newPage(), errors, 'app');
    await openNew(Q, srv.base);
    await expect(P).toHaveURL(srv.base + '#/learn', { timeout: 15_000 });
    await Q.close();
  }
  await expect(P.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
  await newAppSaves(P);
  // the preview's progress came over (the live save hadn't changed since the preview imported it)
  expect((await saveOf(P)).settings.sound).toBe(true);
  expect((await saveOf(P)).learn.lessons.scan?.mastered).toBe(true);
  // the preview's worker unregistered itself and cleared its own caches, nothing else
  await expect
    .poll(
      () =>
        P.evaluate(async () =>
          (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort(),
        ),
      { timeout: 20_000 },
    )
    .toEqual(['/gridschool/']);
  await expect.poll(async () => (await cacheKeys(P)).some((k) => k.startsWith('gsnext-'))).toBe(false);
  await newWorker(P);
  expect(await get(P, 'gsnext.save')).not.toBeNull();
  expect(errors).toEqual([]);
});

test('a preview player who only opens /gridschool/ after the switch: the preview’s worker goes too', async ({
  context,
}) => {
  srv = await pagesServer('before');
  const P = await context.newPage();
  await P.goto(srv.base + 'next/');
  // the preview's worker installed and running, as a preview player has it
  await P.evaluate(async () => {
    const r = await navigator.serviceWorker.ready;
    while (r.active?.state !== 'activated') await new Promise((x) => setTimeout(x, 100));
  });
  expect((await cacheKeys(P)).some((k) => k.startsWith('gsnext-'))).toBe(true);
  srv.publish('after');
  await openNew(P, srv.base);
  await expect
    .poll(
      () =>
        P.evaluate(async () =>
          (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort(),
        ),
      { timeout: 20_000 },
    )
    .toEqual(['/gridschool/']);
  await expect
    .poll(async () => (await cacheKeys(P)).filter((k) => k.startsWith('gsnext-')), { timeout: 10_000 })
    .toEqual([]);
});

test('the old app’s addresses and bookmarks open the new app on the right screen', async ({ context }) => {
  srv = await pagesServer('after');
  await seed(context, srv.base, { 'stillgrid-training': JSON.stringify(SEED) });
  const p = await context.newPage();
  // the old app had one address (no routes in the URL; start_url ./): Today for a returning player
  for (const path of ['', 'index.html', '?source=pwa', '#']) {
    await p.goto(srv.base + path);
    expect(await shows(p)).toBe('new');
    await expect(p.locator('#screen-title')).toBeAttached();
    await expect(p.getByRole('heading', { level: 1, name: 'Learn' })).toHaveCount(0);
  }
  // a bookmark whose fragment has a broken escape (old URLs could carry any fragment): the normal route, no error
  for (const hash of ['#%', '#/learn/%E0%A4%A', '#%zz']) {
    const r = await context.newPage();
    const errors: string[] = [];
    r.on('pageerror', (e) => errors.push(e.message));
    r.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await r.goto(srv.base + hash);
    expect(await shows(r)).toBe('new');
    await expect(r.locator('#screen-title')).toBeAttached();
    await expect(r.getByRole('heading', { level: 1, name: 'Learn' })).toHaveCount(0);
    expect(errors).toEqual([]);
    await r.close();
  }
  // without the slash, Pages redirects
  await p.goto(srv.base.replace(/\/$/, ''));
  expect(await shows(p)).toBe('new');
  // the new app's own links
  await p.goto(srv.base + '#/learn');
  await expect(p.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
  // someone new opens the old app's address: Welcome
  const q = await (await context.browser()?.newContext())?.newPage();
  if (q) {
    await q.goto(srv.base);
    await expect(q).toHaveURL(/#\/welcome$/);
    await q.context().close();
  }
});

test('the manifest keeps the old app’s identity: installed apps update in place', async ({ request }) => {
  srv = await pagesServer('before');
  // the W3C id: an explicit id resolves against the start URL's origin, a missing one is the start URL (review B1)
  const identity = async () => {
    const res = await request.get(srv.base + 'manifest.webmanifest');
    return manifestIdentity((await res.json()) as ManifestLike, res.url());
  };
  const old = await identity();
  expect(old).toMatchObject({ id: srv.base, start: srv.base, explicitId: false });
  srv.publish('after');
  expect(await identity()).toEqual(old);
  srv.publish('rollback');
  expect(await identity()).toEqual(old);
});

test('the first open after the switch paints in the theme chosen in the old app, light or dark', async ({
  browser,
}) => {
  srv = await pagesServer('after');
  for (const [phone, chosen] of [
    ['dark', 'light'],
    ['light', 'dark'],
  ] as const) {
    const ctx = await browser.newContext({ colorScheme: phone });
    await seed(ctx, srv.base, { 'stillgrid-training': JSON.stringify({ ...SEED, theme: chosen }) });
    const p = await ctx.newPage();
    // before any script of the app's runs: what the page paints first
    await p.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        sessionStorage.setItem('first-theme', document.documentElement.dataset.theme ?? '');
      });
    });
    await p.goto(srv.base);
    expect(await shows(p)).toBe('new');
    expect(await p.evaluate(() => sessionStorage.getItem('first-theme'))).toBe(chosen);
    await expect(p.locator('html')).toHaveAttribute('data-theme', chosen);
    await newAppSaves(p);
    expect(await get(p, 'gsnext.theme')).toBe(chosen);
    await ctx.close();
  }
});

test('an update waits while an open tab needs a cold lesson offline', async ({ page, context }) => {
  srv = await pagesServer('after');
  await page.goto(srv.base + '#/play');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const old = await cacheKeys(page);
  srv.updateLesson();
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.ready).update();
  });
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).waiting?.state))
    .toBe('installed');
  expect(await cacheKeys(page)).toEqual(expect.arrayContaining([...old, 'gsapp-000000000000']));
  await context.setOffline(true);
  await page.goto(srv.base + '#/learn/scan/watch');
  await expect(page.locator('.teach .board')).toBeVisible();
  await context.setOffline(false);
  // a page of the same site that no worker controls: it sees the update take over once the app's last tab has closed.
  // Opening the app straight away can beat the browser to it, and then the old version rightly keeps that tab too.
  const outside = await context.newPage();
  await outside.goto(new URL('/', srv.base).href);
  expect(await cacheKeys(outside)).toEqual(expect.arrayContaining([...old, 'gsapp-000000000000']));
  await page.close();
  await expect.poll(() => cacheKeys(outside)).toEqual(['gsapp-000000000000']);
  const next = await context.newPage();
  await next.goto(srv.base + '#/learn/scan/watch');
  expect(await cacheKeys(next)).toEqual(['gsapp-000000000000']);
  await expect(next.locator('.teach .board')).toBeVisible();
});

test('online reload can open a cold lesson offline from the waiting update', async ({ page, context }) => {
  srv = await pagesServer('after');
  await page.goto(srv.base + '#/play');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  srv.updateLesson();
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.ready).update();
  });
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).waiting?.state))
    .toBe('installed');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Play' })).toBeVisible();
  await expect(page.locator('script[src*="/updated-assets/"]')).toHaveCount(1);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).waiting?.state)).toBe('installed');
  await context.setOffline(true);
  await page.evaluate(() => {
    location.hash = '#/learn/scan/watch';
  });
  await expect(page.locator('.teach .board')).toBeVisible();
  await context.setOffline(false);
});
