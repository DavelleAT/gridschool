# Lessons written as steps

One file per lesson, named after its id (`xwing.ts`). It is the only source for that lesson: the player, Mastered's replay and the picture on Today all read it. The fields and what they mean are in `format.ts`; the words and boards come from the approved mock or `DESIGN.md`, section 8.

A lesson is in one place or the other. Listed in `index.ts`, it plays in the new player (`screens/learn/LessonPlayer.tsx`). Not listed, it plays in the old one (`Watch.tsx`) from `../watch/<id>.ts`, which is generated from the shipped app.

## Moving a lesson

1. **Read the old one.** `../watch/<id>.ts` has its captions (`cap`) and boards. Every idea in it has to be in the new one.
2. **Write `<id>.ts`.** Export `lesson`. Each step has an `id`, a `part`, a name (`h`) and an explanation (`p`), then what the board shows.
   - Keep the old step's `id` when the step teaches the same idea.
   - A step that's gone gives its id to the step that now teaches its idea, in `was`. That's where someone who stopped there lands.
   - `after: 'corner'` or `'center'` shows a step only to someone who has watched that optional lesson.
3. **List it in `index.ts`,** then run `node src/engine/__parity__/generate-walkthroughs.mjs` from `app/`. It drops the lesson from `walkthrough-loaders.ts`. Delete `../watch/<id>.ts`.
4. **Run `npx vitest run src/engine/steps`.** It checks every listed lesson, with nothing to add:
   - each board has one answer, and no erased note is right
   - colored words match what's on the board, and counts and row numbers in the words are true
   - two pairs of eyes at most, each looking at a square it sees
   - ids are used once, names are up to 34 characters and explanations up to 160
5. **Add the lesson to `e2e/lesson-player.spec.ts`** (`STEPS`, with its number of steps). It opens every step at seven sizes, with and without Bigger text.
6. **Change older tests that open it.** `.watch-*` classes and "Previous step" are the old player's.

`grid('53..7...')` reads a board of 81 characters. Notes are masks (`bit`), as in the old frames, so they can be copied over.

Worth knowing:

- `drop` a number only in the step where it goes in: it falls each time a step with `drop` opens. Later steps just keep it in `put`. In a `why` step, a `put` that never dropped means "say this were 1", and nothing there counts as erased.
- `keep` fades every square it doesn't list, so list the numbers in `put` too.
- An outlined line (`rrail`, `crail`) runs over full notes and corner notes at the edge of a square. Fill the line instead (`row`, `col`).
- `tap` without a pink square lets the reader find it. A wrong square shakes.
- `pink` changes what a screen reader calls the pink squares ("could be here" unless you set it), for the lesson or for one step.
- Mastered's replay erases what the `pop` step crosses out, so the main example needs one.
- The last two words of an explanation always stay together (`lastTwo`), so don't add no-break spaces.

Corner and center notes are used by their own lessons (`corner.ts`, `center.ts`). `solo` with several numbers is in Hidden pairs. `ring` is in the Advanced lessons. Chain marks (`markA`, `markB`, `off`) are drawn by the board already, but no lesson here uses them yet, so look closely at the first that does.

When the last lesson has moved, delete `Watch.tsx`, `../watch/`, `walkthrough-loaders.ts`, `frames.ts` and the generator. Mastered and Today then need to read steps directly.
