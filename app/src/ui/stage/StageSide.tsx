// Under a puzzle's board: the line of words, then the number pad. The words shrink a little to fit their line. When they
// still don't fit, or they come with an answer to give, they take the pad's place until they're closed: never the
// board's, which is what they're about.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../Button';

export interface VoiceAction {
  label: string;
  onClick: () => void;
}

export interface StageSideProps {
  /** The words ('' for none). */
  words: string;
  /** A text button beside the words ("Why is this number here?"). */
  link?: VoiceAction | null | undefined;
  /** The words ask something: they take the pad's place, with these answers, the main one last. */
  ask?: readonly VoiceAction[] | null | undefined;
  /** The long words that have been read and closed; the screen keeps them, so a tap on the board or a pause doesn't open
   *  them again. */
  read: string;
  onRead: (words: string) => void;
  /** What the main button does while long words cover the pad (the next hint); without it there's only Close. */
  next?: VoiceAction | null | undefined;
  /** The pad. */
  children: ReactNode;
}

const SMALLEST = 15;
/** Shrinks el's words, a pixel at a time, until they fit; false when they don't even at the smallest size. */
function fit(el: HTMLElement): boolean {
  el.style.fontSize = '';
  let size = parseFloat(getComputedStyle(el).fontSize) || SMALLEST;
  while (el.scrollHeight > el.clientHeight + 1 && size > SMALLEST) {
    size = Math.max(SMALLEST, size - 1);
    el.style.fontSize = `${String(size)}px`;
  }
  return el.scrollHeight <= el.clientHeight + 1;
}

export function StageSide({ words, link, ask, read, onRead, next, children }: StageSideProps) {
  const line = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const pad = useRef<HTMLDivElement>(null);
  const [long, setLong] = useState(false);
  // the words closed: the pad is back, and they can be opened again
  const closed = !!words && read === words;
  const open = !!ask || (long && !closed);
  const reopen = long && closed;

  useLayoutEffect(() => {
    const el = line.current;
    // only the words themselves are measured, not the link that stands in for them
    if (!el || reopen) return;
    // a measure that comes late (the fonts, a resize) would find other words here, or the link
    let over = false;
    const measure = () => {
      if (!over) setLong(!!words && !fit(el));
    };
    measure();
    void (document.fonts as FontFaceSet | undefined)?.ready.then(measure);
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    watch?.observe(el);
    return () => {
      over = true;
      watch?.disconnect();
    };
  }, [words, link?.label, reopen]);

  // the keys go quiet under the words, so a key that had focus hands it over, and gets it back
  const from = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const at = document.activeElement;
    if (open) {
      if (at instanceof HTMLElement && pad.current?.contains(at)) {
        from.current = at;
        panel.current?.focus({ preventScroll: true });
      }
    } else {
      if (from.current?.isConnected && (at === document.body || at === null))
        from.current.focus({ preventScroll: true });
      from.current = null;
    }
  }, [open]);

  const said = reopen ? '' : words;
  const beside = reopen
    ? {
        label: 'Read it again',
        onClick: () => {
          onRead('');
        },
      }
    : link;
  const acts: readonly VoiceAction[] = ask ?? [
    {
      label: 'Close',
      onClick: () => {
        onRead(words);
      },
    },
    ...(next ? [next] : []),
  ];
  return (
    <div className="stage-side">
      <div className="stage-voice" ref={line} aria-hidden={open ? true : undefined}>
        <div className="stage-voice-in">
          {said ? <p>{said}</p> : null}
          {beside && !open ? (
            <button type="button" className="stage-voice-link" onClick={beside.onClick}>
              {beside.label}
            </button>
          ) : null}
        </div>
      </div>
      <div className="stage-pad" ref={pad} inert={open}>
        {children}
      </div>
      {open ? (
        <div className="stage-words" ref={panel} role="group" aria-label="Coach" tabIndex={-1}>
          <p className="stage-words-text">{words}</p>
          <div className={'stage-words-acts' + (acts.length === 1 ? ' is-one' : '')}>
            {acts.map((a, k) => (
              <Button
                key={a.label}
                variant={acts.length > 1 && k === acts.length - 1 ? 'main' : 'quiet'}
                onClick={a.onClick}
              >
                {a.label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
