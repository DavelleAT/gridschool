// C2: the Play coach names a technique only once its lesson's Watch is done; before that it describes the move in
// plain words, at every rung (Hint, Where?, Show me) and in Why. C6: the first rung lights where to look.
import { describe, expect, it } from 'vitest';
import { S, logicOrder, playEnter, playHint, skillName, startPlay, type PlayGame, type Technique } from '.';

const NAMES = [
  ...new Set(
    [S.SCAN, ...logicOrder].flatMap((t) =>
      [2, 3, 4].map((n) => (skillName(t, 'move', n) ?? '').toLowerCase()).filter(Boolean),
    ),
  ),
];
// words that belong to a pattern's lesson
const OWN = ['strong link', 'pivot', 'wing', 'roof', 'floor', 'free end'];
const said = (text: string) => {
  const t = text.toLowerCase();
  return [...NAMES, ...OWN].filter((w) => t.includes(w));
};

/** Every rung's words for the whole of a puzzle, the coach playing it (Hint, Where?, Show me, Do it each move). */
async function ladder(L: number, learned: Technique[]) {
  const prefs = { auto: false, marks: false, learned };
  let g: PlayGame = await startPlay(L, 0, 'coach', prefs);
  const lines: { rung: number; text: string; t: Technique }[] = [];
  for (let k = 0; k < 400 && !g.data.finished; k++) {
    for (let r = 1; r <= 3; r++) {
      g = playHint(g, prefs, 1);
      lines.push({ rung: r, text: g.message, t: g.shown?.t ?? S.SCAN });
    }
    g = playHint(g, prefs, 1);
  }
  return lines;
}

describe('C2: the coach uses plain words until a skill is learned', () => {
  it(
    'a player with nothing learned hears no technique’s name or its words on Easy and Hard',
    { timeout: 60_000 },
    async () => {
      for (const L of [0, 2]) {
        const lines = await ladder(L, []);
        expect(lines.length).toBeGreaterThan(30);
        for (const l of lines) expect(said(l.text), `level ${String(L)} rung ${String(l.rung)}: ${l.text}`).toEqual([]);
      }
    },
  );
  it('once the Watch is done, Where? names it', async () => {
    const lines = await ladder(0, [S.NAKED_SINGLE, S.HIDDEN_SINGLE]);
    const where = lines.filter((l) => l.rung === 2);
    expect(where.some((l) => /^It’s a (naked|hidden) single\. Look in /.test(l.text))).toBe(true);
  });
  it('a naked single before its lesson: where, and what to look for', async () => {
    const prefs = { auto: false, marks: false, learned: [] };
    let g = await startPlay(0, 0, 'coach', prefs);
    g = playHint(g, prefs, 1);
    while (g.shown?.t !== S.NAKED_SINGLE && !g.data.finished) {
      for (let r = 0; r < 4; r++) g = playHint(g, prefs, 1);
      g = playHint(g, prefs, 1);
    }
    g = playHint(g, prefs, 1);
    expect(g.message).toMatch(/^Look in .+ \(outlined\)\. One square there has only one number left that fits\.$/);
  });
  it(
    'Why says "a pattern in the notes" for a move first, until that pattern is learned',
    { timeout: 60_000 },
    async () => {
      const plain = { auto: false, marks: false, learned: [] as Technique[] };
      const g = await startPlay(2, 0, 'coach', plain);
      const texts: string[] = [];
      for (let i = 0; i < 81; i++) {
        if (g.given[i]) continue;
        texts.push(playEnter({ ...g, selected: i }, g.solution[i] ?? 0, plain, 1).data.last?.text ?? '');
      }
      const first = texts.filter((t) => t.startsWith('First, '));
      expect(first.length).toBeGreaterThan(0);
      // the step first is unnamed, said in words (C2, Codex #4)
      for (const t of first) expect(t).toMatch(/^First, a pattern in the notes( in [^.]+)? rules out /);
      for (const t of texts) expect(said(t), t).toEqual([]);
    },
  );
});

describe('C6: the first hint lights where to look', () => {
  it('Hint tints the area; Where? outlines it', async () => {
    const prefs = { auto: false, marks: false };
    let g = await startPlay(0, 0, 'coach', prefs);
    g = playHint(g, prefs, 1);
    expect(g.marks.tint?.length).toBeGreaterThan(0);
    expect(g.marks.outline).toBeUndefined();
    const lit = g.marks.tint;
    g = playHint(g, prefs, 1);
    expect(g.marks.outline).toEqual(lit);
  });
});
