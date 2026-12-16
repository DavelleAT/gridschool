// @vitest-environment node
// The damage sweep (review 4, R1 fix pass 3): every nested field of the old app's copy ('stillgrid-training', the
// mirror) and of gsnext.save, in turn set to null, {}, [], a wrong type and taken out. Each time the same steps as
// Codex's final check: reopen, look, close without an edit, lose gsnext.save, reopen. R1 must keep at least what
// main 87ff5c2 keeps, at both looks.
//
// Main's outcome is the expected result, in __tests__/fixtures/sweep-main-87ff5c2.json: for each case, what main loses
// at each look. It was recorded by running this file on a checkout of main 87ff5c2 with SWEEP_RECORD set to the
// fixture's path (the file only uses what main has too), and checked by running it there without.
import { readFileSync, writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { recordSolve, setPlayGame, updateLesson } from './actions';
import { LIVE_KEYS, NEXT_KEYS } from './ids';
import { fingerprint } from './live';
import { readPlayGame } from './model';
import { memoryAdapter } from './storage';
import { SaveStore } from './store';
import type { PlayGameSave, SaveV1 } from './types';

const zeros = () => Array.from({ length: 81 }, () => 0);
const R1C3 = 2;
const notes = zeros();
notes[R1C3 + 1] = 0b10010;
const board = zeros();
board[R1C3] = 9;
const GAME: PlayGameSave = {
  data: {
    b: board,
    notes,
    corner: zeros(),
    center: zeros(),
    removed: zeros(),
    proven: zeros(),
    mistakes: 1,
    log: [R1C3],
    hints: [],
    last: null,
    reasons: {},
  },
  undo: [],
  redo: [],
  noteMode: false,
  markMode: null,
  lastMark: 'center',
  elapsed: 5,
  uses: null,
  mode: 'coach',
  paused: false,
  hint: 0,
};
const SESSION_KEY = 'apply:xwing:1w7li1b';
const SESSION = { b: '8' + '0'.repeat(80), hints: 1, told: true };

/**
 * A realistic save after the switch, built over three flushes so main's spare (the save before the last write) holds
 * the same progress as R1's (the latest save): Scanning mastered and one Easy solve at 123 s; then sound on, the dark
 * theme, Easy 0 open with 9 at R1C3, a note and 5 seconds, and an X-Wing Use it board with the coach flag; then a move
 * to Play (what the checks below don't look at).
 */
function healthy(): Map<string, string> {
  const a = memoryAdapter();
  const s = new SaveStore({ adapter: a });
  s.update(updateLesson('scan', (L) => ({ ...L, mastered: true, stage: 'done', seen: true })));
  s.update(recordSolve(0, 123));
  expect(s.flush()).toBe(true);
  s.setSettings({ sound: true, theme: 'dark' });
  s.update((x) => ({ ...x, play: { ...x.play, n: [1, 0, 0, 0], cur: [0, -1, -1, -1] } }));
  s.update(setPlayGame(0, 0, GAME));
  s.update((x) => ({ ...x, learn: { ...x.learn, sessions: { ...x.learn.sessions, [SESSION_KEY]: SESSION } } }));
  expect(s.flush()).toBe(true);
  s.update((x) => ({ ...x, app: { ...x.app, where: 'play' } }));
  expect(s.flush()).toBe(true);
  s.dispose(false);
  return new Map(a.data);
}

const json = (x: unknown): string => JSON.stringify(x);
const WANT_GAME = json(readPlayGame(JSON.parse(healthy().get(NEXT_KEYS.save) ?? '') as SaveV1, 0));

/** what the player keeps, part by part */
const CHECKS: Record<string, (s: SaveV1) => boolean> = {
  mastery: (s) => s.learn.lessons.scan?.mastered === true,
  game: (s) => json(readPlayGame(s, 0)) === WANT_GAME,
  session: (s) => json(s.learn.sessions[SESSION_KEY]) === json(SESSION),
  stats: (s) => s.stats.solved[0] === 1 && s.stats.best[0] === 123,
  sound: (s) => s.settings.sound,
  theme: (s) => s.settings.theme === 'dark',
};
const keeps = (s: SaveV1): string[] => Object.keys(CHECKS).filter((k) => CHECKS[k]?.(s));

type Path = (string | number)[];
/** every nested field; of a long list (a board), its first square, R1C3 and its last */
function paths(x: unknown, at: Path = [], out: Path[] = []): Path[] {
  if (typeof x !== 'object' || x === null) return out;
  const keys: (string | number)[] = Array.isArray(x)
    ? x.length > 8
      ? [0, R1C3, x.length - 1]
      : x.map((_, i) => i)
    : Object.keys(x);
  for (const k of keys) {
    const p = [...at, k];
    out.push(p);
    paths((x as Record<string | number, unknown>)[k], p, out);
  }
  return out;
}

/** a value of the wrong kind for what's there */
const wrong = (v: unknown): unknown => (typeof v === 'string' || typeof v === 'object' ? 7 : 'x');
const VARIANTS: [string, (v: unknown) => unknown][] = [
  ['null', () => null],
  ['{}', () => ({})],
  ['[]', () => []],
  ['wrong', wrong],
  ['missing', () => undefined],
];

/** `raw` with the field at `p` replaced (undefined: taken out; out of a list, the list is shorter) */
function damage(raw: unknown, p: Path, f: (v: unknown) => unknown): unknown {
  const copy = JSON.parse(json(raw)) as Record<string | number, unknown>;
  let o = copy;
  for (const k of p.slice(0, -1)) o = o[k] as Record<string | number, unknown>;
  const last = p[p.length - 1] as string | number;
  const v = f(o[last]);
  if (v !== undefined) o[last] = v;
  else if (Array.isArray(o)) o.splice(last as number, 1);
  else Reflect.deleteProperty(o, last);
  return copy;
}

interface Outcome {
  /** what the reopened app shows */
  open: string[];
  /** after closing without an edit and losing gsnext.save */
  lost: string[];
}

/** Codex's final check: damage `key`, reopen, look, close, lose gsnext.save, reopen. */
function probe(start: Map<string, string>, key: string, text: string): Outcome {
  const a = memoryAdapter(Object.fromEntries(start));
  a.data.set(key, text);
  const A = new SaveStore({ adapter: a });
  const open = keeps(A.get());
  A.dispose(false);
  a.data.delete(NEXT_KEYS.save);
  const B = new SaveStore({ adapter: a });
  const lost = keeps(B.get());
  B.dispose(false);
  return { open, lost };
}

function sweep(key: string): Record<string, Outcome> {
  const start = healthy();
  const raw: unknown = JSON.parse(start.get(key) ?? 'null');
  const out: Record<string, Outcome> = {};
  for (const p of paths(raw))
    for (const [name, f] of VARIANTS) {
      const text = json(damage(raw, p, f));
      if (text === start.get(key)) continue;
      out[p.join('.') + ' ' + name] = probe(start, key, text);
    }
  return out;
}

const ALL = Object.keys(CHECKS);
const lose = (kept: readonly string[]): string[] => ALL.filter((c) => !kept.includes(c));

interface Expected {
  /** how many cases each sweep runs, and a fingerprint of their names: the fixture is for these exact cases */
  cases: Record<string, number>;
  names: string;
  /** per sweep, per case, what main loses (cases where it loses nothing are left out) */
  open: Record<string, Record<string, string[]>>;
  lost: Record<string, Record<string, string[]>>;
}
const FIXTURE = new URL('./__tests__/fixtures/sweep-main-87ff5c2.json', import.meta.url);

describe('the damage sweep: R1 keeps at least what main 87ff5c2 keeps', () => {
  let ran: Record<'mirror' | 'primary', Record<string, Outcome>> | null = null;
  const run = () => (ran ??= { mirror: sweep(LIVE_KEYS.store), primary: sweep(NEXT_KEYS.save) });
  // about 2 s here; a CI runner busy with the other test files takes longer than one test's 5 s
  beforeAll(() => {
    run();
  }, 60_000);
  const names = () => fingerprint(json(Object.values(run()).map((o) => Object.keys(o))));
  const record = process.env.SWEEP_RECORD;
  if (record) {
    it('records this build as the expected outcome', () => {
      const fixture: Expected = { cases: {}, names: names(), open: {}, lost: {} };
      for (const [sw, cases] of Object.entries(run())) {
        fixture.cases[sw] = Object.keys(cases).length;
        const open: Record<string, string[]> = {},
          lost: Record<string, string[]> = {};
        for (const [c, o] of Object.entries(cases)) {
          if (lose(o.open).length) open[c] = lose(o.open);
          if (lose(o.lost).length) lost[c] = lose(o.lost);
        }
        fixture.open[sw] = open;
        fixture.lost[sw] = lost;
      }
      writeFileSync(record, JSON.stringify(fixture, null, 1) + '\n');
    });
    return;
  }
  const want = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Expected;

  it('runs the cases main was run on', () => {
    expect(Object.fromEntries(Object.entries(run()).map(([k, v]) => [k, Object.keys(v).length]))).toEqual(want.cases);
    expect(names()).toBe(want.names);
    // main 87ff5c2 keeps everything once gsnext.save is lost (its spare is the save before the damage was read)
    expect(want.lost).toEqual({ mirror: {}, primary: {} });
  });

  for (const sw of ['mirror', 'primary'] as const)
    it('damage in the ' + sw + ': at both looks, nothing main keeps is lost', () => {
      const worse: string[] = [];
      for (const [c, o] of Object.entries(run()[sw]))
        for (const look of ['open', 'lost'] as const) {
          const allowed = want[look][sw]?.[c] ?? [];
          for (const k of lose(o[look])) if (!allowed.includes(k)) worse.push(c + ', ' + look + ': ' + k);
        }
      expect(worse).toEqual([]);
    });
});
