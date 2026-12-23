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
const nav = (page: Page) => page.locator(isLaptop(page) ? 'nav.tabbar-rail' : 'nav.tabbar');
const tab = (page: Page, name: string) => nav(page).getByRole('link', { name, exact: true });

// Today's title is the date (the Alive direction). A first visit with no
// screen in the address goes to Welcome, so these tests open Today by name.
const todayTitle = (page: Page) =>
  page.getByRole('heading', { level: 1, name: /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, [A-Z][a-z]+ \d+$/ });

async function noSideScroll(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll, 'page is wider than the window').toBeLessThanOrEqual(client);
}

test('a first visit opens Welcome, with no tabs', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: 'Sudoku, one pattern at a time.' })).toBeVisible();
  await expect(page).toHaveURL(/#\/welcome$/);
  await expect(page.locator('nav.tabbar, nav.tabbar-rail')).toHaveCount(0);
});

test('the shell loads on Today with the fonts', async ({ page }) => {
  await page.goto('./#/today');
  await expect(todayTitle(page)).toBeVisible();
  await expect(nav(page)).toBeVisible();
  await expect(tab(page, 'Today')).toHaveAttribute('aria-current', 'page');
  // only one main nav is showing: the pill on phones, the rail on laptops
  await expect(page.locator(isLaptop(page) ? 'nav.tabbar' : 'nav.tabbar-rail')).toBeHidden();
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      display: document.fonts.check('800 28px "Bricolage Grotesque"'),
      body: document.fonts.check('400 17px "Atkinson Hyperlegible Next"'),
      board: document.fonts.check('800 28px Gabarito'),
      // Today's headline is the skill's name; its h1 is the date, set in the body face
      title: getComputedStyle(document.querySelector('h2') as Element).fontFamily,
    };
  });
  expect(fonts.display && fonts.body && fonts.board).toBe(true);
  expect(fonts.title).toContain('Bricolage Grotesque');
});

test('tabs switch screens', async ({ page }) => {
  // the switch itself, with gentle motion so no slide runs ('tabs slide' below checks the slide). In CI the Linux
  // WebKit build froze its page for seconds while a view transition was pending (run 50207067581's trace: no frames
  // drawn and the test's own checks blocked 4s), which no timer in the page can get round
  await page.emulateMedia({ reducedMotion: 'reduce' });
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
  // Settings: the gear (header on phones, rail on laptops), then back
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
  await expect(choice('Match device')).toHaveAttribute('aria-checked', 'true');
  await expectBg(page, 'rgb(232, 240, 255)');

  await choice('Dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expectBg(page, 'rgb(16, 21, 42)');
  expect(await themeColor(page)).toBe('#10152a');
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
  await choice('Match device').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await themeColor(page)).toBe('#e8f0ff');
});

test('a new install on a dark phone opens dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expectBg(page, 'rgb(16, 21, 42)');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`no sideways scroll at 320, 402 and 1280 wide (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    for (const width of [320, 402, 1280]) {
      await page.setViewportSize({ width, height: width < 900 ? 700 : 800 });
      for (const screen of ['today', 'learn', 'play', 'settings']) {
        await page.goto(`./#/${screen}`);
        await expect(page.locator('#screen-title')).toBeVisible();
        await noSideScroll(page);
      }
    }
  });
}

test('the tab pill sits in the window and clears the content', async ({ page }) => {
  test.skip(isLaptop(page), 'phones only');
  await page.goto('./#/today');
  const pill = await page.locator('nav.tabbar').boundingBox();
  const vp = page.viewportSize();
  expect(pill && vp).toBeTruthy();
  if (!pill || !vp) return;
  expect(pill.x).toBeGreaterThanOrEqual(0);
  expect(pill.x + pill.width).toBeLessThanOrEqual(vp.width);
  expect(pill.y + pill.height).toBeLessThanOrEqual(vp.height);
  // every tab is a full tap target
  for (const name of ['Today', 'Learn', 'Play']) {
    const box = await tab(page, name).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});

test('the rail holds the logo, three tabs and Settings', async ({ page }) => {
  test.skip(!isLaptop(page), 'laptops only');
  await page.goto('./#/today');
  const rail = page.locator('nav.tabbar-rail');
  await expect(rail.getByRole('img', { name: 'Gridschool' })).toBeVisible();
  await expect(rail.getByRole('link')).toHaveCount(4);
  const box = await rail.boundingBox();
  expect(box?.width).toBe(96);
  await rail.getByRole('link', { name: 'Settings' }).click();
  await expect(rail.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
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

// Alive fix 3: with motion on, tabs slide in tab order (Today, Learn, Play) and the pill moves across; going back
// slides the other way. Without view transitions or with motion off the switch is instant (the tests above).
test('tabs slide: a tab to the right slides forward, back slides back, and the screen arrives', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./#/today');
  await expect(todayTitle(page)).toBeVisible();
  const can = await page.evaluate(() => typeof document.startViewTransition === 'function');
  test.skip(!can, 'no view transitions in this browser: the switch is instant');
  // data-slide is set even when the stall timer skips the animation. Inspect the live root
  // animations when the browser has built the transition pseudo-elements.
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
      const transition = start(update);
      void transition.ready.then(
        () => {
          const names = document.getAnimations().flatMap((a) => (a instanceof CSSAnimation ? [a.animationName] : []));
          document.documentElement.dataset.observedAnimations = names.join(' ');
        },
        () => undefined,
      );
      return transition;
    };
  });
  const expectSlide = async () => {
    const root = page.locator('html');
    await expect(root).toHaveAttribute('data-observed-animations', /gs-slide-in/);
    await expect(root).toHaveAttribute('data-observed-animations', /gs-slide-out/);
    await root.evaluate((el) => {
      el.removeAttribute('data-observed-animations');
    });
  };
  const watch = () =>
    page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const seen: string[] = [];
          const mo = new MutationObserver(() => {
            const d = document.documentElement.dataset.slide;
            if (d) seen.push(d);
          });
          mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-slide'] });
          window.setTimeout(() => {
            mo.disconnect();
            resolve(seen);
          }, 900);
        }),
    );
  let seen = watch();
  await tab(page, 'Play').click();
  expect(await seen).toContain('forward');
  await expectSlide();
  await expect(page).toHaveURL(/#\/play$/);
  await expect(tab(page, 'Play')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('html')).not.toHaveAttribute('data-slide', /./);
  seen = watch();
  await tab(page, 'Learn').click();
  expect(await seen).toContain('back');
  await expectSlide();
  await expect(page).toHaveURL(/#\/learn$/);
  await expect(tab(page, 'Learn')).toHaveAttribute('aria-current', 'page');
  // Back is not a tab change: no slide
  seen = watch();
  await page.goBack();
  await expect(page).toHaveURL(/#\/play$/);
  expect(await seen).toEqual([]);
});
