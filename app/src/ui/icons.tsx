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
export const IconPause = () => icon(<path d="M9 6v12M15 6v12" />, 3.4);
export const IconChevron = () => icon(<path d="M9 5l7 7-7 7" />);

/* Icons the mock doesn't draw, for screens whose own round is still to come. Same box, line and ends. */
export const IconPlayTri = () => icon(<path d="M8 5.5v13l10-6.5z" />);
// Auto-notes: a wand with two sparks.
export const IconAuto = () =>
  icon(
    <>
      <path d="M5 19l9-9" />
      <path d="M14.5 4.5l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 11l.6 1.2 1.2.6-1.2.6L19 14.6l-.6-1.2-1.2-.6 1.2-.6z" />
    </>,
  );
export const IconStar = () =>
  icon(<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" />);
export const IconScan = () =>
  icon(
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5" />
      <path d="M8.5 10.5h4M10.5 8.5v4" />
    </>,
  );
/** A checkpoint: a flag at the end of a level. */
export const IconFlag = () =>
  icon(
    <>
      <path d="M5 21V4" />
      <path d="M5 4.5h11l-2.5 4 2.5 4H5" />
    </>,
  );
/** Time (the Show timer setting). */
export const IconClock = () =>
  icon(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>,
  );
export const IconCorner = () =>
  icon(
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
      <path d="M7.5 7.5h.01M16.5 7.5h.01M7.5 16.5h.01" />
    </>,
  );
export const IconCenter = () =>
  icon(
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
      <path d="M8.5 12h7" />
    </>,
  );
export const IconElim = () =>
  icon(
    <>
      <path d="M7 17L17 7" />
      <path d="M8 7h9v9" />
    </>,
  );
export const IconEye = () =>
  icon(
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>,
  );
export const IconSound = () =>
  icon(
    <>
      <path d="M4 9.5h4l5-4v13l-5-4H4z" />
      <path d="M16.5 9a4 4 0 010 6" />
    </>,
  );
export const IconVibrate = () =>
  icon(
    <>
      <rect x="8" y="4" width="8" height="16" rx="2" />
      <path d="M4 9v6M20 9v6" />
    </>,
  );
export const IconHand = () =>
  icon(
    <path d="M8 13V6.5a1.5 1.5 0 013 0V12M11 11V5a1.5 1.5 0 013 0v6M14 11V6.5a1.5 1.5 0 013 0V14a6 6 0 01-6 6h-1a5 5 0 01-4-2l-3-4a1.5 1.5 0 012.3-2L8 14" />,
  );
export const IconShapes = () =>
  icon(
    <>
      <circle cx="7.5" cy="7.5" r="3.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <path d="M7.5 13.5l4 7h-8z" />
    </>,
  );
export const IconBook = () =>
  icon(
    <>
      <path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500z" />
      <path d="M12 6.5V20" />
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
export const IconRefresh = () =>
  icon(
    <>
      <path d="M20 11a8 8 0 10-2.3 6" />
      <path d="M20 5v6h-6" />
    </>,
  );
/** New puzzle: a fresh grid with a plus. */
export const IconNewPuzzle = () =>
  icon(
    <>
      <path d="M20 11V7a3 3 0 00-3-3H7a3 3 0 00-3 3v10a3 3 0 003 3h4" />
      <path d="M4 12h8M12 4v8" />
      <path d="M17.5 14v7M14 17.5h7" />
    </>,
  );
export const IconCopy = () =>
  icon(
    <>
      <rect x="8" y="8" width="12" height="12" rx="2.5" />
      <path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" />
    </>,
  );
