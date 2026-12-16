# src/save: everything the app remembers

One module owns the save. Screens import from `src/save` (index.ts) and never touch localStorage.
The full write-up (API, save shape, import table, accounts) is in the step 3 report.

## Rules

- **Before the switch (plan step 8, the /next/ preview) the live app owned its keys** (`stillgrid-training`, `stillgrid-training-v1`,
  `gridschool-tab`, `gridschool-tab-request`). The new app only READS them, once, on its first run. The storage
  adapter throws if anything tries to write, move or delete a key outside `gsnext.*`.
- The new app writes `gsnext.save` (the save), `gsnext.save.last-good` (the latest save, once it reads back whole, unless it
  took data from the live key: then the save before),
  `gsnext.save.corrupt` (an unreadable save, kept aside instead of written over), `gsnext.theme` (a mirror of the
  theme, which index.html reads before first paint) `gsnext.writer` / `gsnext.writer-request` (which tab saves) and,
  after the switch only, `gsnext.switch` (the switch's choice, for a retry), `gsnext.save.preview` and
  `gsnext.save.old-app` (both saves as they were, parked at a switch that merged them) and `gsnext.live-sync` (the
  fingerprint of what it last wrote to the live key: if the live app saved since, after a rollback, the two saves are
  merged when this app starts saving again) and `gsnext.live-sync.rev` (which save that copy is, by its rev).
- **One tab saves at a time** (writer.ts): the newest tab takes over, the one before writes what it has first and goes
  read-only (it follows the saves). A tab takes changes only once it saves and has read the latest save (`update`
  returns false before that, so disable editing while `writer` is 'starting'). Web Locks where the browser has them, a fencing token checked before every write.
  `useSaveStatus()` gives `canSave`, `writer` ('starting' | 'active' | 'elsewhere'), `saveFailed`, `blocked` and
  `takeOver()` (Use this tab). A save from a newer app, or unreadable data that couldn't be kept aside, is never
  written over: `blocked`, until the player chooses `replaceUnreadable()`.
- **Storage that refuses is said, and lasts** (review 4, B5): if even the tab's claim to save doesn't go in, `blocked`
  is 'storage'. While anything is `blocked`, `update` takes nothing (it couldn't be saved). `retry()` (Try again)
  runs the claim, the switch and recovery again. With no progress to lose, `playWithoutSaving()` takes changes in
  memory only (`temporary`), and the next working `retry()` saves them.
- **Changes are never dropped** (review 4, A11): changes a tab couldn't write before it stopped saving (`unsaved`) are
  kept with the save they were made on, go into its backup code, and go in when it saves again (merge.ts
  `rebaseSave`): each part is compared with that save, so what only one side changed comes from that side (a newer
  write elsewhere never undoes a board, the coach flag or a setting it didn't touch). Progress both changed is merged;
  where both changed the same board or open puzzle, the stored one stays and the kept changes go whole to
  `gsnext.save.kept` (the last three). The same goes for what was played without saving (B5). The parking is read
  back before the losing version is let go: if storage refused it, that version stays in memory, the save counts as
  failed (`saveFailed`), and every write tries the parking again (Codex re-review #3).
  A Start over or a restore counts up `meta.replaced`; changes made on a save from before a replacement are never
  merged into it (that would bring back what the player erased): they go whole to `gsnext.save.kept` instead.
- **Recovery takes the newest copy** (review 4, A1): a broken, missing or damaged save comes back from the
  last-good copy merged with the old app's synced key, never an older copy. When `gsnext.live-sync.rev` shows the
  last-good copy is newer than the synced key (the live key refused the later writes), the last-good copy is used as
  it is: a stale synced key never undoes a move the spare has (Codex re-review #5). Damaged means anything less than the
  whole structure every save has had since schema 1 (every section, every skill's record: `scan: null` is damaged,
  not "no progress"); what a damaged save still holds is merged in too. `startOver()` writes first and then
  clears the spare copies, so recovery never brings the old progress back.
- **Backup codes** (backup.ts, review 4): the live app's shape plus extras it ignores (`prefs.numbersLeft`, `stats`,
  `games`: one open Play puzzle per level, `learnSessions`: unfinished lessons and the Practice and checkpoint bests).
  A code that is damaged, too big (over 3M characters or 2MB unpacked) or holds a game or lesson Play or the lesson
  screens couldn't read is refused whole, as is a skill that isn't a record (`scan: null`). The Restore screen adds the
  engine's check (`checkRestore(code, where, verify)`): an open Play puzzle whose board doesn't keep its givens, or a Use it
  board the lesson wouldn't resume (a board that doesn't fit its puzzle, no such puzzle, the other kind of session). Codes never hold Play's undo steps or folded sections.
- `legacy.ts` is a line-by-line port of the live app's `sanitize()` (js/progress.js). `legacy.test.ts` runs the live
  app's own code on every save shape and 5000 fuzzed ones and expects identical results. If the live app's save code
  changes before the switch, these tests fail: port the change.
- `OWN_LIVE_KEYS` (config.ts) is `true` since the switch (plan step 8): the first load runs the switch migration
  (switch.ts) and every write keeps `stillgrid-training` in step. The /next/ preview ran with it off.
- **Write order after the switch** (switch review B2): `gsnext.save`, then the live key in the old app's format and
  `gsnext.live-sync`, then the spare `gsnext.save.last-good`, which gives way when either of the first needs its
  space. A refused write to the live key or to `gsnext.live-sync` is a failed save (`saveFailed`, `flush()` false),
  retried on every flush and at the next start (gsnext.live-sync still names what the live key holds, so a start that
  finds the live key behind the save writes it again). A Start over or a restore first sets `gsnext.live-sync` to `replaced:` + what the
  live key holds, so if the live key then refuses it, that old copy is never merged back (recovery, the next start);
  if the live key refused it, that is a failed save (`saveFailed`, as for any refused live-key write; About doesn't
  say "Fresh start!"), and the live key is written again quietly on later saves and flushes (Codex re-review #6).
- **Nothing either side made is lost** (merge.ts, switch review B2/B3): at the switch for a player who used the preview
  and the old app after it, and after a rollback and back, the two saves are merged: per skill the furthest stage
  and every step reached, every answer, the best Spot level, all days, the best stats; settings and the open Play
  puzzles from the side used last. A "Start over" on one side doesn't erase the other side's progress. A live key
  that isn't whole (`{}`, a record missing any section the old app always writes: `isWholeLegacy`) is damaged, never
  the side used last: the healthy save's open puzzles, settings and place stay, only progress the damaged copy adds is
  merged in, and with nothing to add the spare isn't written over (Codex re-review #1).
- **A save that took anything from the live key never becomes the spare** (R1 fix pass 3): nothing proves every part
  of the live key is whole (a null game inside it, a missing setting), so after a reconciliation, or a recovery that
  used the synced key, the spare is the save before, as on main, and `gsnext.live-sync.rev` marks the synced copy
  `fromLive`. Recovery from such a copy keeps the spare's open puzzles, settings and place and merges in only the
  progress. A synced copy with the spare's rev is never taken over the spare (it may be a damaged save written again).
  The next ordinary write puts the latest save in the spare again. `sweep.test.ts` damages every nested field of the
  live key and of `gsnext.save` (null, {}, [], a wrong type, missing) and checks R1 keeps at least what main 87ff5c2
  keeps, recorded from main in `__tests__/fixtures/sweep-main-87ff5c2.json`.

## Use

```tsx
import { useSave, useSettings, useSaveActions, markPractice, updateLesson } from '../save';

const lessons = useSave((s) => s.learn.lessons); // a section, or a number; re-renders when it changes
const [settings, setSettings] = useSettings(); // setSettings({ numbersLeft: false })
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
| store.ts             | SaveStore: load, recovery, update, debounced write, read-only tabs, restore, storage refusing   |
| writer.ts            | which tab saves: handoff, Web Locks, fencing token (and the live tab claim after the switch)    |
| switch.ts, config.ts | the switch migration, the reconcile after a rollback, and the flag (on)                         |
| merge.ts             | two saves of one player merged (the switch, a rollback and back): nothing either side made goes |
| actions.ts           | common recipes (markPractice, recordSolve, setPlayGame, updateLesson) and selectors             |
| hooks.ts             | useSave, useSettings, useSaveActions, useSaveStatus                                             |
| \_\_tests\_\_/       | the live app's code in a sandbox (oldApp.ts), the save shapes (shapes.ts), fixtures             |
