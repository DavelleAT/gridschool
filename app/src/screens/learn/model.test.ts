import { describe, expect, it } from 'vitest';
import {
  CHECKPOINTS,
  GROUPS,
  MAIN,
  ORDER,
  S,
  SIDE_BRANCH,
  applyKey,
  buildDrillTask,
  lessonFinished,
  pool,
  type Technique,
} from '../../engine';
import type { SaveV1 } from '../../save';
import { freshSave, fromLegacy } from '../../save/model';
import { sanitizeLegacy } from '../../save/legacy';
import { heroOf } from '../today/todayModel';
import {
  allMastered,
  checkedLevel,
  checkOpen,
  checkPassed,
  checkpointRecord,
  checkStart,
  plainWhy,
  firstToMaster,
  idOf,
  isStartCheck,
  recordCheck,
  startCheck,
  isOpen,
  lessonOf,
  levelDone,
  masteredCount,
  nextLesson,
  nodeState,
  openLesson,
  openingStage,
  pathLevel,
  upNext,
} from './model';

/** Scanning in progress (Up next), Pointing's path done but not mastered. */
function seeded(): SaveV1 {
  let s = freshSave();
  s = { ...s, app: { ...s.app, welcomed: true, intro: 'done' } };
  s = openLesson(S.SCAN, 'drill')(s);
  const p = idOf(S.POINTING);
  const L = { ...lessonOf(s, S.POINTING), seen: true, learned: true as const, passed: true, stage: 'apply' as const };
  return { ...s, learn: { ...s.learn, lessons: { ...s.learn.lessons, [p]: L } } };
}

describe('optional steps leave Up next alone', () => {
  it('A3: opening Spot practice keeps Up next and the skill’s own step', () => {
    const before = seeded();
    expect(before.learn.last?.up).toBe(idOf(S.SCAN));
    const after = openLesson(S.POINTING, 'spot')(before);
    expect(after.learn.last?.up).toBe(idOf(S.SCAN));
    expect(lessonOf(after, S.POINTING).stage).toBe('apply');
    const hero = heroOf(after);
    expect(hero.k === 'lesson' ? hero.t : -1).toBe(S.SCAN);
  });

  it('A4: watching a learned skill again keeps the step Keep going opens', () => {
    const s = openLesson(S.POINTING, 'learn')(openLesson(S.POINTING, 'apply')(seeded()));
    expect(lessonOf(s, S.POINTING).stage).toBe('apply');
    expect(openingStage(s, S.POINTING)).toBe('apply');
  });

  it('a skill not yet watched still moves to Watch', () => {
    const s = openLesson(S.XWING, 'learn')(seeded());
    expect(lessonOf(s, S.XWING).stage).toBe('learn');
    // X-Wing isn't open on this path yet: it doesn't become Up next (C12)
    expect(s.learn.last?.up).toBe(seeded().learn.last?.up);
  });
});

describe('the unlock rule (owner, 12/9)', () => {
  const doneNotMastered = () => {
    const s = freshSave();
    const p = pool(S.SCAN, 'apply')[0];
    if (!p) throw new Error('no puzzle');
    const scan = {
      ...lessonOf(s, S.SCAN),
      seen: true,
      learned: true as const,
      drilled: true as const,
      applyDone: [applyKey(p)],
    };
    return { ...s, learn: { ...s.learn, lessons: { ...s.learn.lessons, scan } } };
  };
  it('the next skill opens once all three steps of the one before are done, mastered or not', () => {
    const s = doneNotMastered();
    expect(lessonOf(s, S.SCAN).mastered).toBe(false);
    expect(isOpen(s, S.CORNER)).toBe(true);
    expect(nodeState(s, S.CORNER, S.SCAN)).toBe('open');
    expect(isOpen(s, S.CENTER)).toBe(false);
    expect(nodeState(s, S.CENTER, S.SCAN)).toBe('lock');
  });
  it('a skill done but not mastered is in progress, not learned', () => {
    const s = doneNotMastered();
    expect(nodeState(s, S.SCAN, S.CORNER)).toBe('started');
    expect(masteredCount(s)).toBe(0);
  });
  it('two of three steps done keeps the next skill locked', () => {
    const s = doneNotMastered();
    const scan = { ...lessonOf(s, S.SCAN), applyDone: [] };
    const t = { ...s, learn: { ...s.learn, lessons: { ...s.learn.lessons, scan } } };
    expect(isOpen(t, S.CORNER)).toBe(false);
  });
  it('a save from the live app gets the new unlocks when it loads', () => {
    const p = pool(S.SCAN, 'apply')[0];
    if (!p) throw new Error('no puzzle');
    const live = sanitizeLegacy({
      v: 7,
      lessons: { scan: { stage: 'apply', step: 0, learned: true, drilled: true, applyDone: [applyKey(p)] } },
    });
    const s = fromLegacy(live);
    expect(lessonOf(s, S.SCAN).mastered).toBe(false);
    expect(isOpen(s, S.CORNER)).toBe(true);
  });
});

// Basics order (owner, 12/9, audit E4): Scanning, Full notes, Elimination, Naked singles, Hidden singles; Corner and
// Center notes are an optional side branch that blocks nothing. Saves from before keep what they had.
describe('Basics order and the side branch (E4)', () => {
  const BASICS_BEFORE: Technique[] = [
    S.SCAN,
    S.CORNER,
    S.CENTER,
    S.NOTES,
    S.ELIM,
    S.NAKED_SINGLE,
    S.HIDDEN_SINGLE,
    S.NAKED_SUBSET,
  ];
  const finish = (s: SaveV1, ts: Technique[], extra: object = {}) => {
    for (const t of ts)
      s.learn.lessons[idOf(t)] = {
        ...lessonOf(s, t),
        learned: true,
        drilled: true,
        applied: true,
        ...extra,
      };
    return s;
  };
  it('learned toward "all" counts the main path only: Corner and Center notes are extra (Bob, step 8)', () => {
    const s = finish(freshSave(0), [S.SCAN, S.CORNER, S.CENTER], { mastered: true });
    expect(masteredCount(s)).toBe(1);
    const all = finish(freshSave(0), MAIN, { mastered: true });
    expect(masteredCount(all)).toBe(MAIN.length);
    expect(MAIN.length).toBe(ORDER.length - SIDE_BRANCH.skills.length);
    expect(allMastered(all)).toBe(true);
  });
  it('the path: main order, with Corner and Center after it as a side branch', () => {
    expect(GROUPS[0]?.[2]).toEqual([S.SCAN, S.NOTES, S.ELIM, S.NAKED_SINGLE, S.HIDDEN_SINGLE]);
    expect(SIDE_BRANCH.skills).toEqual([S.CORNER, S.CENTER]);
    expect(ORDER).toHaveLength(22);
    expect(nextLesson(S.SCAN)).toBe(S.NOTES);
    expect(nextLesson(S.HIDDEN_SINGLE)).toBe(S.NAKED_SUBSET);
    expect(nextLesson(S.CORNER)).toBe(S.CENTER);
    expect(nextLesson(S.CENTER)).toBe(S.NOTES);
  });
  it('the side branch opens after Scanning and blocks nothing', () => {
    const s = finish(freshSave(0), [S.SCAN]);
    expect(isOpen(s, S.NOTES)).toBe(true);
    expect(isOpen(s, S.CORNER)).toBe(true);
    expect(isOpen(s, S.CENTER)).toBe(false);
    // all of the main Basics learned, the branch not touched: Basics is done and Up next moves on
    const all = finish(freshSave(0), [S.SCAN, S.NOTES, S.ELIM, S.NAKED_SINGLE, S.HIDDEN_SINGLE], { mastered: true });
    expect(levelDone(all, 0)).toBe(true);
    expect(upNext(all)).toBe(S.NAKED_SUBSET);
    expect(isOpen(all, S.NAKED_SUBSET)).toBe(true);
    expect(pathLevel(all)).toBe(1);
  });
  it('a save that started or finished Corner or Center keeps it', () => {
    const s = finish(freshSave(0), [S.SCAN, S.CORNER]);
    s.learn.lessons.center = { ...lessonOf(s, S.CENTER), step: 3, seen: true };
    expect(lessonOf(s, S.CORNER).learned).toBe(true);
    expect(nodeState(s, S.CENTER, undefined)).toBe('started');
    expect(isOpen(s, S.CENTER)).toBe(true);
  });
  it('every combination of finished skills: nothing open before the change locks again', () => {
    // the rebuild's rule before 12/9: a skill opens once the one before it in the old order is done
    const openBefore = (s: SaveV1, t: Technique) => {
      const k = BASICS_BEFORE.indexOf(t);
      return k <= 0 || lessonFinished(BASICS_BEFORE[k - 1] ?? S.SCAN, lessonOf(s, BASICS_BEFORE[k - 1] ?? S.SCAN));
    };
    for (let mask = 0; mask < 1 << 7; mask++) {
      const done = BASICS_BEFORE.slice(0, 7).filter((_, k) => mask & (1 << k));
      const s = finish(freshSave(0), done);
      for (const t of BASICS_BEFORE)
        if (openBefore(s, t)) expect(isOpen(s, t), `mask ${String(mask)}, skill ${String(t)}`).toBe(true);
    }
  });
});

describe('R3: a wrong reason’s why, with no marker words', () => {
  it('drops markers the board no longer shows', () => {
    expect(plainWhy('Not all of them: the outlined squares have no 5 in their row.')).toBe(
      'Not all of them: some squares have no 5 in their row.',
    );
    expect(plainWhy('The outlined square has no 5 in its box either.')).toBe('One square has no 5 in its box either.');
    expect(plainWhy('Check the 3rd row (outlined): it has 4s outside the box too.')).toBe(
      'Check the 3rd row: it has 4s outside the box too.',
    );
    expect(plainWhy('Some of the marked 6s share only one of those with the new 6.')).toBe(
      'Some of the 6s share only one of those with the new 6.',
    );
  });
  it('every wrong reason in every lesson reads clean', () => {
    for (const t of ORDER)
      for (const [i] of pool(t, 'drill').entries()) {
        const task = buildDrillTask(t, 'explain', 'drill', i);
        for (const o of task.opts?.all ?? [])
          if (!o.right)
            expect(plainWhy((o.say ?? []).join(' '))).not.toMatch(
              /\(outlined\)|\(marked\)|\(red\)|shaded|circled|highlighted/,
            );
      }
  });
});

// C3: a level's check opens levels ("Start where?", and from Learn): all but one right opens the next level
describe('levels opened by a check (C3)', () => {
  const took = (s: SaveV1, id: string, best: number, of: number): SaveV1 => ({
    ...s,
    learn: { ...s.learn, sessions: { ...s.learn.sessions, ['checkpoint:' + id]: { best, of } } },
  });
  it('the pass mark is all but one right', () => {
    expect(checkPassed({ best: 3, of: 4 })).toBe(true);
    expect(checkPassed({ best: 2, of: 4 })).toBe(false);
    expect(checkPassed({ best: 4, of: 5 })).toBe(true);
    expect(checkPassed({ best: 3, of: 5 })).toBe(false);
  });
  it('a fresh save has opened nothing: Up next is Scanning, Naked pairs is locked', () => {
    const s = freshSave(0);
    expect(checkedLevel(s)).toBe(0);
    expect(upNext(s)).toBe(S.SCAN);
    expect(isOpen(s, S.NAKED_SUBSET)).toBe(false);
  });
  it('passing the Basics check opens Intermediate: its first skill is open and Up next, Basics stays open', () => {
    const s = took(freshSave(0), 'basics', 3, 4);
    expect(checkedLevel(s)).toBe(1);
    expect(isOpen(s, S.NAKED_SUBSET)).toBe(true);
    expect(isOpen(s, S.HIDDEN_SUBSET)).toBe(false);
    expect(isOpen(s, S.HIDDEN_SINGLE)).toBe(true);
    expect(upNext(s)).toBe(S.NAKED_SUBSET);
    const hero = heroOf(s, 0);
    expect(hero.k === 'lesson' ? hero.t : null).toBe(S.NAKED_SUBSET);
    // nothing skipped is mastered
    expect(masteredCount(s)).toBe(0);
  });
  it('missing the Basics check changes nothing', () => {
    const s = took(freshSave(0), 'basics', 2, 4);
    expect(checkedLevel(s)).toBe(0);
    expect(upNext(s)).toBe(S.SCAN);
    expect(isOpen(s, S.NAKED_SUBSET)).toBe(false);
  });
  it('missing the Intermediate check starts the player on Intermediate; passing it opens Advanced', () => {
    const miss = took(freshSave(0), 'intermediate', 3, 5);
    expect(checkedLevel(miss)).toBe(1);
    expect(upNext(miss)).toBe(S.NAKED_SUBSET);
    const pass = took(freshSave(0), 'intermediate', 4, 5);
    expect(checkedLevel(pass)).toBe(2);
    expect(upNext(pass)).toBe(GROUPS[2]?.[2][0]);
    expect(isOpen(pass, S.POINTING)).toBe(true);
  });
  it('the skills a check skipped come after the rest of the path', () => {
    const all = [
      ...(GROUPS[1]?.[2] ?? []),
      ...(GROUPS[2]?.[2] ?? []),
      ...(GROUPS[3]?.[2] ?? []),
      ...(GROUPS[4]?.[2] ?? []),
    ];
    let s = took(freshSave(0), 'basics', 4, 4);
    for (const t of all)
      s.learn.lessons[idOf(t)] = { ...lessonOf(s, t), learned: true, drilled: true, applied: true, mastered: true };
    s = { ...s };
    expect(upNext(s)).toBe(S.SCAN);
  });
  it('checks open in Learn as soon as their level is open', () => {
    const s = freshSave(0);
    const c = (id: string) => {
      const x = CHECKPOINTS.find((k) => k.id === id);
      if (!x) throw new Error('no check ' + id);
      return x;
    };
    expect(checkOpen(s, c('basics'))).toBe(true);
    expect(checkOpen(s, c('intermediate'))).toBe(false);
    expect(checkOpen(took(s, 'basics', 3, 4), c('intermediate'))).toBe(true);
  });
  it('checkStart: the first skill of the level the round opened', () => {
    const c = CHECKPOINTS[0];
    if (!c) throw new Error('no checks');
    expect(checkStart(c, 3, 4)).toBe(S.NAKED_SUBSET);
    expect(checkStart(c, 2, 4)).toBe(S.SCAN);
  });
});

// Codex R4 #1: passing a check from Learn after opening a lesson sent the player back to the level just skipped
describe('a check passed from Learn moves Up next (R4-C1)', () => {
  const basics = CHECKPOINTS[0];
  if (!basics) throw new Error('no checks');
  const startedScanning = () => openLesson(S.SCAN, 'learn')(freshSave(0));
  const pass = (s: SaveV1): SaveV1 => recordCheck(basics, 3, 4)(s);
  it('a lesson started on a skipped level comes after the opened level', () => {
    const s = startedScanning();
    const passed = {
      ...s,
      learn: { ...s.learn, sessions: { ...s.learn.sessions, 'checkpoint:basics': { best: 3, of: 4 } } },
    };
    expect(firstToMaster(passed)).toBe(S.NAKED_SUBSET);
  });
  it('the pass makes the opened level’s first skill Up next, in Learn and Today, keeping Scanning’s work', () => {
    const before = startedScanning();
    const s = pass(before);
    expect(upNext(s)).toBe(S.NAKED_SUBSET);
    expect(pathLevel(s)).toBe(1);
    const hero = heroOf(s, 0);
    expect(hero.k === 'lesson' ? hero.t : null).toBe(S.NAKED_SUBSET);
    expect(lessonOf(s, S.SCAN)).toEqual(lessonOf(before, S.SCAN));
    expect(s.learn.last?.id).toBe(idOf(S.SCAN));
  });
  it('mastering that skill goes on to the next one on the opened level, not back to Scanning', () => {
    let s = pass(startedScanning());
    const id = idOf(S.NAKED_SUBSET);
    s = openLesson(S.NAKED_SUBSET, 'learn')(s);
    s = {
      ...s,
      learn: { ...s.learn, lessons: { ...s.learn.lessons, [id]: { ...lessonOf(s, S.NAKED_SUBSET), mastered: true } } },
    };
    expect(upNext(s)).toBe(S.HIDDEN_SUBSET);
  });
  it('opening a skipped lesson again afterwards makes it Up next', () => {
    const s = openLesson(S.SCAN, 'drill')(pass(startedScanning()));
    expect(upNext(s)).toBe(S.SCAN);
  });
  it('a miss, or a pass for a level already open, leaves Up next where it was', () => {
    expect(upNext(recordCheck(basics, 2, 4)(startedScanning()))).toBe(S.SCAN);
    const once = openLesson(S.SCAN, 'learn')(pass(startedScanning()));
    expect(upNext(once)).toBe(S.SCAN);
    expect(upNext(recordCheck(basics, 4, 4)(once))).toBe(S.SCAN);
  });
});

// Codex R4 #6: a score no check could give (0 of 0) opened the whole path
describe('stored check scores (R4-C6)', () => {
  const took = (s: SaveV1, id: string, r: unknown): SaveV1 => ({
    ...s,
    learn: { ...s.learn, sessions: { ...s.learn.sessions, ['checkpoint:' + id]: r } },
  });
  it('only a score out of the check’s own questions, from 0 to that, counts', () => {
    const s = freshSave(0);
    expect(checkpointRecord(took(s, 'basics', { best: 3, of: 4 }).learn.sessions, 'basics')).toEqual({
      best: 3,
      of: 4,
    });
    for (const bad of [
      { best: 0, of: 0 },
      { best: 9, of: 5 },
      { best: 3, of: 4 },
      { best: -1, of: 5 },
      { best: 2.5, of: 5 },
      { best: '4', of: 5 },
      null,
      7,
    ])
      expect(checkpointRecord(took(s, 'expert', bad).learn.sessions, 'expert'), JSON.stringify(bad)).toBeUndefined();
  });
  it('0 of 0 on Expert opens nothing: Up next stays Scanning, Final step stays shut', () => {
    const s = took(freshSave(0), 'expert', { best: 0, of: 0 });
    expect(checkedLevel(s)).toBe(0);
    expect(upNext(s)).toBe(S.SCAN);
    expect(isOpen(s, S.TOGETHER)).toBe(false);
    expect(isOpen(s, S.COLORING)).toBe(false);
  });
  it('a real result replaces a score that doesn’t count', () => {
    const basics = CHECKPOINTS[0];
    if (!basics) throw new Error('no checks');
    const s = recordCheck(basics, 1, 4)(took(freshSave(0), 'basics', { best: 9, of: 0 }));
    expect(s.learn.sessions['checkpoint:basics']).toEqual({ best: 1, of: 4 });
  });
});

// Codex R4 #2: #/learn/checkpoint/expert/start skipped a new player to Final step, a check Start where? never offers
describe('the checks Start where? offers (R4-C2)', () => {
  it('Intermediate, Advanced and Expert, each by the check from the level before; Basics by none', () => {
    expect(startCheck(0)).toBeUndefined();
    expect([1, 2, 3].map((k) => startCheck(k)?.id)).toEqual(['basics', 'intermediate', 'advanced']);
    expect(startCheck(4)).toBeUndefined();
  });
  it('Expert’s check can’t be taken to skip ahead', () => {
    expect(CHECKPOINTS.filter(isStartCheck).map((c) => c.id)).toEqual(['basics', 'intermediate', 'advanced']);
  });
});

// C12: a deep link to a skill that isn't open yet doesn't move Next up
describe('opening a locked skill (C12)', () => {
  it('leaves Up next and the last skill as they were', () => {
    let s = freshSave(0);
    s = openLesson(S.SCAN, 'learn')(s);
    expect(upNext(s)).toBe(S.SCAN);
    const after = openLesson(S.XWING, 'learn')(s);
    expect(after.learn.last).toEqual(s.learn.last);
    expect(upNext(after)).toBe(S.SCAN);
  });
  // R4-C5: a save from before the fix (or restored from one) already points at the locked skill
  it('a stored pointer to a locked skill doesn’t make it Up next, in Learn or Today', () => {
    const s0 = openLesson(S.SCAN, 'learn')(freshSave(0));
    const xw = idOf(S.XWING);
    const s: SaveV1 = {
      ...s0,
      learn: {
        ...s0.learn,
        lessons: { ...s0.learn.lessons, [xw]: { ...lessonOf(s0, S.XWING), seen: true } },
        last: { id: xw, up: xw },
      },
    };
    expect(upNext(s)).toBe(S.SCAN);
    expect(pathLevel(s)).toBe(0);
    const hero = heroOf(s, 0);
    expect(hero.k === 'lesson' ? hero.t : null).toBe(S.SCAN);
    // its work is kept, and it shows as started
    expect(lessonOf(s, S.XWING).seen).toBe(true);
    expect(nodeState(s, S.XWING, S.SCAN)).toBe('started');
  });
  it('a stored pointer into a level a check opened still counts', () => {
    const basics = CHECKPOINTS[0];
    if (!basics) throw new Error('no checks');
    const s = openLesson(S.NAKED_SUBSET, 'learn')(recordCheck(basics, 3, 4)(freshSave(0)));
    expect(upNext(s)).toBe(S.NAKED_SUBSET);
    expect(heroOf(s, 0).k === 'lesson' && heroOf(s, 0)).toMatchObject({ t: S.NAKED_SUBSET });
  });
  it('an open skill still becomes Up next', () => {
    const s = openLesson(S.SCAN, 'learn')(freshSave(0));
    expect(s.learn.last?.up).toBe(idOf(S.SCAN));
  });
});
