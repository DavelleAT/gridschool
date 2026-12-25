// Makes src/engine/skill-puzzles.ts: new puzzles that need one pattern skill each.
//
//   nice -n 15 node scripts/skill-puzzles.mjs            (from app/; add --seeds=N to stop earlier)
//
// Nothing here is random but the seed. Seed s fills a whole grid, then takes numbers out in a shuffled order while the
// puzzle keeps one answer, and looks at every puzzle it passes on the way down. The seeds are then read in order, one
// puzzle at most from each, so the same seeds give the same file on any machine. A skill that goes STALL seeds without
// a puzzle is given up with what it has. The rules are in src/engine/skillRules.ts; skillPuzzles.test.ts checks every
// puzzle against them again.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createServer } from 'vite';
import { format, resolveConfig } from 'prettier';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = fileURLToPath(new URL('../src/engine/skill-puzzles.ts', import.meta.url));
const THREADS = 2;
const BLOCK = 500;
const STALL = 60_000;
const PRINT_EVERY = 10_000;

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
  };
}

/* Two questions asked of every puzzle on the way down, answered as the engine would but many times faster, which is
   what brings the run down to minutes. The test asks the engine both again. */
const UNITS_OF = Array.from({ length: 81 }, (_, i) => [
  Math.floor(i / 9),
  9 + (i % 9),
  18 + Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3),
]);
const UNITS = Array.from({ length: 27 }, (_, u) => UNITS_OF.flatMap((us, i) => (us.includes(u) ? [i] : [])));
const SIZE = Array.from({ length: 512 }, (_, m) => m.toString(2).replaceAll('0', '').length);

/** The numbers taken in each row, column and box, one bit each. */
function taken(b) {
  const used = new Int32Array(27);
  b.forEach((d, i) => d && UNITS_OF[i].forEach((u) => (used[u] |= 1 << (d - 1))));
  return used;
}
const room = (used, i) => 511 & ~(used[UNITS_OF[i][0]] | used[UNITS_OF[i][1]] | used[UNITS_OF[i][2]]);

/** Whether there's exactly one way to fill it. */
function oneAnswer(b) {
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
function pastSingles(puzzle) {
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

/** The puzzles seed `seed` passes through that meet every rule: the first one for each skill still wanted. */
function search(E, R, seed, wanted) {
  const rand = E.spotRand(E.spotSeed(seed, 0x5ced));
  const shuffled = (a) => {
    const out = [...a];
    for (let i = out.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const b = E.solutions(new Array(81).fill(0), 1, shuffled)[0];
  const found = new Map();
  const hidden = E.S.HIDDEN_SUBSET;
  const others = [...wanted].some((t) => t !== hidden);
  const take = (t, puzzle) => {
    if (wanted.has(t) && !found.has(t) && R.fits(E.readBoard(puzzle), t)) found.set(t, puzzle);
  };
  let givens = 81;
  for (const i of shuffled(E.cells)) {
    if (givens <= R.GIVENS.min) break;
    const d = b[i];
    b[i] = 0;
    if (!oneAnswer(b)) {
      b[i] = d;
      continue;
    }
    givens--;
    if (givens > R.GIVENS.max || !R.looksFair(b)) continue;
    const stuck = pastSingles(b);
    // singles alone: no pattern comes up
    if (!stuck) continue;
    if (others) {
      // solved with every skill: the only skill it can be for is the last-taught one that came up
      const all = E.trace(stuck);
      // numbers only come out from here, so a puzzle nothing finishes ends the search
      if (!all.done) break;
      const used = new Set(all.steps.map((s) => s.t));
      const t = R.PATTERN_SKILLS.findLast((x) => used.has(x));
      if (t !== undefined && t !== hidden) take(t, b.join(''));
    }
    if (wanted.has(hidden) && !found.has(hidden)) {
      const taught = E.trace(stuck, -1, E.applyTools(hidden));
      if (taught.done && taught.steps.some((s) => s.t === hidden)) take(hidden, b.join(''));
    }
  }
  return found;
}

if (!isMainThread) {
  const { E, R } = await engine();
  const old = await R.existingPuzzles();
  parentPort.on('message', ({ from, to, wanted }) => {
    if (from === undefined) process.exit(0);
    const out = [];
    for (let seed = from; seed < to; seed += workerData.step) {
      const found = [...search(E, R, seed, new Set(wanted))].map(([t, puzzle]) => ({
        t,
        puzzle,
        form: R.canonical(puzzle),
      }));
      const fresh = found.filter((c) => !old.has(c.form));
      if (fresh.length) out.push({ seed, found: fresh });
    }
    parentPort.postMessage(out);
  });
  parentPort.postMessage('ready');
} else {
  const limit = Number(process.argv.find((a) => a.startsWith('--seeds='))?.slice(8) ?? 2_000_000);
  const { server, E, R } = await engine();
  const skills = [...R.PATTERN_SKILLS];
  const chosen = new Map(skills.map((t) => [t, []]));
  const forms = new Set();
  const started = Date.now();
  const workers = Array.from(
    { length: THREADS },
    () => new Worker(new URL(import.meta.url), { workerData: { step: THREADS } }),
  );
  const ask = (w, message) =>
    new Promise((resolve, reject) => {
      w.once('message', resolve);
      w.once('error', reject);
      if (message) w.postMessage(message);
    });
  await Promise.all(workers.map((w) => ask(w)));
  // a skill's last puzzle so far came from this seed
  const last = new Map(skills.map((t) => [t, 0]));
  const open = (t, seed) => chosen.get(t).length < R.PER_SKILL && seed - last.get(t) <= STALL;
  const report = (seed) => {
    const counts = skills.map((t) => `${E.IDS[t]} ${String(chosen.get(t).length)}`).join(', ');
    console.log(`${String(seed)} seeds, ${String(Math.round((Date.now() - started) / 1000))}s: ${counts}`);
  };
  let next = 1,
    printed = started;
  while (next <= limit) {
    const wanted = skills.filter((t) => open(t, next));
    if (!wanted.length) break;
    const to = Math.min(next + BLOCK * THREADS, limit + 1);
    const results = (await Promise.all(workers.map((w, k) => ask(w, { from: next + k, to, wanted })))).flat();
    results.sort((a, b) => a.seed - b.seed);
    for (const { seed, found } of results) {
      // one puzzle from a seed: the skill furthest from full, the later-taught one on a tie
      const [c] = found
        .filter((c) => open(c.t, seed) && !forms.has(c.form))
        .sort((a, b) => chosen.get(a.t).length - chosen.get(b.t).length || skills.indexOf(b.t) - skills.indexOf(a.t));
      if (!c) continue;
      chosen.get(c.t).push({ seed, puzzle: c.puzzle });
      last.set(c.t, seed);
      forms.add(c.form);
    }
    next = to;
    if (Date.now() - printed >= PRINT_EVERY) {
      printed = Date.now();
      report(next - 1);
    }
  }
  report(next - 1);
  for (const w of workers) w.postMessage({});

  const name = (t) => Object.keys(E.S).find((k) => E.S[k] === t);
  const body = skills
    .filter((t) => chosen.get(t).length)
    .map(
      (t) =>
        `  [S.${name(t)}]: [\n` +
        chosen
          .get(t)
          .map((p) => `    '${p.puzzle}', // seed ${String(p.seed)}\n`)
          .join('') +
        '  ],\n',
    )
    .join('');
  const seen = Math.max(...[...chosen.values()].flat().map((p) => p.seed));
  const source = `// Puzzles for one pattern skill each. Made by scripts/skill-puzzles.mjs from seeds 1 to ${String(seen)} (each puzzle's
// seed is beside it); don't edit by hand. 81 characters, row by row, 0 for empty. An object's numbered keys don't keep
// this order: take the teaching order from MAIN.
//
// Each needs its skill: the skills taught up to it finish it, not without that one, and Play's solver and coach reach
// for none taught later. Hidden pairs is looser, as puzzles like that are very rare: singles with naked pairs and
// triples can't finish it, and with hidden pairs, triples and quads they can. A naked quad, or a skill taught later
// (pointing, box/line), may be another way through; a skill's puzzle's coach tries the taught skills first.
import { S, type Technique } from './curriculum';

export const SKILL_PUZZLES: Partial<Record<Technique, readonly string[]>> = {
${body}};
`;
  writeFileSync(OUT, await format(source, { ...(await resolveConfig(OUT)), filepath: OUT }));
  console.log('wrote', OUT);
  await server.close();
}
