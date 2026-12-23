// Review 4, round 7b: the small celebrations, components and wording fixes, one check each.
import { expect, test, type Page } from '@playwright/test';
import type { SaveV1 } from '../src/save';

/** Opens the app once (it writes a fresh save), changes the save, then opens the route. */
async function open(page: Page, route: string, mutate?: (s: SaveV1) => void) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.waitForFunction(() => !!localStorage.getItem('gsnext.save'));
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('gsnext.save') ?? '{}') as SaveV1);
  s.app.welcomed = true;
  mutate?.(s);
  s.rev += 1;
  await page.evaluate((json) => {
    localStorage.setItem('gsnext.save', json);
  }, JSON.stringify(s));
  await page.goto('about:blank');
  await page.goto('./#/' + route);
}
const lesson = (id: string) => (s: SaveV1) => {
  Object.assign((s.learn.lessons[id] ??= {} as never), {
    seen: true,
    learned: true,
    warm: true,
    drilled: true,
    passed: true,
  });
};

test('D25: Restore asks with Back up first as the main button, the same Cancel, and one Pip', async ({ page }) => {
  await open(page, 'settings/backup', lesson('scan'));
  await expect(page.locator('.settings-code')).toContainText('GS1.');
  const code = await page.locator('.settings-code').innerText();
  await page.goto('./#/settings/restore');
  await page.locator('textarea').fill(code);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  const ask = page.getByRole('dialog', { name: 'Replace your progress?' });
  const acts = ask.locator('.ui-btn');
  await expect(acts).toHaveText(['Back up first', 'Yes, replace', 'Cancel']);
  await expect(acts.nth(0)).not.toHaveClass(/ui-btn-white/);
  await expect(acts.nth(1)).toHaveClass(/ui-btn-white/);
  await expect(page.locator('.pip-svg:visible')).toHaveCount(1);
  await acts.nth(0).click();
  await expect(page).toHaveURL(/#\/settings\/backup$/);
});

test('E5, D25: About’s row says Why I made this, once, and its note shows one Pip', async ({ page }) => {
  await open(page, 'settings/about');
  await expect(page.getByText('The note from the person')).toHaveCount(0);
  await page.getByRole('button', { name: 'Why I made this' }).click();
  await expect(page.getByRole('dialog', { name: 'Why I made this' })).toBeVisible();
  await expect(page.locator('.pip-svg:visible')).toHaveCount(1);
});

test('E3, E4: Settings says Sound where nothing buzzes, Match device, and what the tint does', async ({ page }) => {
  await open(page, 'settings');
  await expect(page.getByRole('radio', { name: 'Match device' })).toBeVisible();
  const haptics = await page.getByRole('switch', { name: 'Haptics' }).count();
  await expect(page.getByRole('heading', { name: haptics ? 'Sound and touch' : 'Sound', exact: true })).toBeVisible();
  await expect(page.getByText('Tap a square to see its row, column and box.')).toBeVisible();
});

test('D18, D28: New puzzle isn’t the Start over arrow, and an idle Undo is muted at full strength', async ({
  page,
}) => {
  await open(page, 'play');
  await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
  await expect(page.locator('.play-game .board')).toBeVisible();
  const undo = page.locator('.ui-tools-btn').first();
  await expect(undo).toBeDisabled();
  const look = await undo.evaluate((e) => ({
    opacity: getComputedStyle(e).opacity,
    icon: getComputedStyle(e.querySelector('svg') as Element).color,
    label: getComputedStyle(e).color,
  }));
  expect(look.opacity).toBe('1');
  expect(look.icon).toBe(look.label);
  const fresh = await page.getByRole('button', { name: /new/i }).first().locator('svg').innerHTML();
  await open(page, 'learn/scan/useit', lesson('scan'));
  const again = await page.locator('.ui-tools-btn', { hasText: 'Start over' }).locator('svg').innerHTML();
  expect(fresh).not.toBe(again);
});

test('D21: Use it’s Hint is the paper button Play has', async ({ page }) => {
  await open(page, 'learn/scan/useit', lesson('scan'));
  await expect(page.locator('.ui-coach').getByRole('button', { name: 'Hint' })).toHaveClass(/ui-btn-white/);
});

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 375, height: 667 } });
  test('D19: Full notes’ Use it asks in two lines at most and says Use it once', async ({ page }) => {
    await open(page, 'learn/notes/useit', lesson('notes'));
    const ask = page.locator('.q-title');
    await expect(ask).toHaveText('Write the notes for each marked square.');
    const lines = await ask.evaluate((e) => {
      const r = document.createRange();
      r.selectNodeContents(e);
      return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
    });
    expect(lines).toBeLessThanOrEqual(2);
    await expect(page.getByText('Use it', { exact: true })).toHaveCount(1);
  });
});

test('D23: Watch’s Pip stands up to point, clear of the words', async ({ page }) => {
  await open(page, 'learn/scan/watch');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const gap = await page.locator('.watch-say').evaluate((e) => {
    // what's drawn (cap, arm, body), not the empty box round it
    const drawn = [...e.querySelectorAll('.pip-svg :is(path, rect, circle, ellipse)')].map(
      (x) => x.getBoundingClientRect().right,
    );
    return (e.querySelector('.watch-text') as Element).getBoundingClientRect().left - Math.max(...drawn);
  });
  expect(gap).toBeGreaterThanOrEqual(12);
});

test('D30: the coach’s Pip is bigger on a tall phone and a laptop', async ({ page }) => {
  await open(page, 'play');
  await page.getByRole('button', { name: 'Start an Easy puzzle' }).click();
  const pip = page.locator('.play-coach .pip-svg');
  await expect(pip).toBeVisible();
  expect(await pip.evaluate((e) => e.clientWidth || e.getBoundingClientRect().width)).toBeGreaterThanOrEqual(60);
});

test.describe('on a tablet', () => {
  test.use({ viewport: { width: 768, height: 1024 } });
  test('D24: Today’s dark cards keep apart and line up with the level card', async ({ page }) => {
    await open(page, 'today', (s) => {
      s.settings.theme = 'dark';
      s.app.intro = 'skipped';
    });
    const box = async (sel: string) => {
      const b = await page.locator(sel).boundingBox();
      if (!b) throw new Error(sel);
      return b;
    };
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const [next, list, level] = [await box('.today-next'), await box('.today-three'), await box('.today-side-card')];
    expect(list.x - (next.x + next.width)).toBeGreaterThanOrEqual(20);
    expect(Math.abs(list.x - level.x)).toBeLessThanOrEqual(1);
  });
});
