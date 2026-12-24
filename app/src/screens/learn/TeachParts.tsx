// What the lesson player and Practice's questions share: Close, and the screen's spoken title.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { requestTitleFocus, takeTitleFocus } from '../../shell/focus';
import { closeTo } from '../../shell/router';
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
