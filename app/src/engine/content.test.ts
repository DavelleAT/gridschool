// Step 8 content round (owner, 12/9; STEP6-REPORT section 2): what each lesson says and teaches.
import { describe, expect, it } from 'vitest';
import {
  CHECKPOINTS,
  GROUPS,
  ORDER,
  PLAY_KEYS,
  PLAY_LEVEL_NEEDS,
  PLAY_LEVEL_SKILLS,
  REVIEW_DAYS,
  S,
  T,
  buildDrillTask,
  checkpointOpen,
  buildLearnTask,
  cleanRound,
  coachLook,
  firstTime,
  hintOnly,
  hintRungs,
  hintText,
  isDue,
  lessonSteps,
  loadPlayLibrary,
  masteryRule,
  nextPractice,
  pool,
  promptFor,
  shownTask,
  playHint,
  questionAnswer,
  questionHint,
  readBoard,
  reviewInterval,
  roundSummary,
  startPlay,
  startCheckpoint,
  startPractice,
  submitQuestion,
  trace,
  walkthrough,
} from './index';
import { orderSection } from './check';
import type { Technique } from './index';

const firstScanTask = () => {
  const step = lessonSteps(S.SCAN).findIndex((s) => s.type === 'task' && s.example === 0);
  const task = buildLearnTask(S.SCAN, step);
  if (!task) throw new Error('no Scanning warm-up');
  return task;
};

describe('E11: short first prompts', () => {
  it('Scanning warm-up 1 is one short question', () => {
    expect(promptFor(firstScanTask()).text).toMatch(
      /^Where does the \d go in the [\w-]+ (row|column|box)\? Tap the one square left\.$/,
    );
  });
  it('Scanning walkthrough says "Same idea, in a column this time."', async () => {
    const frames = await walkthrough(S.SCAN);
    const turned = frames.find((f) => f.id === 'turned-board');
    expect(turned?.cap).toBe('Same idea, in a column this time.');
  });
});

describe('E9: Scanning warm-up 1 has a hint before Answer', () => {
  it('has one rung, the named look, that names the digit and the area', () => {
    const task = firstScanTask();
    expect(hintRungs(task)).toEqual(['look']);
    const text = hintText(questionHint(task));
    expect(text).toContain('Find the ' + String(task.x.digit) + 's in the');
    expect(text).toContain('Look for the one square left.');
  });
});

describe('E12: question quality', () => {
  it('Full notes why options say "in its row", never "next to it"', () => {
    let seen = false;
    for (const [i] of pool(S.NOTES, 'drill').entries()) {
      const task = buildDrillTask(S.NOTES, 'explain', 'drill', i);
      const texts = task.opts?.all.map((o) => o.text) ?? [];
      expect(texts.join(' ')).not.toContain('next to it');
      for (const s of texts.filter((s) => s.startsWith('A square in its row')))
        expect(s).toMatch(/^A square in its row already has [1-9] as a note\.$/);
      seen ||= texts.some((s) => s.startsWith('A square in its row'));
    }
    expect(seen).toBe(true);
  });
  it('a Scanning round has two why questions and two Finds on a box', () => {
    for (const ts of [1, 77_777, 123_456, 999_999]) {
      let st = startPractice(S.SCAN, ts);
      const kinds: string[] = [];
      const boxes: boolean[] = [];
      while (st.round.task) {
        const k = st.round.plan[st.round.i]?.[1] ?? '';
        kinds.push(k);
        if (k === 'find') boxes.push(st.round.task.x.unit >= 18);
        st = nextPractice(st);
      }
      expect(kinds.filter((k) => k === 'explain')).toHaveLength(2);
      expect(boxes).toEqual([true, true]);
    }
  });
});

describe('C17: the Play coach starts in plain words', () => {
  it('rung 1 names no technique; rung 2 names it with the area', async () => {
    const prefs = { auto: true, marks: false };
    for (const i of [0, 3, 7]) {
      let g = await startPlay(0, i);
      g = playHint(g, prefs, 1);
      expect(g.message).toMatch(/Find it\?$/);
      expect(g.message).not.toMatch(/single|pair|pointing|wing/i);
      g = playHint(g, prefs, 2);
      expect(g.message).toMatch(/^It’s an? (naked|hidden) single\. Look in .+ \(outlined\)\.$/);
    }
    // a pattern move (not a single) says notes can go
    expect(coachLook({ t: S.POINTING, key: [0, 1], put: null, cut: [[2, 5]] })).toBe(
      'Some notes here can go. A pattern in the notes shows which. Find it?',
    );
    expect(coachLook({ t: S.HIDDEN_SINGLE, key: [0], put: [0, 5], cut: [] })).toBe(
      'One number has only one place left in a row, column or box. Find it?',
    );
  });
});

describe('E3: notes are defined, and Basics say "sees"', () => {
  const BASICS = [S.SCAN, S.NOTES, S.ELIM, S.NAKED_SINGLE, S.HIDDEN_SINGLE, S.CORNER, S.CENTER];
  it('Full notes opens by saying what a note is', async () => {
    const [first] = await walkthrough(S.NOTES);
    expect(first?.cap).toMatch(/^Notes are small numbers you write in a square to remember what it could still be\./);
  });
  it.each(BASICS)('skill %i: no "rules out", "ruled out" or "blocks" in its walkthrough', async (t) => {
    for (const f of await walkthrough(t)) expect(f.cap).not.toMatch(/rules? out|ruled out|\bblocks?\b/i);
  });
  it.each(BASICS)('skill %i: no "rules out" or "blocks" in its warm-up prompts, hints or answers', (t) => {
    for (const [step, st] of lessonSteps(t).entries()) {
      if (st.type === 'intro') continue;
      let q = buildLearnTask(t, step);
      if (!q) continue;
      const said = [promptFor(q).text];
      for (let i = 0; i < hintRungs(q).length; i++) {
        q = questionHint(q);
        said.push(hintText(q));
      }
      said.push(questionAnswer(q).fb?.text ?? '');
      for (const s of said) expect(s).not.toMatch(/rules? out|ruled out|\bblocks?\b|doing the blocking/i);
    }
  });
});

describe('Step 8 copy (Bob): later lessons say "sees" for pattern erases, not "rules out" or "the rest of the area"', () => {
  const BASICS: number[] = [S.SCAN, S.NOTES, S.ELIM, S.NAKED_SINGLE, S.HIDDEN_SINGLE, S.CORNER, S.CENTER];
  const LATER = ORDER.filter((t) => !BASICS.includes(t));
  it.each(LATER)('skill %i: its walkthrough never says a pattern "rules out" a note', async (t) => {
    for (const f of await walkthrough(t)) {
      expect(f.cap).not.toMatch(/rules? out|ruled out/i);
      expect(f.cap).not.toMatch(/rest of the area/i);
    }
  });
  it.each(LATER)('skill %i: its prompts, hints and answers say which squares lose the note', (t) => {
    for (const [step, st] of lessonSteps(t).entries()) {
      if (st.type === 'intro') continue;
      let q = buildLearnTask(t, step);
      if (!q) continue;
      const said = [promptFor(q).text];
      for (let i = 0; i < hintRungs(q).length; i++) {
        q = questionHint(q);
        said.push(hintText(q));
      }
      said.push(questionAnswer(q).fb?.text ?? '');
      for (const s of said) expect(s).not.toMatch(/rules? out|ruled out/i);
      if (q.kind === 'notesMulti' || /^Erase/.test(promptFor(q).title))
        expect(promptFor(q).text).toMatch(/\bsees?\b|pattern squares|in line with/);
    }
  });
});

describe('E7: review comes back after 1, 3, 7, 14, then 30 days', () => {
  const DAY = 86400000;
  const at = (day: number, ok = true, n = 1) =>
    Array.from({ length: n }, (_, k) => ({ ok, time: day * DAY + 3600000 + k * 60000 }));
  it('existing saves keep their place: 1, 3 and 7 days as before', () => {
    expect(REVIEW_DAYS).toEqual([1, 3, 7, 14, 30]);
    expect(reviewInterval([...at(0, false, 4), ...at(0, true, 6)], false)).toBe(1); // 60%
    expect(reviewInterval([...at(0, false, 3), ...at(0, true, 7)], false)).toBe(3); // 70%, not mastered
    expect(reviewInterval([...at(0, false, 2), ...at(0, true, 8)], true)).toBe(7); // mastered, 80%
    // all on one day, or visits closer than a week: still 7
    expect(reviewInterval([...at(0, true, 10), ...at(3), ...at(6)], true)).toBe(7);
  });
  it('a right visit a week or more after the last climbs to 14, then 30, and stays there', () => {
    const base = at(0, true, 10);
    expect(reviewInterval([...base, ...at(7, true, 2)], true)).toBe(14);
    expect(reviewInterval([...base, ...at(7), ...at(21)], true)).toBe(30);
    expect(reviewInterval([...base, ...at(7), ...at(21), ...at(51)], true)).toBe(30);
  });
  it('a wrong answer in the last visit starts the climb again from 7', () => {
    const base = at(0, true, 10);
    expect(reviewInterval([...base, ...at(7), ...at(21), ...at(51), ...at(81, false), ...at(81)], true)).toBe(7);
  });
  it('isDue follows the ladder', () => {
    const climbed = [...at(0, true, 10), ...at(7), ...at(21)];
    expect(isDue(climbed, true, 21 * DAY + 29 * DAY)).toBe(false);
    expect(isDue(climbed, true, 21 * DAY + 31 * DAY)).toBe(true);
  });
});

describe('E6: a hinted question isn’t right first time, but doesn’t void the round', () => {
  const q = (over: object) => ({ retry: false, state: 'right', tries: 0, hint: 0, ...over });
  const round = (qs: object[]) => ({ hist: qs }) as unknown as Parameters<typeof cleanRound>[0];
  it('five right first time and one with a hint counts', () => {
    const r = round([q({}), q({}), q({ hint: 1 }), q({}), q({}), q({})]);
    expect(firstTime(r)).toBe(5);
    expect(cleanRound(r)).toBe(true);
  });
  it('an Answer shown is like a hint: that question just doesn’t count', () => {
    expect(cleanRound(round([q({}), q({}), q({ state: 'shown' }), q({}), q({}), q({})]))).toBe(true);
  });
  it('two hinted questions leave four: not clean, and the end says why', () => {
    const r = round([q({}), q({ hint: 1 }), q({ hint: 2 }), q({}), q({}), q({})]);
    expect(cleanRound(r)).toBe(false);
    expect(hintOnly(r)).toBe(true);
    const sum = roundSummary(
      {
        t: S.SCAN,
        plan: Array.from({ length: 6 }, () => [S.SCAN, 'find'] as const),
        hist: r.hist,
        clean: false,
        wasMastered: false,
      },
      {},
    );
    expect(sum.message).toBe('Questions with a hint don’t count as right first time.');
  });
  it('the rule said as a round starts matches', () => {
    expect(masteryRule(6)).toBe('Get 5 of 6 right first time to count it toward mastery. Hinted ones don’t count.');
  });
});

describe('E5: Play levels in plain words, and what each needs', () => {
  it('Easy is "Scanning and singles"', () => {
    expect(PLAY_LEVEL_NEEDS[0]).toBe('Scanning and singles');
  });
  it('each level lists every technique its puzzles’ solutions use', async () => {
    const lib = await loadPlayLibrary();
    PLAY_KEYS.forEach((k, L) => {
      const used = new Set<number>();
      for (const [p] of lib[k]) for (const s of trace(readBoard(p)).steps) used.add(s.t);
      for (const t of used) expect(PLAY_LEVEL_SKILLS[L], `${k} uses ${String(t)}`).toContain(t);
    });
    expect(PLAY_LEVEL_SKILLS[0]).toEqual([S.SCAN, S.NAKED_SINGLE, S.HIDDEN_SINGLE]);
  }, 300_000);
});

describe('E8: "Putting it together" checkpoints after Basics and Intermediate', () => {
  const basics = CHECKPOINTS.find((c) => c.id === 'basics') ?? CHECKPOINTS[0];
  const mid = CHECKPOINTS.find((c) => c.id === 'intermediate') ?? CHECKPOINTS[0];
  if (!basics || !mid) throw new Error('no checkpoints');
  it('Basics is singles only; Intermediate adds its own patterns, and What’s next? answers stay in what’s taught', () => {
    expect(
      basics.plan.map(([t]) => t).every((t) => new Set<number>([S.SCAN, S.NAKED_SINGLE, S.HIDDEN_SINGLE]).has(t)),
    ).toBe(true);
    for (let seed = 0; seed < 40; seed++) {
      let st = startCheckpoint(mid, seed * 7919);
      while (st.round.task) {
        const q = st.round.task;
        if (q.kind === 'order') {
          expect(orderSection(q.x.answer ?? S.XWING)).toBeLessThanOrEqual(1);
          expect(q.sections).toBe(2); // Singles and Intermediate only: nothing not taught yet
        }
        st = nextPractice(st);
      }
      expect(st.round.hist).toHaveLength(5);
    }
  });
  it('every question can be answered right, and the round scores it', () => {
    for (const c of CHECKPOINTS)
      for (let seed = 0; seed < 10; seed++) {
        let st = startCheckpoint(c, seed * 104729);
        while (st.round.task) {
          const answered = submitQuestion(questionAnswer(st.round.task)).question;
          expect(answered.state).toBe('shown');
          st = nextPractice({ ...st, round: { ...st.round, task: answered } });
        }
        expect(st.round.hist).toHaveLength(c.plan.length);
      }
  });
  it('opens once every skill of its level is done, and only then', () => {
    const done = { learned: true as const, drilled: true as const, applied: true, applyDone: ['x'] };
    const basicsDone = Object.fromEntries(
      [S.SCAN, S.NOTES, S.ELIM, S.NAKED_SINGLE, S.HIDDEN_SINGLE].map((t) => [t, done]),
    );
    expect(checkpointOpen(basics, {})).toBe(false);
    expect(checkpointOpen(basics, basicsDone)).toBe(true);
    expect(checkpointOpen(mid, basicsDone)).toBe(false);
  });
});

describe('R6: long Watch lessons drop the steps every lesson repeated', () => {
  const careful = new Set<number>([S.NAKED_SINGLE, S.CORNER, S.CENTER]);
  it.each(ORDER)('Watch %i: no turned board, no plain "notes are back", Careful only for a real trap', async (t) => {
    const F = await walkthrough(t);
    const ids = F.map((f) => f.id);
    if (t !== S.SCAN) expect(ids).not.toContain('turned-board');
    expect(F.map((f) => f.cap)).not.toContain('All the notes are back. The pattern hasn’t moved.');
    if (!careful.has(t)) expect(ids).not.toContain('look-alike');
    expect(ids).not.toContain('group-example-4');
  });
  it('the notes come back on the step after the either/or', async () => {
    const F = await walkthrough(S.POINTING);
    const k = F.findIndex((f) => f.id === 'digit-in-intersection');
    expect(F[k - 1]?.view.only).toBeGreaterThan(0);
    expect(F[k]?.view.only).toBe(0);
    expect(F[k]?.sec).toBe('why');
  });
});

describe('Reading rows in Watch (R4, R5, R10, R12-R15)', () => {
  const cap = async (t: Technique, id: string) => (await walkthrough(t)).find((f) => f.id === id)?.cap ?? '';
  it('R4: Hidden singles opens with how it differs from Scanning', async () => {
    const F = await walkthrough(S.HIDDEN_SINGLE);
    expect(F[0]?.cap).toMatch(/^Scanning .*placed numbers\. Hidden singles .*notes\.$/);
  });
  it('R5: Elimination never says "these N notes"', async () => {
    expect(await cap(S.ELIM, 'stale-notes')).toMatch(/^…so (every \d note here is|this \d note is) out of date\.$/);
  });
  it('R10: a placed digit sees every other square; the notes rule is for first notes', async () => {
    // C32: one idea at a time, from the marked 3 the board shows; "other" keeps R10 (a 3 doesn't rule itself out)
    expect(await cap(S.SCAN, 'area-rule')).toMatch(
      /^Look at this (\d) \(marked\)\. No other \1 can go in its row, column or box\. We say it sees those squares\.$/,
    );
    expect(await cap(S.NOTES, 'placed-digits-only')).toMatch(/^When you first write notes/);
  });
  it('R12: links to the optional mark lessons say "If you use"', async () => {
    expect(await cap(S.NAKED_SUBSET, 'center-marks-connection')).toMatch(/^If you use center notes/);
    expect(await cap(S.POINTING, 'corner-marks-connection')).toMatch(/^If you use corner notes/);
    expect(await cap(S.CORNER, 'corner-marks-in-line')).toMatch(
      /So the \d for the \w+ (row|column) must be in this box\./,
    );
  });
  it('R13: Skyscraper and Kite In short start with the plain rule', async () => {
    expect(await cap(S.SKYSCRAPER, 'in-short')).toMatch(/^In short: two \{wall\}strong links/);
    expect(await cap(S.KITE, 'in-short')).toMatch(/^In short: a \{string\}strong link in a row/);
  });
  it('R14: Putting it all together promises this board’s checks, not every pattern', async () => {
    expect(await cap(S.TOGETHER, 'try-patterns')).toContain('On this board, the quickest checks are these.');
  });
  it('R15: Scanning’s column example starts without its answer and places it at the end', async () => {
    const F = await walkthrough(S.SCAN);
    const at = (id: string) => F.find((f) => f.id === id)?.view;
    expect(at('turned-board')?.ghost).toBeNull();
    expect(at('turned-board')?.links).toEqual([]);
    expect(at('turned-blockers')?.links.length).toBeGreaterThan(0);
    expect(at('turned-place')?.ghost).not.toBeNull();
  });
});

describe('L3 + D9: Advanced is two levels, and every level before the Final step ends with its own check', () => {
  it('splits Advanced in skill order, five and five, with plain names', () => {
    expect(GROUPS.map((g) => g[0])).toEqual(['Basics', 'Intermediate', 'Advanced', 'Expert', 'Final step']);
    expect(GROUPS[2]?.[2]).toEqual([S.STRONG, S.XWING, S.SKYSCRAPER, S.KITE, S.ER]);
    expect(GROUPS[3]?.[2]).toEqual([S.COLORING, S.SWORDFISH, S.XYWING, S.XYZWING, S.WWING]);
  });
  it('one check per level, asking only about that level’s skills (or What’s next? within it)', () => {
    expect(CHECKPOINTS.map((c) => c.level)).toEqual([0, 1, 2, 3]);
    for (const c of CHECKPOINTS)
      for (const [t] of c.plan)
        expect(t === S.TOGETHER || GROUPS[c.level]?.[2].includes(t), `${c.id}: ${String(t)}`).toBe(true);
  });
});

describe('R9: one word for what you learn', () => {
  it('lesson tips say "skill" and "row, column and box", never "technique" or "neighbors"', () => {
    for (const t of ORDER) expect(T[t]?.tip ?? '').not.toMatch(/technique|neighbo|next door/);
  });
});

describe('R16: one Scanning question in a Practice round', () => {
  it('every Find and Spot question reads "Where does the N go in …?"', () => {
    for (const seed of [7777, 15554, 23331]) {
      let st = startPractice(S.SCAN, seed);
      for (let k = 0; k < 6 && st.round.task; k++) {
        const q = shownTask(st.round) ?? st.round.task;
        const p = promptFor(q);
        if (p.title === 'Find it') expect(p.text).toMatch(/^Where does the \d go in the [\w-]+ (row|column|box)\?/);
        st = nextPractice(st);
      }
    }
  });
});
