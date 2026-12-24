// The end of a Practice round: a tile for each question (green: right first time; white, its number hollow: not), how
// many, what it takes to move on when it fell short, and the ways on. A level check that passed shows the skills it
// opened in the same place; one that didn't lists its skills, each a way to practice it.
import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { GROUPS, MASTERY_PASS, type Technique } from '../../engine';
import { takeTitleFocus } from '../../shell/focus';
import { useFieldTop } from '../../shell/theme';
import { announce } from '../../ui/announce';
import { StageTop } from '../../ui/ScreenHeader';
import { SkillPic } from '../../ui/SkillPic';
import { IconChevron } from '../../ui/icons';
import { Stage, StageButtons, StageUnder, type StageButton } from '../../ui/stage/Stage';
import { lessonHref, nameInText, nameOf, levelOf } from './model';
import type { RoundEnd as Ended } from './roundEndModel';
import { CloseLesson } from './TeachParts';
import { OtherTab } from '../OtherTab';
import './LessonPlayer.css';
import './RoundEnd.css';

const later = (k: number, more?: CSSProperties) => ({ '--k': k, ...more }) as CSSProperties;

function EndPage({
  art,
  title,
  line = '',
  main,
  other,
  close,
}: {
  art: ReactNode;
  title: string;
  line?: string;
  main: StageButton;
  other: StageButton;
  close?: { label: string; onClick: () => void };
}) {
  useEffect(() => {
    takeTitleFocus();
    // the title is read as it takes the focus; this is the rest
    announce(line);
    // once, as it opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Stage className="round-end">
      <StageTop leading={<CloseLesson {...close} />} />
      {art}
      <StageUnder foot={<StageButtons main={main} other={other} />}>
        <OtherTab />
        <h1 id="screen-title" tabIndex={-1}>
          {title}
        </h1>
        {line ? <p>{line}</p> : null}
      </StageUnder>
    </Stage>
  );
}

export function RoundEnd({
  end,
  skill,
  main,
  other,
}: {
  end: Ended;
  skill: Technique;
  main: StageButton;
  other: StageButton;
}) {
  const { tiles, first, total, state, hinted } = end;
  const line =
    state === 'mastered'
      ? `You’ve mastered ${nameInText(skill)}.`
      : state === 'again'
        ? `Get ${String(MASTERY_PASS)} ${hinted ? 'without a hint ' : ''}to move on.`
        : '';
  return (
    <EndPage
      title={`${String(first)} of ${String(total)} right first time.`}
      line={line}
      main={main}
      other={other}
      art={
        <div
          className="round-end-tiles"
          role="img"
          aria-label={tiles
            .map((x, i) => `Question ${String(i + 1)}: ${x.right ? 'right' : 'not right'} first time`)
            .join('. ')}
        >
          {tiles.map((x, i) => (
            <span key={i} className={x.right ? undefined : 'is-late'} style={later(i)}>
              {x.n}
            </span>
          ))}
        </div>
      }
    />
  );
}

/** A level check passed: the level it opened. */
export function LevelOpened({
  level,
  ...page
}: {
  level: number;
  main: StageButton;
  other: StageButton;
  close?: { label: string; onClick: () => void };
}) {
  const [name = '', , skills = []] = GROUPS[level] ?? [];
  return (
    <EndPage
      title={`${name} is open.`}
      {...page}
      art={
        <div className={'round-end-tiles is-skills' + (skills.length % 2 ? ' is-odd' : '')} aria-hidden="true">
          {skills.map((t, i) => (
            <span
              key={t}
              className={i ? undefined : 'is-now'}
              style={later(
                i,
                i
                  ? ({
                      '--bg': `var(--d${String(level + 1)})`,
                      '--fg': `var(--d${String(level + 1)}i)`,
                    } as CSSProperties)
                  : {},
              )}
            >
              <SkillPic t={t} />
            </span>
          ))}
        </div>
      }
    />
  );
}

/** A level check that fell short, or that had nothing to open: how each skill went, and a tap to practice it. */
export function CheckedSkills({
  title,
  line,
  skills,
  main,
  other,
  close,
}: {
  title: string;
  line: string;
  skills: readonly { t: Technique; right: readonly boolean[] }[];
  main: StageButton;
  other: StageButton;
  close: { label: string; onClick: () => void };
}) {
  useFieldTop();
  useEffect(() => {
    takeTitleFocus();
    announce(line);
    // once, as it opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const first = skills.findIndex((s) => s.right.includes(false));
  return (
    <Stage className="teach round-end">
      <div className="teach-field ui-field">
        <StageTop leading={<CloseLesson {...close} />} />
        <OtherTab />
        <div className="teach-say round-end-say">
          <h1 id="screen-title" tabIndex={-1}>
            {title}
          </h1>
          {line ? <p>{line}</p> : null}
        </div>
      </div>
      <div className="round-end-skills" style={{ '--n': skills.length } as CSSProperties}>
        {skills.map(({ t, right }, i) => {
          const all = !right.includes(false);
          return (
            <a
              key={t}
              href={lessonHref(t, 'drill')}
              className={all ? 'is-right' : i === first ? 'is-first' : undefined}
              style={later(i, {
                '--bg': `var(--d${String(levelOf(t) + 1)})`,
                '--fg': `var(--d${String(levelOf(t) + 1)}i)`,
              } as CSSProperties)}
              aria-label={`Practice ${nameInText(t)}. ${String(right.filter(Boolean).length)} of ${String(right.length)} right`}
            >
              <span className="round-end-pic">
                <SkillPic t={t} />
              </span>
              <span className="round-end-name">
                {nameOf(t)}
                <span className="ui-level-row">
                  {right.map((r, k) => (
                    <i key={k} className={r ? 'is-on' : undefined} />
                  ))}
                </span>
              </span>
              <IconChevron />
            </a>
          );
        })}
      </div>
      <div className="teach-foot">
        <StageButtons main={main} other={other} />
      </div>
    </Stage>
  );
}
