import type { StageProps } from './Lesson';
import { LessonHeader } from './LessonHeader';

export default function UseIt({ t }: StageProps) {
  return <LessonHeader t={t} stage="drill" />;
}
