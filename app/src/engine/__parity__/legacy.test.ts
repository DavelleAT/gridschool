// @vitest-environment node
/* eslint-disable @typescript-eslint/no-non-null-assertion -- Catalog fixtures guarantee these positions. */
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { expect, test } from 'vitest';
import * as engine from '../index';
import type {
  Board,
  DrillKind,
  Move,
  Notes,
  PoolKind,
  Position,
  PlayGame,
  Question,
  QuestionAction,
  QuestionMode,
  SpotLevel,
  Technique,
  UseItSession,
} from '../index';
import { patchLegacy } from './__tests__/intended';
import { alikeShape } from '../check';

const root = new URL('../../../../legacy/', import.meta.url);
// the live app's scripts with the rebuild's intended differences applied (intended.json)
const source = (path: string) =>
  patchLegacy(path.replace(/^js\//, '').replace(/\.js$/, ''), readFileSync(new URL(path, root), 'utf8'));
const paths = [
  'core/curriculum',
  'core/engine',
  'core/spot-stream',
  'data',
  'lessons',
  'board',
  'teach/check',
  'teach/hints',
  'teach/prompts',
  'ui/task-board',
  'model/practice',
  'model/use-it',
  'walkthroughs',
  'play',
  'spot',
];
const legacySource = paths
  .map((name) => {
    const s = source('js/' + name + '.js');
    return name === 'play'
      ? s.split('/* ---------- Screens:')[0]!
      : name === 'spot'
        ? s.split('function spotDots(')[0]!
        : s;
  })
  .join('\n');

// Load classic scripts into one VM context, the same mechanism used by tools/engine.mjs.
// Storage, practice logging and the clock are app boundary inputs.
const harness = `
const IDS=T.map(x=>x.id),tIndex=id=>IDS.indexOf(id),boardKey=(t,k,i)=>IDS[t]+':'+k+':'+i;
const APPLY_DONE_LIMIT=30,RECENT_BOARD_LIMIT=10,HOW_BOARDS=3;
const SPOT_GOAL=30,spotSecs=R=>R.stop??(R.t0?(now-R.t0)/1000:0);
const freshKeep=()=>({n:0,id:'',sn:-1,streak:0});
let solve,session,game,warmup,events=[],toast;
const showToast=(_,text)=>{toast=text};
const progress={lessons:T.map(()=>({attempts:[],mastered:false})),how:{drill:0,spot:0,keep:0},sessions:{},play:{},prefs:{auto:true,marks:false,mistakes:false}};
const save=()=>{},markPractice=(finished=true)=>events.push(finished),logAttempt=(t,ok)=>events.push([t,ok]),tabActive=()=>true,tickPlayClock=()=>{},isDue=()=>false;

`;
type OldEngine = Pick<
  typeof engine,
  | 'catalog'
  | 'findMoves'
  | 'movesFor'
  | 'solutions'
  | 'trace'
  | 'decodeNotes'
  | 'hintRungs'
  | 'hintText'
  | 'hintCell'
  | 'promptFor'
  | 'boardView'
  | 'position'
  | 'facts'
  | 'watchPosition'
  | 'lessonSteps'
  | 'spotSources'
  | 'spotBoard'
  | 'spotLevel'
  | 'drillPlan'
  | 'staleNotes'
  | 'logicalNotes'
  | 'available'
> & {
  playLibrary: engine.PlayLibrary;
  playPuzzle(L: number, s: number): Awaited<ReturnType<typeof engine.playPuzzle>>;
  newTask(kind: QuestionAction, x: Position, mode: QuestionMode, extra?: Partial<Question>): Question;
  buildDrillTask(t: Technique, kind: DrillKind, pk: PoolKind, idx: number, mode: QuestionMode): Question;
  checkTask(q: Question): boolean;
  revealTask(q: Question): void;
  solveNextMove(): Move | null;
  solvePlace(i: number, d: number): void;
  solveErase(i: number, d: number): void;
  solveHint(): void;
  startApply(t: Technique): void;
  startSession(t: Technique, mode: QuestionMode): void;
  sessionNext(retry?: boolean): void;
  spotJudge(q: Question): boolean;
};
const context = createContext({});
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- Typed access to the classic-script VM.
const evaluate = <T>(script: string): T => runInContext(script, context) as T;
const appSource = source('js/app.js');
const oldCheck = appSource.slice(
  appSource.indexOf('function readyToCheck('),
  appSource.indexOf('function action(code)'),
);
const old = evaluate<OldEngine>(
  'let now=12345;const Date={now:()=>now};\n' +
    legacySource +
    '\n' +
    harness +
    oldCheck +
    `
({
 catalog,playLibrary,findMoves,movesFor,solutions,trace,decodeNotes,hintRungs,hintText,hintCell,promptFor,boardView,position,facts,watchPosition,
 lessonSteps,spotSources,spotBoard,spotLevel,drillPlan,newTask,buildDrillTask,checkTask,revealTask,solveNextMove,solvePlace,solveErase,
 solveHint,startApply,startSession,sessionNext,spotJudge,staleNotes,playPuzzle,logicalNotes,available
})
`,
);

// Give the runner stable comparisons across the VM's distinct Set, Map, Array and Object prototypes.
export function comparable(value: unknown): unknown {
  return JSON.parse(
    JSON.stringify(value, function (_key, value: unknown): unknown {
      if (Object.prototype.toString.call(value) === '[object Set]') return [...(value as Set<unknown>)];
      if (Object.prototype.toString.call(value) === '[object Map]') return [...(value as Map<unknown, unknown>)];
      return value;
    }),
  ) as unknown;
}
// The new app keeps a hint's size (n) too, to name it on the Solved card (P2); the rest of a game matches.
const legacyData = (g: PlayGame) => ({ ...g.data, hints: g.data.hints.map(({ t, tier }) => ({ t, tier })) });
const equal = (actual: unknown, expected: unknown, label?: string) => {
  expect(comparable(actual), label).toEqual(comparable(expected));
};
const allMoves = (E: Pick<OldEngine, 'findMoves'>, b: Board, m: Notes) =>
  [engine.S.SCAN, ...engine.logicOrder].map((t) => E.findMoves(b, m, t));

/** One change on purpose (review 4 C37): Spot's levels are speeds, so "Level 1" means only the curriculum's levels. */
const speedWords = (x: string): string =>
  x
    .replace(/\bLevel (\d)/g, 'Speed $1')
    .replace(/· level (\d)/g, '· Speed $1')
    .replace(/Top level\./g, 'Top speed.')
    .replace(/to level up/g, 'to speed up')
    .replace(/up to level (\d)/g, 'up to speed $1')
    .replace(/on level (\d)/g, 'on speed $1');

test('catalog and Play library match the legacy script', async () => {
  equal(engine.catalog, old.catalog);
  equal(await engine.loadPlayLibrary(), old.playLibrary);
});

const catalogBoards = engine.ORDER.flatMap((t) =>
  (['ex', 'drill', 'none', 'apply', 'watch'] as const).flatMap((kind) =>
    engine.pool(t, kind).map((p, i) => ({ t, kind, p, i })),
  ),
);
test.each(catalogBoards)('catalog $t $kind $i has identical moves and solutions', ({ p, t, kind, i }) => {
  const b = engine.readBoard(p.b),
    m = engine.decodeNotes(b, p.d);
  equal(allMoves(engine, b, m), allMoves(old, b, m));
  equal(engine.solutions(b), old.solutions(b));
  equal(engine.trace(b, -1, engine.logicOrder, m), old.trace(b, -1, engine.logicOrder, m));
  if (kind !== 'apply') equal(engine.position(t, p, kind), old.position(t, p, kind), String(i));
});

test.each(engine.PLAY_KEYS)(
  '40 %s Play puzzles and first-round deals have identical moves and solutions',
  async (level) => {
    const library = await engine.loadPlayLibrary();
    for (const [i, [p]] of library[level].entries()) {
      const b = engine.readBoard(p);
      equal(allMoves(engine, b, engine.candidates(b)), allMoves(old, b, engine.candidates(b)), p);
      equal(engine.trace(b), old.trace(b), p);
      equal(engine.solutions(b), old.solutions(b), p);
      const L = engine.PLAY_KEYS.indexOf(level),
        d = await engine.playPuzzle(L, i);
      equal(d, old.playPuzzle(L, i));
      equal(engine.trace(d.given), old.trace(d.given));
      let game = await engine.startPlay(L, i);
      const prefs = { auto: true, marks: false };
      const seed = JSON.stringify({ ...game, auto: true, check: false });
      evaluate(`game=${seed};progress.prefs.marks=false;`);
      for (let rung = 0; rung < 4; rung++) {
        game = engine.playHint(game, prefs, 12345);
        evaluate('giveHint()');
        const reference = evaluate<PlayGame>('game');
        equal(legacyData(game), reference.data);
        equal(game.marks, reference.marks);
        expect(game.message).toBe(reference.message);
        expect(game.hint).toBe(reference.hint);
      }
      const cell = game.data.b.findIndex((n) => !n);
      // Compare wrong-entry feedback late in each puzzle, after all other squares are filled.
      game.data.b = [...game.solution];
      game.data.b[cell] = 0;
      evaluate(`game.data.b=[...game.solution];game.data.b[${cell}]=0;`);
      const digit = (game.solution[cell]! % 9) + 1;
      game = engine.playEnter({ ...game, selected: cell }, digit, prefs, 12345);
      evaluate(`game.selected=${cell};enter(${digit});`);
      equal(legacyData(game), evaluate<PlayGame>('game').data);
      game = engine.playHint(game, prefs, 12345);
      evaluate('giveHint()');
      expect(game.message).toBe(evaluate<PlayGame>('game').message);
    }
  },
  60_000,
);

function answer(task: Question, correct: boolean) {
  const { kind, x } = task,
    mv = x.move;
  if (kind === 'find' || (kind === 'spot' && engine.spotTaps(x.t))) {
    Object.assign(task, {
      sel: new Set(correct ? mv?.key : [engine.cells.find((i) => !x.b[i] && !mv?.key.includes(i)) ?? 0]),
    });
  } else if (kind === 'spot') task.yes = (x.kind !== 'none' && !!mv) === correct ? 1 : 0;
  else if (kind === 'place' && mv?.put) {
    task.cell = mv.put[0];
    task.digit = correct ? mv.put[1] : (mv.put[1] % 9) + 1;
  } else if (kind === 'cut' && mv) {
    const wanted = mv.cut.map((c) => c.join(':'));
    Object.assign(task, { cuts: new Set(correct ? wanted : [`${String(mv.key[0])}:${mv.cut[0]?.[1] ?? 1}`]) });
  } else if (kind === 'notes') Object.assign(task, { notes: new Set(correct ? x.notes : x.notes?.slice(0, -1)) });
  else if (kind === 'explain') task.choice = task.opts?.all.findIndex((o) => !!o.right === correct) ?? null;
  else if (kind === 'order')
    task.pick = correct
      ? (x.answer ?? engine.S.NAKED_SINGLE)
      : (engine.logicOrder.find((t) => !engine.movesFor(x.b, x.m ?? [], t).length) ?? engine.S.ER);
  else if (kind === 'notesMulti') {
    const m = engine.candidates(x.b);
    const notesBy = Object.fromEntries(
      (task.cells ?? []).map((i) => [i, new Set(correct ? engine.values(m[i] ?? 0) : [1])]),
    );
    Object.assign(task, { notesBy });
  }
}
function compareQuestion(task: Question, reference: Question) {
  equal(engine.promptFor(task), old.promptFor(reference), 'prompt');
  equal(engine.hintRungs(task), old.hintRungs(reference), 'hint rungs');
  equal(engine.hintCell(task), old.hintCell(reference), 'hint cell');
  equal(engine.boardView(task), old.boardView(reference), 'question board');
  const count = engine.maxHint(task);
  for (let i = 1; i <= count; i++) {
    task.hint = reference.hint = i;
    equal(engine.hintText(task), old.hintText(reference), `hint ${i}`);
    equal(engine.boardView(task), old.boardView(reference), `hint board ${i}`);
  }
  task.hint = reference.hint = 0;
  for (const correct of [false, true]) {
    task.tries = reference.tries = 0;
    answer(task, correct);
    answer(reference, correct);
    if (task.mode === 'spot') {
      const got = engine.submitQuestion(task);
      const ok = old.spotJudge(reference);
      equal(got.practiced, ok, 'spot correctness');
      equal(got.question.fb, reference.fb, 'spot feedback');
      equal(got.question.tries, reference.tries, 'spot tries');
    } else {
      const got = engine.submitQuestion(task);
      const ok = old.checkTask(reference);
      // A missing input is handled by the submit wrapper. Check feedback uses a nonempty wrong selection.
      if (engine.readyToCheck(task)) {
        equal(got.practiced, ok, 'check result');
        equal(got.question.fb, reference.fb, 'check feedback');
      }
    }
  }
  old.revealTask(reference);
  equal(engine.questionAnswer(task).fb, reference.fb, 'answer feedback');
}

test.each(engine.ORDER)(
  'skill %i warm-up and every applicable Practice question match',
  (t) => {
    const steps = engine.lessonSteps(t);
    equal(steps, old.lessonSteps(t));
    equal(engine.watchPosition(t), old.watchPosition(t));
    for (const [step, st] of steps.entries()) {
      if (st.type === 'intro') continue;
      const p = engine.pool(t, 'ex')[st.example]!;
      compareQuestion(
        engine.buildLearnTask(t, step)!,
        old.newTask(st.kind, old.position(t, p, 'ex'), 'learn', { example: st.example }),
      );
    }
    const kinds = new Set<DrillKind>(
      engine.drillPlanBase(t).flatMap((k) => (k === 'spot' ? (['spot+', 'spot-'] as const) : [k])),
    );
    for (const kind of kinds) {
      const pk = kind === 'spot-' ? 'none' : 'drill';
      for (const [i, p] of engine.pool(t, pk).entries()) {
        // This explanatory board is skipped by the real round dealer.
        if (t === engine.S.NOTES && kind === 'explain' && !engine.position(t, p, pk).missing?.length) continue;
        compareQuestion(engine.buildDrillTask(t, kind, pk, i), old.buildDrillTask(t, kind, pk, i, 'drill'));
      }
    }
  },
  60_000,
);

const levels: SpotLevel[] = [1, 2, 3];
test.each(engine.SPOT_SKILLS)(
  'skill %i Spot sources, transformed boards and questions match',
  (t) => {
    const sources = engine.spotSources(engine.catalog, t);
    equal(sources, old.spotSources(old.catalog, t));
    for (const level of levels) {
      const sourceKeys = new Set(sources[level].pos.map((p) => p.key));
      let prev = '';
      for (let n = 0; n < 1000 && (n < 100 || sourceKeys.size); n++) {
        const b = engine.spotBoard(engine.catalog, t, level, n, prev, sources[level]);
        const reference = old.spotBoard(old.catalog, t, level, n, prev);
        equal(b, reference);
        prev = b.src;
        const firstVisit = sourceKeys.delete(b.src);
        if (!firstVisit) continue;
        equal(allMoves(engine, b.b, b.m), allMoves(old, b.b, b.m));
        equal(engine.solutions(b.b), old.solutions(b.b));
        const m =
          reference.only && t !== engine.S.HIDDEN_SINGLE
            ? reference.m.map((x) => x & engine.bit(reference.only))
            : reference.m;
        const q = old.newTask(
          'spot',
          old.position(t, { b: reference.b.join(''), d: engine.encodeNotes(reference.b, m) }, 'drill'),
          'spot',
        );
        q.only = reference.only;
        compareQuestion(engine.spotQuestion(b), q);
      }
      expect(sourceKeys.size).toBe(0);
    }
  },
  60_000,
);

const useItPuzzles = catalogBoards.filter(({ kind }) => kind === 'apply');
test.each(useItPuzzles)(
  'Use it $t puzzle $i preserves hints, mistakes and mastery',
  ({ t, i }) => {
    const seed = engine.startUseIt(t, i);
    const open = () => {
      evaluate(`progress.lessons[${t}]={applyIdx:${i},attempts:[],passed:true,mastered:false};progress.sessions={};`);
      old.startApply(t);
    };
    open();
    const current = () => evaluate<UseItSession>('solve');
    if ('empty' in seed) throw new Error('missing catalog puzzle');
    if ('multi' in seed) {
      const legacy = current();
      if (!('multi' in legacy)) throw new Error('legacy expected a Full notes puzzle');
      compareQuestion(seed.multi, legacy.multi);
      return;
    }
    const fresh = () => {
      const s = engine.startUseIt(t, i);
      if (!('b' in s)) throw new Error('expected board');
      return s;
    };
    const first = seed.b.findIndex((n) => !n);
    let s = seed;
    const update = (a: engine.UseItAction) => {
      s = engine.updateUseIt(s, a, { passed: true }).board;
      if (a.type === 'hint') old.solveHint();
      else if (a.type === 'erase') old.solveErase(a.cell, a.digit);
      else if (a.type === 'place') old.solvePlace(a.cell, a.digit);
      equal(s, current());
    };
    for (let k = 0; k < 4; k++) update({ type: 'hint' });
    if (t !== engine.S.SCAN) {
      open();
      s = fresh();
      update({ type: 'erase', cell: first, digit: s.sol[first]! });
      update({ type: 'hint' });
    }
    for (const mistakes of [3, 4]) {
      open();
      s = fresh();
      // different wrong digits: the same one again counts once (fix T11)
      for (let k = 0; k < mistakes; k++) update({ type: 'place', cell: first, digit: ((s.sol[first]! + k) % 9) + 1 });
      if (mistakes === 3) {
        const again = s.mistakes;
        update({ type: 'place', cell: first, digit: (s.sol[first]! % 9) + 1 });
        expect(s.mistakes).toBe(again);
      }
      let lesson: engine.LessonProgress = { passed: true };
      for (const [cell, digit] of seed.sol.entries())
        if (!seed.given[cell]) {
          const result = engine.updateUseIt(s, { type: 'place', cell, digit }, lesson);
          s = result.board;
          lesson = result.lesson;
          old.solvePlace(cell, digit);
          equal(s, current());
        }
      expect(s.counted).toBe(mistakes === 3);
      const legacy = evaluate<engine.LessonProgress>(`progress.lessons[${t}]`);
      equal(lesson.applyDone ?? [], legacy.applyDone ?? []);
      expect(lesson.mastered ?? false).toBe(legacy.mastered);
    }
  },
  60_000,
);

test.each(engine.ORDER)('Practice round %i preserves dealing, retries and clean completion', (t) => {
  evaluate(`progress.lessons[${t}]={attempts:[],mastered:false};progress.sessions={};progress.how.drill=0;now=12345;`);
  old.startSession(t, 'drill');
  let state = engine.startPractice(t, 12345, { mastered: false });
  for (let step = 0; step < 7; step++) {
    const q = state.round.task!;
    const r = evaluate<engine.DrillQuestion>('session.task');
    equal(q.src, r.src, `deal ${step}`);
    expect(q.how).toBe(r.how);
    answer(q, step !== 0);
    answer(r, step !== 0);
    state.round.task = engine.submitQuestion(q).question;
    evaluate('check(session.task)');
    state = engine.nextPractice(state, step === 0);
    old.sessionNext(step === 0);
  }
  const round = evaluate<engine.PracticeRound>('session');
  expect(state.round.clean).toBe(round.clean);
  const lp = evaluate<engine.LessonProgress>(`progress.lessons[${t}]`);
  expect(state.lesson.passed).toBe(lp.passed);
  expect(state.lesson.mastered).toBe(lp.mastered);
  const saved = engine.savePractice(state.round);
  // the old app doesn't keep a why-question's options picked wrong (new in review2 #6)
  const noMissed = (q: engine.SavedDrillQuestion | null) => {
    if (!q) return q;
    const rest = { ...q };
    delete rest.missed;
    return rest;
  };
  equal(
    { ...saved, hist: saved.hist.map(noMissed), cur: noMissed(saved.cur) },
    evaluate<engine.SavedPracticeRound>(`progress.sessions[drillKey(${t},'drill')]`),
  );
  equal(engine.savePractice(engine.resumePractice(t, saved, state.lesson, state.how)!.round), saved);
});

test.each(engine.ORDER)('Watch skill %i picks the same Careful look-alike', (t) => {
  const x = engine.watchPosition(t);
  if (!x.move || !x.m) return;
  equal(alikeShape(x), evaluate(`(()=>{const x=watchPosition(${t});return alikeShape(x)})()`));
});

// a lesson written as steps has its own words and boards (engine/steps/steps.test.ts checks those)
test.each(engine.ORDER.filter((t) => !engine.hasSteps(t)))(
  'Watch skill %i preserves every caption, view, section and duration',
  async (t) => {
    const frames = await engine.walkthrough(t);
    const expected = evaluate<engine.WalkthroughFrame[]>(`
 (()=>{
  const t=${t},x=watchPosition(t),frames=tutFrames(t,x);
  return frames.map(({fx,...fr},index)=>{
   const v=blankView([...x.b],x.m?[...x.m]:emptyNotes());v.gone=new Set();v.clickable=new Set();
   if(t===S.SCAN)v.m=emptyNotes();
   if(t===S.CORNER||t===S.CENTER)Object.assign(v,{corner:emptyNotes(),center:emptyNotes(),markNew:new Set(),markCut:new Set(),markMissing:new Set()});
   for(let k=0;k<=index;k++)frames[k].fx(v);
   if(fr.rot)turnView(v);
   v.dim=fr.dim??true;
   v.keyLabel=t===S.SCAN?'Blocking numbers':t===S.STRONG?'The two ends':t===S.CORNER?'Blocking numbers':t===S.CENTER?'This square':'The pattern';
   delete v._pre;delete v._save;
   return {...fr,view:v};
  });
 })()`);
    equal(frames, expected);
    equal(engine.walkthroughSections(frames), evaluate(`tutSections(tutFrames(${t},watchPosition(${t})))`));
  },
);

test('Track 1 Play Auto-notes remembers the other coloring cuts, including through undo', async () => {
  const prefs = { auto: true, marks: false };
  let game = await engine.startPlay(2, 20);
  evaluate(`game=${JSON.stringify({ ...game, auto: true, check: false })};progress.prefs.marks=false;toast='';`);
  for (let k = 0; k < 34; k++) {
    const move = engine.available(game)[0]!;
    if (move.put) game.data.b[move.put[0]] = move.put[1];
    for (const [i, n] of move.cut) game.data.removed[i] = (game.data.removed[i] ?? 0) | engine.bit(n);
    evaluate(
      `{const mv=available(game)[0];editGame(s=>{if(mv.put){const [i,n]=mv.put;s.b[i]=n}for(const [i,n] of mv.cut)s.removed[i]|=bit(n)})}`,
    );
  }
  expect(engine.available(game)[0]?.t).toBe(engine.S.COLORING);
  game.noteMode = true;
  evaluate('game.noteMode=true;');
  for (const cell of [33, 5]) {
    game = engine.playEnter({ ...game, selected: cell }, 4, prefs, 12345);
    evaluate(`game.selected=${cell};enter(4)`);
    equal(legacyData(game), evaluate<PlayGame>('game').data);
    expect((engine.logicalNotes(game)[cell] ?? 0) & engine.bit(4)).toBe(0);
    expect(game.toast ?? '').toBe(evaluate<string>('toast'));
    if (cell === 33) expect(engine.canProveErase(game.data.b, engine.logicalNotes(game), 5, 4)).toBe(false);
  }
  game = engine.playHistory(game, 'undo');
  evaluate(
    `{const {mistakes,hints}=game.data;game.redo.push(clone(game.data));game.data=withMarks(game.undo.pop());Object.assign(game.data,{mistakes,hints})}`,
  );
  equal(legacyData(game), evaluate<PlayGame>('game').data);
  expect((engine.logicalNotes(game)[5] ?? 0) & engine.bit(4)).toBe(engine.bit(4));
  game = engine.playEnter({ ...game, selected: 5 }, 4, prefs, 12345);
  evaluate('enter(4)');
  equal(legacyData(game), evaluate<PlayGame>('game').data);
  const cell = engine.cells.find((i) => game.data.b[i] && !game.given[i])!;
  game = engine.playEnter({ ...game, selected: cell, noteMode: false }, 0, prefs, 12345);
  evaluate(`game.selected=${cell};game.noteMode=false;enter(0)`);
  equal(legacyData(game), evaluate<PlayGame>('game').data);
  expect(game.data.proven.every((n) => n === 0)).toBe(true);
  const easy = await engine.startPlay(0, 0);
  const erased = easy.data.b.findIndex((n, i) => !n && engine.size(engine.logicalNotes(easy)[i] ?? 0) > 1);
  const refused = engine.playEnter({ ...easy, selected: erased, noteMode: true }, easy.solution[erased]!, prefs, 12345);
  evaluate(
    `game=${JSON.stringify({ ...easy, selected: erased, noteMode: true, auto: true, check: false })};toast='';enter(${easy.solution[erased]!})`,
  );
  expect(refused.toast).toBe(evaluate<string>('toast'));
  expect(refused.toast).toBe('No pattern rules that note out yet.');
});

test('Spot scoring preserves retries, saved answers, timing and level-ups', () => {
  const t = engine.S.XWING;
  let state: engine.SpotSettings = { skills: {}, keep: engine.freshKeep(), how: { spot: 0, keep: 0 } };
  evaluate(
    `progress.lessons[${t}]={attempts:[],mastered:false};progress.keep=freshKeep();progress.how.spot=0;now=10000;startSpot(${t})`,
  );
  let current = engine.startSpot(t, state, 10000);
  for (let k = 0; k < 4; k++) {
    for (const correct of k === 0 ? [false, true] : [true]) {
      if (!('task' in current.run)) throw new Error('Spot run is closed');
      const run = current.run,
        q = run.task;
      answer(q, correct);
      const now = 12000 + k * 2000;
      const scored = engine.checkSpot(run, q, current.state, now);
      current = scored;
      evaluate(`now=${now};spotRun.task.sel=new Set(${JSON.stringify([...q.sel])});spotCheck(spotRun.task)`);
      const reference = evaluate<engine.SpotRun>('spotRun');
      equal(scored.state.skills[t], evaluate(`progress.lessons[${t}].spot`));
      equal(scored.run.task.fb, reference.task.fb);
      expect(scored.run.task.state).toBe(reference.task.state);
    }
    if (!('task' in current.run)) throw new Error('Spot run is closed');
    const reloaded = engine.startSpot(t, current.state, 20000);
    if (!('task' in reloaded.run)) throw new Error('Spot run is closed after reload');
    equal(reloaded.run.task.fb, current.run.task.fb);
    expect(reloaded.run.task.state).toBe('right');
    current = engine.nextSpot(current.run, current.state, 12000 + k * 2000);
    evaluate('spotNext()');
    if (!('task' in current.run)) throw new Error('Spot run is closed after Next');
    equal(current.run.board, evaluate<engine.SpotRun>('spotRun').board);
  }
  state = current.state;
  expect(state.skills[t]?.level).toBe(2);
  expect(state.how.spot).toBe(3);
});

test('Today’s three preserve availability, row selection, labels and completion', () => {
  const screens = source('js/screens.js');
  const today = screens.slice(screens.indexOf('const dueWords='), screens.indexOf('function weekHtml('));
  const heroCases: engine.TodayHero[] = [
    { k: 'keep' },
    { k: 'play' },
    { k: 'lesson', t: engine.S.XWING, stage: 'spot' },
    { k: 'lesson', t: engine.S.SCAN, stage: 'learn' },
  ];
  for (const hero of heroCases)
    for (const skills of [[], [engine.S.XWING], [engine.S.HIDDEN_SINGLE, engine.S.XWING, engine.S.XYWING]]) {
      const due = skills.slice(0, 2),
        lastSkill = engine.S.XWING,
        play = { level: 2 as const, mode: 'free' as const, open: hero.k === 'lesson' };
      const finished = new Set<engine.TodayKind>(['keep', 'play', 'spot']);
      const state = { skills, due, lastSkill, spotLevels: { [engine.S.XWING]: 2 }, play, finished };
      const expected = evaluate(`
      (()=>{
       const skills=${JSON.stringify(skills)},due=${JSON.stringify(due)};
       const keepSkills=()=>skills,keepOpen=()=>skills.length>=2,dueTechs=()=>due,glyphSvg=i=>i,keepIcon='keep';
       const didToday=()=>true,playOpen=()=>${play.open};
       const progress={last:{t:${lastSkill}},play:${JSON.stringify(play)},lessons:T.map((_,i)=>i===S.XWING?{spot:{level:2}}:{})};
       ${today}
       return todayRows(${JSON.stringify(hero)},0).map(({tile,...r})=>({...r,icon:tile}));
      })()
    `);
      // one change on purpose: "mastered skills", the word Learn and Mastered use (design review M11, review 4 C9)
      const relabeled = JSON.parse(
        speedWords(JSON.stringify(expected).replaceAll('finished skills', 'mastered skills')),
      ) as unknown;
      equal(engine.todayRows(hero, state), relabeled);
    }
});

test('Practice recap and Use it mastery copy match every legacy outcome', () => {
  const screens = source('js/screens.js');
  const skillRef = screens.slice(screens.indexOf('const skillRef='), screens.indexOf('// Buttons once a Use it'));
  const round = screens.slice(screens.indexOf(" let title,msg='',next;"), screens.indexOf(' next=hasApply(s.t)'));
  const subline = screens.slice(
    screens.indexOf(' const sub=s.counted===false'),
    screens.indexOf(' const stat=(v,label)'),
  );
  const intro = screens.slice(screens.indexOf('function applyIntro('), screens.indexOf('// The tidy tip'));
  for (const t of engine.ORDER) {
    const expectedIntro = evaluate<string>(`(()=>{${intro};return applyIntro(${t})})()`);
    const notesIntro = screens.match(
      /<p class="prompt">(Write the notes for every marked square, then Check\.)<\/p>/,
    )?.[1];
    expect(engine.useItIntro(t)).toBe(t === engine.S.NOTES ? notesIntro : expectedIntro);
    const initial = engine.startPractice(t, 12345).round;
    const q = initial.task!;
    for (const status of ['clean', 'hinted', 'missed'] as const) {
      const s = {
        ...initial,
        clean: status === 'clean',
        hist: Array.from({ length: 6 }, (_, i): engine.DrillQuestion => ({
          ...q,
          state: status === 'missed' ? 'wrong' : 'right',
          hint: status === 'hinted' && i === 0 ? 1 : 0,
        })),
      };
      for (const L of [{}, { passed: true }, { mastered: true }]) {
        for (const wasMastered of [false, true]) {
          const fixture = { ...s, wasMastered };
          equal(
            engine.roundSummary(fixture, L),
            evaluate(`(()=>{${skillRef};const s=${JSON.stringify(fixture)},L=${JSON.stringify(L)},total=s.plan.length;
              ${round}
              return {title,message:msg,tally:firstTime(s)+' right first time. Pass is '+MASTERY_PASS+' of '+total};})()`),
          );
        }
      }
    }
    const solves = [
      { counted: true, mistakes: 0 },
      { counted: false, mistakes: 4 },
      { counted: false, mistakes: 1, told: true },
      { counted: false, mistakes: 5, told: true },
    ];
    for (const solve of solves) {
      for (const L of [{}, { applied: true }, { applied: true, passed: true }, { mastered: true }]) {
        // one name for mistakes everywhere (D8): the legacy line said "wrong digits" ("wrong numbers" after R9)
        expect(engine.useItSubline(t, solve, L)).toBe(
          evaluate<string>(`(()=>{${skillRef};const t=${t},s=${JSON.stringify(solve)},L=${JSON.stringify(L)};
            progress.lessons[t]=L; const left=applyNeed(t)-applySolved(t);
            ${subline}
            return sub;})()`).replaceAll('wrong numbers', 'mistakes'),
        );
      }
    }
  }
});

test('Spot and Keep sharp streak messages and dot counts match the legacy screen', () => {
  const spot = source('js/spot.js');
  const streak = spot.slice(spot.indexOf('function spotStreakHtml('), spot.indexOf('// The timer ring'));
  const note = spot.slice(spot.indexOf('  const note=R.up'), spot.indexOf('  // a level up adds'));
  for (const t of [engine.S.NAKED_SINGLE, engine.S.XWING]) {
    const task = engine.startSpot(t, { skills: {}, how: { keep: 0, spot: 0 }, keep: engine.freshKeep() }, 1).run;
    if (!('task' in task)) throw new Error('Expected a Spot task');
    for (const level of [1, 2, 3] as const) {
      for (let count = 0; count <= 4; count++) {
        const S = { ...engine.freshSpot(), level, got: count, streak: count };
        for (const scenario of [
          {},
          { counted: true },
          { up: level, counted: true },
          { up: level, mixed: true },
          { broke: true },
          { broke: true, mixed: true },
          { hint: 1 },
          { open: true },
        ]) {
          const run: engine.SpotRun = {
            ...task,
            lv: level,
            up: scenario.up ?? 0,
            mixed: !!scenario.mixed,
            broke: !!scenario.broke,
            task: {
              ...task.task,
              state: scenario.open ? 'open' : 'right',
              hint: scenario.hint ?? 0,
              counted: !!scenario.counted,
            },
          };
          const expected = evaluate<{ text: string; level: string; dots: unknown; note: string }>(`
            (()=>{
              const S=${JSON.stringify(S)},R=${JSON.stringify(run)},t=R.t,task=R.task;
              const spotRun=R,spotOf=()=>S,keepOf=()=>({streak:S.streak});
              let dots=null;
              const spotDots=(on,fresh,total=SPOT_UP)=>{dots={on,fresh,total};return ''};
              ${streak}
              const html=spotStreakHtml();
              const text=R.mixed?html.replace(/<[^>]*>/g,''):html.match(/<p>(.*?)<\\/p>/)?.[1]??'';
              const level=html.match(/class="spot-level">(.*?)<\\/span>/)?.[1]??'';
              ${note}
              return {text,level,dots,note:task.state==='open'?'':note.replace(/<[^>]*>/g,'')};
            })()
          `);
          if (run.mixed) expect(engine.keepStreakLine(count)).toBe(expected.text);
          else
            equal(engine.spotStreakLine(run, S), {
              text: speedWords(expected.text),
              level: speedWords(expected.level),
              dots: expected.dots,
            });
          expect(engine.spotStreakNote(run, S)).toBe(speedWords(expected.note));
        }
      }
    }
  }
});

test('Use it pad repeats the legacy already-ruled-out toast and feedback without a mistake', () => {
  const start = engine.startUseIt(engine.S.ELIM, 0);
  if (!('b' in start)) throw new Error('Expected a Use it board');
  const cell = start.b.findIndex((n, i) => !n && start.m[i] !== 511);
  const digit = engine.digits.find((n) => !((start.m[cell] ?? 0) & engine.bit(n)))!;
  const board: engine.UseItBoard = { ...start, sel: cell, mode: 'erase' };
  const pad = appSource.slice(
    appSource.indexOf(
      "  if(id==='pad'){",
      appSource.indexOf(
        "if(page==='lesson'&&progress.lessons[lesson].stage==='apply'&&solve&&!solve.multi&&!solve.empty)",
      ),
    ),
    appSource.indexOf('  // the Notes tool:'),
  );
  const expected = evaluate(`(()=>{
    const s=${JSON.stringify(board)},num=${digit},id='pad';
    let toast='';
    const useToastShow=text=>{toast=text};
    const render=()=>({toast,msg:s.msg,b:s.b,m:s.m,mistakes:s.mistakes});
    ${pad}
  })()`);
  const actual = engine.useItPad(board, digit);
  const { msg, b, m, mistakes } = actual.board;
  equal({ toast: 'toast' in actual ? actual.toast : '', msg, b, m, mistakes }, expected);
  expect(actual.practiced).toBe(false);
  expect(board.msg).toBeNull();
});

test('Mastered recap and Spot completion text match their legacy screens', async () => {
  const screens = source('js/screens.js');
  const mastered = screens.slice(screens.indexOf('function masteredHtml('), screens.indexOf('// Keep sharp: mixed'));
  const sourceFacts = mastered.slice(
    mastered.indexOf(' const x=watchPosition'),
    mastered.indexOf(' const next=nextLesson'),
  );
  for (const t of engine.ORDER) {
    const lesson = { mastered: true, applied: true };
    const attempts = [{ ok: true }, { ok: false }];
    const spot = { ...engine.freshSpot(), best: 2, ...(t % 2 ? { fast: 17 } : {}) };
    const frames = await engine.walkthrough(t);
    const actual = engine.masteredSummary(t, frames, lesson, undefined, spot);
    const { recap, facts } = evaluate<{ recap: string; facts: [string | number, string][] }>(`(()=>{
      const t=${t};progress.lessons[t]={...(${JSON.stringify(lesson)}),attempts:${JSON.stringify(attempts)},spot:${JSON.stringify(spot)}};
      ${sourceFacts}
      return {recap,facts};
    })()`);
    if (!engine.hasSteps(t)) expect(actual.recap).toBe(recap);
    equal(
      actual.facts,
      facts.map(([value, label]) => ({ value: typeof value === 'string' ? speedWords(value) : value, label })),
    );
    expect(actual.title).toBe(evaluate(`'You’ve mastered '+T[${t}].name`));
  }

  const spot = source('js/spot.js');
  const completion = spot.slice(spot.indexOf('const spotEnoughHtml='), spot.indexOf('// Spot practice buttons.'));
  const screensSkillRef = screens.slice(
    screens.indexOf('const skillRef='),
    screens.indexOf('// Buttons once a Use it'),
  );
  const expected = evaluate<{ title: string; text: string }>(`(()=>{
    ${screensSkillRef}
    const tickSvg='';
    ${completion}
    const html=spotEnoughHtml(S.NAKED_SINGLE,false);
    return {title:html.match(/<h2>(.*?)<\\/h2>/)[1],text:html.match(/<p>(.*?)<\\/p>/)[1]};
  })()`);
  equal(engine.spotCompletionCopy(engine.S.NAKED_SINGLE), expected);
});

test('Readonly question edits match the legacy tap handlers and leave earlier snapshots intact', () => {
  const taps = appSource.slice(
    appSource.indexOf("  task.issue='';if(task.fb&&!task.fb.ok)task.fb=null;\n  const k=task.kind;task.cursor=i;"),
    appSource.indexOf("  if(task.mode==='drill')persistDrill();\n  if(task.mode==='apply')persistApply();"),
  );
  const controls = appSource.slice(
    appSource.indexOf("  task.issue='';if(task.fb&&!task.fb.ok)task.fb=null;\n  if(id==='choice')"),
    appSource.indexOf("  if(task.mode==='drill'&&['choice','pick','pad'].includes(id))"),
  );
  const track = (question: Question) => {
    Object.assign(context, { inputTask: structuredClone(question) });
    let next = question;
    const edit = (update: (previous: Question) => Question, parameters: string, sourceCode: string) => {
      const before = comparable(next);
      const prev = next;
      next = update(prev);
      equal(prev, before);
      const expected = evaluate<Question>(`(()=>{const task=inputTask;${parameters};${sourceCode};return task})()`);
      const { sel, notes, cuts, notesBy, cell, digit, choice, pick, issue, fb } = expected;
      equal(
        {
          sel: next.sel,
          notes: next.notes,
          cuts: next.cuts,
          notesBy: next.notesBy,
          cell: next.cell,
          digit: next.digit,
          choice: next.choice,
          pick: next.pick,
          issue: next.issue,
          fb: next.fb,
        },
        { sel, notes, cuts, notesBy, cell, digit, choice, pick, issue, fb },
      );
      return next;
    };
    return {
      tap: (cell: number, update: (previous: Question, cell: number) => Question) =>
        edit((q) => update(q, cell), `const i=${cell}`, taps),
      press: (id: string, digit: number, update: (previous: Question, digit: number) => Question) =>
        edit((q) => update(q, digit), `const id=${JSON.stringify(id)},num=${digit}`, controls),
    };
  };

  for (const t of [engine.S.SCAN, engine.S.XWING]) {
    const q = engine.buildDrillTask(t, 'find', 'drill', 0);
    q.fb = { ok: false, title: 'Not quite.', marks: {} };
    const [first, second] = [...(engine.boardView(q).clickable ?? [])];
    const inputs = track(q);
    const a = inputs.tap(first!, engine.toggleSel);
    const b = inputs.tap(second!, engine.toggleSel);
    expect(a.sel.size).toBe(1);
    expect(b.sel.size).toBe(t === engine.S.SCAN ? 1 : 2);
    inputs.tap(second!, engine.toggleSel);
  }

  const thenPlace = engine.buildDrillTask(engine.S.NAKED_SINGLE, 'place', 'drill', 0);
  const place = track(thenPlace);
  place.tap(thenPlace.x.move!.put![0], engine.setQuestionCell);
  place.press('pad', thenPlace.x.move!.put![1], engine.setDigit);

  const notes = track(engine.buildDrillTask(engine.S.NOTES, 'notes', 'drill', 0));
  notes.press('pad', 5, engine.toggleNote);
  notes.press('pad', 5, engine.toggleNote);

  const fullNotes = engine.startUseIt(engine.S.NOTES, 0);
  if (!('multi' in fullNotes)) throw new Error('Expected a Full notes puzzle');
  const cell = fullNotes.multi.cells!.at(-1)!;
  const multi = track(fullNotes.multi);
  multi.tap(cell, engine.setQuestionCell);
  const edited = multi.press('pad', 4, engine.toggleNote);
  const saved = engine.saveUseIt({ ...fullNotes, multi: edited });
  const resumed = engine.startUseIt(engine.S.NOTES, 0, saved ?? undefined);
  if (!('multi' in resumed)) throw new Error('Expected the saved Full notes question');
  equal(resumed.multi.notesBy, edited.notesBy);

  const cut = engine.buildDrillTask(engine.S.XWING, 'cut', 'drill', 0);
  const erases = track(cut);
  const [cutCell, cutDigit] = cut.x.move!.cut[0]!;
  erases.tap(cutCell, engine.setQuestionCell);
  const withCut = erases.press('pad', cutDigit, engine.toggleCut);
  expect(withCut.cuts.has(`${cutCell}:${cutDigit}`)).toBe(true);
  erases.press('pad', cutDigit, engine.toggleCut);

  const explain = engine.buildDrillTask(engine.S.XWING, 'explain', 'drill', 0);
  track(explain).press('choice', 1, engine.chooseOption);
  const order = engine.buildDrillTask(engine.S.TOGETHER, 'order', 'drill', 0);
  track(order).press('pick', engine.S.XYWING, (q) => engine.chooseTechnique(q, engine.S.XYWING));

  const closed: Question = { ...explain, state: 'right' };
  expect(engine.chooseOption(closed, 2)).toBe(closed);
});

// Intended difference (owner, 12/9): the rebuild's path opens a skill once the one before is done (all three steps,
// mastered or not). The live app has no such rule: every skill opens, and Up next moves on only through mastery.
// Mastery itself still matches the live app (checkMastered, pathDone, lessonFinished above).
test('intended difference: skillOpen has no live counterpart; it opens on the previous skill being done', () => {
  expect(evaluate<string>('typeof skillOpen')).toBe('undefined');
  const done = { learned: true as const, drilled: true as const, applyDone: ['x'] };
  expect(engine.skillOpen(engine.S.SCAN, {})).toBe(true);
  expect(engine.skillOpen(engine.S.CORNER, {})).toBe(false);
  expect(engine.skillOpen(engine.S.CORNER, { [engine.S.SCAN]: { ...done } })).toBe(
    engine.lessonFinished(engine.S.SCAN, { ...done }),
  );
  expect(engine.skillOpen(engine.S.CORNER, { [engine.S.SCAN]: { mastered: true } })).toBe(true);
});
