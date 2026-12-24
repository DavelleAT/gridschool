// The app's icons, from the mock: a 24px box, a 2.4 line, round ends, the color of the words around them. Hidden from
// screen readers: the button or link around an icon carries the name.
import type { ReactElement } from 'react';

const icon = (paths: ReactElement, width = 2.4) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    {paths}
  </svg>
);

/** Settings: two sliders. */
export const IconGear = () =>
  icon(
    <>
      <path d="M4 7h9M18 7h2M4 17h2M11 17h9" />
      <circle cx="15.5" cy="7" r="2.6" />
      <circle cx="8.5" cy="17" r="2.6" />
    </>,
  );
export const IconClose = () => icon(<path d="M6 6l12 12M18 6L6 18" />);
export const IconBack = () => icon(<path d="M15 5l-7 7 7 7" />);
export const IconUndo = () =>
  icon(
    <>
      <path d="M9 5L4.5 9.5 9 14" />
      <path d="M5 9.5h8.5a5.5 5.5 0 010 11H10" />
    </>,
  );
export const IconRedo = () =>
  icon(
    <>
      <path d="M15 5l4.5 4.5L15 14" />
      <path d="M19 9.5h-8.5a5.5 5.5 0 000 11H14" />
    </>,
  );
export const IconErase = () =>
  icon(
    <>
      <path d="M9 5.5h11v13H9L3 12z" />
      <path d="M12 9.5l4.5 5M16.5 9.5l-4.5 5" />
    </>,
  );
export const IconNotes = () =>
  icon(
    <>
      <path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z" />
      <path d="M13.5 7l3.5 3.5" />
    </>,
  );
/** Hint: a lightbulb. */
export const IconHint = () =>
  icon(
    <>
      <path d="M9 17v-1.8a6.3 6.3 0 116 0V17z" />
      <path d="M9.5 21h5" />
    </>,
  );
export const IconPause = () => icon(<path d="M9 6v12M15 6v12" />);
export const IconChevron = () => icon(<path d="M9 5l7 7-7 7" />);

/* Icons the mock doesn't draw, for screens whose own round is still to come. Same box, line and ends. */
/** A checkpoint: a flag at the end of a level. */
export const IconFlag = () =>
  icon(
    <>
      <path d="M5 21V4" />
      <path d="M5 4.5h11l-2.5 4 2.5 4H5" />
    </>,
  );
export const IconCorner = () =>
  icon(
    <>
      <path d="M4 4h16v16H4z" />
      <path d="M8.5 8.5h.01" strokeWidth="4.4" />
    </>,
  );
export const IconCenter = () =>
  icon(
    <>
      <path d="M4 4h16v16H4z" />
      <path d="M12 12h.01" strokeWidth="4.4" />
    </>,
  );
export const IconOffline = () =>
  icon(
    <>
      <path d="M3 3l18 18M8.5 16.5a5 5 0 017 0M5 13a10 10 0 015-2.8M19 13a10 10 0 00-3.2-2.2M2 9.5a15 15 0 015.5-3.2M22 9.5A15 15 0 0011 5.6" />
      <path d="M12 20h.01" />
    </>,
  );
export const IconExternal = () =>
  icon(
    <>
      <path d="M14 4h6v6M20 4l-9 9" />
      <path d="M18 14v4a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2h4" />
    </>,
  );
