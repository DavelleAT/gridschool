// Today's review picks (fix T7): Keep sharp and Spot practice draw only from learned (mastered) skills, and Keep
// sharp's first board is the skill its "Due:" preview names.
import { describe, expect, it } from 'vitest';
import { IDS, ORDER, S, T, hasSpot, keepDeal, startKeep, type Technique } from '../../engine';
import type { LessonProgress, SaveV1 } from '../../save';
import { markPractice } from '../../save/actions';
import { startNewPuzzle } from '../play/model';
import { freshSave } from '../../save/model';
import { keepOf, spotSettingsOf } from '../learn/spotSettings';
import { dayCounts, firstRun, heroOf, rowsOf, threeLine, weekOfSave } from './todayModel';

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 9, 12);
const links = { learn: '#/learn', keep: '#/keep', play: '#/play', spot: (id: string) => '#/spot/' + id };
/** A save whose skills are all finished (watched, a round, a Use it), as the tester code has them; some mastered. */
function save(mastered: Technique[], due: Technique[] = []): SaveV1 {
  const s = freshSave();
  const lessons: Record<string, LessonProgress> = {};
  for (const t of ORDER) {
    const ok = !due.includes(t);
    lessons[IDS[t] ?? ''] = {
      stage: 'apply',
      step: 0,
      attempts: [{ ok, time: NOW - (ok ? 0 : DAY) }],
      mastered: mastered.includes(t),
      applied: true,
      passed: false,
      seen: true,
      learned: true,
      warm: true,
      drilled: true,
      recent: [],
    };
  }
  return { ...s, app: { ...s.app, welcomed: true, intro: 'done' }, learn: { ...s.learn, lessons } };
}
const rows = (s: SaveV1) => rowsOf(s, heroOf(s, NOW), links, new Date(NOW));

describe('Today’s review picks (T7)', () => {
  it('with every skill finished but none learned, Keep sharp and Spot practice are not open yet', () => {
    const s = save([]);
    expect(keepOf(s, NOW).skills).toEqual([]);
    const r = rows(s);
    expect(r.find((x) => x.k === 'keep')).toMatchObject({ soon: true, sub: 'Opens after two mastered skills' });
    expect(r.find((x) => x.k === 'spot')).toMatchObject({ soon: true });
  });

  it('Spot practice names a learned skill only', () => {
    const s = save([S.NAKED_SINGLE]);
    const spot = rows(s).find((x) => x.k === 'spot');
    expect(spot?.soon).toBe(false);
    expect(spot?.href).toBe('#/spot/' + String(IDS[S.NAKED_SINGLE]));
  });

  it('Keep sharp opens on the skill its preview names as due', () => {
    const learned = ORDER.filter((t) => hasSpot(t)).slice(0, 4);
    const due = learned[3] as Technique;
    const s = save(learned, [due]);
    const keep = rows(s).find((x) => x.k === 'keep');
    expect(keep?.sub).toBe('Due: ' + String(T[due]?.name));
    const { skills, due: dueSet } = keepOf(s, NOW);
    expect([...dueSet]).toEqual([due]);
    for (let n = 0; n < 20; n++) expect(keepDeal(skills, dueSet, n, -1)).toBe(due);
    // a board dealt before (not answered) of a skill that isn't due gives way to the due one
    const st = spotSettingsOf(s);
    st.keep = { ...st.keep, id: IDS[learned[0] as Technique] ?? '', sn: 0 };
    const out = startKeep(st, skills, dueSet, NOW);
    expect(out.run && out.run.t).toBe(due);
  });
});

describe('Today’s puzzle item (T8)', () => {
  const board = (finished?: number) => ({
    data: { b: Array.from({ length: 81 }, () => 0), ...(finished ? { finished } : {}) },
    elapsed: 0,
  });
  /** Easy solved today, then an Expert puzzle started and left open. */
  function played(): SaveV1 {
    const s = markPractice('play', true, new Date(NOW))(save([]));
    return {
      ...s,
      play: {
        ...s.play,
        level: 3,
        n: [1, 0, 0, 1],
        cur: [0, -1, -1, 0],
        games: { 'play:0:0': board(NOW - 60000), 'play:3:0': board() },
      },
    };
  }

  it('the done item keeps the level solved; the open puzzle is its own item', () => {
    const r = rows(played());
    expect(r.find((x) => x.k === 'play')).toMatchObject({ name: 'An easy puzzle', sub: 'Solved today', done: true });
    expect(r.find((x) => x.k === 'resume')).toMatchObject({
      name: 'Your expert puzzle',
      sub: 'Pick up where you left off',
      done: false,
    });
  });

  // A12 (bugs-codex #9): Easy solved, "New Easy puzzle" from the results (which drops the solved one), then Hard
  // started from setup: nothing left says which level was solved, and Hard was never solved
  it('a solved puzzle replaced by a new one is "A puzzle", never the level only started', () => {
    const s = played();
    const after = startNewPuzzle(2, 'coach')(startNewPuzzle(0, 'coach')(s));
    expect(Object.keys(after.play.games).some((k) => k.startsWith('play:0:0'))).toBe(false);
    const withHard = {
      ...after,
      play: { ...after.play, games: { ...after.play.games, 'play:2:0': board() } },
    };
    const r = rows(withHard);
    const item = r.find((x) => x.k === 'play');
    expect(item).toMatchObject({ name: 'A puzzle', sub: 'Solved today', done: true });
    expect(r.filter((x) => /hard/i.test(x.name))).toEqual([expect.objectContaining({ k: 'resume', done: false })]);
  });

  it('before today’s puzzle, the open one is the puzzle item itself', () => {
    const s = played();
    const fresh = { ...s, today: { days: [], streak: { days: [], did: {} } } };
    const r = rows(fresh);
    expect(r.find((x) => x.k === 'play')).toMatchObject({
      name: 'An expert puzzle',
      sub: 'Pick up where you left off',
      done: false,
    });
    expect(r.some((x) => x.k === 'resume')).toBe(false);
  });
});

describe('Pip’s line under Today’s three (T9)', () => {
  it('says the day counts once it does, and "any one" only over more than one item', () => {
    expect(threeLine({ open: 3, done: 0, streak: 1, counts: false })).toBe(
      'Do any one and the day counts toward your streak.',
    );
    expect(threeLine({ open: 1, done: 0, streak: 1, counts: false })).toBe(
      'Do this one and the day counts toward your streak.',
    );
    expect(threeLine({ open: 3, done: 0, streak: 2, counts: true })).toBe(
      'Streak kept for today. 3 more on your list.',
    );
    expect(threeLine({ open: 3, done: 1, streak: 2, counts: true })).toBe(
      'Streak kept for today. 2 more on your list.',
    );
    // C28: one left, said in words
    expect(threeLine({ open: 1, done: 0, streak: 1, counts: true })).toBe(
      'Streak kept for today. One more on your list.',
    );
    expect(threeLine({ open: 3, done: 3, streak: 2, counts: true })).toBe('All three. That’s a 2-day streak.');
    expect(threeLine({ open: 1, done: 1, streak: 2, counts: true })).toBe('All done. That’s a 2-day streak.');
  });

  it('a lesson step done today makes the day count', () => {
    const s = markPractice('lesson', false, new Date(NOW))(save([]));
    expect(dayCounts(s, new Date(NOW))).toBe(true);
    expect(dayCounts(save([]), new Date(NOW))).toBe(false);
  });
});

describe('L2: a player who skipped the intro has Today open', () => {
  it('a new save waits on the intro; a skipped intro opens the three, with no lesson done', () => {
    const s = freshSave();
    expect(firstRun(s)).toBe(true);
    expect(heroOf(s, Date.now()).k).toBe('intro');
    const played = { ...s, app: { ...s.app, welcomed: true, intro: 'skipped' as const } };
    expect(firstRun(played)).toBe(false);
    expect(heroOf(played, Date.now()).k).not.toBe('intro');
  });
});

describe('Next up’s steps (A13, C10)', () => {
  // Scanning with Watch and Use it done, but no Practice round passed: the uiux-codex return case
  function scanWith(L: Partial<LessonProgress>): SaveV1 {
    const s = freshSave();
    const lesson: LessonProgress = {
      stage: 'apply',
      step: 0,
      attempts: [],
      mastered: false,
      applied: false,
      passed: false,
      seen: true,
      recent: [],
      ...L,
    };
    return {
      ...s,
      app: { ...s.app, welcomed: true, intro: 'done' },
      learn: { ...s.learn, lessons: { scan: lesson }, last: { id: 'scan', up: 'scan' } },
    };
  }
  const lessonHero = (s: SaveV1) => {
    const h = heroOf(s, NOW);
    if (h.k !== 'lesson') throw new Error('not a lesson: ' + h.k);
    return h;
  };

  it('ticks each step from its own state: Watch and Use it done, Practice not', () => {
    const h = lessonHero(scanWith({ learned: true, applied: true }));
    expect(h.t).toBe(S.SCAN);
    expect(h.steps).toEqual(['Watch', 'Practice', 'Use it']);
    expect(h.states).toEqual([true, false, true]);
    expect(h.done).toBe(2);
    // the button says what's left and opens it, not the step the lesson was on
    expect(h.action).toBe('Pass Practice');
    expect(h.go).toBe('drill');
  });

  it('a skill with only Watch done goes on to Practice', () => {
    const h = lessonHero(scanWith({ learned: true, stage: 'drill' }));
    expect(h.states).toEqual([true, false, false]);
    expect(h.action).toBe('Pass Practice');
    expect(h.go).toBe('drill');
  });

  it('a passed round with no Use it yet: Finish Use it', () => {
    const h = lessonHero(scanWith({ learned: true, passed: true }));
    expect(h.states).toEqual([true, true, false]);
    expect(h.action).toBe('Finish Use it');
    expect(h.go).toBe('apply');
  });

  it('Watch started but not finished: Finish Watch', () => {
    const h = lessonHero(scanWith({ stage: 'learn', step: 3 }));
    expect(h.states).toEqual([false, false, false]);
    expect(h.action).toBe('Finish Watch');
    expect(h.go).toBe('learn');
  });

  it('a skill not begun says Start and opens the lesson where it starts', () => {
    const s = scanWith({ stage: 'learn', seen: false });
    const h = lessonHero(s);
    expect(h.action).toBe('Start');
    expect(h.go).toBeNull();
  });
});

describe('the week strip (D31)', () => {
  it('shows the seven days ending today: on a Monday, the weekend’s streak is in view', () => {
    // Monday 14 December 2026, with Friday, Saturday and Sunday practiced
    const now = new Date(2026, 11, 14, 9);
    const s0 = freshSave();
    const days = ['2026-12-11', '2026-12-12', '2026-12-13'];
    const s: SaveV1 = { ...s0, today: { days, streak: { days, did: {} } } };
    const week = weekOfSave(s, now);
    expect(week.map((d) => d.key)).toEqual([
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
    ]);
    expect(week.map((d) => d.st)).toEqual(['off', 'off', 'off', 'on', 'on', 'on', 'today']);
    expect(week.some((d) => d.st === 'later')).toBe(false);
  });
});
