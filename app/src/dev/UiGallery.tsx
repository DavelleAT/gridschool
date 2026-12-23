// The UI kit, shown: open the app with ?ui (dev: http://localhost:5173/gridschool/?ui).
// Every component in every state from D-screens' component sheet, lilac light (left) and ink night (right),
// side by side on laptops and stacked on phones. The top bar switches the page theme, motion and color-blind
// shapes; ?theme=dark and ?motion=off set them from the address (the screen tests use that).
// The "Try it" section at the end is live: select squares, type or tap digits, notes, a wrong digit nudges.
import { useEffect, useState, type ReactNode } from 'react';
import { AnswerPanel, HintRow } from '../ui/AnswerPanel';
import { Board, type BoardFlash } from '../ui/board/Board';
import { parseGrid, remainingCounts, toggleNote, type CellMark } from '../ui/board/boardLogic';
import { NumberPad } from '../ui/board/NumberPad';
import { PlayTools, ToolRow, type NoteMode } from '../ui/board/Tools';
import { Button } from '../ui/Button';
import { Banner, Card, CoachCard, FinishedCard, HeroCard } from '../ui/Card';
import { Chip, TextLink } from '../ui/Chip';
import { Dialog } from '../ui/Dialog';
import { feedback } from '../ui/feedback';
import { setHapticsEnabled } from '../ui/haptics';
import { IconButton } from '../ui/IconButton';
import {
  IconAuto,
  IconBack,
  IconBook,
  IconCheck,
  IconCopy,
  IconElim,
  IconErase,
  IconExternal,
  IconEye,
  IconHint,
  IconNotes,
  IconOffline,
  IconRedo,
  IconScan,
  IconShapes,
  IconSound,
  IconUndo,
} from '../ui/icons';
import { play, setAppMotion, useMotionOn } from '../ui/motion';
import { PathNode } from '../ui/PathNode';
import { Pip } from '../ui/pip/Pip';
import { PIP_POSES, type PipPose } from '../ui/pip/pipRig';
import { ProgressBar, StepBar } from '../ui/Progress';
import { CheckRow, LinkRow, OutlineList, SwitchRow } from '../ui/Rows';
import { setSoundEnabled } from '../ui/sound';
import { OptionTiles, Segmented, Switch } from '../ui/Switch';
import { TabBar } from '../ui/TabBar';
import { Toast, ToastProvider } from '../ui/Toast';
import { useToast } from '../ui/useToast';
import './UiGallery.css';

// One real puzzle (the D prototypes' own): its solution, the givens, a mid-game state and the player's notes.
const SOL = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const PUZ = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
const FILLED = [2, 3, 5, 6, 10, 11, 18, 22, 23, 28, 29, 32, 37, 38, 40, 46, 48, 56, 57, 62, 64, 65, 75];
const NOTES: Record<number, number[]> = {
  15: [3, 4, 8],
  16: [3, 4],
  24: [3, 5, 7],
  33: [4, 7],
  34: [2, 4],
  51: [4, 5, 8],
  52: [4, 5],
  63: [2, 3],
  69: [3, 6],
  74: [3, 5],
  78: [1, 3, 6],
};
const SOLN = parseGrid(SOL);
const GIVEN = parseGrid(PUZ).map((v) => v > 0);
const midValues = () => parseGrid(PUZ).map((v, i) => (FILLED.includes(i) ? (SOLN[i] ?? 0) : v));
const midNotes = () => Array.from({ length: 81 }, (_, i) => NOTES[i] ?? []);

// ---------- layout helpers ----------
function Section({ title, note, children }: { title: string; note: string; children: () => ReactNode }) {
  const id = 'gal-' + title.toLowerCase().replace(/[^a-z]+/g, '-');
  return (
    <section className="gal-sec" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <p className="gal-note">{note}</p>
      <div className="gal-two">
        <div className="gal-pane" data-theme="light">
          {children()}
        </div>
        <div className="gal-pane" data-theme="dark">
          {children()}
        </div>
      </div>
    </section>
  );
}
function It({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={'gal-it' + (wide ? ' gal-it-wide' : '')}>
      {children}
      <small>{label}</small>
    </div>
  );
}
const noop = () => undefined;

// A single board square, drawn with the board's own classes (the sheet's one-square swatches).
function Square({ cls, children, shapes }: { cls: string; children?: ReactNode; shapes?: boolean }) {
  return (
    <div className={'board gal-square' + (shapes ? ' board-shapes' : '')} aria-hidden="true">
      <div className="board-row">
        <span className={'board-cell ' + cls}>{children}</span>
      </div>
    </div>
  );
}
const D = ({ n }: { n: number }) => <span className="board-digit">{n}</span>;
const N = ({ ds }: { ds: number[] }) => (
  <span className="board-notes">
    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
      <i key={d}>{ds.includes(d) ? d : ''}</i>
    ))}
  </span>
);

// ---------- live bits ----------
function LiveSwitch({ initial, label }: { initial: boolean; label: string }) {
  const [on, setOn] = useState(initial);
  return <Switch checked={on} onChange={setOn} label={label} />;
}
function LiveSegmented() {
  const [v, setV] = useState<'light' | 'dark' | 'auto'>('light');
  return (
    <Segmented
      label="Theme"
      value={v}
      onChange={setV}
      choices={[
        { value: 'light', label: 'Light' },
        { value: 'dark', label: 'Dark' },
        { value: 'auto', label: 'Match device' },
      ]}
      className="gal-w300"
    />
  );
}
function LiveTiles() {
  const [v, setV] = useState<'easy' | 'medium'>('easy');
  return (
    <OptionTiles
      label="Level"
      value={v}
      onChange={setV}
      choices={[
        { value: 'easy', label: 'Easy', sub: v === 'easy' ? 'Chosen' : 'Rest' },
        { value: 'medium', label: 'Medium', sub: v === 'medium' ? 'Chosen' : 'Rest' },
      ]}
      className="gal-w300"
    />
  );
}
function ToastButton() {
  const toast = useToast();
  return (
    <Button
      size="sm"
      variant="white"
      onClick={() => {
        toast('Code copied. Paste it somewhere safe.');
      }}
    >
      Show a toast
    </Button>
  );
}
function DialogButton() {
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
  };
  return (
    <>
      <Button
        size="sm"
        variant="white"
        onClick={() => {
          setOpen(true);
        }}
      >
        Open the dialog
      </Button>
      <Dialog
        open={open}
        title="Start a new puzzle?"
        onClose={close}
        actions={[
          { label: 'Keep playing', onClick: close },
          { label: 'Yes, new puzzle', onClick: close },
        ]}
      >
        <p>Your Easy puzzle is about 40% done.</p>
      </Dialog>
    </>
  );
}

// ---------- the live board: select, type or tap, notes, wrong digits nudge ----------
function TryIt({
  shapes,
  showCounts,
  noteStyle,
}: {
  shapes: boolean;
  showCounts: boolean;
  noteStyle: 'notes' | 'marks';
}) {
  const [values, setValues] = useState(midValues);
  const [notes, setNotes] = useState(midNotes);
  const [corner, setCorner] = useState<number[][]>(() => Array.from({ length: 81 }, () => []));
  const [center, setCenter] = useState<number[][]>(() => Array.from({ length: 81 }, () => []));
  const [wrong, setWrong] = useState<ReadonlySet<number>>(new Set());
  const [sel, setSel] = useState<number | null>(15);
  const [mode, setMode] = useState<NoteMode>('off');
  const [flash, setFlash] = useState<BoardFlash | null>(null);
  const [past, setPast] = useState<{ values: number[]; notes: number[][]; wrong: ReadonlySet<number> }[]>([]);
  const counts = remainingCounts(values, wrong);

  const snapshot = () => {
    setPast((p) => [...p, { values, notes, wrong }]);
  };
  const digit = (d: number) => {
    if (sel === null || GIVEN[sel]) return;
    if (mode !== 'off') {
      if (values[sel]) return;
      snapshot();
      const set = mode === 'corner' ? setCorner : mode === 'center' ? setCenter : setNotes;
      set((all) => all.map((ds, i) => (i === sel ? toggleNote(ds, d) : ds)));
      return;
    }
    snapshot();
    setValues((v) => v.map((x, i) => (i === sel ? d : x)));
    const bad = SOLN[sel] !== d;
    setWrong((w) => {
      const n = new Set(w);
      if (bad) n.add(sel);
      else n.delete(sel);
      return n;
    });
    setFlash({ cell: sel, kind: bad ? 'wrong' : 'pop', id: Date.now() });
    feedback(bad ? 'wrong' : 'place');
  };
  const erase = () => {
    if (sel === null || GIVEN[sel]) return;
    snapshot();
    setValues((v) => v.map((x, i) => (i === sel ? 0 : x)));
    setNotes((all) => all.map((ds, i) => (i === sel ? [] : ds)));
    setCorner((all) => all.map((ds, i) => (i === sel ? [] : ds)));
    setCenter((all) => all.map((ds, i) => (i === sel ? [] : ds)));
    setWrong((w) => {
      const n = new Set(w);
      n.delete(sel);
      return n;
    });
  };
  const undo = () => {
    const last = past.at(-1);
    if (!last) return;
    setValues(last.values);
    setNotes(last.notes);
    setWrong(last.wrong);
    setPast((p) => p.slice(0, -1));
  };
  return (
    <div className="gal-try">
      <Board
        values={values}
        given={GIVEN}
        notes={notes}
        corner={corner}
        center={center}
        wrong={wrong}
        selected={sel}
        onSelect={setSel}
        onDigit={digit}
        onErase={erase}
        shapes={shapes}
        flash={flash}
        label="Practice board"
      />
      <PlayTools
        onUndo={undo}
        onRedo={noop}
        canUndo={past.length > 0}
        canRedo={false}
        noteStyle={noteStyle}
        mode={mode}
        onMode={setMode}
        auto={false}
        onAuto={noop}
        hintsLeft={2}
        onHint={noop}
      />
      <NumberPad onDigit={digit} onErase={erase} counts={counts} showCounts={showCounts} notesMode={mode !== 'off'} />
    </div>
  );
}

// ---------- the page ----------
export default function UiGallery() {
  const params = new URLSearchParams(window.location.search);
  const [theme, setTheme] = useState<'light' | 'dark'>(params.get('theme') === 'dark' ? 'dark' : 'light');
  const motion = useMotionOn();
  const [shapes, setShapes] = useState(params.has('shapes'));
  const [counts, setCounts] = useState(true);
  const [sound, setSound] = useState(false);
  const [marks, setMarks] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.title = 'UI kit · Gridschool';
  }, [theme]);
  useEffect(() => {
    if (params.get('motion') === 'off') setAppMotion(false);
    setHapticsEnabled(true);
    // run once on load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    setSoundEnabled(sound);
  }, [sound]);

  const flashBoard = { values: midValues(), notes: midNotes() };
  const wrongDemo = new Set([22]);
  flashBoard.values[22] = 5;
  const lessonMarks: Partial<Record<number, CellMark | CellMark[]>> = {};
  for (let c = 0; c < 9; c++) lessonMarks[c] = 'area';
  lessonMarks[7] = ['area', 'answer'];
  lessonMarks[1] = ['area', 'key'];
  lessonMarks[8] = ['area', 'ruledout'];
  const lessonNotes = midNotes();
  lessonNotes[7] = [1, 2];
  lessonNotes[8] = [2];
  const lessonValues = midValues();
  lessonValues[7] = 0;
  lessonValues[8] = 0;
  const cornerDemo = Array.from({ length: 81 }, (_, i) => (i === 24 ? [3, 5, 7] : i === 15 ? [1, 2, 3, 4, 8] : []));
  const centerDemo = Array.from({ length: 81 }, (_, i) =>
    i === 16 ? [3, 4] : i === 15 ? [6, 9] : i === 33 ? [1, 2, 4, 6, 7] : [],
  );
  const marksValues = midValues();
  const rightMarks: Partial<Record<number, CellMark>> = { 2: 'right' };

  return (
    <ToastProvider>
      <div className="gal">
        <header className="gal-head">
          <h1>gridschool: UI kit</h1>
          <p className="gal-note">
            Every part, in every state, in lilac light (left) and ink night (right), built from D-screens’ component
            sheet. Spacing on a 4px base. Four radii: 10 board, 14 keys and icon buttons, 20 cards and buttons, 28
            sheets and sticker cards. Colors keep one meaning: sun = selected or main action, mint = right or done,
            tomato = wrong, tang = not quite, grape = you and where to look.
          </p>
          <div className="gal-controls">
            <Segmented
              label="Page theme"
              value={theme}
              onChange={setTheme}
              choices={[
                { value: 'light', label: 'Light page' },
                { value: 'dark', label: 'Dark page' },
              ]}
            />
            <label className="gal-toggle">
              <Switch
                checked={motion}
                onChange={(on) => {
                  setAppMotion(on);
                }}
                label="Motion"
              />
              Motion
            </label>
            <label className="gal-toggle">
              <Switch checked={shapes} onChange={setShapes} label="Color-blind shapes" />
              Color-blind shapes
            </label>
            <label className="gal-toggle">
              <Switch checked={counts} onChange={setCounts} label="Numbers left" />
              Numbers left
            </label>
            <label className="gal-toggle">
              <Switch checked={marks} onChange={setMarks} label="Corner and center marks" />
              Corner and center marks
            </label>
            <label className="gal-toggle">
              <Switch checked={sound} onChange={setSound} label="Sound" />
              Sound
            </label>
          </div>
        </header>

        <Section
          title="Buttons"
          note="Height 54, radius 20, a 4px lip in the button’s own darker shade (a lip means you can press it). Pressed: down 3px, lip 1px, 120ms. Focus: 3px blue ring, 2px gap. Disabled: 45% and not pressable. Small: height 44, radius 14."
        >
          {() => (
            <>
              <It label="Sun: the main action, one per screen">
                <Button className="gal-w200">Keep going</Button>
              </It>
              <It label="Pressed">
                <Button className="gal-w200 is-pressed">Keep going</Button>
              </It>
              <It label="Focus">
                <Button className="gal-w200 is-focus">Keep going</Button>
              </It>
              <It label="Disabled">
                <Button className="gal-w200" disabled>
                  Keep going
                </Button>
              </It>
              <It label="White: the second choice">
                <Button className="gal-w200" variant="white">
                  Back to Today
                </Button>
              </It>
              <It label="Grape: on lilac only, rare">
                <Button className="gal-w200" variant="grape">
                  Next skill
                </Button>
              </It>
              <It label="Ink: inside mint and tang panels">
                <Button className="gal-w200" variant="ink">
                  Next question
                </Button>
              </It>
              <It label="Mint: copied">
                <Button className="gal-w200" variant="mint" icon={<IconCheck />}>
                  Copied
                </Button>
              </It>
              <It label="Small, 44 high">
                <Button size="sm">Start</Button>
              </It>
              <It label="Small white">
                <Button size="sm" variant="white">
                  Show me
                </Button>
              </It>
              <It label="Small with an icon">
                <Button size="sm" variant="white" icon={<IconCopy />}>
                  Copy
                </Button>
              </It>
              <It label="Ghost: on Mastered’s violet">
                <div className="gal-violet">
                  <Button size="sm" variant="ghost">
                    Back to Learn
                  </Button>
                </div>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Icon buttons, chips, links"
          note="Icon button 44×44, radius 14, lip 3. Chip height 28, radius full, 13px bold. Links: grape-ink, underlined, a 44px tap area."
        >
          {() => (
            <>
              <It label="Rest">
                <IconButton label="Back" onClick={noop}>
                  <IconBack />
                </IconButton>
              </It>
              <It label="Pressed">
                <IconButton label="Back" className="is-pressed" onClick={noop}>
                  <IconBack />
                </IconButton>
              </It>
              <It label="Focus">
                <IconButton label="Back" className="is-focus" onClick={noop}>
                  <IconBack />
                </IconButton>
              </It>
              <It label="Chip">
                <Chip>4 of 20 mastered</Chip>
              </It>
              <It label="Sun chip">
                <Chip tone="sun">Tip</Chip>
              </It>
              <It label="Mint chip">
                <Chip tone="mint">Done</Chip>
              </It>
              <It label="Link">
                <TextLink onClick={noop}>Settings</TextLink>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Tab pill and laptop rail"
          note="Pill: 6px padding, tabs 80×56, radius 20. Current tab: violet fill with a 3px darker lip and white (light) or ink (dark) label. On laptops (900px and wider) the pill becomes a 96px rail. On Learn, Pip peeks over the pill."
        >
          {() => (
            <>
              <It label="Pill, Learn current">
                <div className="gal-peek">
                  <span className="gal-peek-pip" aria-hidden="true">
                    <Pip pose="pointing" size={54} standing={false} />
                  </span>
                  <TabBar current="learn" layout="pill" placement="inline" label="Example tab pill" />
                </div>
              </It>
              <It label="Rail, Today current">
                <TabBar current="today" layout="rail" placement="inline" label="Example rail" />
              </It>
            </>
          )}
        </Section>

        <Section
          title="Cards"
          note="Sticker cards (color, radius 28, lip 6) mark big moments and are pressable. Plain cards (radius 20) sit flat: a 1px line and one soft tinted shadow in light, a surface step in dark. Coach and finished cards carry Pip."
        >
          {() => (
            <>
              <It label="Hero sticker card, 28 radius, 6 lip">
                <div className="gal-w340">
                  <HeroCard
                    glyph={<IconElim />}
                    kicker="Up next in Basics"
                    name="Elimination"
                    done={1}
                    total={3}
                    action="Keep going"
                    onClick={noop}
                  />
                </div>
              </It>
              <It label="Plain card">
                <Card className="gal-plain">
                  <p className="gal-h3">Card</p>
                  <p className="gal-small gal-muted">Flat, 20 radius, 16 padding</p>
                </Card>
              </It>
              <It label="Coach card">
                <div className="gal-w340">
                  <CoachCard
                    line="Stuck? I can point you to the next step."
                    action={{ label: 'Hint', onClick: noop }}
                  />
                </div>
              </It>
              <It label="Finished: counts">
                <div className="gal-w340">
                  <FinishedCard counts title="Solved!" line="That one counts." />
                </div>
              </It>
              <It label="Finished: doesn’t count">
                <div className="gal-w340">
                  <FinishedCard counts={false} title="You finished it" line="Nice work getting to the end." />
                </div>
              </It>
              <It label="Banner">
                <div className="gal-w340">
                  <Banner icon={<IconOffline />}>
                    <b>You’re offline.</b> Lessons and puzzles still work.
                  </Banner>
                </div>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Rows (lists)"
          note="Outlined list: 2px line, radius 20; rows at least 64 high, 1px rule between. Checkbox 30×30, radius 9: outline at rest, mint with a darker edge when done (text struck through)."
        >
          {() => (
            <>
              <It label="Today’s three rows">
                <div className="gal-w340">
                  <OutlineList label="Today’s list">
                    <CheckRow title="Spot practice" sub="Rest" onClick={noop} />
                    <CheckRow title="Keep sharp" sub="Done" done onClick={noop} />
                    <CheckRow title="An easy puzzle" sub="Not started" onClick={noop} />
                  </OutlineList>
                </div>
              </It>
              <It label="Settings rows">
                <div className="gal-w340">
                  <OutlineList label="Settings">
                    <SwitchRow
                      icon={<IconEye />}
                      tint="mint"
                      title="Show mistakes"
                      sub="Switch row"
                      checked
                      onChange={noop}
                    />
                    <SwitchRow
                      icon={<IconSound />}
                      tint="sun"
                      title="Sound"
                      sub="Soft ticks and chimes."
                      checked={false}
                      onChange={noop}
                    />
                    <LinkRow icon={<IconBook />} tint="blue" title="How sudoku works" sub="Link row" onClick={noop} />
                    <LinkRow
                      icon={<IconExternal />}
                      tint="pink"
                      title="Send feedback"
                      sub="Opens a form"
                      href="#"
                      external
                    />
                  </OutlineList>
                </div>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Switches and segmented controls"
          note="Switch 52×32 with a 44px tap area; the off track is 3:1 against its row, on is mint. Segmented: 4px inset, segments 44 high; the chosen one is a sun sticker. Arrow keys move the choice."
        >
          {() => (
            <>
              <It label="Off">
                <Switch checked={false} onChange={noop} label="Off example" />
              </It>
              <It label="On">
                <Switch checked onChange={noop} label="On example" />
              </It>
              <It label="Focus">
                <Switch checked onChange={noop} label="Focus example" className="is-focus" />
              </It>
              <It label="Disabled">
                <Switch checked={false} onChange={noop} label="Disabled example" disabled />
              </It>
              <It label="Live">
                <LiveSwitch initial label="Live switch" />
              </It>
              <It label="Segmented">
                <LiveSegmented />
              </It>
              <It label="Option tiles">
                <LiveTiles />
              </It>
            </>
          )}
        </Section>

        <Section
          title="Number keys and tools"
          note="Keys: 5 across + Erase, height 60 (46 on short phones), radius 14, lip 4, digit 24px with “n left” under it. Notes on: violet outline and violet digit, nothing else changes. Done (none left): 35%. Tools: icon + label, 44+ high; on = grape tint."
        >
          {() => (
            <>
              <It label="Rest, pressed (2), done (4)" wide>
                <div className="number-pad gal-w330" role="group" aria-label="Example keys">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={'number-pad-key' + (n === 2 ? ' is-pressed' : n === 4 ? ' is-done' : '')}
                      aria-disabled={n === 4 ? true : undefined}
                    >
                      {n}
                      <small aria-hidden="true">{n === 4 ? 0 : 3} left</small>
                    </button>
                  ))}
                </div>
              </It>
              <It label="Notes mode, and Erase" wide>
                <div
                  className="number-pad number-pad-notes gal-w330"
                  role="group"
                  aria-label="Example keys, notes mode"
                >
                  {[6, 7, 8, 9].map((n) => (
                    <button key={n} type="button" className="number-pad-key">
                      {n}
                    </button>
                  ))}
                  <button type="button" className="number-pad-key number-pad-erase" aria-label="Erase">
                    <IconErase />
                  </button>
                </div>
              </It>
              <It label="Two rows, counts from the board" wide>
                <div className="gal-w330">
                  <NumberPad onDigit={noop} onErase={noop} counts={remainingCounts(midValues())} />
                </div>
              </It>
              <It label="Numbers left off (the Setting)" wide>
                <div className="gal-w330">
                  <NumberPad onDigit={noop} onErase={noop} counts={remainingCounts(midValues())} showCounts={false} />
                </div>
              </It>
              <It label="Tools" wide>
                <div className="gal-w330">
                  <ToolRow
                    items={[
                      { id: 'u', label: 'Undo', icon: <IconUndo />, onClick: noop },
                      { id: 'r', label: 'Redo', icon: <IconRedo />, onClick: noop },
                      { id: 'n', label: 'Notes', icon: <IconNotes />, onClick: noop, pressed: true, tag: 'On' },
                      {
                        id: 'a',
                        label: 'Auto',
                        icon: <IconAuto />,
                        onClick: noop,
                        pressed: false,
                        ariaLabel: 'Auto-notes',
                      },
                      {
                        id: 'h',
                        label: 'Hint',
                        icon: <IconHint />,
                        onClick: noop,
                        tag: '2',
                        ariaLabel: 'Hint, 2 left',
                      },
                    ]}
                  />
                </div>
              </It>
              <It label="Tools, marks style (Corner, Center)" wide>
                <div className="gal-w330">
                  <PlayTools
                    onUndo={noop}
                    onRedo={noop}
                    canRedo={false}
                    noteStyle="marks"
                    mode="corner"
                    onMode={noop}
                    hintsLeft={0}
                    onHint={noop}
                  />
                </div>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Board squares"
          note="Square = (board width − 6) / 9: 40 at 402, 37 at 375. Box lines 2.5px, square lines 1px. Selected: sun fill + 2.5px ring. Row/column/box: tint. Same digit: deeper tint. Wrong: tomato digit on pale tomato, with a nudge. Right: mint. Lesson marks: area tint, key digit (sun), answer (ring), ruled out (grey)."
        >
          {() => (
            <>
              <It label="Given">
                <Square cls="is-given">
                  <D n={5} />
                </Square>
              </It>
              <It label="Yours">
                <Square cls="is-user">
                  <D n={3} />
                </Square>
              </It>
              <It label="Selected">
                <Square cls="is-sel" />
              </It>
              <It label="Row/col/box">
                <Square cls="is-peer" />
              </It>
              <It label="Same digit">
                <Square cls="is-same is-given">
                  <D n={5} />
                </Square>
              </It>
              <It label="Notes">
                <Square cls="">
                  <N ds={[2, 4, 6]} />
                </Square>
              </It>
              <It label="Notes, selected">
                <Square cls="is-sel">
                  <N ds={[2, 4, 6]} />
                </Square>
              </It>
              <It label="Wrong">
                <Square cls="is-user is-wrong" shapes={shapes}>
                  <D n={6} />
                </Square>
              </It>
              <It label="Wrong, selected">
                <Square cls="is-user is-wrong is-sel" shapes={shapes}>
                  <D n={6} />
                </Square>
              </It>
              <It label="Right">
                <Square cls="is-user m-right" shapes={shapes}>
                  <D n={7} />
                </Square>
              </It>
              <It label="Area">
                <Square cls="m-area" />
              </It>
              <It label="Key digit">
                <Square cls="m-key is-given">
                  <D n={1} />
                </Square>
              </It>
              <It label="Answer">
                <Square cls="m-answer">
                  <N ds={[2, 4, 6]} />
                </Square>
              </It>
              <It label="Ruled out">
                <Square cls="m-ruledout">
                  <N ds={[2, 4, 6]} />
                </Square>
              </It>
              <It label="Gap">
                <Square cls="m-gap" />
              </It>
            </>
          )}
        </Section>

        <Section
          title="The board"
          note="The whole board: one Tab stop, arrow keys move between squares. Selected with its row, column and box tinted and the same digit deeper; a wrong digit; full notes. Then corner and center marks, a lesson’s marks, and the Solved picture."
        >
          {() => (
            <>
              <It label="Playing: selected, peers, same digit, wrong, notes" wide>
                <div className="gal-board">
                  <Board
                    values={flashBoard.values}
                    given={GIVEN}
                    notes={flashBoard.notes}
                    wrong={wrongDemo}
                    selected={14}
                    shapes={shapes}
                    label="Example board, playing"
                  />
                </div>
              </It>
              <It label="Corner and center marks" wide>
                <div className="gal-board">
                  <Board
                    values={marksValues}
                    given={GIVEN}
                    corner={cornerDemo}
                    center={centerDemo}
                    selected={null}
                    marks={rightMarks}
                    shapes={shapes}
                    label="Example board, marks"
                  />
                </div>
              </It>
              <It label="Lesson: area (row 1), key digit, answer, ruled out" wide>
                <div className="gal-board">
                  <Board
                    values={lessonValues}
                    given={GIVEN}
                    notes={lessonNotes}
                    marks={lessonMarks}
                    selected={null}
                    label="Example board, lesson"
                  />
                </div>
              </It>
              <It label="Solved (a picture, with the mint wave)" wide>
                <div className="gal-board gal-board-sm">
                  <Board values={SOLN} given={GIVEN} readOnly className="board-wave" label="Solved board" />
                </div>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Learn path"
          note="Nodes 64 (current 80). Done: solid mint tile. Up next: sun tile with a halo. Locked: outline only, muted, lock icon. They differ by fill, size and outline, not color alone."
        >
          {() => (
            <It label="Done, up next, locked">
              <div className="gal-path">
                <PathNode state="done" icon={<IconScan />} name="Scanning" onClick={noop} />
                <PathNode state="now" icon={<IconElim />} name="Elimination" onClick={noop} />
                <PathNode state="open" icon={<IconScan />} name="Corner marks" onClick={noop} />
                <PathNode state="lock" icon={null} name="Naked singles" />
              </div>
            </It>
          )}
        </Section>

        <Section
          title="Progress"
          note="Bars are mint on the line color, 8px (10 on Paused). Step bars: done mint, now sun (Learn) or grape (a lesson’s questions)."
        >
          {() => (
            <>
              <It label="Bar, 57%" wide>
                <div className="gal-w300">
                  <ProgressBar value={4} max={7} label="Level 1" valueText="4 of 7 skills" />
                </div>
              </It>
              <It label="Bar, large (Paused)" wide>
                <div className="gal-w300">
                  <ProgressBar value={40} label="Puzzle progress" size="lg" />
                </div>
              </It>
              <It label="Steps, sun" wide>
                <div className="gal-w300">
                  <StepBar total={7} done={4} label="Level 1" />
                </div>
              </It>
              <It label="Steps, grape" wide>
                <div className="gal-w300">
                  <StepBar total={6} done={2} tone="grape" label="Questions" />
                </div>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Answer panels, hints, toast, dialog"
          note="Panels rise 360ms over the bottom of the board: mint = right, tang = not quite; ink text, an ink focus ring, Pip inside the top right. Hints sit beside the board with the next rung’s button. Toast: ink pill with a sun icon sticker, 2.6s, above the tab pill. Dialog: a 28-radius sheet with Pip, buttons stacked full width, Escape and tapping outside close it, focus stays inside."
        >
          {() => (
            <>
              <It label="Right panel" wide>
                <div className="gal-w360">
                  <AnswerPanel
                    tone="right"
                    title="Right! Spot on."
                    placement="inline"
                    actions={[{ label: 'Next question', onClick: noop }]}
                  >
                    Row 1 needs a 1, and this is the only square in it with a 1 note.
                  </AnswerPanel>
                </div>
              </It>
              <It label="Not quite panel" wide>
                <div className="gal-w360">
                  <AnswerPanel
                    tone="wrong"
                    title="Not quite"
                    placement="inline"
                    actions={[
                      { label: 'Try again', onClick: noop },
                      { label: 'Show me', onClick: noop },
                    ]}
                  >
                    Look for a digit with only one possible square in a row, column or box.
                  </AnswerPanel>
                </div>
              </It>
              <It label="Hint, resting" wide>
                <div className="gal-w360">
                  <HintRow onNext={noop} />
                </div>
              </It>
              <It label="Hint, rung 2" wide>
                <div className="gal-w360">
                  <HintRow
                    text="Look only inside row 1. Which square there still has a 1 note?"
                    next="Show me"
                    onNext={noop}
                  />
                </div>
              </It>
              <It label="Toast">
                <Toast placement="inline" message="Code copied. Paste it somewhere safe." />
              </It>
              <It label="Dialog">
                <Dialog
                  open
                  placement="inline"
                  title="Start a new puzzle?"
                  onClose={noop}
                  actions={[
                    { label: 'Keep playing', onClick: noop },
                    { label: 'Yes, new puzzle', onClick: noop },
                  ]}
                >
                  <p>Your Easy puzzle is about 40% done.</p>
                </Dialog>
              </It>
              <It label="The real ones">
                <div className="gal-row">
                  <ToastButton />
                  <DialogButton />
                </div>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Pip"
          note="Small companion 32–96 (lessons, hints, coach, lists, dialogs); big 100–250 (Welcome, intro, Solved, Mastered, Paused, Error). Always standing on a line: the shadow sits on the baseline below it. Below 56 the brows go and the arms shorten. Motion off shows still poses."
        >
          {() => (
            <>
              {(
                [
                  ['idle', 44],
                  ['thinking', 52],
                  ['pointing', 64],
                  ['oops', 76],
                  ['cheering', 110],
                  ['sleeping', 130],
                ] as [PipPose, number][]
              ).map(([p, s]) => (
                <It key={p} label={`${p}, ${s}`}>
                  <div className="gal-floor">
                    <Pip pose={p} size={s} />
                  </div>
                </It>
              ))}
              {[32, 44, 56, 72, 96].map((s) => (
                <It key={s} label={`${s}px`}>
                  <div className="gal-floor">
                    <Pip pose="idle" size={s} />
                  </div>
                </It>
              ))}
              <It label="Three-quarter, 96">
                <div className="gal-floor">
                  <Pip pose="idle" view="34" size={96} />
                </div>
              </It>
              <It label="Flipped, pointing, 96">
                <div className="gal-floor">
                  <Pip pose="pointing" flip size={96} />
                </div>
              </It>
              {PIP_POSES.map((p) => (
                <It key={'big-' + p} label={`${p}, 200`}>
                  <div className="gal-floor">
                    <Pip pose={p} size={200} />
                  </div>
                </It>
              ))}
            </>
          )}
        </Section>

        <section className="gal-sec" aria-labelledby="gal-try">
          <h2 id="gal-try">Try it</h2>
          <p className="gal-note">
            Live: tap a square or Tab to the board and use the arrow keys; tap or type 1–9; a wrong digit turns tomato
            and nudges, a right one pops. Notes, Undo and Erase work. {motion ? '' : 'Motion is off, so nothing moves.'}
          </p>
          <div className="gal-try-row">
            <TryIt shapes={shapes} showCounts={counts} noteStyle={marks ? 'marks' : 'notes'} />
            <div className="gal-try-side">
              <p className="gal-h3">Motion, sound and haptics</p>
              <div className="gal-row">
                <Button
                  size="sm"
                  variant="white"
                  onClick={(e) => {
                    play(e.currentTarget, 'nudge');
                    feedback('wrong');
                  }}
                >
                  Shake
                </Button>
                <Button
                  size="sm"
                  variant="white"
                  onClick={(e) => {
                    play(e.currentTarget, 'pop');
                    feedback('place');
                  }}
                >
                  Pop
                </Button>
                <Button
                  size="sm"
                  variant="white"
                  onClick={() => {
                    feedback('right');
                  }}
                >
                  Right
                </Button>
                <Button
                  size="sm"
                  variant="white"
                  onClick={() => {
                    feedback('solved');
                  }}
                >
                  Solved
                </Button>
                <Button
                  size="sm"
                  variant="white"
                  onClick={() => {
                    feedback('mastered');
                  }}
                >
                  Mastered
                </Button>
              </div>
              <p className="gal-small gal-muted">
                Sound is off by default (switch it on at the top). Haptics need a phone that vibrates.
              </p>
              <p className="gal-h3">Pip, every pose</p>
              <PipPicker />
              <p className="gal-h3">Shapes</p>
              <p className="gal-small gal-muted">
                <IconShapes /> Color-blind shapes add a check to right squares and a warning to wrong ones.
              </p>
            </div>
          </div>
        </section>
      </div>
    </ToastProvider>
  );
}

function PipPicker() {
  const [pose, setPose] = useState<PipPose>('idle');
  return (
    <div className="gal-picker">
      <div className="gal-floor gal-picker-stage">
        <Pip key={pose} pose={pose} size={150} label={`Pip, ${pose}`} />
      </div>
      <Segmented
        label="Pip’s pose"
        value={pose}
        onChange={setPose}
        choices={PIP_POSES.map((p) => ({ value: p, label: (p[0] ?? '').toUpperCase() + p.slice(1) }))}
        className="gal-picker-seg"
      />
    </div>
  );
}
