import { devBase } from './ports';
import { expect, test, type Page } from '@playwright/test';

// Every test fails on a console error or an uncaught exception.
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

const isLaptop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 900;
const nav = (page: Page) => page.locator('nav.tabbar');
const tab = (page: Page, name: string) => nav(page).getByRole('link', { name, exact: true });

// A first visit with no screen in the address goes to Welcome, so these tests open Today by name: day 1.
const todayTitle = (page: Page) => page.getByRole('heading', { level: 1, name: 'Day 1' });

async function noSideScroll(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll, 'page is wider than the window').toBeLessThanOrEqual(client);
}

test('a first visit opens Welcome, with no tabs', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: 'gridschool' })).toBeVisible();
  await expect(page).toHaveURL(/#\/welcome$/);
  await expect(page.locator('nav.tabbar')).toHaveCount(0);
});

test('the shell loads on Today with the fonts', async ({ page }) => {
  await page.goto('./#/today');
  await expect(todayTitle(page)).toBeVisible();
  await expect(nav(page)).toBeVisible();
  await expect(tab(page, 'Today')).toHaveAttribute('aria-current', 'page');
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      num: document.fonts.check('700 28px Unbounded'),
      text: document.fonts.check('500 17px Figtree'),
      loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')),
      // Today's headline is the skill's name; its h1 is the date, set in the reading face
      title: getComputedStyle(document.querySelector('h2') as Element).fontFamily,
    };
  });
  expect(fonts.num && fonts.text).toBe(true);
  expect(fonts.loaded.sort()).toEqual(['Figtree', 'Unbounded']);
  expect(fonts.title).toContain('Unbounded');
});

test('tabs switch screens', async ({ page }) => {
  await page.goto('./#/today');
  await tab(page, 'Learn').click();
  await expect(page).toHaveURL(/#\/learn$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
  await expect(tab(page, 'Learn')).toHaveAttribute('aria-current', 'page');
  await expect(tab(page, 'Today')).not.toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveTitle('Learn · Gridschool');
  await tab(page, 'Play').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Play' })).toBeVisible();
  // focus moved to the new title (checked directly: toBeFocused also needs the window focused, which a
  // background test browser isn't)
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('screen-title');
  await tab(page, 'Today').click();
  await expect(todayTitle(page)).toBeVisible();
  // Settings: the gear, then back
  await page.getByRole('link', { name: 'Settings' }).locator('visible=true').first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await page.goBack();
  await expect(todayTitle(page)).toBeVisible();
});

test('a deep link opens its screen, an unknown one opens Today', async ({ page }) => {
  await page.goto('./#/play');
  await expect(page.getByRole('heading', { level: 1, name: 'Play' })).toBeVisible();
  await page.goto('./#/nowhere');
  await expect(todayTitle(page)).toBeVisible();
});

// the page color eases over --t-base, so wait for it to settle
const bg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const expectBg = (page: Page, rgb: string) => expect.poll(() => bg(page)).toBe(rgb);
const themeColor = (page: Page) => page.locator('meta[name="theme-color"]').getAttribute('content');

test('theme: light, dark and auto, saved and live', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('./#/settings');
  const choice = (name: string) => page.getByRole('radio', { name });
  // a new install is auto
  await expect(choice('Auto')).toHaveAttribute('aria-checked', 'true');
  await expectBg(page, 'rgb(255, 255, 255)');

  await choice('Dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expectBg(page, 'rgb(2, 53, 42)');
  expect(await themeColor(page)).toBe('#02352a');
  // saved: a reload keeps it, with no flash (set before first paint)
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(choice('Dark')).toHaveAttribute('aria-checked', 'true');

  await choice('Light').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  // the phone going dark doesn't move a chosen theme
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  // auto follows the phone, live
  await choice('Auto').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await themeColor(page)).toBe('#ffffff');
});

test('a new install on a dark phone opens dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expectBg(page, 'rgb(2, 53, 42)');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`no sideways scroll at 320, 402 and 1280 wide (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    for (const width of [320, 402, 1280]) {
      await page.setViewportSize({ width, height: width < 900 ? 700 : 800 });
      for (const screen of ['learn', 'play', 'settings']) {
        await page.goto(`./#/${screen}`);
        await expect(page.locator('#screen-title')).toBeVisible();
        await noSideScroll(page);
      }
    }
  });
}

// Learn's tiles grow past their size for a moment as they arrive, and the page was wider than the window with them. Seen
// only when the check landed in that moment, so this goes through every moment of it
test('no sideways scroll at any moment while a page arrives, at 320 and 402', async ({ page }) => {
  for (const width of [320, 402]) {
    await page.setViewportSize({ width, height: 700 });
    for (const screen of ['today', 'learn', 'play', 'settings', 'type']) {
      await page.goto(`./#/${screen}`);
      await expect(page.locator('#screen-title')).toBeVisible();
      const most = await page.evaluate(() => {
        const all = document.getAnimations();
        let wide = 0;
        for (let t = 0; t <= 1500; t += 10) {
          for (const a of all) {
            a.pause();
            a.currentTime = t;
          }
          wide = Math.max(wide, document.documentElement.scrollWidth);
        }
        return wide;
      });
      expect(most, `${screen} at ${String(width)}`).toBeLessThanOrEqual(width);
    }
  }
});

test('the tab bar floats in the middle of the window, at every size; on a laptop, Today has it beside the days', async ({
  page,
}) => {
  for (const route of ['today', 'learn', 'play']) {
    await page.goto('./#/' + route);
    // the page itself, not the empty one before it: Today moves the bar on a laptop
    await expect(page.locator('#screen-title')).toBeVisible();
    const pill = await page.locator('nav.tabbar').boundingBox();
    const vp = page.viewportSize();
    expect(pill && vp).toBeTruthy();
    if (!pill || !vp) return;
    expect(pill.x).toBeGreaterThanOrEqual(0);
    expect(pill.x + pill.width).toBeLessThanOrEqual(vp.width);
    expect(pill.y + pill.height).toBeLessThanOrEqual(vp.height);
    const middle = route === 'today' && vp.width >= 1000 ? vp.width * 0.75 : vp.width / 2;
    expect(Math.abs(pill.x + pill.width / 2 - middle), route).toBeLessThanOrEqual(1);
    // every tab is a full tap target
    for (const name of ['Today', 'Learn', 'Play']) {
      const box = await tab(page, name).boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
  }
});

test('a laptop keeps Learn, Play and Settings in one centered column; Today fills the window, the days on its left half', async ({
  page,
}) => {
  test.skip(!isLaptop(page), 'laptops only');
  for (const screen of ['learn', 'play', 'settings']) {
    await page.goto(`./#/${screen}`);
    await expect(page.locator('#screen-title')).toBeVisible();
    const box = await page.locator('.app-frame').boundingBox();
    expect(box?.width, screen).toBe(600);
    expect(Math.abs((box?.x ?? 0) + 300 - 640), screen).toBeLessThanOrEqual(1);
  }
  await page.goto('./#/today');
  await expect(page.locator('#screen-title')).toBeVisible();
  const top = await page.locator('.today-top').boundingBox();
  expect(top).toMatchObject({ x: 0, y: 0, width: 640, height: 800 });
  // the tab bar is centered under the other half
  const bar = await nav(page).boundingBox();
  expect(Math.abs((bar?.x ?? 0) + (bar?.width ?? 0) / 2 - 960)).toBeLessThanOrEqual(1);
});

test('the tokens page computes contrast in light and dark', async ({ page }) => {
  await page.goto(devBase + '?tokens');
  await expect(page.getByRole('heading', { level: 1, name: 'Design tokens' })).toBeVisible();
  await expect(page.locator('.tokens-pane[data-theme="light"]').first()).toBeVisible();
  await expect(page.locator('.tokens-pane[data-theme="dark"]').first()).toBeVisible();
  const ratios = page.locator('.tokens-ratio');
  expect(await ratios.count()).toBeGreaterThan(20);
  await expect(page.locator('.tokens-ratio[data-grade="fail"]')).toHaveCount(0);
});

// Choosing a tab: the screen changes at once, the green square slides to the tab, and that icon's squares arrive.
test('the green square moves to the tab you choose, and its icon arrives', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./#/today');
  await expect(todayTitle(page)).toBeVisible();
  await expect(page.locator('.tabbar .is-arriving')).toHaveCount(0);
  const off = (name: string) =>
    page.evaluate((name) => {
      const mark = document.querySelector('.tabbar-mark')?.getBoundingClientRect();
      const at = [...document.querySelectorAll('.tabbar-tab')].find((a) => a.textContent === name);
      return Math.round((mark?.x ?? 0) - (at?.getBoundingClientRect().x ?? -999));
    }, name);
  for (const name of ['Play', 'Learn', 'Today']) {
    await tab(page, name).click();
    await expect(tab(page, name)).toHaveClass(/is-arriving/);
    await expect.poll(() => off(name)).toBe(0);
  }
});
