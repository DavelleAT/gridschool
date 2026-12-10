// Line icons from D-blend / D-screens (d.js `I`). 24x24, stroke currentColor, hidden from screen readers:
// the button or link around an icon carries the name.
import type { ReactElement } from 'react';

const icon = (paths: ReactElement, width = 2.2) => (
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

export const IconToday = () =>
  icon(
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
    </>,
  );
export const IconLearn = () =>
  icon(
    <>
      <path d="M5 19c3-1 3-5 7-6s4-5 7-6" />
      <circle cx="5" cy="19" r="2" />
      <circle cx="19" cy="7" r="2" />
    </>,
  );
export const IconPlay = () =>
  icon(
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" />
    </>,
    1.9,
  );
export const IconGear = () =>
  icon(
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.8l1.6 2.3 2.7-.6.6 2.7 2.3 1.6-1.1 2.5 1.1 2.5-2.3 1.6-.6 2.7-2.7-.6L12 21.2l-1.6-2.3-2.7.6-.6-2.7-2.3-1.6L5.9 12 4.8 9.5l2.3-1.6.6-2.7 2.7.6z" />
    </>,
    1.8,
  );
export const IconBack = () => icon(<path d="M15 5l-7 7 7 7" />, 2.6);
export const IconClose = () => icon(<path d="M6 6l12 12M18 6L6 18" />, 2.6);
export const IconPause = () => icon(<path d="M9 6v12M15 6v12" />, 2.8);
/** D-screens' play triangle (Continue, Keep playing). */
export const IconPlayTri = () => icon(<path d="M8 5.5v13l10-6.5z" />);
export const IconUndo = () =>
  icon(
    <>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10a6 6 0 010 12h-3" />
    </>,
  );
// Redo: Undo mirrored (D-screens more.js `I.redo`).
export const IconRedo = () =>
  icon(
    <>
      <path d="M15 14l5-5-5-5" />
      <path d="M20 9H10a6 6 0 000 12h3" />
    </>,
  );
export const IconErase = () =>
  icon(
    <>
      <path d="M20 20H9L4 15l9.5-9.5a2 2 0 012.8 0l3.2 3.2a2 2 0 010 2.8L12 19" />
      <path d="M8.5 10.5l6 6" />
    </>,
  );
export const IconNotes = () =>
  icon(
    <>
      <path d="M4 20l4-1 11-11-3-3L5 16z" />
      <path d="M14 6l3 3" />
    </>,
  );
export const IconHint = () =>
  icon(
    <>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 00-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0012 3z" />
    </>,
  );
// Auto-notes: a wand with two sparks (D-screens more.js `I.auto`).
export const IconAuto = () =>
  icon(
    <>
      <path d="M5 19l9-9" />
      <path d="M14.5 4.5l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 11l.6 1.2 1.2.6-1.2.6L19 14.6l-.6-1.2-1.2-.6 1.2-.6z" />
    </>,
  );
export const IconCheck = () => icon(<path d="M5 12.5l4.5 4.5L19 7.5" />, 3);
export const IconChevron = () => icon(<path d="M9 5l7 7-7 7" />, 2.4);
export const IconLock = () =>
  icon(
    <>
      <rect x="5" y="11" width="14" height="9" rx="2.5" />
      <path d="M8 11V8a4 4 0 018 0v3" />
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
    2.4,
  );
/** A checkpoint: a flag at the end of a level (D18: the star is for a level done). */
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
    2.8,
  );
export const IconCenter = () =>
  icon(
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
      <path d="M8.5 12h7" />
    </>,
    2.4,
  );
export const IconElim = () =>
  icon(
    <>
      <path d="M7 17L17 7" />
      <path d="M8 7h9v9" />
    </>,
    2.6,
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
      <path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z" />
      <path d="M4 20.5A2.5 2.5 0 016.5 18H20v3H6.5" />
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
export const IconCopy = () =>
  icon(
    <>
      <rect x="8" y="8" width="12" height="12" rx="2.5" />
      <path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" />
    </>,
  );
