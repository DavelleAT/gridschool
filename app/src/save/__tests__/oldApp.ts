// The live app's own save code, run in a sandbox, so tests compare the new module with the real thing.
// Reads js/lessons.js, js/core/curriculum.js, js/progress.js and js/app.js from legacy/ (the old app, kept for the
// rollback). Same slicing as the old app's tests/progress-ids.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

// (a path, not new URL(): jsdom's URL can't make file URLs)
export const LEGACY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../legacy');
const read = (f: string): string => fs.readFileSync(path.join(LEGACY_ROOT, f), 'utf8');
const between = (text: string, from: string, to: string): string => {
  const a = text.indexOf(from);
  const b = text.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('old app code moved: ' + from + ' ... ' + to);
  return text.slice(a, b);
};

export interface OldApp {
  T: { id: string }[];
  IDS: string[];
  GROUPS: [string, string, number[]][];
  V3_ORDER: string[];
  APPLY_SWAPS: Record<string, Record<string, string>>;
  VERSION: number;
  sanitize(raw: unknown): unknown;
  toStored(p: unknown): unknown;
  freshProgress(): unknown;
  /** the live app's load: readProgress() over this storage (null when storage throws) */
  readProgress(): unknown;
  kindStreakOf(p: unknown, now?: Date): number;
  weekOf(p: unknown, now?: Date): unknown;
  makeBackupCode(): Promise<string>;
  readBackupCode(code: string): Promise<unknown>;
  /** what latestProgress() gives makeBackupCode */
  setProgress(p: unknown): void;
  mem: Record<string, string>;
}

/** compress false: a browser without CompressionStream (the GS0 form) */
export function loadOldApp(opts: { compress?: boolean } = {}): OldApp {
  const lessons = read('js/lessons.js');
  const tSrc = between(lessons, 'const T=[', '\n];') + '\n];';
  const curriculum = read('js/core/curriculum.js');
  const sLine = /^const S=\{[^\n]*\};$/m.exec(curriculum)?.[0] ?? '';
  const groupsLine = /^const GROUPS=[^\n]*;$/m.exec(curriculum)?.[0] ?? '';
  const progress = read('js/progress.js');
  const store = between(progress, 'const STORE=', 'function save(){');
  const app = read('js/app.js');
  const codes = between(app, 'const b64=', 'const backup=');
  const mem: Record<string, string> = {};
  const ctx: Record<string, unknown> = {
    localStorage: {
      getItem: (k: string) => mem[k] ?? null,
      setItem: (k: string, v: string) => {
        mem[k] = v;
      },
      removeItem: (k: string) => {
        Reflect.deleteProperty(mem, k);
      },
    },
    window: opts.compress === false ? {} : { CompressionStream },
    CompressionStream,
    DecompressionStream,
    Response,
    Blob,
    TextEncoder,
    TextDecoder,
    btoa,
    atob,
    tabCanSave: () => true,
  };
  vm.createContext(ctx);
  vm.runInContext(
    [
      sLine,
      groupsLine,
      tSrc,
      'const N=T.length;',
      store,
      'let __p=null;function latestProgress(){return __p}',
      codes,
      'this.OLD={T,IDS,GROUPS,V3_ORDER,APPLY_SWAPS,VERSION,sanitize,toStored,freshProgress,readProgress,kindStreakOf,weekOf,makeBackupCode,readBackupCode,setProgress:p=>{__p=p}};',
    ].join('\n'),
    ctx,
  );
  return { ...(ctx.OLD as Omit<OldApp, 'mem'>), mem };
}

/** JSON with keys sorted, so two saves compare by content, not key order. */
export function canon(x: unknown): string {
  return JSON.stringify(x, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, (v as Record<string, unknown>)[k]]),
        )
      : v,
  );
}
/** a value as it would come out of storage (JSON round trip; the sandbox's objects become ordinary ones) */
export const viaJSON = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/**
 * The live app's tab guard (tabCanSave in js/app.js) over a storage: may a live-app tab holding `claim` save?
 * (A tab that has saved its claim and isn't covered, as one that was open before the switch.)
 */
export function oldTabGuard(storage: Map<string, string>): (claim: string) => boolean {
  const app = read('js/app.js');
  const keys = /^const TAB_KEY=[^\n]*;$/m.exec(app)?.[0] ?? '';
  const stored = /^function storedTabClaim\(\)\{[^\n]*\}$/m.exec(app)?.[0] ?? '';
  const guard = between(app, 'function tabCanSave(){', '\n}') + '\n}';
  const ctx: Record<string, unknown> = { localStorage: { getItem: (k: string) => storage.get(k) ?? null } };
  vm.createContext(ctx);
  vm.runInContext(
    [keys, stored, "let tabClaim='',tabClaimSaved=true,tabCovered=false;", guard].join('\n') +
      '\nthis.check=c=>{tabClaim=c;return tabCanSave()};',
    ctx,
  );
  return ctx.check as (claim: string) => boolean;
}

// ---------------------------------------------------------------- what this app's reader treats as missing

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null;
const isPlain = (x: unknown): x is Obj => isObj(x) && !Array.isArray(x);
const FLAGS = ['mastered', 'applied', 'passed', 'seen', 'visited', 'learned', 'drilled', 'warm'];

/** one skill's record with its damage taken out (see `undamaged`) */
function undamagedLesson(s: unknown): void {
  if (!isObj(s)) return;
  for (const k of FLAGS) if (s[k] !== true) Reflect.deleteProperty(s, k);
  if (!(Number.isInteger(s.step) && (s.step as number) > 0)) Reflect.deleteProperty(s, 'step');
  if (Array.isArray(s.spot)) Reflect.deleteProperty(s, 'spot');
  if (Array.isArray(s.attempts))
    s.attempts = (s.attempts as unknown[]).filter(
      (a) => !(isObj(a) && typeof a.time === 'number') || typeof a.ok === 'boolean',
    );
}

/**
 * The save with what this app's reader treats as missing taken out (legacy.ts, R1 fix pass 4): a skill's progress flags
 * that aren't true, a place in the walkthrough that isn't one, answers without a real true or false, Spot progress that
 * is a list, and sessions that aren't objects.
 * The live app's own code reads what is left exactly as this app reads the whole save.
 */
export function undamaged(raw: unknown): unknown {
  const x = viaJSON(raw);
  if (!isObj(x)) return x;
  for (const list of [x.lessons, x.stats]) if (isObj(list)) for (const s of Object.values(list)) undamagedLesson(s);
  if (isPlain(x.sessions))
    for (const [k, v] of Object.entries(x.sessions)) if (!isPlain(v)) Reflect.deleteProperty(x.sessions, k);
  return x;
}
