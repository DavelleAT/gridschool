# Lessons, written as steps

One file per lesson, named after its id (`xwing.ts`). It is the only source for that lesson: the player (`screens/learn/LessonPlayer.tsx`) reads it. The fields and what they mean are in `format.ts`; the words and boards come from the approved mock or `DESIGN.md`, section 8. `index.ts` lists all 22 and loads each one when it's opened.

## Changing a lesson

1. **Edit `<id>.ts`.** It exports `lesson`. Each step has an `id`, a `part`, a name (`h`) and an explanation (`p`), then what the board shows.
   - Never change the `id` of a step that has shipped: it's what a save holds.
   - A step that's gone gives its id to the step that now teaches its idea, in `was`. That's where someone who stopped there lands.
   - `after: 'corner'` or `'center'` shows a step only to someone who has watched that optional lesson.
2. **Run `npx vitest run src/engine/steps`.** It checks every lesson, with nothing to add:
   - each board has one answer, and no erased note is right
   - colored words match what's on the board, and counts and row numbers in the words are true
   - two pairs of eyes at most, each looking at a square it sees
   - ids are used once, names are up to 34 characters and explanations up to 160
   - what's particular to a lesson has its own test there: that the engine finds the pattern on its boards, and that what the words claim is true
3. **If the number of steps changed,** change it in `e2e/lesson-player.spec.ts` (`STEPS`). That test opens every step at seven sizes, with and without Bigger text.

`grid('53..7...')` reads a board of 81 characters. Notes are masks (`bit`).

Worth knowing:

- `drop` a number only in the step where it goes in: it falls each time a step with `drop` opens. Later steps just keep it in `put`. In a `why` step, a `put` that never dropped means "say this were 1", and nothing there counts as erased.
- `keep` fades every square it doesn't list, so list the numbers in `put` too.
- An outlined line (`rrail`, `crail`) runs over full notes and corner notes at the edge of a square. Fill the line instead (`row`, `col`).
- `tap` without a pink square lets the reader find it. A wrong square shakes.
- `yours` hands the move over (`your-move.ts`): the learner taps every square that loses a note (`cut`), the one the number goes in (`put`), or the squares of the pattern (`find`), and the button still says Next. Put it before any step that shows them, and don't let the board give them away: no `cut`, and no `keep` that fades only the wrong squares. Each reason in `no` is said only where it's true; the test asks the solver about all 81 squares.
- `push` lets you push numbers between their two squares, along a row or a column; the arrow is on the first one. Give each of the two ways its own step (`way`), with words that are true for the board as it then stands, however they got there. The first one says you can push.
- `pink` changes what a screen reader calls the pink squares ("could be here" unless you set it), for the lesson or for one step.
- Mastered's replay erases what the `pop` step crosses out, so the main example needs one.
- The last two words of an explanation always stay together (`lastTwo`), so don't add no-break spaces.
- In a lesson with wings, say what green and outlined squares are, for a screen reader (`green`, `ringed`). The pink square is then the one that loses its note.

Where to see a field used: corner and center notes in `corner.ts` and `center.ts`, `solo` with several numbers in `hiddensubset.ts`, `ring` and `lines` in the Advanced lessons, chain marks (`markA`, `markB`, `off`) in `colouring.ts`, `lit` wings with a `ring` pivot in `xywing.ts`.
