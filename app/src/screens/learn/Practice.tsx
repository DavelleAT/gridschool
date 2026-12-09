import type { StageProps } from './Lesson';
import { LessonHeader } from './LessonHeader';

export default function Practice({ t }: StageProps) {
  return <LessonHeader t={t} stage="drill" />;
}
