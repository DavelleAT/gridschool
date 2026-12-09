// One example of every save shape the live app accepts, oldest first. Each is what localStorage (or a backup code)
// held for that version; legacy.test.ts and import.test.ts load each through the new module and the live app's code.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const json = (f: string): Record<string, unknown> =>
  JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', f), 'utf8')) as Record<
    string,
    unknown
  >;

const day0 = 1764000000000;
const att = (ok: boolean, k: number) => ({ ok, time: day0 + k * 1000 });

export interface Shape {
  name: string;
  /** what the live app reads it as */
  what: string;
  save: unknown;
}

export const SHAPES: Shape[] = [
  {
    name: 'v1-stats',
    what: 'the first saves: no version, lessons in a stats list by position, lastLesson by position',
    save: {
      stats: [
        { attempts: [att(true, 1), att(false, 2)], mastered: true },
        { attempts: [att(true, 3)], visited: true },
        { mastered: false, step: 4 },
      ],
      lastLesson: 1,
      days: ['2025-11-01', '2025-11-02'],
    },
  },
  {
    name: 'v2-list',
    what: 'v2: lessons as a list by position, last as {t}',
    save: {
      v: 2,
      theme: 'dark',
      lessons: [
        { stage: 'drill', step: 3, attempts: [att(true, 1)], mastered: false, passed: true, seen: true },
        { stage: 'done', mastered: true, applied: true, passed: true, recent: ['1drill2', '1drill3'] },
      ],
      last: { t: 1 },
      days: ['2025-11-20'],
    },
  },
  {
    name: 'v3-real',
    what: 'a real v3 save (commit ebcc2ce): positions, old board keys, a v3 drill session',
    save: json('v3-save.json').save,
  },
  {
    name: 'v3-sessions',
    what: 'v3 with broken and odd drill sessions (the live app skips the broken ones)',
    save: {
      v: 3,
      theme: 'auto',
      lessons: [{ step: 2, seen: true }],
      lastLesson: 0,
      sessions: {
        'drill:9:drill': { plan: [[9, 'drill']], used: ['9drill1'], hist: [{ src: { t: 9, idx: 2 } }], cur: null },
        'drill:4:mastery': { plan: [], used: [], hist: [], cur: null },
        'drill:2:drill': { plan: 'x' },
        'drill:99:drill': { plan: [], used: [], hist: [] },
        'play:0:0': { data: { b: [] } },
      },
    },
  },
  {
    name: 'v4-by-id',
    what: 'v4: lessons by id, the old mastery stage, old step meaning, old free-play games',
    save: {
      v: 4,
      theme: 'light',
      prefs: { timer: false, haptics: false, auto: true, match: 'yes', junk: true },
      play: { level: 2, mode: 'free', n: [0, 0, 3, 0], cur: [-1, -1, 1, -1], tip: true },
      lessons: {
        elim: { stage: 'mastery', step: 3, seen: true },
        xwing: { stage: 'spot', spot: { level: 2, best: 3, streak: 2, n: 14, prev: 'drill:3', spent: 13 } },
        gone: { mastered: true },
      },
      last: { id: 'elim' },
      sessions: { 'coach:0:1': {}, 'drill:elim:mastery': {}, 'drill:elim:drill': { plan: [] }, 'play:2:1': { x: 1 } },
    },
  },
  {
    name: 'v5-lesson-page',
    what: 'v5 from the lesson page: match device (the old default) becomes light, Keep sharp kept',
    save: {
      v: 5,
      theme: 'auto',
      keep: { n: 4, id: 'xwing', sn: 2, streak: 3 },
      lessons: { elim: { stage: 'drill', step: 2, learned: true, warm: true }, xwing: { spot: { level: 1, n: 2 } } },
    },
  },
  {
    name: 'v6-learn',
    what: 'the Learn side v6: tap-and-Check counts and a logged mark; its match device becomes light',
    save: {
      v: 6,
      theme: 'auto',
      how: { spot: 1, keep: 'x', drill: 99 },
      keep: { n: 5, id: 'xwing', sn: 3, streak: 1 },
      lessons: { xwing: { spot: { level: 2, n: 3, logged: 3 } } },
    },
  },
  {
    name: 'v6-play',
    what: 'the Play side v6: its match device was chosen and stays; no counts yet',
    save: {
      v: 6,
      theme: 'auto',
      keep: { n: 2, id: 'xwing', sn: 1, streak: 0 },
      play: { level: 1, mode: 'free', n: [0, 3, 0, 0], cur: [-1, 2, -1, -1] },
      lessons: { xwing: { spot: { level: 1, n: 4 } }, pointing: { attempts: [att(true, 1), att(false, 2)] } },
    },
  },
  {
    name: 'v7-round1',
    what: 'v7 as main wrote it before the Use it boards were replaced (round 1)',
    save: json('round1-apply-save.json').save,
  },
  {
    name: 'v7-full',
    what: 'v7 with everything: settings, streak (Round 4 one-day record), Spot answers, a game in progress',
    save: {
      v: 7,
      theme: 'dark',
      welcomed: true,
      where: 'play',
      folded: ['Basics', 'Nope', 'Advanced'],
      prefs: { marks: true, motion: false, sound: true, bigText: true, shapes: true, mistakes: false },
      play: { level: 3, mode: 'coach', n: [2, 1, 0, 5], cur: [1, 0, -1, 4], tip: true },
      days: ['2026-12-05', '2026-12-06'],
      streak: {
        days: ['2026-12-06', '2026-12-05', '2026-02-30'],
        did: { day: '2026-12-06', k: ['keep', 'x', 'play'] },
      },
      keep: {
        n: 9,
        id: 'kite',
        sn: 4,
        streak: 2,
        ans: {
          id: 'kite',
          n: 4,
          lv: 2,
          sel: [1, 2],
          st: 'right',
          hint: 9,
          tries: 1,
          counted: true,
          find: true,
          h: 'y'.repeat(15),
        },
      },
      how: { spot: 3, keep: 2, drill: 1 },
      last: { id: 'kite', up: 'er' },
      lessons: {
        scan: { stage: 'done', mastered: true, cheer: true, passed: true, seen: true, learned: true, drilled: true },
        kite: {
          stage: 'spot',
          learned: true,
          watchFrame: 12,
          watchStep: 'pivot-2',
          spot: {
            level: 3,
            best: 2,
            streak: 5,
            n: 8,
            prev: 'p',
            spent: 7,
            got: 4,
            fast: 31,
            seen: { n: 8, by: 'keep', lv: 3, hint: 2 },
            logged: 7,
            ans: { n: 8, lv: 3, yes: 1, sel: [10, 99, 20], st: 'open', correction: true, hint: 1, h: 'abc' },
          },
          attempts: [att(true, 1), { ok: 1, time: 5 }, { time: 'x' }],
        },
      },
      sessions: {
        'play:3:4': {
          data: {
            b: Array.from({ length: 81 }, (_, i) => i % 10),
            notes: Array.from({ length: 81 }, () => 6),
            mistakes: 1,
            log: [3, [4, 5]],
            hints: [],
            last: null,
            reasons: {},
          },
          undo: [],
          redo: [],
          noteMode: true,
          markMode: 'corner',
          lastMark: 'corner',
          elapsed: 401,
          uses: null,
          mode: 'coach',
          paused: false,
          hint: 2,
        },
        'warm:kite': { steps: [1, 2] },
        'apply:xwing:1fhmkv1': { b: '0'.repeat(81) },
      },
    },
  },
  {
    name: 'junk-fields',
    what: 'a v7 save with junk in every field (each falls back, nothing else is lost)',
    save: {
      v: 7,
      theme: 'pink',
      prefs: 'x',
      play: [1, 2],
      // an own "__proto__" key, as JSON.parse makes one
      lessons: JSON.parse(
        '{"scan":"x","notes":[],"__proto__":{"mastered":true},"elim":{"attempts":"x","spot":[]}}',
      ) as unknown,
      days: [1, '2026-01-01', null],
      last: 'x',
      sessions: [1],
      keep: [],
      how: [],
      streak: { days: 'x', did: [] },
      welcomed: 'false',
    },
  },
  {
    name: 'v7-caps',
    what: 'every number past its cap, and long lists past their limits',
    save: {
      v: 7,
      play: { n: [1e6 + 5, 3, 0, 2], cur: [1e6 + 1, 3, 0, 1] },
      keep: { n: 5, id: 'xwing', sn: 0, streak: 10000 },
      how: { spot: 4, keep: 3, drill: -1 },
      days: Array.from({ length: 405 }, (_, k) => 'd' + String(k)),
      streak: {
        days: Array.from({ length: 450 }, (_, k) => new Date(Date.UTC(2025, 0, 1 + k * 2)).toISOString().slice(0, 10)),
        did: Object.fromEntries(
          Array.from({ length: 70 }, (_, k) => [
            new Date(Date.UTC(2025, 0, 1 + k * 2)).toISOString().slice(0, 10),
            ['lesson', 'play', 'lesson'],
          ]),
        ),
      },
      lessons: {
        xwing: {
          attempts: Array.from({ length: 65 }, (_, k) => att(k % 3 > 0, k)),
          recent: Array.from({ length: 12 }, (_, k) => '9drill' + String(k)),
          applyDone: Array.from({ length: 33 }, (_, k) => 'b' + String(k)),
          spot: {
            level: 2,
            streak: 1000,
            n: 3,
            prev: 'p'.repeat(70),
            got: 10000,
            fast: 3601,
            seen: { n: 1, by: 'spot', lv: 1, hint: 7 },
            ans: {
              n: 3,
              lv: 1,
              sel: Array.from({ length: 90 }, (_, k) => k % 82),
              st: 'wrong',
              hint: 4,
              tries: 120,
              h: 'x'.repeat(16),
              up: 3,
            },
          },
        },
        kite: { spot: { streak: 999, got: 9999, fast: 3600 }, watchFrame: 2 ** 53, watchStep: 'x'.repeat(49) },
      },
    },
  },
  { name: 'not-an-object', what: 'a number where the save should be', save: 5 },
  { name: 'empty', what: 'nothing saved: a fresh save', save: null },
];
