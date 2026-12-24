import type { Page } from '@playwright/test';

export type RGBA = [number, number, number, number];
/** What's painted behind a board square's words, top layer first, down to the first solid one. */
export type BoardLayers = (cell: Element, parse: (c: string) => RGBA) => RGBA[];

/** Adds window.__boardLayers. A square's fill is drawn over it (::after); under it are the beams that cross it, then
 *  its box: they're siblings, not its ancestors, so a walk up the page misses them. */
export async function addBoardLayers(page: Page) {
  await page.evaluate(() => {
    const layers: BoardLayers = (cell, parse) => {
      const r = cell.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      const under = (sel: string) =>
        [...(cell.closest('.board')?.querySelectorAll(sel) ?? [])]
          .filter((e) => {
            const b = e.getBoundingClientRect();
            return b.left < x && x < b.right && b.top < y && y < b.bottom;
          })
          .map((e) => parse(getComputedStyle(e).backgroundColor));
      const fill = getComputedStyle(cell, '::after');
      const all = [
        ...(fill.content === 'none' ? [] : [parse(fill.backgroundColor)]),
        parse(getComputedStyle(cell).backgroundColor),
        ...under('.board-beam:not(.is-outline, .is-off)'),
        ...under('.board-box'),
      ].filter((c) => c[3] > 0);
      const solid = all.findIndex((c) => c[3] >= 1);
      return solid < 0 ? all : all.slice(0, solid + 1);
    };
    (window as unknown as { __boardLayers: BoardLayers }).__boardLayers = layers;
  });
}
