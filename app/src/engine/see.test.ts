// The boards of "What do you see?": every one, every move on it and every note someone could tap, by the app's own
// solver; and that two mastered skills, whichever they are, have a month of rounds.
import { describe, expect, it } from 'vitest';
import { S, type Technique } from './curriculum';
import { SEE_BOARDS as FILE } from './see-boards';
import { proveBoard, answerOf } from './seeProof';
import {
  FIRST,
  FIRST_OPEN,
  LONG,
  LONG_MOVES,
  LONG_OPEN,
  REST,
  REST_OPEN,
  ROUNDS,
  isLong,
  isStart,
  movesWith,
  needsOf,
  openOn,
  skillsOn,
} from './seeRules';
import {
  SEE_SKILLS,
  byStrike,
  carryOn,
  elseOn,
  foundWords,
  longFits,
  movesOn,
  pickLong,
  pickRound,
  roundFits,
  roundText,
  seeBoard,
} from './see';
import { applyTools, logicOrder } from './curriculum';
import { canProveErase, units } from './solver';
import type { Move } from './types';

const pairs = SEE_SKILLS.flatMap((a, k) => SEE_SKILLS.slice(k + 1).map((b) => [a, b] as const));
const round = [...FILE.first, ...FILE.rest];

describe('the file', () => {
  it('has its boards, each once', () => {
    expect([FILE.first.length, FILE.rest.length, FILE.long.length]).toEqual([FIRST, REST, LONG]);
    const all = [...round, ...FILE.long].map(([b]) => b);
    expect(new Set(all).size).toBe(all.length);
    for (const b of all) expect(b).toMatch(/^\d{81}$/);
  });
  it('opens where no number goes in by itself, with one answer, and as full as it says', () => {
    for (const [list, open] of [
      [FILE.first, FIRST_OPEN],
      [FILE.rest, REST_OPEN],
      [FILE.long, LONG_OPEN],
    ] as const)
      for (const [text] of list) {
        const at = seeBoard(text);
        expect(isStart(at), text).toBe(true);
        expect(openOn(at)).toBeGreaterThanOrEqual(open.min);
        expect(openOn(at)).toBeLessThanOrEqual(open.max);
      }
  });
  it('names each board’s skills, the easiest first', () => {
    for (const [text, skills] of round) expect(skillsOn(seeBoard(text)), text).toEqual(skills);
  });
  it('names every least set of skills that finishes a long puzzle, in a fair number of moves', () => {
    for (const [text, needs] of FILE.long) {
      const at = seeBoard(text);
      expect(needsOf(at), text).toEqual(needs);
      expect(isLong(at), text).toBe(true);
      for (const set of needs) {
        expect(movesWith(at, set)).toBeGreaterThanOrEqual(LONG_MOVES.min);
        expect(movesWith(at, set)).toBeLessThanOrEqual(LONG_MOVES.max);
      }
    }
  });
});

describe('every move and every note on the round’s boards', () => {
  it('is what the solver says, for each skill mastered alone and for all of them', () => {
    for (const [text, skills] of round) {
      const at = seeBoard(text);
      const answer = answerOf(at);
      proveBoard(at, new Set(SEE_SKILLS), answer, text);
      const last = skills.at(-1);
      proveBoard(at, new Set(last === undefined ? [] : [last]), answer, text);
    }
  });
  it('takes the 9 the first board’s own chain proves wrong, and every other note one does', () => {
    const at = seeBoard(FILE.first[0]?.[0] ?? '');
    const mix = new Set([S.NAKED_SUBSET, S.HIDDEN_SUBSET]);
    // two squares of one color share row 4, so the other color is 9, and row 6, column 6 sees it
    const mv = byStrike(at, movesOn(at), mix, 50, 9);
    expect(mv?.t).toBe(S.COLORING);
    if (!mv) return;
    const [head, why] = foundWords(at, mv, 'saw');
    expect(head).toBe('You saw Simple Coloring.');
    expect(why).toMatch(
      /^Two (green circles|pink diamonds) share a row, so (green|pink) can’t be 9\. (Pink|Green) is 9, so nothing it sees can be\.$/,
    );
    // and it still leaves the solver alone
    expect(canProveErase(at.b, at.m, 50, 9)).toBe(false);
  });
  it('gives a strike the easiest move they’ve mastered, or else the easiest', () => {
    const at = seeBoard(round[0]?.[0] ?? '');
    const mv = (t: Technique, key: number[]): Move => ({ t, key, put: null, cut: [[4, 7]] });
    const all = [mv(S.POINTING, [1, 2]), mv(S.XWING, [1, 2, 3, 4]), mv(S.KITE, [1, 2, 3, 5])];
    expect(byStrike(at, all, new Set([S.KITE, S.XWING]), 4, 7)?.t).toBe(S.XWING);
    expect(byStrike(at, all, new Set([S.WWING]), 4, 7)?.t).toBe(S.POINTING);
  });
  it('says what else there is: other skills, other notes, three at most', () => {
    for (const [text] of round) {
      const at = seeBoard(text),
        all = movesOn(at),
        found = all[0];
      if (!found) throw new Error(text);
      const more = elseOn(all, found);
      expect(more.length).toBeLessThanOrEqual(3);
      expect(new Set([found, ...more].map((x) => x.t)).size).toBe(more.length + 1);
      for (const x of more) expect(foundWords(at, x, 'also')[0]).toMatch(/^Also .+\.$/);
    }
  });
});

it('carries a long puzzle on to a move of theirs, or to its end, even with no skill of theirs on it', () => {
  for (const [text] of FILE.long.slice(0, 6)) {
    const at = seeBoard(text),
      mv = movesOn(at)[0];
    if (!mv) throw new Error(text);
    const { board, order } = carryOn(at, mv, new Set());
    expect(board.b).toEqual(answerOf(at));
    expect([...order].sort((a, b) => a - b)).toEqual(at.b.flatMap((v, i) => (v ? [] : [i])));
  }
});

describe('which boards', () => {
  it('gives any two mastered skills a month of rounds with no board twice, each with a move of theirs', () => {
    for (const pair of pairs) {
      const mix = new Set<Technique>(pair);
      let had: number[] = [];
      for (let k = 0; k < ROUNDS; k++) {
        const picked = pickRound(FILE, mix, had);
        expect(picked).toHaveLength(3);
        for (const n of picked) {
          expect(had, pair.join()).not.toContain(n);
          expect(roundFits(round[n] ?? ['', []], mix)).toBe(true);
          expect(roundText(FILE, n)).toBe(round[n]?.[0]);
        }
        had = [...had, ...picked];
      }
    }
  });
  it('opens a first round on an easy board, whatever they’ve mastered', () => {
    for (const pair of pairs) {
      const [first = -1] = pickRound(FILE, new Set(pair), []);
      expect(openOn(seeBoard(roundText(FILE, first) ?? '')), pair.join()).toBeLessThanOrEqual(18);
    }
    // naked pairs first, as Learn has it: two squares alike in one box, as on the tap-through's
    const [first = -1] = pickRound(FILE, new Set([S.NAKED_SUBSET, S.HIDDEN_SUBSET]), []);
    const mv = movesOn(seeBoard(roundText(FILE, first) ?? ''))[0];
    expect(mv?.t).toBe(S.NAKED_SUBSET);
    expect(units.slice(18).some((u) => mv?.key.every((i) => u.includes(i)))).toBe(true);
  });
  it('has a long puzzle for any two, and starts over with the oldest', () => {
    for (const pair of pairs) {
      const mix = new Set<Technique>(pair);
      const n = FILE.long.filter((x) => longFits(x, mix)).length;
      expect(n, pair.join()).toBeGreaterThanOrEqual(3);
      const had: number[] = [];
      for (let k = 0; k < n; k++) had.push(pickLong(FILE, mix, had) ?? -1);
      expect(new Set(had).size).toBe(n);
      expect(pickLong(FILE, mix, had)).toBe(had[0]);
    }
    expect(pickLong(FILE, new Set(), [])).toBeUndefined();
  });
  it('goes round again with the oldest boards, never the same three', () => {
    const mix = new Set<Technique>([S.NAKED_SUBSET, S.HIDDEN_SUBSET]);
    let had: number[] = [];
    const rounds: number[][] = [];
    for (let k = 0; k < 60; k++) {
      const picked = pickRound(FILE, mix, had);
      expect(new Set(picked).size).toBe(3);
      for (const n of picked) expect(had.slice(-24)).not.toContain(n);
      had = [...had.filter((n) => !picked.includes(n)), ...picked];
      rounds.push(picked);
    }
    expect(new Set(rounds.map(String)).size).toBe(60);
  });
  it('is about the skills that cross out notes', () => {
    expect([...SEE_SKILLS].sort()).toEqual([...logicOrder.slice(2)].sort());
    expect(applyTools(S.HIDDEN_SINGLE).some((t) => SEE_SKILLS.includes(t))).toBe(false);
  });
});
