// What the lesson player and Practice's questions share: Close, the screen's spoken title, and the line shown while
// another tab has the lesson.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { RESTORE_MESSAGES, useSaveStatus } from '../../save';
import { requestTitleFocus, takeTitleFocus } from '../../shell/focus';
import { closeTo } from '../../shell/router';
import { Button } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { IconClose } from '../../ui/icons';

export function CloseLesson({
  label = 'Close the lesson',
  onClick = () => {
    closeTo('learn');
  },
}: {
  label?: string;
  onClick?: () => void;
}) {
  return (
    <IconButton label={label} onClick={onClick}>
      <IconClose />
    </IconButton>
  );
}

/** The screen's title: read out when it opens, not drawn (each step or question has its own headline). When the lesson
 *  arrives, its title takes over the focus from the one that was waiting. */
export function StageTitle({ name }: { name: string }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(takeTitleFocus, []);
  useLayoutEffect(() => {
    const el = title.current;
    return () => {
      if (el && document.activeElement === el) requestTitleFocus();
    };
  }, []);
  return (
    <h1 id="screen-title" className="sr-only" tabIndex={-1} ref={title}>
      {name}
    </h1>
  );
}

/** Another tab has the lesson: this one can still be read, but it doesn't save. */
export function OtherTab() {
  const { writer, takeOver } = useSaveStatus();
  if (writer !== 'elsewhere') return null;
  return (
    <div className="teach-other-tab">
      <p role="status">{RESTORE_MESSAGES.otherTab}</p>
      <Button variant="line" size="sm" onClick={takeOver}>
        Use this tab
      </Button>
    </div>
  );
}
