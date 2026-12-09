// Spot practice, #/learn/<id>/spot: the lesson's header (its step chips) over the skill's stream of boards.
import type { StageProps } from './Lesson';
import { LessonHeader } from './LessonHeader';
import { SpotStream } from './SpotStream';

export default function Spot({ t, readOnly }: StageProps) {
  return (
    <div className="lesson-page lesson-q">
      <SpotStream t={t} readOnly={readOnly} head={() => <LessonHeader t={t} stage="spot" />} />
    </div>
  );
}
