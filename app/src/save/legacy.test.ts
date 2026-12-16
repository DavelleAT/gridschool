// @vitest-environment node
// The new reader against the live app's own code: every save shape, then thousands of junk ones.
import { describe, expect, it } from 'vitest';
import { canon, loadOldApp, undamaged, viaJSON } from './__tests__/oldApp';
import { SHAPES } from './__tests__/shapes';
import { GROUP_NAMES, LESSON_IDS, V3_ORDER } from './ids';
import { APPLY_SWAPS, LEGACY_VERSION, kindStreakOf, sanitizeLegacy, weekOf } from './legacy';
import { isWholeLegacy } from './live';
import { freshSave, toLegacy } from './model';

const old = loadOldApp();

/** what the live app keeps of a save: toStored(sanitize(raw)), through JSON as it would be stored */
const oldStored = (raw: unknown): string => canon(viaJSON(old.toStored(old.sanitize(undamaged(raw)))));
const newStored = (raw: unknown): string => canon(viaJSON(sanitizeLegacy(viaJSON(raw))));

describe('ids and constants match the live app', () => {
  it('lesson ids, in catalog order', () => {
    expect([...LESSON_IDS]).toEqual(viaJSON(old.IDS));
  });
  it('the v3 order, the skill map sections, the Use it swaps, the version', () => {
    expect(V3_ORDER).toEqual(viaJSON(old.V3_ORDER));
    expect(GROUP_NAMES).toEqual(viaJSON(old.GROUPS).map((g) => g[0]));
    expect(APPLY_SWAPS).toEqual(viaJSON(old.APPLY_SWAPS));
    expect(LEGACY_VERSION).toBe(old.VERSION);
  });
});

describe('every save shape reads exactly as the live app reads it', () => {
  for (const shape of SHAPES)
    it(shape.name + ': ' + shape.what, () => {
      expect(newStored(shape.save)).toBe(oldStored(shape.save));
    });

  it('a few of the rules, spelled out', () => {
    const at = (name: string) => sanitizeLegacy(viaJSON(SHAPES.find((s) => s.name === name)?.save));
    const v3 = at('v3-real');
    expect(LESSON_IDS.filter((id) => v3.lessons[id]?.mastered)).toEqual(['scan', 'notes', 'nakedsingle']);
    expect(v3.lessons.xwing?.recent).toEqual(['xwing:drill:7']);
    expect(v3.sessions['drill:xwing:drill']).toBeTruthy();
    expect(v3.last).toEqual({ id: 'xwing' });
    expect(at('v5-lesson-page').theme).toBe('light');
    expect(at('v6-play').theme).toBe('auto');
    expect(at('v6-learn').theme).toBe('light');
    expect(at('v4-by-id').lessons.elim).toMatchObject({ stage: 'drill', learned: true, step: 1 });
    expect(Object.keys(at('v4-by-id').sessions).sort()).toEqual(['drill:elim:drill', 'play:2:1']);
    const full = at('v7-full');
    expect(full.streak).toEqual({ days: ['2026-12-05', '2026-12-06'], did: { '2026-12-06': ['keep', 'play'] } });
    expect(full.folded).toEqual(['Basics', 'Advanced']);
    expect(Object.keys(full.sessions).sort()).toEqual(['play:3:4', 'warm:kite']);
    expect(sanitizeLegacy(null)).toMatchObject({ v: 7, theme: 'auto', welcomed: false });
  });

  it('reading is idempotent: a read save reads the same again', () => {
    for (const shape of SHAPES) {
      const once = viaJSON(sanitizeLegacy(viaJSON(shape.save)));
      expect(canon(sanitizeLegacy(once))).toBe(canon(once));
    }
  });
});

describe('a whole old-app record (Codex re-review #1)', () => {
  it('every save the live app writes is whole, from every shape it reads, and so is this app’s copy', () => {
    for (const shape of SHAPES)
      expect(isWholeLegacy(viaJSON(old.toStored(old.sanitize(viaJSON(shape.save)))))).toBe(true);
    expect(isWholeLegacy(viaJSON(old.toStored(old.freshProgress())))).toBe(true);
    expect(isWholeLegacy(viaJSON(toLegacy(freshSave())))).toBe(true);
  });

  it('records missing a section, a skill or the version are not', () => {
    const whole = viaJSON(old.toStored(old.freshProgress())) as Record<string, unknown>;
    expect(isWholeLegacy({})).toBe(false);
    expect(isWholeLegacy({ v: 7, lessons: {} })).toBe(false);
    for (const k of Object.keys(whole)) {
      const less = { ...whole };
      Reflect.deleteProperty(less, k);
      expect(isWholeLegacy(less)).toBe(false);
    }
    const lessons = { ...(whole.lessons as Record<string, unknown>), scan: null };
    expect(isWholeLegacy({ ...whole, lessons })).toBe(false);
    expect(isWholeLegacy({ ...whole, v: 6 })).toBe(false);
  });
});

// ---------------------------------------------------------------- fuzz

/** a small seeded random generator (mulberry32), so a failure can be replayed */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KEYS = [
  'v',
  'theme',
  'prefs',
  'play',
  'lessons',
  'stats',
  'days',
  'last',
  'lastLesson',
  'sessions',
  'welcomed',
  'folded',
  'keep',
  'how',
  'where',
  'streak',
  'stage',
  'step',
  'attempts',
  'mastered',
  'applied',
  'passed',
  'seen',
  'visited',
  'recent',
  'learned',
  'drilled',
  'warm',
  'spot',
  'watchFrame',
  'watchStep',
  'applyIdx',
  'applyDone',
  'cheer',
  'level',
  'best',
  'streak',
  'n',
  'prev',
  'spent',
  'got',
  'fast',
  'logged',
  'ans',
  'lv',
  'sel',
  'st',
  'yes',
  'hint',
  'tries',
  'counted',
  'broke',
  'up',
  'find',
  'h',
  'correction',
  'by',
  'id',
  'sn',
  'mode',
  'cur',
  'tip',
  'did',
  'day',
  'k',
  't',
  'plan',
  'used',
  'hist',
  'src',
  'idx',
  'time',
  'ok',
  'drill',
  'timer',
  'marks',
  'motion',
  'auto',
  ...LESSON_IDS,
  'drill:9:drill',
  'drill:3:x',
  'coach:0:1',
  'play:1:2',
  'apply:xwing:1fhmkv1',
  'drill:xwing:mastery',
  '__proto__',
];
const ATOMS: unknown[] = [
  null,
  true,
  false,
  0,
  1,
  2,
  3,
  4,
  5,
  6,
  7,
  8,
  -1,
  1.5,
  81,
  1e7,
  '',
  'x',
  'auto',
  'light',
  'dark',
  'free',
  'coach',
  'spot',
  'keep',
  'play',
  'lesson',
  'learn',
  'drill',
  'apply',
  'done',
  'mastery',
  'right',
  'open',
  'wrong',
  'xwing',
  999,
  1000,
  3600,
  3601,
  9999,
  10000,
  60,
  61,
  16,
  15,
  1e6 + 1,
  'k3x9a',
  'x'.repeat(15),
  'x'.repeat(16),
  'kite',
  'scan',
  'Basics',
  '2026-12-06',
  '2026-12-07',
  '2026-02-30',
  '9drill7',
  '12x3',
  'abc-1',
  '9',
  '4',
  'length',
];

/** o[k] = v, but an own "__proto__" key too, as JSON.parse makes */
const put = (o: Record<string, unknown>, k: string, v: unknown): void => {
  Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
};

function value(r: () => number, depth: number): unknown {
  const p = r();
  if (depth <= 0 || p < 0.45) return ATOMS[Math.floor(r() * ATOMS.length)];
  if (p < 0.65) return Array.from({ length: Math.floor(r() * 5) }, () => value(r, depth - 1));
  const o: Record<string, unknown> = {};
  for (let i = Math.floor(r() * 6); i > 0; i--) put(o, KEYS[Math.floor(r() * KEYS.length)] ?? 'x', value(r, depth - 1));
  return o;
}

/** a real save with a few parts swapped for random ones */
function mutate(r: () => number, x: unknown, depth = 0): unknown {
  if (r() < 0.12) return value(r, 3);
  if (Array.isArray(x)) return x.map((y) => mutate(r, y, depth + 1));
  if (x && typeof x === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x)) if (r() > 0.05) put(o, k, mutate(r, v, depth + 1));
    if (r() < 0.2) put(o, KEYS[Math.floor(r() * KEYS.length)] ?? 'x', value(r, 2));
    return o;
  }
  return x;
}

describe('fuzz: junk and half-broken saves read exactly as the live app reads them', () => {
  it('3000 mutated real saves', () => {
    const r = rng(20261208);
    const bases = SHAPES.map((s) => viaJSON(s.save));
    for (let i = 0; i < 3000; i++) {
      const raw = viaJSON(mutate(r, bases[i % bases.length]));
      const want = oldStored(raw);
      const got = newStored(raw);
      if (got !== want) expect({ case: i, raw, got }).toEqual({ case: i, raw, got: want });
    }
  });
  it('2000 random saves', () => {
    const r = rng(7);
    for (let i = 0; i < 2000; i++) {
      const raw = viaJSON({ v: ATOMS[Math.floor(r() * 12)], ...(value(r, 5) as object) });
      const want = oldStored(raw);
      const got = newStored(raw);
      if (got !== want) expect({ case: i, raw, got }).toEqual({ case: i, raw, got: want });
    }
  });
});

describe('the kind streak and the week strip match the live app', () => {
  it('on 500 random practice histories', () => {
    const r = rng(42);
    const base = new Date(2026, 11, 6, 15);
    for (let i = 0; i < 500; i++) {
      const days = new Set<string>();
      for (let k = 0; k < 20; k++)
        if (r() < 0.5) {
          const d = new Date(base);
          d.setDate(d.getDate() - Math.floor(r() * 25));
          days.add(d.toISOString().slice(0, 10));
        }
      const p = { streak: { days: [...days].sort() } };
      const now = new Date(base);
      now.setDate(now.getDate() - Math.floor(r() * 4));
      expect(kindStreakOf(p, now)).toBe(old.kindStreakOf(p, now));
      expect(weekOf(p, now)).toEqual(viaJSON(old.weekOf(p, now)));
    }
  });
});
