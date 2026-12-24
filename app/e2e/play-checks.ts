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
        // a chosen option's color is the cover that slides behind it
        const c = parse(
          e.matches('.ui-seg-opt[aria-checked="true"]')
            ? getComputedStyle(e.parentElement as Element, '::before').backgroundColor
            : getComputedStyle(e).backgroundColor,
        );
        // a board square: its fill is drawn over it (::after), then the beams that cross it, then the box under them
        if (e.matches('.board-cell')) {
          const r = e.getBoundingClientRect(),
            x = r.x + r.width / 2,
            y = r.y + r.height / 2;
          const under = [...(e.closest('.board')?.querySelectorAll('.board-beam:not(.is-outline), .board-box') ?? [])]
            .filter((u) => {
              const b = u.getBoundingClientRect();
              return b.left < x && x < b.right && b.top < y && y < b.bottom;
            })
            .sort((u) => (u.matches('.board-box') ? 1 : -1));
          const fill = getComputedStyle(e, '::after');
          const all = [
            fill.content === 'none' ? [0, 0, 0, 0] : parse(fill.backgroundColor),
            c,
            ...under.map((u) => parse(getComputedStyle(u).backgroundColor)),
          ] as RGBA[];
          for (const l of all) if (l[3] > 0 && !layers.some((x) => x[3] >= 1)) layers.push(l);
        } else if (c[3] > 0) layers.push(c);
        if (layers.some((l) => l[3] >= 1)) break;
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
    // gentle motion fades colors in 150-180ms, and a placed digit pops in 200ms: measure where they end (a slow
    // WebKit on CI caught a digit mid-pop at 2.90:1); a looping animation has no end and stays as it is
    for (const a of document.getAnimations())
      if (a instanceof CSSTransition || a.effect?.getTiming().iterations !== Infinity) a.finish();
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
    [
      ...document.querySelectorAll(
        '#main :is(button, a[href], [role="switch"], [role="radio"], input), [role="dialog"] button',
      ),
    ]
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
  // start before the first stop: focus the page itself, then Tab
  await page.evaluate(() => {
    document.querySelectorAll('[data-pc-seen]').forEach((e) => {
      e.removeAttribute('data-pc-seen');
    });
    (document.activeElement as HTMLElement | null)?.blur();
    document.body.tabIndex = -1;
    document.body.focus();
    document.body.removeAttribute('tabindex');
  });
  const names: string[] = [];
  const bad: string[] = [];
  // Safari's Tab skips buttons and links unless the person turns that on; Option+Tab reaches every control
  const key = page.context().browser()?.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab';
  for (let k = 0; k < max; k++) {
    await page.keyboard.press(key);
    const res = await page.evaluate(() => {
      const cm = (window as unknown as { __pcm: CM }).__pcm;
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return { name: '(body)', err: null, again: true };
      if (el.hasAttribute('data-pc-seen')) return { name: '', err: null, again: true };
      el.setAttribute('data-pc-seen', '');
      const again = false;
      const name = el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 24);
      if (!el.matches(':focus-visible')) return { name, err: `${name}: no :focus-visible`, again };
      const cs = getComputedStyle(el);
      if (cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) < 2)
        return { name, err: `${name}: no ring`, again };
      // a board square's ring is drawn inside it, on the square's own color
      const on = el.matches('.board-cell') ? el : (el.parentElement ?? el);
      const r = cm.ratio(cm.parse(cs.outlineColor), cm.bgOf(on));
      return { name, err: r < 3 ? `${name}: ring ${r.toFixed(2)}:1` : null, again };
    });
    if (res.again) {
      if (names.length) break;
      continue;
    }
    if (res.err) bad.push(res.err);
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

/** Motion off: nothing moves. Gentle motion's short fades and color changes (200ms at most) may still be running. */
export async function noRunningAnimations(page: Page) {
  const moving = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.playState === 'running')
      .flatMap((a) => {
        const e = a.effect as KeyframeEffect | null;
        const props = (e?.getKeyframes() ?? []).flatMap((k) => Object.keys(k));
        const long = Number(e?.getTiming().duration) > 200 || e?.getTiming().iterations === Infinity;
        return props.some((p) => /transform|translate|scale|rotate/.test(p)) || long
          ? [(a as CSSAnimation).animationName || props.join()]
          : [];
      }),
  );
  expect(moving).toEqual([]);
}
