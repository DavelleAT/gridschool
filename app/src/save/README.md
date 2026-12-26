# src/save: everything the app remembers

One module owns the save. Screens import from `src/save` (index.ts) and never touch localStorage.
The full write-up (API, save shape, import table, accounts) is in the step 3 report.

## Rules

- **Before the switch (plan step 8, the /next/ preview) the live app owned its keys** (`stillgrid-training`, `stillgrid-training-v1`,
  `gridschool-tab`, `gridschool-tab-request`). The new app only READS them, once, on its first run. The storage
  adapter throws if anything tries to write, move or delete a key outside `gsnext.*`.
- The new app writes `gsnext.save` (the save), `gsnext.save.last-good` (the previous good save),
  `gsnext.save.corrupt` (an unreadable save, kept aside instead of written over), `gsnext.theme` (a mirror of the
  theme, which index.html reads before first paint) `gsnext.writer` / `gsnext.writer-request` (which tab saves) and,
  after the switch only, `gsnext.switch` (the switch's choice, for a retry), `gsnext.save.preview` and
  `gsnext.save.old-app` (both saves as they were, parked at a switch that merged them) and `gsnext.live-sync` (the
  fingerprint of what it last wrote to the live key: if the live app saved since, after a rollback, the two saves are
  merged when this app starts saving again).
- **One tab saves at a time** (writer.ts): the newest tab takes over, the one before writes what it has first and goes
  read-only (it follows the saves). A tab takes changes only once it saves and has read the latest save (`update`
  returns false before that, so disable editing while `writer` is 'starting'). Web Locks where the browser has them, a fencing token checked before every write.
  `useSaveStatus()` gives `canSave`, `writer` ('starting' | 'active' | 'elsewhere'), `saveFailed`, `blocked` and
  `takeOver()` (Use this tab). A save from a newer app, or unreadable data that couldn't be kept aside, is never
  written over: `blocked`, until the player chooses `replaceUnreadable()`.
- `legacy.ts` is a line-by-line port of the live app's `sanitize()` (js/progress.js). `legacy.test.ts` runs the live
  app's own code on every save shape and 5000 fuzzed ones and expects identical results. If the live app's save code
  changes before the switch, these tests fail: port the change.
- `OWN_LIVE_KEYS` (config.ts) is `true` since the switch (plan step 8): the first load runs the switch migration
  (switch.ts) and every write keeps `stillgrid-training` in step. The /next/ preview ran with it off.
- **Write order after the switch** (switch review B2): `gsnext.save`, then the live key in the old app's format and
  `gsnext.live-sync`, then the spare `gsnext.save.last-good`, which gives way when either of the first needs its
  space. A refused write to the live key or to `gsnext.live-sync` is a failed save (`saveFailed`, `flush()` false),
  retried on every flush and at the next start (gsnext.live-sync still names what the live key holds, so a start that
  finds the live key behind the save writes it again).
- **Only a copy written from that very save mends it** (improve R1B, damage.test.ts). `gsnext.live-sync.rev` names the
  save the old app's copy was written from. When it's this one, and every part that's fine agrees, a part that's missing
  or the wrong kind comes from that copy, and a missing `gsnext.switched` doesn't run the switch again. An older copy may
  hold what the player has since erased, so the spare is never used for this. Changes storage refused stay with the tab,
  and go in when it saves again if nothing newer was saved, here or by the old app.
- **Nothing either side made is lost** (merge.ts, switch review B2/B3): at the switch for a player who used the preview
  and the old app after it, and after a rollback and back, the two saves are merged: per skill the furthest stage
  and every step reached, every answer, the best Spot level, all days, the best stats; settings and the open Play
  puzzles from the side used last. A "Start over" on one side doesn't erase the other side's progress.

## Use

```tsx
import { useSave, useSettings, useSaveActions, markPractice, updateLesson } from '../save';

const lessons = useSave((s) => s.learn.lessons); // a section, or a number; re-renders when it changes
const [settings, setSettings] = useSettings(); // setSettings({ showTimer: false })
const { update } = useSaveActions();
update(markPractice('spot')); // changes are recipes: (save) => next save
update(updateLesson('xwing', (L) => ({ ...L, stage: 'apply' })));
```

`useSave` selectors must return a part of the save or a plain value, never a new object or array each call
(useSyncExternalStore would re-render forever). Derive lists with `useMemo` on a selected section.

Changes show at once; writes wait 400ms for more (leaving or hiding the page writes at once). Never mutate the save:
return new objects for what changed and keep the rest (that's what makes section selectors cheap).

## Files

| file                 | what                                                                                            |
| -------------------- | ----------------------------------------------------------------------------------------------- |
| types.ts             | every shape: the new save (SaveV1, Settings, Stats) and the live app's (Legacy*)                |
| ids.ts               | lesson ids, the v3 order, skill map sections, the storage keys                                  |
| legacy.ts            | reading any old save (sanitizeLegacy), the kind streak and week strip                           |
| model.ts             | defaults, parseSave (a stored gsnext.save, checked), to/from the live shape, readPlayGame       |
| backup.ts            | backup codes (live format both ways), the restore guard and its messages                        |
| live.ts              | reading the live save (read-only) and the first run's import                                    |
| storage.ts           | the StorageAdapter interface, localStorage and memory adapters, the live-key guard              |
| store.ts             | SaveStore: load, update, debounced write, read-only tabs, restore                               |
| writer.ts            | which tab saves: handoff, Web Locks, fencing token (and the live tab claim after the switch)    |
| switch.ts, config.ts | the switch migration, the reconcile after a rollback, and the flag (on)                         |
| merge.ts             | two saves of one player merged (the switch, a rollback and back): nothing either side made goes |
| skillPuzzle.ts       | the puzzle for a skill, one record among the lesson sessions                                    |
| extraPuzzles.ts      | puzzles typed in, sent or a day's, one record each, and the one being typed                     |
| see.ts               | "What do you see?": its turn with the mix on Today, and the boards had                          |
| dares.ts             | your name for a puzzle you send, your first solve of each puzzle, and the times friends sent    |
| quit.ts              | quitting an open puzzle, and keeping it gone when two saves are merged                          |
| undoSteps.ts         | a game's undo steps as only what changed, so ten open puzzles fit                               |
| actions.ts           | common recipes (markPractice, recordSolve, setPlayGame, updateLesson) and selectors             |
| hooks.ts             | useSave, useSettings, useSaveActions, useSaveStatus                                             |
| \_\_tests\_\_/       | the live app's code in a sandbox (oldApp.ts), the save shapes (shapes.ts), fixtures             |
