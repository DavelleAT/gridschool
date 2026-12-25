// Makes src/engine/see-boards.ts: the boards of "What do you see?", the first of each round, the other two, and the
// long puzzles.
//
//   nice -n 15 node scripts/see-boards.mjs            (from app/; under a minute)
//
// Nothing here is random but the seed. Seed s fills a whole grid, then takes numbers out in a shuffled order while the
// puzzle keeps one answer. Every board it passes on the way down, filled in as far as single numbers go, is looked at.
// Then the boards are picked one at a time, at most one from a seed: each time the one that helps the pairs of skills
// with the fewest boards the most, so that two mastered skills, whichever they are, have a month of rounds. The same seeds
// give the same file on any machine. The rules are in src/engine/seeRules.ts; see.test.ts checks every board again.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { createServer } from 'vite';
import { format, resolveConfig } from 'prettier';
import { oneAnswer, pastSingles } from './puzzle-fast.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = fileURLToPath(new URL('../src/engine/see-boards.ts', import.meta.url));
const THREADS = 4;
const BLOCK = 50;
/** the seeds looked at, for each kind of board */
const SEEDS = { round: 9000, long: 9000 };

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
  return { server, E: await load('index.ts'), R: await load('seeRules.ts') };
}

/** Every board seed `seed` passes that could be used, with its skills (or, for a long puzzle, what it needs). */
function search(E, R, kind, seed) {
  const rand = E.spotRand(E.spotSeed(seed, kind === 'long' ? 0x10e6 : 0x5ee));
  const shuffled = (a) => {
    const out = [...a];
    for (let i = out.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const b = E.solutions(new Array(81).fill(0), 1, shuffled)[0];
  const [least, most] = kind === 'long' ? [R.LONG_OPEN.min, R.LONG_OPEN.max] : [R.FIRST_OPEN.min, R.REST_OPEN.max];
  const found = [];
  let last = '';
  for (const i of shuffled(E.cells)) {
    const d = b[i];
    b[i] = 0;
    if (!oneAnswer(b)) {
      b[i] = d;
      continue;
    }
    const stuck = pastSingles(b);
    const text = stuck?.join('') ?? '';
    if (!stuck || text === last) continue;
    last = text;
    const open = stuck.filter((v) => !v).length;
    if (open > most) break;
    if (open < least) continue;
    const at = E.seeBoard(text);
    if (kind === 'long') {
      if (!R.isLong(at)) continue;
      const needs = R.needsOf(at);
      if (needs.length) found.push({ seed, text, open, needs });
    } else {
      const skills = R.skillsOn(at);
      if (skills.length) found.push({ seed, text, open, skills });
    }
  }
  return found;
}

if (!isMainThread) {
  const { E, R } = await engine();
  parentPort.on('message', ({ kind, from, to }) => {
    if (!kind) process.exit(0);
    const out = [];
    for (let seed = from; seed < to; seed++) out.push(...search(E, R, kind, seed));
    parentPort.postMessage(out);
  });
  parentPort.postMessage('ready');
} else {
  const { server, E, R } = await engine();
  const started = Date.now();
  const say = (line) => {
    console.log(`${String(Math.round((Date.now() - started) / 1000))}s  ${line}`);
  };
  const jobs = Object.entries(SEEDS).flatMap(([kind, n]) =>
    Array.from({ length: Math.ceil(n / BLOCK) }, (_, k) => ({ kind, from: 1 + k * BLOCK, to: 1 + (k + 1) * BLOCK })),
  );
  const seen = { round: [], long: [] };
  await Promise.all(
    Array.from({ length: THREADS }, async () => {
      const w = new Worker(new URL(import.meta.url));
      const reply = (message) =>
        new Promise((resolve) => {
          w.once('message', resolve);
          if (message) w.postMessage(message);
        });
      w.once('error', (e) => {
        throw e;
      });
      await reply();
      for (let job = jobs.shift(); job; job = jobs.shift()) seen[job.kind].push(...(await reply(job)));
      w.postMessage({});
    }),
  );
  // whichever thread was quicker, the same order
  const inOrder = (list) => list.sort((a, b) => a.seed - b.seed || a.open - b.open);
  say(
    `${String(inOrder(seen.round).length)} round boards and ${String(inOrder(seen.long).length)} long puzzles to pick from`,
  );

  const skills = [...E.SEE_SKILLS];
  const pairs = skills.flatMap((a, k) => skills.slice(k + 1).map((b) => [a, b]));
  const used = new Set();
  /**
   * `n` boards from `list`: each time the one worth the most. `serves(x, pair)`: someone with just those two can have it.
   * A pair is worth less the more boards it has, and nothing once it has `enough`. `extra` settles what's left.
   */
  const pick = (list, n, enough, serves, extra, good = () => true) => {
    const chosen = [];
    const have = pairs.map(() => 0);
    const rows = list.map((x) => ({ x, on: pairs.flatMap((p, k) => (serves(x, p) ? [k] : [])) }));
    while (chosen.length < n) {
      let best = null;
      let most = -Infinity;
      for (const { x, on } of rows) {
        if (used.has(x.text) || used.has(x.seed + x.kind)) continue;
        const worth = on.reduce((a, k) => a + (have[k] < enough ? 1 / (1 + have[k]) ** 2 : 0), 0) + extra(x, chosen);
        if (worth > most) [best, most] = [{ x, on }, worth];
      }
      if (!best) break;
      used.add(best.x.text).add(best.x.seed + best.x.kind);
      if (!good(best.x)) continue;
      for (const k of best.on) have[k]++;
      chosen.push(best.x);
    }
    say(
      `${String(chosen.length)} picked; a pair of skills has ${String(Math.min(...have))} to ${String(Math.max(...have))}`,
    );
    return chosen;
  };
  for (const kind of ['round', 'long']) for (const x of seen[kind]) x.kind = kind;
  const both = (x, p) => x.skills.some((t) => p.includes(t));
  const within = ({ min, max }) => seen.round.filter((x) => x.open >= min && x.open <= max);
  // for someone with every skill, the easiest move on a board is of a different skill from board to board
  const leads = (x, chosen) => 0.02 / (1 + chosen.filter((y) => y.skills[0] === x.skills[0]).length);
  const first = pick(within(R.FIRST_OPEN), R.FIRST, R.ROUNDS + 2, both, leads);
  const rest = pick(within(R.REST_OPEN), R.REST, R.ROUNDS * 2 + 4, both, leads);
  const long = pick(
    seen.long,
    R.LONG,
    R.ROUNDS,
    (x, p) => x.needs.some((set) => set.every((t) => p.includes(t))),
    () => 0,
    (x) => R.neverStuck(E.seeBoard(x.text), x.needs, 40, x.seed),
  );
  // the easiest first board for each skill comes before the rest: a first round opens on it
  // (naked pairs lead a board only when two sit side by side)
  const hard = (x) => (x.skills[0] === E.S.NAKED_SUBSET ? 0 : E.logicOrder.indexOf(x.skills[0]) * 2) + x.open;
  first.sort((a, b) => hard(a) - hard(b) || a.seed - b.seed);

  const row = (x) => `['${x.text}', [${x.skills.join(', ')}]],\n`;
  const source = `// The boards of "What do you see?". Made by scripts/see-boards.mjs; don't edit by hand. 81 characters, row by row, 0 for
// an open square: every number that goes in by itself is in, and there's a note to cross out. Then the skills, by their
// number in curriculum.ts: those with a move on it, the easiest first; for a long puzzle, each least set that finishes it.
import type { SeeFile } from './see';

export const SEE_BOARDS: SeeFile = {
  first: [
${first.map(row).join('')}],
  rest: [
${rest.map(row).join('')}],
  long: [
${long.map((x) => `['${x.text}', [${x.needs.map((set) => `[${set.join(', ')}]`).join(', ')}]],\n`).join('')}],
};
`;
  writeFileSync(OUT, await format(source, { ...(await resolveConfig(OUT)), filepath: OUT }));
  say('wrote ' + OUT);
  await server.close();
}
