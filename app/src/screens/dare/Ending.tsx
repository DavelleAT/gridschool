// Two times, one puzzle: who won. Under the solved board, two squares as on Today: theirs, struck out once it's beaten or
// still open when it isn't, and yours. With no one to beat there's only yours.
import { useEffect, useRef, type ReactNode } from 'react';
import { outcome, type Outcome, type Solve } from '../../engine';
import { takeTitleFocus } from '../../shell/focus';
import { useFieldTop } from '../../shell/theme';
import { Board } from '../../ui/board/Board';
import { IconButton } from '../../ui/IconButton';
import { IconClose } from '../../ui/icons';
import { Stage } from '../../ui/stage/Stage';
import { useWin } from '../../ui/stage/useWin';
import { endWords, hintWords, leftName, rightName, timeOf, timeWords, winWords } from './dareModel';
import { Name } from './Name';
import './dare.css';

interface Props {
  given: readonly number[];
  /** left out: it hasn't been solved here yet, so the board gives nothing away */
  solution?: readonly number[] | undefined;
  /** the last square, for the win to spread from */
  last: number;
  /** null: only yours */
  left: Solve | null;
  right: Solve;
  /** the right one is yours (not in a reply someone else opens) */
  mine?: boolean;
  /** the name asked for, in the place of You */
  slot?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}
export function Ending({ given, solution, last, left, right, mine = true, slot, onClose, children }: Props) {
  useEffect(takeTitleFocus, []);
  useFieldTop();
  const pair = left && { left, right, mine };
  const o = left ? outcome(right, left) : null;
  const title = pair && o ? winWords(pair, o) : null;
  return (
    <Stage className={'end is-solved' + (pair ? '' : ' is-alone')}>
      <div className="ui-stage-top">
        <IconButton label="Close" onClick={onClose}>
          <IconClose />
        </IconButton>
      </div>
      {solution ? (
        <WinBoard given={given} solution={solution} last={last} />
      ) : (
        <>
          <div className="stage-flood" />
          <Board values={given} given={given.map(Boolean)} readOnly label="The puzzle" />
        </>
      )}
      <div className="end-under">
        <h1 id="screen-title" className="end-title" tabIndex={-1}>
          <span className="sr-only">
            {pair && o ? endWords(pair, o) : `Solved in ${[timeWords(right.secs), hintWords(right)].join(' ').trim()}`}
          </span>
          {title ? (
            <span aria-hidden="true">
              <Name name={title.name} />
              {title.rest}
            </span>
          ) : null}
        </h1>
        <div className="end-tiles">
          {pair && o ? <Tile kind={LEFT[mine ? 'yours' : 'others'][o]} name={leftName(pair)} s={pair.left} /> : null}
          <Tile
            kind={o ? RIGHT[mine ? 'yours' : 'others'][o] : 'plain'}
            s={right}
            name={pair ? rightName(pair) : ''}
            slot={slot}
            last
          />
        </div>
        <div className="end-foot">{children}</div>
      </div>
    </Stage>
  );
}

type Kind = 'open' | 'beaten' | 'done' | 'plain';
/** By how the right one did. Yours: theirs is a square you closed, or one that's still open. Two others': only who won. */
const LEFT: Record<'yours' | 'others', Record<Outcome, Kind>> = {
  yours: { win: 'beaten', lose: 'open', tie: 'done', none: 'open' },
  others: { win: 'plain', lose: 'done', tie: 'done', none: 'plain' },
};
const RIGHT: Record<'yours' | 'others', Record<Outcome, Kind>> = {
  yours: { win: 'done', lose: 'plain', tie: 'done', none: 'plain' },
  others: { win: 'done', lose: 'plain', tie: 'done', none: 'plain' },
};

function WinBoard({ given, solution, last }: { given: readonly number[]; solution: readonly number[]; last: number }) {
  const board = useRef<HTMLDivElement>(null);
  const win = useWin(board, solution, given.map(Boolean), last);
  return (
    <>
      <div className="stage-flood" style={win.spread} />
      <Board ref={board} {...win.board} />
    </>
  );
}
function Tile({
  kind,
  name,
  s,
  slot,
  last = false,
}: {
  kind: Kind;
  name: string;
  s: Solve;
  slot?: ReactNode;
  last?: boolean;
}) {
  const time = timeOf(s.secs);
  return (
    <div className={`end-tile is-${kind}${last ? ' is-last' : ''}`}>
      <b
        className="end-time"
        aria-hidden="true"
        data-long={time.length === 5 || undefined}
        data-hours={time.length > 5 || undefined}
      >
        {time}
      </b>
      {/* the title has said all of it */}
      {slot ?? (
        <span className="end-name" aria-hidden="true">
          <Name name={name} />
        </span>
      )}
      {s.hints ? <small aria-hidden="true">{hintWords(s)}</small> : null}
    </div>
  );
}
