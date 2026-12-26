// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { outcome, playEnter, startExtraPlay, type PlayGame, type Solve } from '../../engine';
import { savedExtra } from '../play/extraPuzzle';
import { dropTry, keepFriendSolve, keepOwnSolve, puzzleKey, type SaveV1 } from '../../save';
import { extraName, setExtraGame, startExtra } from '../../save/extraPuzzles';
import { freshSave } from '../../save/model';
import { puzzleCode, playPuzzle, savePlay, solutions } from '../../engine';
import {
  bestFriend,
  canDare,
  dareWords,
  endWords,
  firstSolve,
  hintsUsed,
  isReplay,
  leftName,
  replyWords,
  rightName,
  rivalOf,
  solveOf,
  winWords,
} from './dareModel';
import { PICTURE_COLORS } from './picture';

const { given } = await playPuzzle(0, 23);
const solution = solutions(given, 1)[0] ?? [];
const name = extraName(puzzleCode(given.join('')));
const friend = (id: number, secs: number, hints = 0) => ({
  puzzle: puzzleKey(given),
  id,
  secs,
  hints,
  name: 'Maya',
  at: null,
});
const solve = (secs: number, hints = 0, who = ''): Solve => ({ id: 1, secs, hints, name: who, at: null });
function finish(secs: number, now: number): PlayGame {
  let g: PlayGame = { ...startExtraPlay(name, { given: [...given], solution: [...solution] }), elapsed: secs * 1000 };
  given.forEach((n, i) => {
    if (!n) g = playEnter({ ...g, selected: i }, solution[i] ?? 0, { auto: false, marks: false }, now);
  });
  return g;
}

describe('your own solve', () => {
  it('is the time on Solved, and any help is a hint', () => {
    const g = finish(252.9, 5);
    expect(solveOf(given, g)).toMatchObject({ secs: 252, hints: 0, when: 5 });
    // a number check has no hint of its own, and still stops a best
    const checked = { ...g, data: { ...g.data, hints: [{ t: 0 as never, tier: 0 }] } };
    expect(solveOf(given, checked).hints).toBe(1);
  });
  it('a second time through is a replay: no one to beat, and no time to send', () => {
    const [once, again] = [finish(252, 5), finish(60, 9)];
    const s = keepFriendSolve(friend(1, 238))(keepOwnSolve(solveOf(given, once))(freshSave()));
    expect([isReplay(s, once), canDare(s, once), rivalOf(s, once)?.id]).toEqual([false, true, 1]);
    expect([isReplay(s, again), canDare(s, again), rivalOf(s, again)]).toEqual([true, false, undefined]);
    // and while it's being played
    const { finished, ...data } = again.data;
    expect(finished).toBe(9);
    expect(rivalOf(s, { ...again, data })).toBeUndefined();
  });
  it('after a try that was dropped, a solve is one more go: no one to beat, no time to send, and not a first', () => {
    const g = finish(60, 9);
    const start = startExtra({ name, kind: 'sent', mode: 'coach', now: 1, today: '2026-12-25', end: null });
    let s = dropTry(puzzleKey(given))(keepFriendSolve(friend(1, 100))(start(freshSave())));
    const { finished, ...data } = g.data;
    expect(finished).toBe(9);
    expect(rivalOf(s, { ...g, data })).toBeUndefined();
    s = keepOwnSolve(solveOf(given, g))(setExtraGame(name, savePlay(g), 9)(s));
    expect([isReplay(s, g), canDare(s, g), rivalOf(s, g), firstSolve(s, given)]).toEqual([
      true,
      false,
      undefined,
      undefined,
    ]);
  });
  it('one from before solves were kept counts while its game is still here', () => {
    const g = finish(252, 5);
    const start = startExtra({ name, kind: 'sent', mode: 'coach', now: 1, today: '2026-12-25', end: null });
    const s: SaveV1 = setExtraGame(name, savePlay(g), 5)(start(freshSave()));
    expect(savedExtra(s, name)?.game?.data.finished).toBe(5);
    expect(firstSolve(s, given)).toMatchObject({ secs: 252, when: 5 });
    expect(firstSolve(freshSave(), given)).toBeUndefined();
  });
});

it('of several friends, Today shows the one to beat', () => {
  const s = [friend(1, 300), friend(2, 200, 1), friend(3, 238)].reduce((x, f) => keepFriendSolve(f)(x), freshSave());
  expect(bestFriend(s, given)?.id).toBe(3);
  expect(bestFriend(s, [])).toBeUndefined();
});

describe('the words', () => {
  const said = (left: Solve, right: Solve, mine = true) => {
    const { name: who, rest } = winWords({ left, right, mine }, outcome(right, left));
    return who + rest;
  };
  it('who won, to the one who solved it', () => {
    const them = solve(252, 0, 'Maya');
    expect(said(them, solve(238))).toBe('You win');
    expect(said(them, solve(300))).toBe('Maya wins');
    expect(said(solve(252), solve(300))).toBe('They win');
    expect(said(them, solve(252))).toBe('A tie');
    expect(said(them, solve(238, 1))).toBe('No winner');
  });
  it('to anyone else, no one is You', () => {
    for (const right of [238, 252, 300])
      for (const who of ['', 'Ola']) {
        const pair = { left: solve(252), right: solve(right, 0, who), mine: false };
        const all = [leftName(pair), rightName(pair), said(pair.left, pair.right, false), endWords(pair, 'win')].join(
          ' ',
        );
        expect(all).not.toMatch(/\b(you|your|them|they)\b/i);
      }
    expect(said(solve(252), solve(300), false)).toBe('Sender wins');
    expect(said(solve(252), solve(238), false)).toBe('Friend wins');
  });
  it('the whole of it, for a screen reader', () => {
    const pair = { left: solve(252, 2, 'Maya'), right: solve(238), mine: true };
    expect(endWords(pair, 'win')).toBe('You win. You 3 minutes 58 seconds, Maya 4 minutes 12 seconds with 2 hints.');
  });
  it('what goes with the link', () => {
    expect(dareWords(solve(252))).toBe('Beat my 4:12');
    expect(dareWords(solve(3729, 2))).toBe('Beat my 1:02:09, with a hint');
    expect(replyWords(solve(238))).toBe('I got 3:58');
    expect([1, 2].map((hints) => hintsUsed({ hints }))).toEqual(['used a hint.', 'used 2 hints.']);
  });
});

it('the picture’s colors are the app’s own, light', () => {
  const [light = ''] = readFileSync('src/styles/tokens.css', 'utf8').split("[data-theme='dark'] {");
  for (const [token, color] of Object.entries(PICTURE_COLORS)) expect(light).toContain(`--${token}: ${color};`);
});
