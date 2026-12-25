// Makes src/engine/level-puzzles.ts: Play's puzzles after the first 40 of each level.
//
//   nice -n 15 node scripts/level-puzzles.mjs            (from app/; add --seeds=N to stop earlier)
//
// Nothing here is random but the seed. Seed s fills a whole grid, takes numbers out in a shuffled order while the
// puzzle keeps one answer, and takes the hardest puzzle it passed for a level still wanted. A Medium, Hard or Expert
// one that nearly fits is then nudged (numbers taken out and put back from the same grid, going after a rarer skill if
// one turns up) until it meets every rule, or dropped. Seeds are read in order, one puzzle at most from each, so the same seeds give the same file on any
// machine. A level wants its share of each hardest skill; after BUDGET seeds it stops waiting for rare ones and fills
// their places with its other skills. A level that goes LEVEL_STALL seeds without a puzzle is given up with what it
// has. The rules are in src/engine/levelRules.ts; levelPuzzles.test.ts checks every puzzle against them again.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createServer } from 'vite';
import { format, resolveConfig } from 'prettier';
import { SIZE, UNITS_OF, oneAnswer, pastSingles } from './puzzle-fast.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = fileURLToPath(new URL('../src/engine/level-puzzles.ts', import.meta.url));
const THREADS = 2;
const BLOCK = 40;
/** a level still short of a skill's share after this many seeds fills its places with its other skills */
const BUDGET = 30_000;
const LEVEL_STALL = 8_000;
const PRINT_EVERY = 10_000;
/** more of each level, in runs of 40 made like the first 40 */
const RUNS = 4;
const NUDGES = 600;
const PATIENCE = 250;
const SALT = 0x1e7e1;

async function engine() {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  const load = (m) => server.ssrLoadModule('/src/engine/' + m);
  return {
    server,
    E: await load('index.ts'),
    R: await load('skillRules.ts'),
    V: await load('levelRules.ts'),
    skills: await load('skill-puzzles.ts'),
  };
}

/** Whether any hidden group rules something out: asking the engine is half the time of a solve. */
function hiddenGroup(E, m) {
  for (const unit of E.units) {
    const at = Array.from({ length: 9 }, () => 0);
    let empty = 0;
    unit.forEach((i, k) => {
      if (!m[i]) return;
      empty++;
      for (let d = 0; d < 9; d++) if (m[i] & (1 << d)) at[d] |= 1 << k;
    });
    const some = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((d) => SIZE[at[d]] >= 2);
    const look = (from, squares, numbers, n) => {
      for (let k = from; k < some.length; k++) {
        const d = some[k],
          here = squares | at[d];
        if (SIZE[here] > 4) continue;
        const ns = numbers | (1 << d);
        // n + 1 numbers in n + 1 squares, with room for something else in one of them
        if (n >= 1 && SIZE[here] === n + 1 && empty > n + 1 && unit.some((i, p) => here & (1 << p) && m[i] & ~ns))
          return true;
        if (n < 3 && look(k + 1, here, ns, n + 1)) return true;
      }
      return false;
    };
    if (look(0, 0, 0, 0)) return true;
  }
  return false;
}

/**
 * The engine's solve from the board where singles stop, step for step what its trace gives, and what the level rules
 * ask of it. null when singles finish the puzzle.
 */
function grade(E, V, puzzle, without = []) {
  const stuck = pastSingles(puzzle);
  if (!stuck) return null;
  const { S } = E;
  const b = [...stuck],
    m = E.candidates(b),
    steps = [],
    late = [];
  let empty = b.filter((d) => !d).length;
  const single = () => {
    for (let i = 0; i < 81; i++)
      if (SIZE[m[i]] === 1) return { t: S.NAKED_SINGLE, put: [i, 32 - Math.clz32(m[i])], cut: [] };
    for (const unit of E.units)
      for (let d = 0; d < 9; d++) {
        let at = -1,
          n = 0;
        for (const i of unit) if (m[i] & (1 << d)) [at, n] = [i, n + 1];
        if (n === 1) return { t: S.HIDDEN_SINGLE, put: [at, d + 1], cut: [] };
      }
    return null;
  };
  const patterns = E.logicOrder.slice(2).filter((t) => !without.includes(t));
  let left = 0,
    count = 0;
  while (empty) {
    let mv = single();
    if (!mv)
      for (const t of patterns) {
        if (t === S.HIDDEN_SUBSET && !hiddenGroup(E, m)) continue;
        if ((mv = E.findMoves(b, m, t)[0])) break;
      }
    if (!mv) return { done: false };
    E.apply(b, m, mv);
    steps.push(mv);
    if (mv.put) {
      empty--;
      late.push(mv.put[0]);
    } else {
      left = empty;
      late.length = 0;
      count++;
    }
  }
  const top = V.hardestOf(steps);
  const L = V.LEVEL_RULES.findIndex((r) => r.own.includes(top));
  const others = new Set();
  let own = 0,
    out = 0;
  for (const s of steps) {
    if (V.LEVEL_RULES[L].own.includes(s.t)) own++;
    if (!E.LEVEL_SKILLS[L].includes(s.t)) out++;
    if (s.t !== top && s.t !== S.NAKED_SINGLE && s.t !== S.HIDDEN_SINGLE) others.add(s.t);
  }
  return { done: true, top, L, left, late, own, out, steps: count, others: others.size, taken: steps };
}

/** levelRules' neededSteps, on the faster solve. */
function needed(E, V, puzzle, r) {
  const rule = V.LEVEL_RULES[r.L];
  const without = [];
  let last = r;
  for (const t of E.logicOrder) {
    if (!rule.own.includes(t) || t === r.top || !last.taken.some((s) => s.t === t)) continue;
    const next = grade(E, V, puzzle, [...without, t]);
    if (next?.done && next.top === r.top) {
      without.push(t);
      last = next;
    }
  }
  return last.own;
}

/** How far from an even spread: lines and boxes with too few numbers or too many. */
function crowding(b, rule) {
  const n = new Int32Array(27);
  b.forEach((d, i) => d && UNITS_OF[i].forEach((u) => n[u]++));
  return n.reduce((a, k, u) => {
    const [least, most] = u < 18 ? [1, rule.mostLine] : [2, rule.mostBox];
    return a + Math.max(0, least - k) + Math.max(0, k - most);
  }, 0);
}

/** The puzzle seed `seed` gives: the hardest one it passes through for a level and skill still wanted, or none. */
function search(E, V, seed, wanted, lacking) {
  const rand = E.spotRand(E.spotSeed(seed, SALT));
  const shuffled = (a) => {
    const out = [...a];
    for (let i = out.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const full = E.solutions(new Array(81).fill(0), 1, shuffled)[0];
  const rank = (t) => (E.techRank[t] ?? 0) * 100 + E.logicOrder.indexOf(t);
  const [easyRule] = V.LEVEL_RULES;
  const easyAt = easyRule.givens[0] + rand(easyRule.givens[1] - easyRule.givens[0] + 1);
  const b = [...full];
  let givens = 81,
    easy = null;
  const starts = [];
  for (const i of shuffled(E.cells)) {
    if (givens <= V.LEVEL_RULES[3].givens[0]) break;
    const d = b[i];
    b[i] = 0;
    if (!oneAnswer(b)) {
      b[i] = d;
      continue;
    }
    givens--;
    if (givens > easyRule.givens[1]) continue;
    const r = grade(E, V, b);
    if (r === null) {
      if (givens === easyAt) easy = [...b];
      continue;
    }
    // numbers only come out from here, so a puzzle nothing finishes ends the search
    if (!r.done) break;
    if (
      givens <= V.LEVEL_RULES[1].givens[1] &&
      wanted[r.L].includes(r.top) &&
      (!starts[r.L] || rank(r.top) > rank(starts[r.L].r.top))
    )
      starts[r.L] = { b: [...b], r };
  }

  const nudge = (start) => {
    let { b: c, r } = start;
    let target = r.top;
    const L = r.L,
      rule = V.LEVEL_RULES[L],
      [lo, hi] = rule.givens;
    const count = (p) => p.reduce((n, d) => n + (d ? 1 : 0), 0);
    const short = (x, y) => Math.max(0, y - x);
    const fitness = (p, x) => {
      if (!x?.done || x.top !== target) return -Infinity;
      const n = count(p);
      // needed steps take a few solves to count, so only once there are enough of them at all
      if (x.own >= V.NEEDED && x.need === undefined) x.need = needed(E, V, p, x);
      return (
        Math.min(V.NEEDED, x.need ?? x.own) * 20 +
        (x.need === undefined ? 0 : 1) -
        3 * crowding(p, rule) -
        Math.max(0, x.left - V.LATE) +
        Math.min(rule.others, x.others) * 8 -
        8 * x.out -
        6 * (short(n, lo) + short(hi, n)) -
        4 * (short(x.steps, rule.steps[0]) + short(rule.steps[1], x.steps))
      );
    };
    const fits = (p, x) =>
      x.need >= V.NEEDED &&
      x.left <= V.LATE &&
      !x.out &&
      x.others >= rule.others &&
      count(p) >= lo &&
      count(p) <= hi &&
      V.spread(p, rule) &&
      !V.levelFit(p, L).faults.length;
    let f = fitness(c, r),
      since = 0;
    for (let n = 0; n < NUDGES && since < PATIENCE; n++, since++) {
      if (fits(c, r)) return c;
      const c2 = [...c];
      const gv = E.cells.filter((i) => c2[i]),
        bl = E.cells.filter((i) => !c2[i]);
      // mostly into the squares singles fill after the last pattern: a number there makes that step come later
      const add = () => {
        const i = r.late.length && rand(10) < 7 ? r.late[rand(r.late.length)] : bl[rand(bl.length)];
        c2[i] = full[i];
      };
      const drop = () => {
        c2[gv[rand(gv.length)]] = 0;
      };
      const kind = rand(5);
      if (kind === 0) drop();
      else if (kind === 1) add();
      else {
        drop();
        add();
        if (kind === 4) {
          drop();
          add();
        }
      }
      if (!oneAnswer(c2)) continue;
      const r2 = grade(E, V, c2);
      // a rarer skill the level is still short of turned up on the way: go after that one instead
      if (
        r2?.done &&
        r2.L === L &&
        r2.top !== target &&
        lacking[L].includes(r2.top) &&
        (!lacking[L].includes(target) || rank(r2.top) > rank(target))
      ) {
        target = r2.top;
        [c, r, f, since] = [c2, r2, fitness(c2, r2), 0];
        continue;
      }
      const f2 = fitness(c2, r2);
      if (f2 >= f) {
        if (f2 > f) since = 0;
        [c, r, f] = [c2, r2, f2];
      }
    }
    return null;
  };

  for (const L of [3, 2, 1]) {
    const start = starts[L];
    if (!start) continue;
    const puzzle = nudge(start);
    if (puzzle) return { L, puzzle };
  }
  if (easy && wanted[0].length) {
    const fit = V.levelFit(easy, 0);
    if (!fit.faults.length && wanted[0].includes(fit.hardest)) return { L: 0, puzzle: easy };
  }
  return null;
}

if (!isMainThread) {
  const { E, R, V, skills } = await engine();
  const old = await R.existingPuzzles({ min: V.LEVEL_RULES[3].givens[0], max: V.LEVEL_RULES[0].givens[1] });
  for (const p of Object.values(skills.SKILL_PUZZLES).flat()) old.add(R.canonical(p));
  parentPort.on('message', ({ from, to, wanted, lacking }) => {
    if (from === undefined) process.exit(0);
    const out = [];
    for (let seed = from; seed < to; seed += workerData.step) {
      const found = search(E, V, seed, wanted, lacking);
      if (!found) continue;
      const fit = V.levelFit(found.puzzle, found.L);
      const puzzle = found.puzzle.join(''),
        form = R.canonical(puzzle);
      if (old.has(form)) continue;
      const givens = found.puzzle.filter(Boolean).length;
      out.push({ seed, L: found.L, t: fit.hardest, uses: fit.uses, steps: fit.steps, givens, puzzle, form });
    }
    parentPort.postMessage(out);
  });
  parentPort.postMessage('ready');
} else {
  const limit = Number(process.argv.find((a) => a.startsWith('--seeds='))?.slice(8) ?? 2_000_000);
  const { server, E, V } = await engine();
  const started = Date.now();
  const workers = Array.from(
    { length: THREADS },
    () => new Worker(new URL(import.meta.url), { workerData: { step: THREADS } }),
  );
  const ask = (w, message) =>
    new Promise((resolve, reject) => {
      const done = (message) => {
        w.off('error', reject);
        resolve(message);
      };
      w.once('message', done);
      w.once('error', reject);
      if (message) w.postMessage(message);
    });
  await Promise.all(workers.map((w) => ask(w)));

  const levels = V.LEVEL_RULES.map((rule) => ({
    full: RUNS * rule.mix.reduce((a, [, n]) => a + n, 0),
    chosen: [],
    last: 0,
    skills: rule.mix.map(([t, n]) => ({ t, share: n, got: 0 })),
  }));
  const forms = new Set();
  /** how many of a level's finds fill its places: each skill up to its share, then any */
  const shares = (level) => level.skills.reduce((a, s) => a + Math.min(s.got, RUNS * s.share), 0);
  /** the hardest skills a level still takes */
  const wantedAt = (level, seed) => {
    if (seed - level.last > LEVEL_STALL || shares(level) >= level.full) return [];
    // past the budget, a level that has enough puzzles stops waiting for the rare ones
    if (seed > BUDGET && level.chosen.length >= level.full) return [];
    return level.skills.filter((s) => s.got < level.full).map((s) => s.t);
  };
  const report = (seed) => {
    const counts = levels
      .map((l, L) => {
        const by = l.skills.map((s) => `${E.IDS[s.t]} ${String(s.got)}`).join(', ');
        return `${E.PLAY_KEYS[L]} ${String(Math.min(l.chosen.length, l.full))}/${String(l.full)} (${by})`;
      })
      .join('; ');
    console.log(`${String(seed)} seeds, ${String(Math.round((Date.now() - started) / 1000))}s: ${counts}`);
  };

  let next = 1,
    printed = started;
  while (next <= limit) {
    const wanted = levels.map((l) => wantedAt(l, next));
    if (!wanted.some((w) => w.length)) break;
    const lacking = levels.map((l) => l.skills.filter((s) => s.got < RUNS * s.share).map((s) => s.t));
    const to = Math.min(next + BLOCK * THREADS, limit + 1);
    const results = (await Promise.all(workers.map((w, k) => ask(w, { from: next + k, to, wanted, lacking })))).flat();
    results.sort((a, b) => a.seed - b.seed);
    for (const found of results) {
      const level = levels[found.L];
      if (!wantedAt(level, found.seed).includes(found.t) || forms.has(found.form)) continue;
      const skill = level.skills.find((s) => s.t === found.t);
      skill.got++;
      level.last = found.seed;
      level.chosen.push(found);
      forms.add(found.form);
    }
    next = to;
    if (Date.now() - printed >= PRINT_EVERY) {
      printed = Date.now();
      report(next - 1);
    }
  }
  report(next - 1);
  for (const w of workers) w.postMessage({});

  /** Runs of 40, each with its share of every hardest skill, the easier puzzles first, as the first 40 are. */
  const inRuns = (level) => {
    const runs = Array.from({ length: RUNS }, () => []);
    const spare = [];
    for (const s of level.skills) {
      const mine = level.chosen.filter((p) => p.t === s.t);
      mine.forEach((p, i) => (i < RUNS * s.share ? runs[Math.floor(i / s.share)].push(p) : spare.push(p)));
    }
    // places a rare skill left open, filled from the others in turn
    spare.sort((a, b) => a.seed - b.seed);
    for (const run of runs) while (run.length < level.full / RUNS && spare.length) run.push(spare.shift());
    return runs.flatMap((run) => run.sort((a, b) => a.steps - b.steps || b.givens - a.givens || a.seed - b.seed));
  };
  const body = levels
    .map(
      (level, L) =>
        `  ${E.PLAY_KEYS[L]}: [\n` +
        inRuns(level)
          .map((p) => `    ['${p.puzzle}', ${String(p.t)}, ${JSON.stringify(p.uses)}], // seed ${String(p.seed)}\n`)
          .join('') +
        '  ],\n',
    )
    .join('');
  const seen = next - 1;
  const source = `// Play's puzzles after the first 40 of each level. Made by scripts/level-puzzles.mjs from seeds 1 to ${String(seen)}
// (each puzzle's seed is beside it); don't edit by hand. The rules are in levelRules.ts. Each run of 40 is made like the
// first 40, its easier puzzles first. Its own download: play.ts fetches it only for a puzzle past the first 40.
import type { PlayLibrary } from './play';

export const morePuzzles: PlayLibrary = {
${body}};
`;
  writeFileSync(OUT, await format(source, { ...(await resolveConfig(OUT)), filepath: OUT }));
  console.log('wrote', OUT);
  await server.close();
}
