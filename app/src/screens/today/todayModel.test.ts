// What Today shows: the run of days (rest days, a run that ended, day 82), what's next and how its button says it, and
// the list, which draws only on mastered skills and never leaves a solved day open.
import { describe, expect, it, vi } from 'vitest';
import {
  IDS,
  ORDER,
  S,
  checkSpot,
  hasSpot,
  keepDeal,
  nextMix,
  puzzleCode,
  readBoard,
  solutions,
  startKeep,
  type SpotRun,
  type SpotSettings,
  type Technique,
} from '../../engine';
import { SKILL_PUZZLES } from '../../engine/skill-puzzles';
import {
  extraName,
  leaveMixRound,
  localDay,
  readMixRound,
  setExtraPlaying,
  setSkillGame,
  skillPlaying,
  startExtra,
  startSkillPuzzle,
} from '../../save';
import type { LessonProgress, PlayGameSave, SaveV1 } from '../../save';
import { markPractice } from '../../save/actions';
import { startNewPuzzle } from '../play/model';
import { freshSave } from '../../save/model';
import { spotName } from '../learn/model';
import { keepOf, putSpotChanges, spotSettingsOf } from '../learn/spotSettings';
import { agoSay, dayBoards, dayCounts, dayRun, firstRun, heroOf, listOf, openPuzzles } from './todayModel';

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 9, 12);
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
const list = (s: SaveV1) => listOf(s, heroOf(s), new Date(NOW));

describe('the run of days', () => {
  it('names each day of the week as the browser does', () => {
    for (let d = 1; d <= 7; d++) {
      const today = new Date(2026, 11, d, 9);
      const tomorrow = dayRun(freshSave(), today).squares[1]?.name;
      expect(tomorrow).toBe(new Date(2026, 11, d + 1).toLocaleDateString('en-US', { weekday: 'long' }));
    }
  });
  // Wednesday
  const now = new Date(2026, 11, 9, 9);
  const key = (back: number) => {
    const d = new Date(2026, 11, 9 - back);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-');
  };
  /** Practiced this many days ago. */
  const on = (...back: number[]): SaveV1 => {
    const s = freshSave();
    const days = back.map(key).sort();
    return { ...s, today: { days, streak: { days, did: {} } } };
  };
  const row = (s: SaveV1) => dayRun(s, now).squares.map((d) => [d.day, d.name, d.state]);

  it('the first day: today is open, and the next two are still to come', () => {
    expect(dayRun(on(), now)).toMatchObject({ day: 1, done: false, title: 'Day 1' });
    expect(row(on())).toEqual([
      [1, 'Today', 'open'],
      [2, 'Thursday', 'later'],
      [3, 'Friday', 'later'],
    ]);
  });
  it('the first day done keeps its title', () => {
    expect(dayRun(on(0), now)).toMatchObject({ day: 1, done: true, title: 'Day 1' });
  });
  it('the third day, open and then done', () => {
    expect(dayRun(on(2, 1), now).title).toBe('Day 3');
    expect(row(on(2, 1))).toEqual([
      [1, 'Monday', 'done'],
      [2, 'Tuesday', 'done'],
      [3, 'Today', 'open'],
    ]);
    // the title stays, so nothing under it moves: the green square says it's done (F8)
    expect(dayRun(on(2, 1, 0), now).title).toBe('Day 3');
    expect(row(on(2, 1, 0)).at(-1)).toEqual([3, 'Today', 'done']);
  });
  it('rest days keep the run and don’t count: each square says its own day', () => {
    expect(row(on(5, 3))).toEqual([
      [1, 'Friday', 'done'],
      [2, 'Sunday', 'done'],
      [3, 'Today', 'open'],
    ]);
    expect(dayRun(on(5, 3, 0), now)).toMatchObject({ day: 3, done: true, title: 'Day 3' });
  });
  it('three days missed ends the run: day 1 again', () => {
    expect(dayRun(on(6, 5, 4), now)).toMatchObject({ day: 1, title: 'Day 1' });
  });
  it('the squares say the real day, and day 82 starts a second board (F3)', () => {
    const days = (n: number) => Array.from({ length: n }, (_, i) => i);
    expect(row(on(...days(10))).map((x) => x[0])).toEqual([8, 9, 10]);
    expect(row(on(...days(120))).map((x) => x[0])).toEqual([118, 119, 120]);
    expect(dayRun(on(...days(81)), now).title).toBe('Day 81');
    expect(dayRun(on(...days(82)), now).title).toBe('Day 82');
    expect(dayBoards(81)).toEqual({ filled: 81, full: 0 });
    expect(dayBoards(82)).toEqual({ filled: 1, full: 1 });
    expect(dayBoards(163)).toEqual({ filled: 1, full: 2 });
  });
  it('a lesson step done today makes the day count', () => {
    const s = markPractice('lesson', false, new Date(NOW))(save([]));
    expect(dayCounts(s, new Date(NOW))).toBe(true);
    expect(dayCounts(save([]), new Date(NOW))).toBe(false);
  });
});

describe('Today’s review picks (T7)', () => {
  it('with every skill finished but none mastered, only the puzzle is there', () => {
    const s = save([]);
    expect(keepOf(s, NOW).skills).toEqual([]);
    expect(list(s).items.map((x) => x.k)).toEqual(['play']);
  });

  it('Spot practice names a mastered skill only', () => {
    const spot = list(save([S.NAKED_SINGLE])).items.find((x) => x.k === 'spot');
    expect(spot).toMatchObject({ t: S.NAKED_SINGLE, name: 'Spot naked singles' });
  });

  it('says a skill the way a sentence does', () => {
    expect(spotName(S.XWING)).toBe('Spot X-Wings');
    for (const t of ORDER.filter((x) => hasSpot(x))) expect(spotName(t)).toMatch(/^Spot \S/);
  });

  it('a mix opens on the skill that’s due', () => {
    const learned = ORDER.filter((t) => hasSpot(t)).slice(0, 4);
    const due = learned[3] as Technique;
    const s = save(learned, [due]);
    const { skills, due: dueSet } = keepOf(s, NOW);
    expect([...dueSet]).toEqual([due]);
    for (let n = 0; n < 20; n++) expect(keepDeal(skills, dueSet, n, -1)).toBe(due);
    // so does a round, whatever board was dealt before it
    const st = spotSettingsOf(s);
    st.keep = { ...st.keep, id: IDS[learned[0] as Technique] ?? '', sn: 0 };
    const out = startKeep(st, skills, dueSet, NOW, '2026-01-01');
    expect(out.run && out.run.t).toBe(due);
  });
});

describe('a round of the mix left halfway', () => {
  const singles = [S.NAKED_SINGLE, S.HIDDEN_SINGLE];
  const now = new Date(NOW);
  const deal = (st: SpotSettings) => startKeep(st, singles, new Set(), NOW, localDay(now));
  /** Both singles learned, and this many of the round right, with the next question open. */
  const played = (count: number) => {
    vi.useFakeTimers({ now, toFake: ['Date'] });
    let s = save(singles);
    for (let k = 0; k <= count; k++) {
      const was = spotSettingsOf(s);
      let r = deal(was);
      if (k < count) {
        const run = r.run as SpotRun;
        const { move } = run.task.x;
        const done = checkSpot(run, { ...run.task, sel: new Set([move?.put?.[0] ?? -1]) }, r.state, NOW);
        r = nextMix(done.run, done.state, NOW, keepOf(s, NOW).skills);
      }
      s = putSpotChanges(was, r.state)(s);
    }
    vi.useRealTimers();
    return s;
  };
  const kinds = (s: SaveV1, at = now) => listOf(s, heroOf(s, at), at).items.map((x) => x.k);
  it('stays on Today once naked singles have ended and one skill is left to mix', () => {
    const s = played(3);
    expect(readMixRound(s)).toMatchObject({ at: 3, got: [true, true, true] });
    expect(keepOf(s, NOW).skills).toEqual([S.HIDDEN_SINGLE]);
    expect(kinds(s)).toEqual(['keep', 'spot', 'play']);
    expect(list(s).items[0]).toMatchObject({ name: 'Spot a mix of skills' });
  });
  it('but a new round still takes two skills: the next day, or once its ending is closed', () => {
    expect(kinds(played(3), new Date(NOW + DAY))).not.toContain('keep');
    expect(kinds(leaveMixRound(played(6)))).toEqual(['spot', 'play']);
  });
});

describe('the skill that’s slipping', () => {
  const at = (s: SaveV1, t: Technique, ...attempts: [days: number, ok?: boolean][]): SaveV1 => {
    const id = IDS[t] ?? '';
    const L = s.learn.lessons[id];
    if (!L) throw new Error('no lesson ' + id);
    const list = attempts.map(([days, ok = true]) => ({ ok, time: NOW - days * DAY }));
    return { ...s, learn: { ...s.learn, lessons: { ...s.learn.lessons, [id]: { ...L, attempts: list } } } };
  };
  const four = [S.NAKED_SINGLE, S.HIDDEN_SINGLE, S.POINTING, S.XWING];
  const rows = (s: SaveV1) => list(s).items.map((x) => [x.k, x.name, x.note]);

  it('takes the mix’s row, with when it was last practiced; nothing else changes', () => {
    const none = rows(save(four));
    expect(none.map((r) => r[0])).toEqual(['keep', 'spot', 'play']);
    expect(rows(at(save(four), S.POINTING, [22]))).toEqual([
      ['back', 'Pointing pairs & triples', '3 weeks ago'],
      ...none.slice(1),
    ]);
  });
  it('a skill practiced within its time, or never, isn’t named', () => {
    const none = rows(save(four));
    expect(rows(at(save(four), S.POINTING, [6]))).toEqual(none);
    expect(rows(at(save(four), S.POINTING))).toEqual(none);
    // not mastered: it's still a lesson, not something to come back to
    expect(rows(at(save(four), S.SWORDFISH, [60]))).toEqual(none);
  });
  it('one at most, the longest without practice; once it’s practiced, no other that day', () => {
    const two = at(at(save(four), S.POINTING, [22]), S.NAKED_SINGLE, [9]);
    expect(rows(two).filter((r) => r[0] === 'back')).toEqual([['back', 'Pointing pairs & triples', '3 weeks ago']]);
    const right = at(two, S.POINTING, [22], [0]);
    expect(rows(right)).toEqual(rows(save(four)));
    expect(rows(at(two, S.POINTING, [22], [0, false]))).toEqual(rows(save(four)));
    // the other one has its turn the next day
    const next = listOf(right, heroOf(right), new Date(NOW + DAY)).items[0];
    expect(next).toMatchObject({ k: 'back', t: S.NAKED_SINGLE, note: '10 days ago' });
  });
  it('a wrong answer today doesn’t bring it up today', () => {
    expect(rows(at(save(four), S.POINTING, [2], [0, false]))[0]?.[0]).toBe('keep');
  });
  it('is named once: Spot’s row takes another skill, or goes', () => {
    const last = (s: SaveV1, t: Technique): SaveV1 => {
      const id = IDS[t] ?? '';
      return { ...s, learn: { ...s.learn, last: { id, up: id } } };
    };
    const spot = (s: SaveV1) => list(s).items.find((x) => x.k === 'spot')?.t;
    expect(spot(last(save(four), S.POINTING))).toBe(S.POINTING);
    expect(spot(last(at(save(four), S.POINTING, [22]), S.POINTING))).toBe(S.XWING);
    expect(rows(at(save([S.POINTING]), S.POINTING, [22])).map((r) => r[0])).toEqual(['back', 'play']);
  });
  it('with every skill mastered the mix is what’s next already, so it takes Spot’s row', () => {
    const s = at(save([...ORDER]), S.POINTING, [22]);
    expect(heroOf(s).k).toBe('keep');
    expect(rows(s).map((r) => r[0])).toEqual(['back', 'play']);
  });
  it('today isn’t all done while it’s there', () => {
    const did = (['keep', 'spot', 'play'] as const).reduce(
      (x, k) => markPractice(k, true, new Date(NOW))(x),
      at(save(four), S.POINTING, [22]),
    );
    expect(list(did).allDone).toBe(false);
    expect(list(at(did, S.POINTING, [22], [0])).allDone).toBe(true);
  });
  it('says how long ago by the calendar, and never longer than it’s been', () => {
    const now = new Date(2026, 11, 24, 0, 10);
    const say = (days: number, hour = 23) => agoSay(new Date(2026, 11, 24 - days, hour).getTime(), now);
    expect([1, 2, 13, 14, 20, 21, 60, 61, 91, 92, 365, 366, 800].map((d) => say(d))).toEqual([
      'yesterday',
      '2 days ago',
      '13 days ago',
      '2 weeks ago',
      '2 weeks ago',
      '3 weeks ago',
      '8 weeks ago',
      '2 months ago',
      '2 months ago',
      '3 months ago',
      '11 months ago',
      '1 year ago',
      '2 years ago',
    ]);
    const unit = { day: 1, week: 7, month: 30, year: 365 };
    for (let d = 2; d < 1500; d++) {
      const [, n, one] = /^(\d+) (day|week|month|year)s? ago$/.exec(say(d)) ?? [];
      expect(Number(n) * unit[one as keyof typeof unit], String(d)).toBeLessThanOrEqual(d);
    }
  });
});

describe('Today’s puzzle row (T8)', () => {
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

  const puzzle = (s: SaveV1) => list(s).items.find((x) => x.k === 'play');

  it('today’s solved: the puzzle still open is the row', () => {
    expect(puzzle(played())).toMatchObject({ name: 'Expert puzzle', puzzle: { at: 3, open: true } });
  });
  it('today’s solved and nothing open: the next one, by its level (T2)', () => {
    const s = played();
    const none = { ...s, play: { ...s.play, level: 0 as const, games: { 'play:0:0': board(NOW - 60000) } } };
    expect(puzzle(none)).toMatchObject({ name: 'Easy puzzle', puzzle: { at: 0, open: false } });
  });
  // A12 (bugs-codex #9)
  it('a solved puzzle replaced by a new one leaves the open ones, the last chosen first', () => {
    const after = startNewPuzzle(2, 'coach')(startNewPuzzle(0, 'coach')(played()));
    const s = { ...after, play: { ...after.play, games: { ...after.play.games, 'play:2:0': board() } } };
    expect(openPuzzles(s)[0]).toBe(2);
    expect(puzzle(s)).toMatchObject({ name: 'Hard puzzle', puzzle: { at: 2, open: true } });
  });
  it('before today’s puzzle, the open one is the row', () => {
    const s = played();
    expect(puzzle({ ...s, today: { days: [], streak: { days: [], did: {} } } })).toMatchObject({
      name: 'Expert puzzle',
      puzzle: { at: 3, open: true },
    });
  });

  describe('one typed in, sent or of the day', () => {
    const now = new Date(NOW);
    const board = readBoard(SKILL_PUZZLES[S.XWING]?.[0] ?? '').join('');
    const begin = (kind: 'own' | 'sent' | 'day', day: string | null = null) =>
      startExtra({
        name: extraName(puzzleCode(board), day),
        kind,
        mode: 'coach',
        now: NOW,
        today: localDay(now),
        end: null,
      });
    const at = (day: string | null = null) => ({ x: extraName(puzzleCode(board), day) });

    it('played last: it’s the row, and first on Play', () => {
      const s = begin('sent')(played());
      expect(puzzle(s)).toMatchObject({ name: 'Puzzle sent to you', puzzle: { at: at(), open: true } });
      expect(openPuzzles(s)).toEqual([at(), 3]);
    });
    it('a level’s played since: the level’s first, and nothing is ended', () => {
      const s = setExtraPlaying(null)(begin('own')(played()));
      expect(puzzle(s)).toMatchObject({ name: 'Expert puzzle' });
      expect(openPuzzles(s)).toEqual([3, at()]);
    });
    it('today’s puzzle of the day has its own row, so it isn’t listed twice; an earlier day’s is', () => {
      const today = localDay(now);
      const s = begin('day', today)(played());
      expect(puzzle(s)).toMatchObject({ name: 'Expert puzzle' });
      expect(openPuzzles(s)).toEqual([at(today), 3]);
      expect(puzzle(begin('day', '2026-12-01')(played()))).toMatchObject({ name: 'December 1' });
    });
  });

  describe('the one for a skill', () => {
    const board = readBoard(SKILL_PUZZLES[S.XWING]?.[0] ?? '').join('');
    const started = startSkillPuzzle('xwing', board, 'coach');
    const row = { name: 'X-Wing puzzle', puzzle: { at: 'skill', open: true } };

    it('played last: it’s the row, before one open at a level, whether today’s is solved or not', () => {
      expect(puzzle(started(played()))).toMatchObject(row);
      const today = { days: [], streak: { days: [], did: {} } };
      expect(puzzle({ ...started(played()), today })).toMatchObject(row);
      expect(openPuzzles(started(played()))).toEqual(['skill', 3]);
    });
    it('a level’s played since: that one, and the skill’s once there’s no other', () => {
      const s = skillPlaying(false)(started(played()));
      expect(puzzle(s)).toMatchObject({ name: 'Expert puzzle', puzzle: { at: 3, open: true } });
      expect(openPuzzles(s)).toEqual([3, 'skill']);
      expect(puzzle(skillPlaying(false)(started(save([]))))).toMatchObject(row);
    });
    it('solved: gone', () => {
      const b = solutions(readBoard(board), 1)[0] ?? [];
      const game = { data: { b, finished: NOW } } as unknown as PlayGameSave;
      const s = setSkillGame('xwing', board, game)(started(save([])));
      expect(puzzle(s)).toMatchObject({ name: 'Easy puzzle', puzzle: { at: 0, open: false } });
    });
    it('one the coach couldn’t play isn’t listed', () => {
      const s = startSkillPuzzle('xwing', '1' + '0'.repeat(80), 'coach')(save([]));
      expect(puzzle(s)).toMatchObject({ name: 'Easy puzzle' });
    });
  });
});

describe('all done', () => {
  const did = (s: SaveV1, ...kinds: ('keep' | 'spot' | 'play' | 'lesson')[]) =>
    kinds.reduce((x, k) => markPractice(k, true, new Date(NOW))(x), s);
  const some = () => save(ORDER.filter((t) => hasSpot(t)).slice(0, 3));

  it('every row done, not before', () => {
    const two = list(did(some(), 'keep', 'play'));
    expect(two.allDone).toBe(false);
    expect(two.items.find((x) => x.k === 'keep')?.note).toBe('done today');
    const three = list(did(some(), 'keep', 'play', 'spot'));
    expect(three.allDone).toBe(true);
    expect(three.items.some((x) => x.note === 'done today')).toBe(false);
  });
  it('with only a puzzle on the list, a solved one isn’t the whole day until a lesson was worked on', () => {
    expect(list(did(save([]), 'play')).allDone).toBe(false);
    expect(list(did(save([]), 'play', 'lesson')).allDone).toBe(true);
  });
});

describe('L2: a player who skipped the intro has Today open', () => {
  it('a new save waits on the intro; a skipped intro opens the first lesson', () => {
    const s = freshSave();
    expect(firstRun(s)).toBe(true);
    expect(heroOf(s).k).toBe('intro');
    const played = { ...s, app: { ...s.app, welcomed: true, intro: 'skipped' as const } };
    expect(firstRun(played)).toBe(false);
    expect(heroOf(played).k).toBe('lesson');
  });
  it('every skill mastered: a mix of them', () => {
    expect(heroOf(save([...ORDER])).k).toBe('keep');
  });
});

describe('what’s next: its parts and its button (A13, C10)', () => {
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
    const h = heroOf(s);
    if (h.k !== 'lesson') throw new Error('not a lesson: ' + h.k);
    return h;
  };

  const states = (s: SaveV1) => lessonHero(s).parts.map((p) => p.state);

  it('each part has its own state: Watch and Use it done, Practice not', () => {
    const h = lessonHero(scanWith({ learned: true, applied: true }));
    expect(h.t).toBe(S.SCAN);
    expect(h.parts.map((p) => p.name)).toEqual(['Watch', 'Practice', 'Use it']);
    expect(h.parts.map((p) => p.state)).toEqual(['done', 'now', 'done']);
    // the button says what's left and opens it, not the step the lesson was on
    expect(h).toMatchObject({ action: 'Practice', href: '#/learn/scan/practice' });
  });
  it('a skill with only Watch done goes on to Practice', () => {
    const s = scanWith({ learned: true, stage: 'drill' });
    expect(states(s)).toEqual(['done', 'now', 'later']);
    expect(lessonHero(s).action).toBe('Practice');
  });
  it('someone who went straight to Practice goes on there, not back to Watch', () => {
    const s = scanWith({ stage: 'drill' });
    expect(states(s)).toEqual(['later', 'now', 'later']);
    expect(lessonHero(s).action).toBe('Practice');
  });
  it('a passed round with no Use it yet: Use it', () => {
    const s = scanWith({ learned: true, passed: true });
    expect(states(s)).toEqual(['done', 'done', 'now']);
    expect(lessonHero(s)).toMatchObject({ action: 'Use it', href: '#/learn/scan/useit' });
  });
  it('Watch started but not finished: Keep watching', () => {
    const s = scanWith({ stage: 'learn', step: 3 });
    expect(states(s)).toEqual(['now', 'later', 'later']);
    expect(lessonHero(s).action).toBe('Keep watching');
  });
  it('a skill not begun: Start lesson', () => {
    expect(lessonHero(scanWith({ stage: 'learn', seen: false })).action).toBe('Start lesson');
  });
});
