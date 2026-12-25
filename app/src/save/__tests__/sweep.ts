// The damage sweep (review 4; from R1's fix passes 3 and 4, made the gate for R1-lite): every nested field of the old
// app's copy ('stillgrid-training', the mirror) and of gsnext.save, in turn set to null, {}, [], a wrong type and taken
// out. Each time the same steps as Codex's checks: reopen, look, close without an edit, lose gsnext.save, reopen. Each
// damage case runs four times, with the record R1 kept of which save the mirror holds (gsnext.live-sync.rev) as it is,
// refused while the app reopens, taken out after it closes, and stale; R1-lite, like main, has no such record, so the
// four must agree. The save is built twice: with every write going in, and with the spare copy's last write refused
// (Codex's added case). R1-lite must keep EXACTLY what main 87ff5c2 keeps, at both looks, field by field: no case may
// lose more, and none may keep more, because R1-lite doesn't change how a save is recovered.
//
// The save is a real one: Easy 0 with its givens, a placed number, notes, a mistake, undo and redo steps and its clock;
// an X-Wing Use it board on its real puzzle with the coach flag; a Notes Use it box, a Practice round and a warm-up from
// the engine itself; 60 answers on Scanning, Spot progress, Keep sharp, stats on two levels, days and changed settings.
// Each look is checked part by part: every square and note of the open game and of the Use it boards as the engine
// resumes them (startPlay, startUseIt) with their clocks, hints and coach flags; every answer in every history (and
// any answer the healthy save doesn't have); every lesson field (mastered, stage, Spot progress, ...); stats per level;
// every setting; every session; Keep sharp, the days and the place in the app.
//
// Main's outcome is the expected result, in __tests__/fixtures/sweep-main-87ff5c2-*.json: for each damage case, what
// main loses at each look. It was recorded by running these files on a checkout of main 87ff5c2 with SWEEP_RECORD set
// to the fixtures' folder (the files only use what main has too), and checked by running them there without. Recording
// also checks that main's outcome is the same for all four records.
import { readFileSync, writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  applySessionKey,
  bit,
  buildLearnTask,
  playPuzzle,
  pool,
  readBoard,
  S,
  savePractice,
  saveUseIt,
  saveWarmStep,
  solutions,
  startPlay,
  startPractice,
  startUseIt,
  tIndex,
} from '../../engine';
import type { Technique } from '../../engine';
import { recordSolve, setPlayGame, updateLesson } from '../actions';
import { LESSON_IDS, LIVE_KEYS, NEXT_KEYS } from '../ids';
import { fingerprint } from '../live';
import { readPlayGame } from '../model';
import { memoryAdapter } from '../storage';
import { SaveStore } from '../store';
import type { Attempt, PlayBoardSave, PlayGameSave, SaveV1 } from '../types';

/** gsnext.live-sync.rev, by name: main 87ff5c2 has no such key (nothing there reads or writes it) */
const REV = 'gsnext.live-sync.rev';
const NOW = Date.UTC(2026, 11, 10, 15, 0, 0);
const DAY = 86400000;
/** JSON text (undefined, which JSON.stringify gives no text for, as 'undefined') */
const json = (x: unknown): string => (x === undefined ? 'undefined' : JSON.stringify(x));
const zeros = (): number[] => Array.from({ length: 81 }, () => 0);

const XWING = tIndex('xwing') as Technique,
  NOTES = S.NOTES as Technique;
const XWING_P = pool(XWING, 'apply')[0],
  NOTES_P = pool(NOTES, 'apply')[0];
if (!XWING_P || !NOTES_P) throw new Error('no Use it puzzles');
const XWING_KEY = applySessionKey(XWING, XWING_P),
  NOTES_KEY = applySessionKey(NOTES, NOTES_P);

/** the squares the player worked on in Easy 0 (set when the save is built) */
const PLAYER = new Set<number>();

const ATTEMPTS: Attempt[] = Array.from({ length: 60 }, (_, k) => ({ ok: k % 10 !== 4, time: NOW - DAY + k * 60000 }));

interface Built {
  data: Map<string, string>;
  /** gsnext.live-sync.rev after the first save (null on main) */
  firstRev: string | null;
}

/** Easy 0 as a player left it: its givens, a right number, two notes, a mistake, two undo steps, one redo step. */
async function easyGame(): Promise<PlayGameSave> {
  const { given } = await playPuzzle(0, 0);
  const sol = solutions(given, 1)[0] ?? [];
  const empty = given.flatMap((n, i) => (n ? [] : [i]));
  const [e1 = 0, e2 = 0, e3 = 0] = empty;
  for (const i of [e1, e2, e3]) PLAYER.add(i);
  const board = (b: number[], notes: number[], mistakes: number, log: number[]): PlayBoardSave => ({
    b,
    notes,
    corner: zeros(),
    center: zeros(),
    removed: zeros(),
    proven: zeros(),
    mistakes,
    log,
    hints: [],
    last: null,
    reasons: {},
  });
  const placed = [...given];
  placed[e1] = sol[e1] ?? 0;
  const notes = zeros();
  notes[e2] = bit(sol[e2] ?? 1) | bit(((sol[e2] ?? 1) % 9) + 1);
  const redone = [...placed];
  redone[e3] = sol[e3] ?? 0;
  return {
    data: board(placed, notes, 1, [e1]),
    undo: [board([...given], zeros(), 0, []), board([...given], notes, 1, [])],
    redo: [board(redone, notes, 1, [e1, e3])],
    noteMode: false,
    markMode: null,
    lastMark: 'center',
    elapsed: 5,
    uses: null,
    mode: 'coach',
    paused: false,
    hint: 0,
  };
}

/** The X-Wing Use it board on its real puzzle: a right number, a wrong try, a hint and the coach flag. */
function xwingSession(): unknown {
  const p = XWING_P as NonNullable<typeof XWING_P>;
  const b = readBoard(p.b);
  const sol = solutions(b, 1)[0] ?? [];
  const at = b.findIndex((n) => !n);
  const nb = [...b];
  nb[at] = sol[at] ?? 0;
  const wrongDigit = ((sol[at] ?? 1) % 9) + 1;
  return {
    b: nb.join(''),
    m: [],
    order: [at],
    mistakes: 1,
    hints: 2,
    hint: 0,
    told: true,
    wrong: [at * 10 + wrongDigit],
  };
}

/** The Notes Use it box as the engine saves it, with a square's notes filled in. */
function notesSession(): unknown {
  const fresh = startUseIt(NOTES, 0);
  if (!('multi' in fresh)) throw new Error('no Notes box');
  const cells = Object.keys(fresh.multi.notesBy ?? {}).map(Number);
  const c = cells[0] ?? 0;
  const s = startUseIt(NOTES, 0, { cell: c, hints: 1, hint: 0, notesBy: { [c]: 0b110 } });
  return saveUseIt(s);
}

/** the spare copy's last write: in, or refused (Codex's added case) */
export type Spare = 'written' | 'refused';

/**
 * A realistic save after the switch, built over three flushes so main's spare (the save before the last write) holds
 * what R1's does (the latest save) except the place in the app: the lessons, answers, stats and days; then settings, the
 * open game and the sessions; then a move to Play.
 */
async function healthy(spare: Spare): Promise<Built> {
  const game = await easyGame();
  const a = memoryAdapter();
  const s = new SaveStore({ adapter: a, now: () => NOW });
  s.update(
    updateLesson('scan', (L) => ({
      ...L,
      stage: 'done',
      step: 3,
      mastered: true,
      passed: true,
      applied: true,
      learned: true,
      drilled: true,
      seen: true,
      attempts: ATTEMPTS,
      recent: ['scan:drill:1', 'scan:drill:4'],
    })),
  );
  s.update(
    updateLesson('notes', (L) => ({
      ...L,
      stage: 'apply',
      step: 2,
      learned: true,
      drilled: true,
      seen: true,
      attempts: ATTEMPTS.slice(0, 5).map((x, k) => ({ ok: k !== 2, time: x.time + 7 })),
    })),
  );
  s.update(
    updateLesson('hiddensingle', (L) => ({
      ...L,
      stage: 'spot',
      learned: true,
      drilled: true,
      seen: true,
      spot: { level: 2, best: 3, streak: 4, n: 12, prev: 'abc', spent: 30, got: 5, fast: 40, logged: 3 },
    })),
  );
  s.update(updateLesson('nakedsingle', (L) => ({ ...L, stage: 'drill', learned: true, seen: true })));
  s.update(updateLesson('kite', (L) => ({ ...L, stage: 'learn', step: 1, seen: true })));
  s.update(
    updateLesson('xwing', (L) => ({ ...L, stage: 'apply', learned: true, drilled: true, seen: true, applyIdx: 0 })),
  );
  s.update(recordSolve(0, 123));
  s.update(recordSolve(1, 400));
  s.update((x) => ({
    ...x,
    learn: {
      ...x.learn,
      last: { id: 'xwing', up: 'kite' },
      folded: ['Advanced'],
      keep: { n: 4, id: 'scan', sn: 3, streak: 2 },
      how: { spot: 2, keep: 1, drill: 3 },
    },
    today: {
      days: ['2026-12-08', '2026-12-09', '2026-12-10'],
      streak: { days: ['2026-12-08', '2026-12-09', '2026-12-10'], did: { '2026-12-10': ['lesson', 'play'] } },
    },
    app: { ...x.app, welcomed: true, intro: 'done' },
  }));
  expect(s.flush()).toBe(true);
  const firstRev = a.data.get(REV) ?? null;
  s.setSettings({ sound: true, theme: 'dark', haptics: false, showTimer: false, noteStyle: 'marks' });
  s.update((x) => ({ ...x, play: { ...x.play, n: [1, 0, 0, 0], cur: [0, -1, -1, -1] } }));
  s.update(setPlayGame(0, 0, game));
  const practice = savePractice(startPractice(tIndex('nakedsingle') as Technique, NOW).round);
  const warmTask = buildLearnTask(tIndex('kite') as Technique, 1);
  if (!warmTask) throw new Error('no warm-up step');
  s.update((x) => ({
    ...x,
    learn: {
      ...x.learn,
      sessions: {
        ...x.learn.sessions,
        [XWING_KEY]: xwingSession(),
        [NOTES_KEY]: notesSession(),
        'drill:nakedsingle:drill': practice,
        'warm:kite': { steps: { 1: saveWarmStep(warmTask, 1) } },
      },
    },
  }));
  expect(s.flush()).toBe(true);
  if (spare === 'refused') {
    // Codex's added case: a flush at Learn (the game's clock moved on to 6 seconds), then the move to Play with only the
    // spare copy's write refused, so the spare is two saves behind instead of one: without the 6 seconds
    const before = a.data.get(NEXT_KEYS.save);
    s.update(setPlayGame(0, 0, { ...game, elapsed: 6 }));
    s.update((x) => ({ ...x, app: { ...x.app, where: 'learn' } }));
    expect(s.flush()).toBe(true);
    const set = a.set.bind(a);
    a.set = (k, v) => (k === NEXT_KEYS.lastGood ? false : set(k, v));
    s.update((x) => ({ ...x, app: { ...x.app, where: 'play' } }));
    s.flush();
    a.set = set;
    expect(a.data.get(NEXT_KEYS.lastGood)).toBe(before);
  } else {
    s.update((x) => ({ ...x, app: { ...x.app, where: 'play' } }));
    expect(s.flush()).toBe(true);
  }
  s.dispose(false);
  const data = new Map(a.data);
  // main's save still had the "Numbers left" setting, so this one does too: the sweep runs on a save as main left it,
  // the same cases in the same order, and the setting this build no longer knows changes nothing.
  // Nor did main know the Sound switch had been used
  for (const key of [NEXT_KEYS.save, NEXT_KEYS.lastGood]) {
    const text = data.get(key) ?? '';
    const old = text.replace(/("autoNotes":(?:true|false),)/, '$1"numbersLeft":true,').replace(',"soundMet":true', '');
    expect(old).not.toBe(text);
    data.set(key, old);
  }
  return { data, firstRev };
}

// ---------------------------------------------------------------- what the player keeps, part by part

type Facts = Record<string, string>;
const memo = new Map<string, Facts>();

/** a JSON value's leaves, by path */
function leaves(x: unknown, at: string, out: Facts): Facts {
  if (typeof x === 'object' && x !== null) {
    const keys = Object.keys(x);
    if (!keys.length) out[at] = json(x);
    for (const k of keys) leaves((x as Record<string, unknown>)[k], at + '.' + k, out);
  } else out[at] = json(x);
  return out;
}

/** a resumed board, square by square */
const squares = (out: Facts, at: string, a: readonly number[] | undefined): void => {
  for (let i = 0; i < 81; i++) out[at + '.' + String(i)] = String(a?.[i] ?? 'none');
};

/** The open Easy game as Play resumes it (startPlay with the saved game), or every fact 'none'. */
async function gameFacts(s: SaveV1): Promise<Facts> {
  const n = s.play.cur[0] ?? -1;
  const saved = readPlayGame(s, 0, NOW);
  const k = 'game' + json([n, s.play.mode, saved]);
  const hit = memo.get(k);
  if (hit) return hit;
  const out: Facts = { 'game.puzzle': String(n) };
  let g: Awaited<ReturnType<typeof startPlay>> | null = null;
  try {
    g = saved && n >= 0 ? await startPlay(0, n, s.play.mode, undefined, saved as never) : null;
  } catch {
    out['game.throws'] = 'true';
  }
  for (const f of ['b', 'notes', 'corner', 'center', 'removed', 'proven'] as const)
    squares(out, 'game.' + f, g?.data[f]);
  for (const f of ['elapsed', 'mode', 'hint', 'noteMode', 'markMode', 'paused'] as const)
    out['game.' + f] = json(g ? g[f] : 'none');
  out['game.mistakes'] = json(g ? g.data.mistakes : 'none');
  out['game.log'] = json(g ? g.data.log : 'none');
  out['game.undo'] = json(g ? g.undo.map((d) => [d.b, d.notes]) : 'none');
  out['game.redo'] = json(g ? g.redo.map((d) => [d.b, d.notes]) : 'none');
  memo.set(k, out);
  return out;
}

/** The X-Wing and Notes Use it sessions as the lesson resumes them (startUseIt). */
function useItFacts(s: SaveV1): Facts {
  const xs = s.learn.sessions[XWING_KEY],
    ns = s.learn.sessions[NOTES_KEY];
  const k = 'useit' + json([xs, ns]);
  const hit = memo.get(k);
  if (hit) return hit;
  const out: Facts = {};
  // a session the engine throws on (the lesson can't open: #7, as on main) shows as 'throws' in every fact
  const tryStart = (t: Technique, saved: unknown) => {
    try {
      return startUseIt(t, 0, saved as never);
    } catch {
      out['useit.' + String(t) + '.throws'] = 'true';
      return startUseIt(t, 0);
    }
  };
  const x = tryStart(XWING, xs);
  const xb = 'b' in x ? x : null;
  squares(out, 'xwing.b', xb?.b);
  squares(out, 'xwing.m', xb?.m);
  for (const f of ['mistakes', 'hints', 'hint', 'told', 'order', 'wrong'] as const) out['xwing.' + f] = json(xb?.[f]);
  const nt = tryStart(NOTES, ns);
  const multi = 'multi' in nt ? nt.multi : null;
  for (const [c, v] of Object.entries(multi?.notesBy ?? {})) out['notesbox.' + c] = json([...v].sort());
  out['notesbox.cell'] = json(multi?.cell);
  out['notesbox.hints'] = json(multi?.hints);
  out['notesbox.hint'] = json(multi?.hint);
  out['notesbox.told'] = json('told' in nt ? nt.told : undefined);
  memo.set(k, out);
  return out;
}

/** the keys holding a game or a session (an object): a key left holding null or a number holds nothing to resume */
const held = (m: Record<string, unknown>): string =>
  Object.keys(m)
    .filter((k) => typeof m[k] === 'object' && m[k] !== null && !Array.isArray(m[k]))
    .sort()
    .join(',');

interface Section {
  name: string;
  canon: (s: SaveV1) => string;
  facts: (s: SaveV1) => Facts | Promise<Facts>;
}

let HEALTHY_TIMES: Record<string, Set<number>> = {};

/** One skill's answers: for each answer the healthy save holds, what is there at its time; and any others. */
function attemptFacts(id: string, list: readonly Attempt[]): Facts {
  const out: Facts = {};
  const times = HEALTHY_TIMES[id] ?? new Set<number>();
  const at = new Map<number, boolean[]>();
  let other = 0;
  for (const a of list) {
    if (!times.has(a.time)) other++;
    else at.set(a.time, [...(at.get(a.time) ?? []), a.ok]);
  }
  for (const t of times) out['attempts.' + id + '@' + String(t)] = json((at.get(t) ?? []).sort());
  out['attempts.' + id + '.other'] = String(other);
  return out;
}

const SECTIONS: Section[] = [
  ...LESSON_IDS.flatMap((id): Section[] => [
    {
      name: 'lesson.' + id,
      canon: (s) => {
        const L = s.learn.lessons[id];
        if (!L) return 'none';
        return json({ ...L, attempts: null });
      },
      facts: (s) => {
        const L = s.learn.lessons[id];
        const out: Facts = {};
        if (!L) return { ['lesson.' + id]: 'none' };
        for (const [k, v] of Object.entries(L))
          if (k === 'spot') leaves(v, 'lesson.' + id + '.spot', out);
          else if (k !== 'attempts') out['lesson.' + id + '.' + k] = json(v);
        return out;
      },
    },
    {
      name: 'attempts.' + id,
      canon: (s) => json(s.learn.lessons[id]?.attempts ?? []),
      facts: (s) => attemptFacts(id, s.learn.lessons[id]?.attempts ?? []),
    },
  ]),
  { name: 'settings', canon: (s) => json(s.settings), facts: (s) => leaves(s.settings, 'settings', {}) },
  { name: 'stats', canon: (s) => json(s.stats), facts: (s) => leaves(s.stats, 'stats', {}) },
  {
    name: 'play',
    canon: (s) => json({ ...s.play, games: held(s.play.games) }),
    facts: (s) => leaves({ ...s.play, games: held(s.play.games) }, 'play', {}),
  },
  { name: 'game', canon: (s) => json([s.play.cur[0], s.play.mode, s.play.games]), facts: gameFacts },
  {
    name: 'useit',
    canon: (s) => json([s.learn.sessions[XWING_KEY], s.learn.sessions[NOTES_KEY]]),
    facts: useItFacts,
  },
  {
    name: 'sessions',
    canon: (s) => json(s.learn.sessions),
    facts: (s) => {
      const out: Facts = { 'sessions.keys': held(s.learn.sessions) };
      for (const [k, v] of Object.entries(s.learn.sessions)) leaves(v, 'session.' + k, out);
      return out;
    },
  },
  {
    name: 'learn',
    canon: (s) => json([s.learn.last, s.learn.folded, s.learn.keep, s.learn.how]),
    facts: (s) =>
      leaves({ last: s.learn.last, folded: s.learn.folded, keep: s.learn.keep, how: s.learn.how }, 'learn', {}),
  },
  { name: 'today', canon: (s) => json(s.today), facts: (s) => leaves(s.today, 'today', {}) },
  { name: 'app', canon: (s) => json(s.app), facts: (s) => leaves(s.app, 'app', {}) },
];

let WANT: { canon: string[]; facts: Facts[] } = { canon: [], facts: [] };

/** what `s` doesn't keep of the healthy save, fact by fact */
async function losses(s: SaveV1): Promise<string[]> {
  const out: string[] = [];
  for (let k = 0; k < SECTIONS.length; k++) {
    const sec = SECTIONS[k] as Section;
    const c = sec.canon(s);
    if (c === WANT.canon[k]) continue;
    const key = sec.name + '\n' + c;
    let got = memo.get(key);
    if (!got) {
      got = await sec.facts(s);
      memo.set(key, got);
    }
    const want = WANT.facts[k] ?? {};
    for (const f of new Set([...Object.keys(want), ...Object.keys(got)])) if (want[f] !== got[f]) out.push(f);
  }
  return out.sort();
}

// ---------------------------------------------------------------- the damage

type Path = (string | number)[];
/**
 * every nested field; of a long list (a board, a history), its first entry, its third, its last, and the squares the
 * player worked on in Easy 0 (the number, the notes, the redo step's number) and a missed answer (the fifth)
 */
function paths(x: unknown, at: Path = [], out: Path[] = []): Path[] {
  if (typeof x !== 'object' || x === null) return out;
  const keys: (string | number)[] = Array.isArray(x)
    ? x.length > 8
      ? [...new Set([0, 2, 4, ...PLAYER, x.length - 1])].filter((i) => i < x.length).sort((i, j) => i - j)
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

const SYNCS = ['as is', 'refused', 'absent', 'stale'] as const;
type Sync = (typeof SYNCS)[number];

interface Outcome {
  /** what the reopened app shows */
  open: string[];
  /** after closing without an edit and losing gsnext.save */
  lost: string[];
}

interface Opened {
  open: string[];
  /** storage once it closed */
  after: Map<string, string>;
  /** it tried to write the revision record */
  tried: boolean;
}

/** The first look: `key` damaged, the app reopened, then closed without an edit. `refused`: writes to the record fail. */
async function reopenDamaged(start: Built, key: string, text: string, refused: boolean): Promise<Opened> {
  const a = memoryAdapter(Object.fromEntries(start.data));
  a.data.set(key, text);
  let tried = false;
  const set = a.set.bind(a);
  a.set = (k, v) => {
    if (k === REV) tried = true;
    return k === REV && refused ? false : set(k, v);
  };
  const A = new SaveStore({ adapter: a, now: () => NOW });
  const open = await losses(A.get());
  A.dispose(false);
  return { open, after: new Map(a.data), tried };
}

/** The second look: gsnext.save lost from `data`, the app reopened. */
async function reopenLost(data: Map<string, string>): Promise<string[]> {
  const a = memoryAdapter(Object.fromEntries(data));
  a.data.delete(NEXT_KEYS.save);
  const B = new SaveStore({ adapter: a, now: () => NOW });
  const lost = await losses(B.get());
  B.dispose(false);
  return lost;
}

const withRev = (data: Map<string, string>, rev: string | null): Map<string, string> => {
  const m = new Map(data);
  if (rev === null) m.delete(REV);
  else m.set(REV, rev);
  return m;
};

/**
 * Codex's checks for one damaged copy (reopen, look, close, lose gsnext.save, reopen), with the revision record as
 * is, refused while the app reopens, taken out after it closes, and stale. Runs that are certain to be the same are run
 * once (the code is deterministic): refusing a record this build never tried to write, and a second look at storage
 * that is the same, record included.
 */
async function probe(start: Built, key: string, text: string): Promise<Record<Sync, Outcome>> {
  const first = await reopenDamaged(start, key, text, false);
  const seen = new Map<string | null, string[]>();
  const later = async (rev: string | null): Promise<string[]> => {
    const hit = seen.get(rev);
    if (hit) return hit;
    const lost = await reopenLost(withRev(first.after, rev));
    seen.set(rev, lost);
    return lost;
  };
  const asIs = { open: first.open, lost: await later(first.after.get(REV) ?? null) };
  const refused = first.tried ? await reopenDamaged(start, key, text, true) : null;
  return {
    'as is': asIs,
    refused: refused ? { open: refused.open, lost: await reopenLost(refused.after) } : asIs,
    absent: { open: first.open, lost: await later(null) },
    stale: { open: first.open, lost: await later(start.firstRev) },
  };
}

type Cases = Record<string, Record<Sync, Outcome>>;

async function sweep(start: Built, key: string): Promise<Cases> {
  const raw: unknown = JSON.parse(start.data.get(key) ?? 'null');
  const out: Cases = {};
  for (const p of paths(raw))
    for (const [name, f] of VARIANTS) {
      const text = json(damage(raw, p, f));
      if (text === start.data.get(key)) continue;
      out[p.join('.') + ' ' + name] = await probe(start, key, text);
    }
  return out;
}

// ---------------------------------------------------------------- the fixture: main's losses, compactly

interface Expected {
  /** how many damage cases the sweep runs, and a fingerprint of their names: the fixture is for these exact cases */
  cases: number;
  names: string;
  /** every fact main loses somewhere; `sets` name them by their place in this list */
  facts: string[];
  /** each set of facts main loses in some case and look, as index ranges into `facts` */
  sets: string[];
  /** per damage case, in the order they run, what main loses at each look: its place in `sets` (-1: nothing) */
  open: number[];
  lost: number[];
}

const ranges = (ix: number[]): string => {
  const out: string[] = [];
  for (let i = 0; i < ix.length;) {
    let j = i;
    while (j + 1 < ix.length && (ix[j + 1] ?? 0) === (ix[j] ?? 0) + 1) j++;
    out.push(i === j ? String(ix[i]) : String(ix[i]) + '-' + String(ix[j]));
    i = j + 1;
  }
  return out.join(',');
};
const unranges = (r: string | undefined, facts: readonly string[]): string[] =>
  !r
    ? []
    : r.split(',').flatMap((part) => {
        const [a, b] = part.split('-').map(Number) as [number, number | undefined];
        return Array.from({ length: (b ?? a) - a + 1 }, (_, k) => facts[a + k] ?? '?');
      });

/** the healthy save's facts all together */
const wanted = (): Facts => Object.assign({}, ...WANT.facts) as Facts;

/**
 * The sweep of one copy, the old app's ('mirror') or gsnext.save ('primary'), as its own test file so the two run side
 * by side. With SWEEP_RECORD set to a folder, it writes this build's outcome there as the expected one instead.
 */
export function sweepSuite(sw: 'mirror' | 'primary', spare: Spare = 'written'): void {
  const what = sw === 'mirror' ? 'the old app’s copy' : 'gsnext.save';
  const name = 'sweep-main-87ff5c2-' + sw + (spare === 'refused' ? '-spare-refused' : '') + '.json';
  const fixture = new URL('./fixtures/' + name, import.meta.url);
  const how = spare === 'refused' ? ' (the spare’s last write refused)' : '';
  describe(
    'the damage sweep of ' + what + how + ': R1-lite keeps exactly what main 87ff5c2 keeps, field by field',
    () => {
      let ran: Cases | null = null;
      beforeAll(async () => {
        const start = await healthy(spare);
        const reader = new SaveStore({ adapter: memoryAdapter(Object.fromEntries(start.data)), now: () => NOW });
        const s = reader.get();
        reader.dispose(false);
        HEALTHY_TIMES = Object.fromEntries(
          Object.entries(s.learn.lessons).map(([id, L]) => [id, new Set(L.attempts.map((x) => x.time))]),
        );
        WANT = {
          canon: SECTIONS.map((c) => c.canon(s)),
          facts: await Promise.all(SECTIONS.map(async (c) => c.facts(s))),
        };
        ran = await sweep(start, sw === 'mirror' ? LIVE_KEYS.store : NEXT_KEYS.save);
      }, 180_000);
      const run = (): Cases => {
        if (!ran) throw new Error('the sweep did not run');
        return ran;
      };
      const names = () => fingerprint(json(Object.keys(run())));

      it('the healthy save is what it says: the game, the Use it boards and the history resume as saved', () => {
        const f = wanted();
        expect(f['game.puzzle']).toBe('0');
        expect(f['game.elapsed']).toBe(spare === 'refused' ? '6' : '5');
        expect(f['game.mistakes']).toBe('1');
        expect(JSON.parse(f['game.undo'] ?? '[]')).toHaveLength(2);
        expect(JSON.parse(f['game.redo'] ?? '[]')).toHaveLength(1);
        expect(Object.keys(f).filter((k) => /^game\.notes\./.test(k) && f[k] !== '0')).toHaveLength(1);
        expect(f['xwing.told']).toBe('true');
        expect(f['xwing.hints']).toBe('2');
        expect(Object.keys(f).filter((k) => /^xwing\.b\./.test(k) && f[k] !== '0').length).toBe(
          (XWING_P?.b ?? '').replace(/0/g, '').length + 1,
        );
        expect(Object.keys(f).filter((k) => /^notesbox\.\d+$/.test(k) && f[k] !== '[]')).toHaveLength(1);
        expect(Object.keys(f).filter((k) => k.startsWith('attempts.scan@'))).toHaveLength(60);
        expect(f['lesson.scan.mastered']).toBe('true');
        expect(f['lesson.notes.mastered']).toBe('false');
        expect(f['lesson.hiddensingle.spot.n']).toBe('12');
        expect(f['sessions.keys']?.split(',')).toEqual(
          [NOTES_KEY, XWING_KEY, 'drill:nakedsingle:drill', 'warm:kite'].sort(),
        );
        expect(f['stats.best.1']).toBe('400');
        expect(f['settings.noteStyle']).toBe('"marks"');
      });

      const record = process.env.SWEEP_RECORD;
      if (record) {
        it('records this build as the expected outcome', () => {
          const all = new Set<string>();
          for (const by of Object.values(run()))
            for (const sync of SYNCS) for (const f of [...by[sync].open, ...by[sync].lost]) all.add(f);
          const facts = [...all].sort();
          const out: Expected = {
            cases: Object.keys(run()).length,
            names: names(),
            facts,
            sets: [],
            open: [],
            lost: [],
          };
          const ix = (list: string[]): number => {
            const r = ranges(list.map((f) => facts.indexOf(f)).sort((x, y) => x - y));
            if (!out.sets.includes(r)) out.sets.push(r);
            return out.sets.indexOf(r);
          };
          for (const [c, by] of Object.entries(run())) {
            // main has no revision record: its outcome is the same whatever happens to that key
            for (const sync of SYNCS) expect([c, sync, by[sync]]).toEqual([c, sync, by['as is']]);
            out.open.push(by['as is'].open.length ? ix(by['as is'].open) : -1);
            out.lost.push(by['as is'].lost.length ? ix(by['as is'].lost) : -1);
          }
          const text = JSON.stringify(out, null, 1).replace(/\[[-\d,\s]*\]/g, (list) => list.replace(/\s+/g, ''));
          writeFileSync(record + '/' + name, text + '\n');
        });
        return;
      }
      const want = JSON.parse(readFileSync(fixture, 'utf8')) as Expected;

      it('runs the cases main was run on', () => {
        expect(Object.keys(run()).length).toBe(want.cases);
        expect(names()).toBe(want.names);
      });

      it('with the revision record as is, refused, absent and stale: what is lost equals main, at either look', () => {
        const worse: string[] = [];
        const better: string[] = [];
        Object.entries(run()).forEach(([c, by], k) => {
          for (const sync of SYNCS)
            for (const look of ['open', 'lost'] as const) {
              const main = new Set(unranges(want.sets[want[look][k] ?? -1], want.facts));
              const here = new Set(by[sync][look]);
              for (const f of here) if (!main.has(f)) worse.push(sync + ' | ' + c + ', ' + look + ': ' + f);
              for (const f of main) if (!here.has(f)) better.push(sync + ' | ' + c + ', ' + look + ': ' + f);
            }
        });
        // SWEEP_DUMP=<folder>: every case that differs from main, for a closer look
        if (process.env.SWEEP_DUMP)
          writeFileSync(
            process.env.SWEEP_DUMP + '/differs-' + name.replace(/\.json$/, '.txt'),
            ['worse:', ...worse, 'better:', ...better].join('\n') + '\n',
          );
        // a case that differs either way means recovery changed: equality, not "at least"
        expect(worse.slice(0, 40)).toEqual([]);
        expect(better.slice(0, 40)).toEqual([]);
        expect(worse.length + better.length).toBe(0);
      });
    },
  );
}
