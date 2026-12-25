// The two questions the puzzle scripts (skill-puzzles.mjs, level-puzzles.mjs) ask of every board on the way down,
// answered as the engine would but many times faster. Their tests ask the engine both again.
export const UNITS_OF = Array.from({ length: 81 }, (_, i) => [
  Math.floor(i / 9),
  9 + (i % 9),
  18 + Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3),
]);
export const UNITS = Array.from({ length: 27 }, (_, u) => UNITS_OF.flatMap((us, i) => (us.includes(u) ? [i] : [])));
export const SIZE = Array.from({ length: 512 }, (_, m) => m.toString(2).replaceAll('0', '').length);

/** The numbers taken in each row, column and box, one bit each. */
export function taken(b) {
  const used = new Int32Array(27);
  b.forEach((d, i) => d && UNITS_OF[i].forEach((u) => (used[u] |= 1 << (d - 1))));
  return used;
}
export const room = (used, i) => 511 & ~(used[UNITS_OF[i][0]] | used[UNITS_OF[i][1]] | used[UNITS_OF[i][2]]);

/** Whether there's exactly one way to fill it. */
export function oneAnswer(b) {
  const used = taken(b),
    empty = b.flatMap((d, i) => (d ? [] : [i]));
  let found = 0;
  const fill = (n) => {
    if (!n) return void found++;
    let at = 0,
      mask = 0,
      fewest = 10;
    for (let k = 0; k < n && fewest > 1; k++) {
      const m = room(used, empty[k]);
      if (SIZE[m] < fewest) [at, mask, fewest] = [k, m, SIZE[m]];
    }
    const i = empty[at];
    empty[at] = empty[n - 1];
    empty[n - 1] = i;
    for (; mask && found < 2; mask &= mask - 1) {
      const bit = mask & -mask;
      for (const u of UNITS_OF[i]) used[u] |= bit;
      fill(n - 1);
      for (const u of UNITS_OF[i]) used[u] &= ~bit;
    }
    empty[n - 1] = empty[at];
    empty[at] = i;
  };
  fill(empty.length);
  return found === 1;
}

/**
 * The board where naked and hidden singles stop, or null when they finish it. It's the same board whatever order they
 * go in, so a solve can start from there.
 */
export function pastSingles(puzzle) {
  const b = [...puzzle],
    used = taken(b);
  let left = b.filter((d) => !d).length;
  const put = (i, bit) => {
    b[i] = 32 - Math.clz32(bit);
    for (const u of UNITS_OF[i]) used[u] |= bit;
    left--;
  };
  for (let moved = true; moved && left;) {
    moved = false;
    for (let i = 0; i < 81; i++) {
      const m = b[i] ? 0 : room(used, i);
      if (SIZE[m] === 1) {
        put(i, m);
        moved = true;
      }
    }
    if (moved) continue;
    for (const unit of UNITS) {
      let once = 0,
        twice = 0;
      for (const i of unit) {
        const m = b[i] ? 0 : room(used, i);
        twice |= once & m;
        once |= m;
      }
      for (let only = once & ~twice; only; only &= only - 1) {
        const bit = only & -only;
        const i = unit.find((j) => !b[j] && room(used, j) & bit);
        if (i === undefined) continue;
        put(i, bit);
        moved = true;
      }
    }
  }
  return left ? b : null;
}
