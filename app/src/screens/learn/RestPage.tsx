// A stage with nothing to answer: an empty board with a skill's pattern resting on it, a line, and where to go. Keep sharp
// when you're caught up (or it can't open yet), and Spot practice for a skill that's done with it.
import { useEffect } from 'react';
import type { Technique } from '../../engine';
import { takeTitleFocus } from '../../shell/focus';
import { announce } from '../../ui/announce';
import { StageTop } from '../../ui/ScreenHeader';
import { SkillPic } from '../../ui/SkillPic';
import { Stage, StageButtons, StageUnder, type StageButton } from '../../ui/stage/Stage';
import { CloseLesson } from './TeachParts';
import { OtherTab } from '../OtherTab';

export function RestPage({
  t,
  title,
  line,
  main,
  other,
  close,
}: {
  t: Technique;
  title: string;
  line: string;
  main: StageButton;
  other?: StageButton;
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
    <Stage>
      <StageTop leading={<CloseLesson {...close} />} />
      <div className="stage-rest" aria-hidden="true">
        <div className="stage-rest-tile">
          <SkillPic t={t} />
        </div>
      </div>
      <StageUnder foot={<StageButtons main={main} {...(other ? { other } : {})} />}>
        <OtherTab />
        <h1 id="screen-title" tabIndex={-1}>
          {title}
        </h1>
        <p>{line}</p>
      </StageUnder>
    </Stage>
  );
}
