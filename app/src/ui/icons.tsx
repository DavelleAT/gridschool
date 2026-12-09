// Line icons from D-blend (d.js). 24x24, stroke currentColor, hidden from screen readers:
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
