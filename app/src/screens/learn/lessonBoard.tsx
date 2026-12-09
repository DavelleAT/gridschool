// The lesson board: the kit Board drawn from an engine view (see viewProps.tsx).
import { Board, type BoardProps } from '../../ui/board/Board';
import { viewProps, type AnyView } from './viewProps';

export function LessonBoard({
  view,
  label = 'Lesson board',
  ...rest
}: { view: AnyView; label?: string } & Partial<BoardProps>) {
  return <Board {...viewProps(view)} label={label} {...rest} />;
}
