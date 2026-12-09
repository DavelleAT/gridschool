# src/save: everything the app remembers

One module owns the save. Screens import from `src/save` (index.ts) and never touch localStorage.
The full write-up (API, save shape, import table, accounts) is in the step 3 report.

## Rules

- **Before the switch (plan step 8) the live app owns its keys** (`stillgrid-training`, `stillgrid-training-v1`,
  `gridschool-tab`, `gridschool-tab-request`). The new app only READS them, once, on its first run. The storage
  adapter throws if anything tries to write, move or delete a key outside `gsnext.*`.
- The new app writes `gsnext.save` (the save), `gsnext.save.last-good` (the previous good save),
  `gsnext.save.corrupt` (an unreadable save, kept aside instead of written over) and `gsnext.theme` (a mirror of the
  theme, which index.html reads before first paint).
- `legacy.ts` is a line-by-line port of the live app's `sanitize()` (js/progress.js). `legacy.test.ts` runs the live
  app's own code on every save shape and 5000 fuzzed ones and expects identical results. If the live app's save code
  changes before the switch, these tests fail: port the change.
- `OWN_LIVE_KEYS` (config.ts) stays `false` until step 8. Turning it on runs the switch migration (switch.ts).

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

| file                 | what                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------- |
| types.ts             | every shape: the new save (SaveV1, Settings, Stats) and the live app's (Legacy*)          |
| ids.ts               | lesson ids, the v3 order, skill map sections, the storage keys                            |
| legacy.ts            | reading any old save (sanitizeLegacy), the kind streak and week strip                     |
| model.ts             | defaults, parseSave (a stored gsnext.save, checked), to/from the live shape, readPlayGame |
| backup.ts            | backup codes (live format both ways), the restore guard and its messages                  |
| live.ts              | reading the live save (read-only) and the first run's import                              |
| storage.ts           | the StorageAdapter interface, localStorage and memory adapters, the live-key guard        |
| store.ts             | SaveStore: load, update, debounced write, other tabs, restore                             |
| switch.ts, config.ts | the switch migration and its flag (off)                                                   |
| actions.ts           | common recipes (markPractice, recordSolve, setPlayGame, updateLesson) and selectors       |
| hooks.ts             | useSave, useSettings, useSaveActions                                                      |
| \_\_tests\_\_/       | the live app's code in a sandbox (oldApp.ts), the save shapes (shapes.ts), fixtures       |
