// The puzzle for a skill, as Play and Today use it: the one left open, which skill to offer one for, and a new one. The
// record itself is the save's (save/skillPuzzle.ts); which numbers can be played is the engine's (skill-play.ts).
import { useEffect, useState } from 'react';
import { MAIN, PUZZLE_SKILLS, readSkillGiven, skillPuzzle, type Board, type Technique } from '../../engine';
import {
  readSkillPuzzle,
  setExtraPlaying,
  skillCounts,
  skillPlaying,
  startSkillPuzzle,
  type PlayGameSave,
  type PlayMode,
  type Recipe,
  type SaveV1,
} from '../../save';
import { idOf, nameInText, nameOf, techOf } from '../learn/model';
import { download } from '../../shell/download';
import { learnedSkills } from './model';

// checking a puzzle means solving it, and the pages ask at every change: the last answer is kept
let checked: { text: string; t: Technique; given: Board | null } | null = null;
function givenOf(t: Technique, text: string): Board | null {
  if (checked?.text !== text || checked.t !== t) checked = { text, t, given: readSkillGiven(t, text) };
  return checked.given;
}

export interface SkillGame {
  t: Technique;
  id: string;
  /** its first numbers, as the save keeps them */
  text: string;
  given: Board;
  game: PlayGameSave | null;
  playing: boolean;
}
/** The save's puzzle for a skill, solved ones too. Null for none, and for one this version can't play. */
export function savedSkill(s: SaveV1): SkillGame | null {
  const p = readSkillPuzzle(s);
  const t = p ? techOf(p.id) : -1;
  if (!p || t === -1) return null;
  const given = givenOf(t, p.given);
  return given && { t, id: p.id, text: p.given, given, game: p.game, playing: p.playing };
}
/** The one left open: started, and not solved yet. */
export function openSkill(s: SaveV1): SkillGame | null {
  const p = savedSkill(s);
  return p && !p.game?.data.finished ? p : null;
}

/** The skill Play offers a puzzle for: the last one learned, in the order Learn teaches them. Null before any. */
export function newestSkill(s: SaveV1): Technique | null {
  const learned = learnedSkills(s.learn.lessons);
  return MAIN.filter((t) => PUZZLE_SKILLS.includes(t) && learned.includes(t)).at(-1) ?? null;
}

/** The first numbers of a skill's next puzzle; null until they're here, or when they can't be fetched. */
export function useNextSkillPuzzle(t: Technique | null, n: number): readonly number[] | null {
  const key = `${String(t)}:${String(n)}`;
  const [got, setGot] = useState<{ key: string; given: Board } | null>(null);
  useEffect(() => {
    if (t === null) return;
    let live = true;
    void skillPuzzle(t, n).then(
      (given) => {
        if (live) setGot({ key, given });
      },
      () => {
        /* the page does without them; starting the puzzle asks again */
      },
    );
    return () => {
      live = false;
    };
  }, [t, n, key]);
  return got?.key === key ? got.given : null;
}

/** How many puzzles a skill has had: the next one's place. */
export const nextOf = (s: SaveV1, t: Technique): number => skillCounts(s).n[idOf(t)] ?? 0;
/** The change that starts a skill's next puzzle, once its numbers are here. */
export async function newSkillPuzzle(s: SaveV1, t: Technique, mode: PlayMode): Promise<Recipe> {
  const given = await download(skillPuzzle(t, nextOf(s, t)));
  return (now) => setExtraPlaying(null)(startSkillPuzzle(idOf(t), given.join(''), mode)(now));
}
/** The one left open is the one played last. */
export const chooseSkill: Recipe = (s) => setExtraPlaying(null)(skillPlaying(true)(s));

/** "X-Wings", "naked pairs", "Simple Coloring": a skill's name for the puzzles that need it. */
export const manyOf = (t: Technique): string => {
  const name = nameInText(t);
  return /s$|reduction$|Coloring$/.test(name) ? name : name + 's';
};
/** "X-Wing puzzle", as "Hard puzzle" is. */
export const skillPuzzleName = (t: Technique): string => `${nameOf(t)} puzzle`;
