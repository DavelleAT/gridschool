// A skill mastered: its name, its pattern across the board's place, and its level with the next skill lit. The pattern draws
// itself once, the first time the screen opens after the skill is mastered; after that it's simply there. Its eyes are open
// (SkillEyes), and that first time it wakes up (src/motion/mastered.ts).
import { useEffect, useState, type CSSProperties } from 'react';
import { GROUPS, nextToMaster, type Technique } from '../../engine';
import { hrefFor } from '../../shell/router';
import { takeTitleFocus } from '../../shell/focus';
import { useFieldTop } from '../../shell/theme';
import { useSave } from '../../save';
import { feedback } from '../../ui/feedback';
import { endWinSound } from '../../ui/sound';
import { StageTop } from '../../ui/ScreenHeader';
import { SkillPic } from '../../ui/SkillPic';
import { Stage, StageButtons } from '../../ui/stage/Stage';
import type { StageProps } from './Lesson';
import { idOf, levelOf, lessonHref, lessonOf, nameOf } from './model';
import { SkillEyes } from './SkillEyes';
import { CloseLesson } from './TeachParts';
import { OtherTab } from '../OtherTab';
import './LessonPlayer.css';
import './Mastered.css';

export default function Mastered({ t }: StageProps) {
  // entering the screen spends the cheer, so it's read once, as it opens
  const cheer = useSave((s) => !!lessonOf(s, t).cheer);
  const [first] = useState(cheer);
  useFieldTop();
  useEffect(() => {
    takeTitleFocus();
    if (!first) return;
    feedback('mastered');
    return endWinSound;
  }, [first]);
  const lessons = useSave((s) => s.learn.lessons);
  const mastered = (k: Technique) => !!lessons[idOf(k)]?.mastered;
  // the next skill not mastered yet (C13), not just the next in order; itself when there's none
  const next = nextToMaster(t, mastered);
  const name = nameOf(t);
  const [level, , skills = []] = GROUPS.find((g) => g[2].includes(t)) ?? [];
  return (
    <Stage className={'teach mastered' + (first ? ' is-first' : '')}>
      <div className="teach-field ui-field">
        <StageTop leading={<CloseLesson />} />
        <OtherTab />
        <div className="teach-say">
          <h1 id="screen-title" tabIndex={-1} className={name.length > 14 ? 'is-long' : undefined}>
            You’ve mastered {name.replace('-Wing', '-\u2060Wing')}.
          </h1>
        </div>
      </div>
      <div className="mastered-pic">
        <SkillPic t={t} {...(first ? { draws: 'once' as const } : {})}>
          <SkillEyes t={t} />
        </SkillPic>
      </div>
      {/* Corner and Center notes are in no level */}
      {skills.length ? (
        <ol
          className={'mastered-level' + (skills.every(mastered) ? ' is-full' : '')}
          data-level={levelOf(t)}
          aria-label={level}
          style={{ '--n': skills.length } as CSSProperties}
        >
          {skills.map((k) => {
            const state = mastered(k) ? 'mastered' : k === next ? 'next' : 'later';
            return (
              <li
                key={k}
                className={`is-${state}${k === t ? ' is-self' : ''}`}
                style={
                  state === 'later'
                    ? ({
                        '--bg': `var(--d${String(levelOf(k) + 1)})`,
                        '--fg': `var(--d${String(levelOf(k) + 1)}i)`,
                      } as CSSProperties)
                    : undefined
                }
              >
                <SkillPic t={k} />
                <span className="sr-only">{`${nameOf(k)}, ${state === 'later' ? 'not yet' : state}`}</span>
              </li>
            );
          })}
        </ol>
      ) : null}
      <div className="teach-foot">
        <StageButtons
          main={
            next === t
              ? { label: 'Today', href: hrefFor('today') }
              : { label: `Next: ${nameOf(next)}`, href: lessonHref(next) }
          }
        />
      </div>
    </Stage>
  );
}
