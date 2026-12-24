// The shared pieces, shown: open the app with ?ui (dev: http://localhost:5173/gridschool/?ui).
// Every piece in every state, light (left) and dark (right), side by side on laptops and stacked on phones. The top
// bar switches the page's theme, motion, color-blind shapes and note style; ?theme=dark and ?motion=off set them from
// the address (the screen tests use that). "Try it", at the end, is a live board.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { GROUPS, ORDER, T } from '../engine';
import type { ScreenId } from '../shell/router';
import { AnswerPanel, HintRow } from '../ui/AnswerPanel';
import { Board, type BoardFlash } from '../ui/board/Board';
import { parseGrid, remainingCounts, toggleNote, type CellMark } from '../ui/board/boardLogic';
import { NumberPad } from '../ui/board/NumberPad';
import { PlayTools, ToolRow, type NoteMode } from '../ui/board/Tools';
import { Button } from '../ui/Button';
import { Banner, Card, CoachCard, FinishedCard, HeroCard, StickerCard } from '../ui/Card';
import { Chip, TextLink } from '../ui/Chip';
import { Dialog } from '../ui/Dialog';
import { feedback } from '../ui/feedback';
import { setHapticsEnabled } from '../ui/haptics';
import { IconButton } from '../ui/IconButton';
import * as Icons from '../ui/icons';
import { play, setAppMotion, useMotionOn } from '../ui/motion';
import { LevelRow, Parts, ProgressBar, StepMarkers } from '../ui/Progress';
import { CheckRow, LinkRow, OutlineList, SwitchRow } from '../ui/Rows';
import { BrandTop, ScreenHeader, StageTop } from '../ui/ScreenHeader';
import { SkillPic } from '../ui/SkillPic';
import { setSoundEnabled } from '../ui/sound';
import { OptionTiles, Segmented, Switch } from '../ui/Switch';
import { TabBar } from '../ui/TabBar';
import { Toast, ToastProvider } from '../ui/Toast';
import { useToast } from '../ui/useToast';
import './UiGallery.css';

const {
  IconAuto,
  IconBack,
  IconClose,
  IconCopy,
  IconErase,
  IconGear,
  IconHint,
  IconNotes,
  IconOffline,
  IconRedo,
  IconUndo,
} = Icons;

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
      variant="quiet"
      onClick={() => {
        toast('Backup code copied.');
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
        variant="quiet"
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
          { label: 'Yes, new puzzle', destructive: true, onClick: close },
        ]}
      >
        <p>Your Easy puzzle will be gone.</p>
      </Dialog>
    </>
  );
}

function LiveTabs() {
  const [at, setAt] = useState<ScreenId>('today');
  return <TabBar current={at} placement="inline" label="Example tabs" onPick={setAt} />;
}
function LiveRow() {
  const [on, setOn] = useState(true);
  return <SwitchRow title="Coach" sub="Hints during a puzzle" checked={on} onChange={setOn} />;
}
/** The three ways a page's squares arrive; the button plays them again. */
function Arrivals() {
  const [run, setRun] = useState(0);
  return (
    <div className="gal-arrive">
      <div className="gal-arrive-set" key={run}>
        {(['row', 'box', 'col'] as const).map((way) => (
          <div key={way} className="gal-arrive-one" data-way={way}>
            {Array.from({ length: 9 }, (_, k) => (
              <i
                key={k}
                className={`enter-${way}`}
                style={{ '--k': way === 'col' ? Math.floor(k / 3) : way === 'row' ? k % 3 : k } as CSSProperties}
              />
            ))}
          </div>
        ))}
      </div>
      <Button
        size="sm"
        variant="quiet"
        onClick={() => {
          setRun((r) => r + 1);
        }}
      >
        Play again
      </Button>
    </div>
  );
}

// ---------- the live board: select, type or tap, notes, wrong digits nudge ----------
function TryIt({ shapes, noteStyle }: { shapes: boolean; noteStyle: 'notes' | 'marks' }) {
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
      <NumberPad onDigit={digit} onErase={erase} counts={counts} showCounts={false} notesMode={mode !== 'off'} />
    </div>
  );
}

// ---------- the page ----------
export default function UiGallery() {
  const params = new URLSearchParams(window.location.search);
  const [theme, setTheme] = useState<'light' | 'dark'>(params.get('theme') === 'dark' ? 'dark' : 'light');
  const motion = useMotionOn();
  const [shapes, setShapes] = useState(params.has('shapes'));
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
            Every shared piece, light on the left and dark on the right. Green is seen or done. Pink is open: what comes
            next. Squares are sudoku; round things are for your thumb.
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
              <Switch checked={marks} onChange={setMarks} label="Corner and center notes" />
              Corner and center notes
            </label>
            <label className="gal-toggle">
              <Switch checked={sound} onChange={setSound} label="Sound" />
              Sound
            </label>
          </div>
        </header>

        <Section
          title="Buttons"
          note="60 high (52 on short phones), corners 22. Pressed: shrinks to .97 at once and springs back. Pink is what comes next: one a screen. Quiet for the second choice, outlined for anything you can’t take back."
        >
          {() => (
            <>
              <It label="Main">
                <Button className="gal-w200">Start puzzle</Button>
              </It>
              <It label="Main, pressed">
                <Button className="gal-w200 is-pressed">Start puzzle</Button>
              </It>
              <It label="Focus">
                <Button className="gal-w200 is-focus">Start puzzle</Button>
              </It>
              <It label="Can’t be pressed">
                <Button className="gal-w200" disabled>
                  Start puzzle
                </Button>
              </It>
              <It label="Quiet">
                <Button className="gal-w200" variant="quiet">
                  Skip
                </Button>
              </It>
              <It label="Outlined">
                <Button className="gal-w200" variant="line">
                  Leave puzzle
                </Button>
              </It>
              <It label="Small, 44 high">
                <Button size="sm">Practice</Button>
              </It>
              <It label="Small, quiet, with an icon">
                <Button size="sm" variant="quiet" icon={<IconCopy />}>
                  Copy
                </Button>
              </It>
              <It label="Text button">
                <button type="button" className="ui-word-btn">
                  Skip
                </button>
              </It>
              <It label="Link">
                <TextLink onClick={noop}>Settings</TextLink>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Icon buttons and icons"
          note="48 across, round, 26 icon. Pressed: shrinks to .86. Icons are drawn on a 24 box with a 2.4 line and round ends."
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
              <It label="Every icon" wide>
                <div className="gal-icons">
                  {Object.entries(Icons).map(([name, Icon]) => (
                    <Icon key={name} />
                  ))}
                </div>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Headers"
          note="Today has the brand and the gear on green. Learn and Play have a big title, a page you go into has Back and a smaller one, a lesson has Close and its step markers."
        >
          {() => (
            <>
              <It label="Today" wide>
                <div className="ui-field gal-field gal-w360">
                  <BrandTop>
                    <IconButton label="Settings" onClick={noop}>
                      <IconGear />
                    </IconButton>
                  </BrandTop>
                </div>
              </It>
              <It label="Welcome" wide>
                <div className="ui-field gal-field gal-w360">
                  <BrandTop mark />
                </div>
              </It>
              <It label="A lesson" wide>
                <div className="ui-field gal-field gal-w360">
                  <StageTop
                    leading={
                      <IconButton label="Close" onClick={noop}>
                        <IconClose />
                      </IconButton>
                    }
                  >
                    <StepMarkers steps={['done', 'done', 'now', 'later', 'later', 'later']} label="Step 3 of 6" />
                  </StageTop>
                </div>
              </It>
              <It label="A page" wide>
                <div className="gal-w360 gal-headings">
                  <ScreenHeader title="Learn" />
                </div>
              </It>
              <It label="A page you go into" wide>
                <div className="gal-w360 gal-headings">
                  <ScreenHeader
                    title="Settings"
                    leading={
                      <IconButton label="Back" onClick={noop}>
                        <IconBack />
                      </IconButton>
                    }
                  />
                </div>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Tab bar"
          note="Glass, floating, the same at every size. Today is a row, Learn a box, Play a column. Tap one: the green square slides over and that icon’s squares arrive."
        >
          {() => (
            <It label="Tap a tab">
              <LiveTabs />
            </It>
          )}
        </Section>

        <Section title="Rows" note="60 high at least, a thin line under each. The whole row is the button.">
          {() => (
            <>
              <It label="Settings" wide>
                <div className="gal-w360">
                  <OutlineList label="Settings">
                    <LiveRow />
                    <SwitchRow title="Auto-notes" checked={false} onChange={noop} disabled />
                    <LinkRow title="How sudoku works" onClick={noop} />
                    <LinkRow title="Send feedback" href="#" external />
                  </OutlineList>
                </div>
              </It>
              <It label="Today’s list" wide>
                <div className="gal-w360">
                  <OutlineList label="Today’s list">
                    <CheckRow title="Elimination" sub="Practice" onClick={noop} />
                    <CheckRow title="Keep sharp" sub="Done" done onClick={noop} />
                  </OutlineList>
                </div>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Switches and choices"
          note="The switch’s square and the chosen side’s cover both slide. Arrow keys move the choice; the words don’t change weight, so nothing shifts."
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
              <It label="Can’t be changed">
                <Switch checked={false} onChange={noop} label="Disabled example" disabled />
              </It>
              <It label="Live">
                <LiveSwitch initial label="Live switch" />
              </It>
              <It label="One of three">
                <LiveSegmented />
              </It>
              <It label="Tiles">
                <LiveTiles />
              </It>
            </>
          )}
        </Section>

        <Section
          title="Steps and progress"
          note="Done is filled, now is pink, later is faint, a miss is outlined: four shapes, not only four colors. Three squares show a skill’s Watch, Practice and Use it."
        >
          {() => (
            <>
              <It label="A lesson’s steps, on green" wide>
                <div className="ui-field gal-field gal-w360">
                  <StepMarkers steps={['done', 'missed', 'done', 'now', 'later', 'later']} label="Question 4 of 6" />
                </div>
              </It>
              <It label="A level, 3 of 7 mastered" wide>
                <div className="gal-w300">
                  <LevelRow total={7} done={3} label="3 of 7 mastered" />
                </div>
              </It>
              <It label="A skill’s three parts" wide>
                <Parts
                  parts={[
                    { name: 'Watch', state: 'done' },
                    { name: 'Practice', state: 'now' },
                    { name: 'Use it', state: 'later' },
                  ]}
                />
              </It>
              <It label="A bar" wide>
                <div className="gal-w300">
                  <ProgressBar value={4} max={7} label="Progress example" valueText="4 of 7" />
                </div>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Skill pictures"
          note="One picture a skill, the same on Today, Learn and Play. Learn gets deeper: one tone a level."
        >
          {() => (
            <div className="gal-skills">
              {GROUPS.flatMap(([, , skills], lv) =>
                skills.map((t) => (
                  <span
                    key={t}
                    className="gal-skill"
                    style={
                      { '--tile': `var(--d${String(lv + 1)})`, '--on': `var(--d${String(lv + 1)}i)` } as CSSProperties
                    }
                  >
                    <SkillPic t={t} />
                    {T[t]?.name}
                  </span>
                )),
              )}
              <span
                className="gal-skill"
                style={{ '--tile': 'var(--open)', '--on': 'var(--open-ink)' } as CSSProperties}
              >
                <SkillPic t="check" />
                Check
              </span>
            </div>
          )}
        </Section>

        <Section
          title="Sheets, dialogs and toasts"
          note="A sheet rises from the bottom edge, corners 30. The answer that loses something waits .6 seconds, so a double tap can’t reach it. Escape and tapping outside close it. A toast stays 2.6 seconds."
        >
          {() => (
            <>
              <It label="A sheet">
                <Dialog
                  open
                  placement="inline"
                  title="Start a new puzzle?"
                  onClose={noop}
                  actions={[
                    { label: 'Keep playing', onClick: noop },
                    { label: 'Yes, new puzzle', destructive: true, onClick: noop },
                  ]}
                >
                  <p>Your Easy puzzle will be gone.</p>
                </Dialog>
              </It>
              <It label="A toast">
                <Toast placement="inline" message="Backup code copied." />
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
          title="Page motion"
          note="A page’s squares arrive the way that place sees: along a row, as a box, down a column. With motion off they only fade."
        >
          {() => (
            <It label="Row, box, column" wide>
              <Arrivals />
            </It>
          )}
        </Section>

        <Section
          title="Answers and cards"
          note="Older layouts in the new colors. They stay until the lesson, Today and Learn rounds replace them."
        >
          {() => (
            <>
              <It label="Right" wide>
                <div className="gal-w360">
                  <AnswerPanel
                    tone="right"
                    title="Right."
                    placement="inline"
                    actions={[{ label: 'Next', onClick: noop }]}
                  >
                    Row 1 needs a 1, and this is the only square in it with a 1 note.
                  </AnswerPanel>
                </div>
              </It>
              <It label="Wrong" wide>
                <div className="gal-w360">
                  <AnswerPanel
                    tone="wrong"
                    title="Not that square."
                    placement="inline"
                    actions={[
                      { label: 'Try again', onClick: noop },
                      { label: 'Show me', variant: 'quiet', onClick: noop },
                    ]}
                  >
                    This row already has a 1.
                  </AnswerPanel>
                </div>
              </It>
              <It label="Hint" wide>
                <div className="gal-w360">
                  <HintRow
                    text="Look only inside row 1. Which square there still has a 1 note?"
                    next="Show me"
                    onNext={noop}
                  />
                </div>
              </It>
              <It label="Next skill">
                <div className="gal-w340">
                  <HeroCard
                    glyph={<SkillPic t={ORDER[2] ?? 'check'} />}
                    kicker="Basics"
                    name="Elimination"
                    done={1}
                    total={3}
                    action="Practice"
                    onClick={noop}
                  />
                </div>
              </It>
              <It label="Seen, open">
                <div className="gal-w340 gal-stack">
                  <StickerCard>Mastered</StickerCard>
                  <StickerCard tone="open">Next</StickerCard>
                </div>
              </It>
              <It label="Plain card">
                <Card className="gal-plain">
                  <p className="gal-h3">Card</p>
                  <p className="gal-small gal-muted">Flat, square corners</p>
                </Card>
              </It>
              <It label="Coach">
                <div className="gal-w340">
                  <CoachCard line="Row 4 has only one place for a 7." action={{ label: 'Show me', onClick: noop }} />
                </div>
              </It>
              <It label="Finished">
                <div className="gal-w340">
                  <FinishedCard counts title="Solved" line="4 minutes, no hints." />
                </div>
              </It>
              <It label="Notice">
                <div className="gal-w340">
                  <Banner icon={<IconOffline />}>
                    <b>You’re offline.</b> Lessons and puzzles still work.
                  </Banner>
                </div>
              </It>
              <It label="Chips">
                <div className="gal-row">
                  <Chip>Easy</Chip>
                  <Chip tone="open">Tip</Chip>
                  <Chip tone="seen">Done</Chip>
                </div>
              </It>
            </>
          )}
        </Section>

        <Section
          title="Number keys and tools"
          note="Keys: 60 high (46 on short phones), corners 18; pressed, they shrink to .9 and turn light green. While you write notes the keys are outlined and their numbers small. A tool that’s on is ink. Pad C comes with the puzzle round."
        >
          {() => (
            <>
              <It label="Rest, pressed (2), finished (4)" wide>
                <div className="number-pad gal-w330" role="group" aria-label="Example keys">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={'number-pad-key' + (n === 2 ? ' is-pressed' : n === 4 ? ' is-done' : '')}
                      aria-disabled={n === 4 ? true : undefined}
                    >
                      {n}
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
              <It label="Two rows" wide>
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
              <It label="Tools, corner and center notes" wide>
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
          note="Pink with a ring is the square you picked. Light green is a row, column or box being looked along. A wrong number flips to ink; a right one turns green. The board’s own round comes next."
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
              <It label="Same number">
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
              <It label="Marked number">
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

        <Section title="The board" note="One Tab stop; arrow keys move between squares.">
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
              <It label="Corner and center notes" wide>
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
              <It label="Lesson: area (row 1), marked number, answer, ruled out" wide>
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
              <It label="Solved, with the green wave" wide>
                <div className="gal-board gal-board-sm">
                  <Board values={SOLN} given={GIVEN} readOnly className="board-wave" label="Solved board" />
                </div>
              </It>
            </>
          )}
        </Section>

        <section className="gal-sec" aria-labelledby="gal-try">
          <h2 id="gal-try">Try it</h2>
          <p className="gal-note">
            Live: tap a square or Tab to the board and use the arrow keys; tap or type 1 to 9. Notes, Undo and Erase
            work. {motion ? '' : 'Motion is off, so nothing moves.'}
          </p>
          <div className="gal-try-row">
            <TryIt shapes={shapes} noteStyle={marks ? 'marks' : 'notes'} />
            <div className="gal-try-side">
              <p className="gal-h3">Motion, sound and haptics</p>
              <div className="gal-row">
                <Button
                  size="sm"
                  variant="quiet"
                  onClick={(e) => {
                    play(e.currentTarget, 'nudge');
                    feedback('wrong');
                  }}
                >
                  Shake
                </Button>
                <Button
                  size="sm"
                  variant="quiet"
                  onClick={(e) => {
                    play(e.currentTarget, 'pop');
                    feedback('place');
                  }}
                >
                  Pop
                </Button>
                <Button
                  size="sm"
                  variant="quiet"
                  onClick={() => {
                    feedback('right');
                  }}
                >
                  Right
                </Button>
                <Button
                  size="sm"
                  variant="quiet"
                  onClick={() => {
                    feedback('solved');
                  }}
                >
                  Solved
                </Button>
                <Button
                  size="sm"
                  variant="quiet"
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
            </div>
          </div>
        </section>
      </div>
    </ToastProvider>
  );
}
