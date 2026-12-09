import { test, type Page } from '@playwright/test';
const D = '/Users/davelleat/code/gridschool-review/rebuild/step6-shots/c-check/';
async function open(page: Page, route: string, theme = 'light', fresh = false) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./'); await page.waitForFunction(() => !!localStorage.getItem('gsnext.save'));
  await page.evaluate(([th, fresh]) => { const s = JSON.parse(localStorage.getItem('gsnext.save')!); if (!fresh) s.app.welcomed = true; s.settings.theme = th; s.rev++; localStorage.setItem('gsnext.save', JSON.stringify(s)); localStorage.setItem('gsnext.theme', th as string); }, [theme, fresh] as const);
  await page.goto('about:blank'); await page.goto('./#/' + route); await page.waitForTimeout(800);
}
const gap = (page: Page) => page.evaluate(() => { const b = document.querySelector('.board')?.getBoundingClientRect(); if (!b) return null; const below = [...document.querySelectorAll('button, a, p, h2')].map((e) => e.getBoundingClientRect()).filter((r) => r.top >= b.bottom - 1 && r.height > 0).map((r) => r.top); return { boardBottom: Math.round(b.bottom), nextTop: Math.round(Math.min(...below)), vh: innerHeight, sh: document.documentElement.scrollHeight }; });
test('402', async ({ page }) => {
  for (const [r, th, name, fresh] of [['learn/hiddensingle/watch','light','watch',false],['today','light','today-fresh',false],['today','dark','today-dark',false],['keep','light','keep',false],['learn/xwing/spot','light','spot',false],['welcome','light','welcome',true],['settings/backup','light','backup',false]] as const) {
    await open(page, r, th, fresh); console.log(name, JSON.stringify(await gap(page))); await page.screenshot({ path: D + name + '.png' });
  }
  await open(page, 'play'); await page.getByRole('button', { name: /Start an Easy/ }).click(); await page.waitForTimeout(600);
  console.log('play', JSON.stringify(await gap(page))); await page.screenshot({ path: D + 'play.png' });
  await open(page, 'learn/hiddensingle/practice');
  const cells = page.locator('.board .board-cell:not(.is-given)');
  const n = await cells.count();
  for (let k = 0; k < n; k++) { await cells.nth(k).click({ force: true }).catch(() => {}); await page.getByRole('button', { name: 'Check' }).click().catch(() => {}); await page.waitForTimeout(250); if (await page.getByText(/Not quite/).isVisible().catch(() => false)) break; }
  await page.screenshot({ path: D + 'practice-wrong.png' });
  console.log('legend vs panel', JSON.stringify(await page.evaluate(() => { const l = document.querySelector('.q-legend, .legend, [class*=legend]')?.getBoundingClientRect(); const p = document.querySelector('.ui-answer, [class*=answer-panel], .ap')?.getBoundingClientRect(); return { l: l && [Math.round(l.top), Math.round(l.bottom)], p: p && [Math.round(p.top), Math.round(p.bottom)], sh: document.documentElement.scrollHeight }; })));
});
test.describe('375', () => { test.use({ viewport: { width: 375, height: 667 } });
  test('375', async ({ page }) => { for (const [r, name] of [['learn/scan/useit','useit-375'],['learn/hiddensingle/watch','watch-375']] as const) { await open(page, r); console.log(name, JSON.stringify(await gap(page))); await page.screenshot({ path: D + name + '.png' }); } }); });
test.describe('1280', () => { test.use({ viewport: { width: 1280, height: 800 } });
  test('1280', async ({ page }) => { for (const [r, name] of [['today','today-1280'],['learn/hiddensingle/practice','practice-1280']] as const) { await open(page, r); await page.screenshot({ path: D + name + '.png' }); } }); });
