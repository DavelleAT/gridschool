// A puzzle's link, #/from/<code>: the whole puzzle, its level, and one button. A link can be from anywhere, so its numbers
// are checked as a damaged save's are, and nothing is started or saved until Play this puzzle. It then joins the ones left
// open on Play, and ends none of them.
import { useEffect, useMemo, useState } from 'react';
import { oneAnswer, readBoard, readPuzzleCode, rememberPuzzle, runSliced, type Board as Numbers } from '../engine';
import { readExtra, useSave, useSaveStatus } from '../save';
import { takeTitleFocus } from '../shell/focus';
import { useRoute } from '../shell/router';
import { useFieldTop } from '../shell/theme';
import { Board } from '../ui/board/Board';
import { Button, LinkButton } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { IconClose } from '../ui/icons';
import { StageTop } from '../ui/ScreenHeader';
import { Stage } from '../ui/stage/Stage';
import { introHref, playHref, welcomeHref } from './links';
import { CANT_EXPLAIN, levelWords } from './play/extraPuzzle';
import { useStartExtra } from './play/useStartExtra';
import './FromScreen.css';

/** A code as it arrives: a message can leave a mark after it. */
const codeOf = (part: string | undefined): string => (part ?? '').replace(/[^\w-]+$/, '');

export default function FromScreen() {
  const { rest } = useRoute();
  const code = codeOf(rest[0]);
  const text = useMemo(() => readPuzzleCode(code), [code]);
  const [checked, setChecked] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!text) return;
    const stop = new AbortController();
    const given = readBoard(text);
    void runSliced(oneAnswer(given), { signal: stop.signal }).then((solution) => {
      if (stop.signal.aborted) return;
      if (solution) rememberPuzzle(text, { given, solution });
      setChecked({ text, ok: !!solution });
    });
    return () => {
      stop.abort();
    };
  }, [text]);
  if (!text) return <Broken />;
  // a few milliseconds
  if (checked?.text !== text) return <Stage className="from">{null}</Stage>;
  return checked.ok ? <Whole key={code} code={code} given={readBoard(text)} /> : <Broken />;
}

const useHome = (): string => (useSave((s) => s.app.welcomed) ? playHref() : welcomeHref());

function Leave() {
  const home = useHome();
  return (
    <StageTop
      leading={
        <IconButton label="Close" href={home}>
          <IconClose />
        </IconButton>
      }
    />
  );
}

function Whole({ code, given }: { code: string; given: Numbers }) {
  useFieldTop();
  useEffect(takeTitleFocus, []);
  const { canSave } = useSaveStatus();
  const knows = useSave((s) => s.app.welcomed);
  const here = readExtra(
    useSave((s) => s),
    code,
  );
  const level = useMemo(() => levelWords(given), [given]);
  const { start, asking } = useStartExtra();
  return (
    <Stage className={level ? 'from' : 'from has-note'}>
      <div className="from-top ui-field">
        <Leave />
        <h1 id="screen-title" className="from-title" tabIndex={-1}>
          Someone sent you {level ?? 'a puzzle'}
        </h1>
      </div>
      <Board values={given} given={given.map(Boolean)} readOnly label="The puzzle" />
      <div className="from-foot">
        {level ? null : <p>{CANT_EXPLAIN}</p>}
        <Button
          disabled={!canSave}
          onClick={() => {
            start({ name: code, kind: 'sent', replace: true });
          }}
        >
          {here && !here.game?.data.finished ? 'Keep playing' : 'Play this puzzle'}
        </Button>
        {/* someone who has never opened Gridschool may not know the rules */}
        {knows ? null : (
          <LinkButton variant="quiet" href={introHref(1)}>
            Learn how sudoku works
          </LinkButton>
        )}
      </div>
      {asking}
    </Stage>
  );
}

function Broken() {
  useEffect(takeTitleFocus, []);
  const home = useHome();
  return (
    <Stage className="from is-broken">
      <div className="from-top">
        <Leave />
      </div>
      <div className="from-broken">
        <h1 id="screen-title" className="from-title" tabIndex={-1}>
          This link doesn’t work
        </h1>
        <p>Ask for it again, or copy all of it.</p>
      </div>
      <div className="from-foot">
        <LinkButton href={home}>{home === playHref() ? 'Go to Play' : 'Open Gridschool'}</LinkButton>
      </div>
    </Stage>
  );
}
