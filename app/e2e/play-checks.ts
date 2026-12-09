// Page checks for the Play screens, computed in the page: AA text contrast against the real colors behind each
// text, 44px targets (board squares excepted, as D-screens says), a 3:1 focus ring on every Tab stop, no sideways
// scroll, nothing under the tab pill, and motion off.
import { expect, type Page } from '@playwright/test';

export async function noSideScroll(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll, 'page is wider than the window').toBeLessThanOrEqual(client);
}

async function addColorMath(page: Page) {
  await page.evaluate(() => {
    type RGBA = [number, number, number, number];
    const w = window as unknown as Record<string, unknown>;
    if (w.__pcm) return;
    const parse = (c: string): RGBA => {
      let m = /^rgba?\(([^)]+)\)$/.exec(c);
      if (m?.[1]) {
        const p = m[1]
          .split(/[\s,/]+/)
          .filter(Boolean)
          .map(Number);
        return [(p[0] ?? 0) / 255, (p[1] ?? 0) / 255, (p[2] ?? 0) / 255, p[3] ?? 1];
      }
      m = /^color\(srgb ([^)]+)\)$/.exec(c);
      if (m?.[1]) {
        const p = m[1]
          .split(/[\s/]+/)
          .filter(Boolean)
          .map(Number);
        return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 1];
      }
      throw new Error('unparsed color ' + c);
    };
    const over = (top: RGBA, under: RGBA): RGBA => {
      const a = top[3] + under[3] * (1 - top[3]);
      if (a === 0) return [0, 0, 0, 0];
      const ch = (i: number) => ((top[i] ?? 0) * top[3] + (under[i] ?? 0) * under[3] * (1 - top[3])) / a;
      return [ch(0), ch(1), ch(2), a];
    };
    const lum = (c: RGBA) => {
      const f = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    };
    const ratio = (a: RGBA, b: RGBA) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
      return (x + 0.05) / (y + 0.05);
    };
    const bgOf = (el: Element): RGBA => {
      const layers: RGBA[] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] >= 1) break;
      }
      let acc = parse(getComputedStyle(document.body).backgroundColor);
      if (acc[3] < 1) acc = [1, 1, 1, 1];
      for (const l of layers.reverse()) acc = over(l, acc);
      return acc;
    };
    const opacityOf = (el: Element) => {
      let o = 1;
      for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
      return o;
    };
    const exempt = (el: Element) =>
      !!el.closest('[aria-hidden="true"], :disabled, [aria-disabled="true"], .sr-only, svg, .play-confetti');
    w.__pcm = { parse, over, ratio, bgOf, opacityOf, exempt };
  });
}

type CM = {
  parse: (c: string) => number[];
  over: (a: number[], b: number[]) => number[];
  ratio: (a: number[], b: number[]) => number;
  bgOf: (el: Element) => number[];
  opacityOf: (el: Element) => number;
  exempt: (el: Element) => boolean;
};

/** Every visible text passes AA against the solid color behind it. Returns how many were checked. */
export async function contrastAA(page: Page): Promise<number> {
  await addColorMath(page);
  const res = await page.evaluate(() => {
    const cm = (window as unknown as { __pcm: CM }).__pcm;
    const out: string[] = [];
    const seen = new Set<Element>();
    const walker = document.createTreeWalker(document.querySelector('#main') ?? document.body, NodeFilter.SHOW_TEXT);
    let checked = 0;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || seen.has(el) || !n.textContent?.trim()) continue;
      seen.add(el);
      if (cm.exempt(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') continue;
      const bg = cm.bgOf(el);
      const fg0 = cm.parse(cs.color);
      const fg = cm.over([fg0[0] ?? 0, fg0[1] ?? 0, fg0[2] ?? 0, (fg0[3] ?? 1) * cm.opacityOf(el)], bg);
      const size = parseFloat(cs.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      const need = large ? 3 : 4.5;
      const ratio = cm.ratio(fg, bg);
      checked++;
      if (ratio < need - 0.005)
        out.push(`${ratio.toFixed(2)} < ${String(need)}: "${n.textContent.trim().slice(0, 30)}" (${el.className})`);
    }
    return { out, checked };
  });
  expect(res.out).toEqual([]);
  return res.checked;
}

/** Buttons, links, switches and radios are 44px or more (board squares excepted). */
export async function targets44(page: Page) {
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('#main :is(button, a[href], [role="switch"], [role="radio"], input), [role="dialog"] button')]
      .filter((el) => !el.closest('.board'))
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && (r.width < 44 - 0.5 || r.height < 44 - 0.5))
      .map(
        ({ el, r }) =>
          `${el.getAttribute('aria-label') ?? el.textContent.trim()}: ${String(Math.round(r.width))}x${String(Math.round(r.height))}`,
      ),
  );
  expect(small).toEqual([]);
}

/** Tab through the screen: every stop shows :focus-visible with a 2px+ ring at 3:1. Returns the stops' names. */
export async function focusRings(page: Page, max = 60): Promise<string[]> {
  await addColorMath(page);
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });
  const names: string[] = [];
  const bad: string[] = [];
  for (let k = 0; k < max; k++) {
    await page.keyboard.press('Tab');
    const res = await page.evaluate(() => {
      const cm = (window as unknown as { __pcm: CM }).__pcm;
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return { name: '(body)', err: null };
      const name = el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 24);
      if (!el.matches(':focus-visible')) return { name, err: `${name}: no :focus-visible` };
      const cs = getComputedStyle(el);
      if (cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) < 2) return { name, err: `${name}: no ring` };
      const r = cm.ratio(cm.parse(cs.outlineColor), cm.bgOf(el.parentElement ?? el));
      return { name, err: r < 3 ? `${name}: ring ${r.toFixed(2)}:1` : null };
    });
    if (res.err) bad.push(res.err);
    if (names.includes(res.name) && res.name === names[0]) break;
    names.push(res.name);
  }
  expect(bad).toEqual([]);
  return names;
}

/** Nothing but the backdrop sits under the tab pill when scrolled to the end. */
export async function nothingUnderPill(page: Page) {
  const overlap = await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    const pill = document.querySelector('nav.tabbar');
    if (!pill || getComputedStyle(pill).display === 'none') return [];
    const top = pill.getBoundingClientRect().top;
    return [...document.querySelectorAll('#main :is(button, a, p, h1, h2, h3, .board)')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.height > 0 && r.bottom > top + 0.5;
      })
      .map((el) => el.textContent.trim().slice(0, 30));
  });
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  expect(overlap).toEqual([]);
}

export async function noRunningAnimations(page: Page) {
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
  expect(running).toBe(0);
}
