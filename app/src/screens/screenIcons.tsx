// Icons Screens A needs that the kit (src/ui/icons.tsx) doesn't have, from D-screens more.js `I` and d.js `I`.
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

export const IconInfo = () =>
  icon(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 8h.01" />
    </>,
  );
export const IconPaste = () =>
  icon(
    <>
      <rect x="5" y="4.5" width="14" height="16" rx="2.5" />
      <path d="M9 4.5V4a1 1 0 011-1h4a1 1 0 011 1v.5M9 11h6M9 15h4" />
    </>,
  );
export const IconChat = () =>
  icon(<path d="M4.5 6.5a3 3 0 013-3h9a3 3 0 013 3v7a3 3 0 01-3 3H10l-4.5 4v-4a3 3 0 01-1-2.2z" />);
export const IconAlert = () =>
  icon(
    <>
      <path d="M12 4l9 16H3z" />
      <path d="M12 10v4M12 17h.01" />
    </>,
  );
export const IconHeart = () =>
  icon(<path d="M12 20.5s-8-4.6-8-10.4A4.4 4.4 0 0112 7.6a4.4 4.4 0 018 2.5c0 5.8-8 10.4-8 10.4z" />);
export const IconSave = () =>
  icon(
    <>
      <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" />
      <path d="M5 19h14" />
    </>,
  );
export const IconTarget = () =>
  icon(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </>,
  );
export const IconShare = () =>
  icon(
    <>
      <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5" />
      <path d="M5 13v5a2 2 0 002 2h10a2 2 0 002-2v-5" />
    </>,
  );
/** Numbers left: a number key with its little count under it. */
export const IconKeyCount = () =>
  icon(
    <>
      <rect x="4" y="3.5" width="16" height="17" rx="4" />
      <path d="M10.5 8.5l2-1.5v6.5" />
      <path d="M9 17h6" strokeWidth="1.8" />
    </>,
  );

/** Bigger text (D-screens d.js I.text). */
export const IconText = () => icon(<path d="M4 7V5h11v2M9.5 5v14M7.5 19h4M14 12v-1.5h7V12M17.5 10.5V19M16 19h3" />);

/** Highlight row, column and box (the live app's peers icon). */
export const IconPeers = () =>
  icon(
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
      <path d="M3.5 12h17M12 3.5v17" />
    </>,
  );
