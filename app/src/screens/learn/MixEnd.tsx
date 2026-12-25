// The mix's ending: the screen fills up green. The round's six squares grow into rows: the skills you got on the green, and
// under the line the ones to work on, each a tap to Spot. Spot's close comes back here (closeLesson). It stays until
// it's left for another screen; after that the mix opens on a new round.
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { mixResult, type MixRound, type Technique } from '../../engine';
import { getSaveStore, leaveMixRound, useSaveActions } from '../../save';
import { takeTitleFocus } from '../../shell/focus';
import { closeTo, getRoute } from '../../shell/router';
import { useFieldTop } from '../../shell/theme';
import { Button } from '../../ui/Button';
import { guardDoubleTap } from '../../ui/guard';
import { IconChevron } from '../../ui/icons';
import { easing, motionOn } from '../../ui/motion';
import { StageTop } from '../../ui/ScreenHeader';
import { SkillPic } from '../../ui/SkillPic';
import { Stage } from '../../ui/stage/Stage';
import { OtherTab } from '../OtherTab';
import { keyAttr } from './lessonKeys';
import { lessonHref, nameInText, nameOf, spotEnded, spotName } from './model';
import { CloseLesson } from './TeachParts';
import './MixEnd.css';

const FLY_MS = 620,
  FLY_GAP_MS = 60;
/** Each row starts as its square at the top of the last question, and springs to its place. */
function fly(rows: readonly Element[], from: readonly (DOMRect | undefined)[]): void {
  if (!motionOn()) return;
  rows.forEach((el, k) => {
    const a = from[k],
      b = el.getBoundingClientRect();
    if (!a?.width || !b.width || typeof el.animate !== 'function') return;
    const start = `translate(${String(a.x - b.x)}px, ${String(a.y - b.y)}px) scale(${String(a.width / b.width)}, ${String(a.height / b.height)})`;
    el.animate(
      [
        { transformOrigin: '0 0', transform: start },
        { transformOrigin: '0 0', transform: 'none' },
      ],
      { duration: FLY_MS, delay: k * FLY_GAP_MS, easing: easing('--spring'), fill: 'backwards' },
    );
  });
}

const toToday = () => {
  closeTo('today');
};

export function MixEnd({
  round,
  from,
  readOnly,
  onMore,
}: {
  round: MixRound;
  /** Where the six squares were, when the last question has just closed. */
  from: readonly DOMRect[] | undefined;
  readOnly: boolean;
  /** None when too few skills are left to mix. */
  onMore: (() => void) | null;
}) {
  const { got, miss } = mixResult(round);
  const all = !miss.length;
  const rows = useRef<HTMLUListElement>(null);
  const { update } = useSaveActions();
  useFieldTop(got.length > 0);
  useEffect(takeTitleFocus, []);
  useLayoutEffect(() => {
    if (!from) return;
    fly(
      [...(rows.current?.children ?? [])],
      [...got, ...miss].map((t) => from[round.plan.indexOf(t)]),
    );
    // once, as it opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(
    () => () => {
      // to one of its skills and back is still this ending
      const { screen, rest } = getRoute();
      if (screen !== 'keep' && !(screen === 'learn' && rest.length)) update(leaveMixRound);
    },
    [update],
  );
  const row = (t: Technique, k: number) => {
    const at = { '--k': k } as CSSProperties;
    if (k < got.length)
      return (
        <li key={t} className="mix-end-row is-got" style={at}>
          <span>{nameOf(t)}</span>
          <SkillPic t={t} />
        </li>
      );
    // naked singles leave Spot after two: then its questions are the way to work on it
    const ended = spotEnded(getSaveStore().get(), t);
    return (
      <li key={t} className="mix-end-row is-miss" style={at}>
        <a href={lessonHref(t, ended ? 'drill' : 'spot')}>
          <span>{ended ? `Practice ${nameInText(t)}` : spotName(t)}</span>
          <IconChevron />
        </a>
      </li>
    );
  };
  return (
    <Stage className={'mix-end' + (all ? ' is-all' : got.length ? '' : ' is-none')}>
      <StageTop leading={<CloseLesson label="Back to Today" onClick={toToday} />} />
      <OtherTab />
      <h1 id="screen-title" className="sr-only" tabIndex={-1}>
        {`${String(round.got.filter(Boolean).length)} of ${String(round.plan.length)} right first time.`}
      </h1>
      <ul className="mix-end-rows" ref={rows}>
        {[...got, ...miss].map(row)}
      </ul>
      <div className="mix-end-foot">
        {onMore ? (
          <Button
            variant={all ? 'line' : 'quiet'}
            disabled={readOnly}
            onClick={(e) => {
              guardDoubleTap(e);
              onMore();
            }}
          >
            Six more
          </Button>
        ) : null}
        <Button
          variant={all ? 'main' : 'quiet'}
          {...keyAttr('main')}
          onClick={(e) => {
            guardDoubleTap(e);
            toToday();
          }}
        >
          Done
        </Button>
      </div>
    </Stage>
  );
}
