// One line icon per skill, from the live app (js/lessons.js ICON): a 24px grid, a 2px round stroke in the ink color,
// a filled shape for the key square. Static strings, drawn inside the svg below.
export const SKILL_ICON_PATHS: readonly string[] = [
  '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3L20.5 20.5"/>',
  '<path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M13.5 7l3 3"/>',
  '<circle cx="5" cy="5" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="5" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="5" r="1" fill="currentColor" stroke="none"/><circle cx="5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="5" cy="19" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="19" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
  '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  '<path d="M5 15.5l8-8 5 5-6.5 6.5H8.5z"/><path d="M10 10.5l5 5"/><path d="M13 19h7"/>',
  '<rect x="3" y="6.5" width="18" height="11" rx="5.5"/><circle cx="9" cy="12" r="2.2" fill="currentColor"/><circle cx="15" cy="12" r="2.2" fill="currentColor"/>',
  '<circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/>',
  '<rect x="3" y="4" width="9" height="9" rx="1.5"/><path d="M7.5 8.5H21"/><path d="M18 5.5l3 3-3 3"/><circle cx="7.5" cy="8.5" r="1.5" fill="currentColor"/>',
  '<path d="M3 12h18"/><rect x="8" y="5.5" width="8" height="13" rx="1.5"/>',
  '<path d="M6 6l12 12M18 6L6 18"/><circle cx="5" cy="5" r="2" fill="currentColor"/><circle cx="19" cy="5" r="2" fill="currentColor"/><circle cx="5" cy="19" r="2" fill="currentColor"/><circle cx="19" cy="19" r="2" fill="currentColor"/>',
  '<path d="M3 12c3.5-5 10-6 14 0-4 6-10.5 5-14 0z"/><path d="M17 12l4-3.5v7z"/><circle cx="7.5" cy="11" r="1" fill="currentColor"/>',
  '<path d="M10.4 8.8L6.6 15.2M13.6 8.8l3.8 6.4"/><circle cx="12" cy="6" r="3" fill="currentColor"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/>',
  '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.5"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="1.5"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="1.5"/><rect x="13" y="13" width="7.5" height="7.5" rx="1.5" fill="currentColor"/>',
  '<path d="M8.2 15.8l7.6-7.6"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="18" cy="6" r="3" fill="currentColor"/>',
  '<path d="M3 21h18"/><rect x="5" y="9" width="5" height="12" rx="1.5"/><rect x="14" y="4" width="5" height="17" rx="1.5"/><path d="M10 9l4-5"/>',
  '<path d="M12 3l6 6-6 6-6-6z"/><path d="M12 15c0 3-2 3-2 6M12 15c0 2 2 2.5 2 5"/>',
  '<circle cx="6" cy="6.5" r="3" fill="currentColor"/><circle cx="18" cy="6.5" r="3"/><circle cx="12" cy="17.5" r="3" fill="currentColor"/><path d="M9 6.5h6M16.4 9.1l-2.8 5.8"/>',
  '<path d="M12 14L6.5 7.5M12 14l5.5-6.5"/><rect x="8" y="14" width="8" height="7" rx="1.5" fill="currentColor"/><circle cx="5" cy="5.5" r="2.5"/><circle cx="19" cy="5.5" r="2.5"/>',
  '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 8.3a1.7 1.7 0 0 1 3.3.4c0 1.4-3.3 2.2-3.3 3.6h3.5"/>',
  '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M6.7 10.4l1.4-1v5.2M17.2 14.6V9.4l-2.9 3.4h3.9"/>',
  '<path d="M4.5 8l3.5 10 4-7.5 4 7.5 3.5-10"/><circle cx="4.5" cy="5.5" r="2.2" fill="currentColor"/><circle cx="19.5" cy="5.5" r="2.2" fill="currentColor"/>',
  '<rect x="3" y="3" width="18" height="18" rx="4" stroke-dasharray="3 3.2"/><path d="M9 3v18M3 9h18"/><circle cx="9" cy="9" r="2.4" fill="currentColor"/>',
];

// D-blend's own seven for the Basics (d.js I.scan … I.hidden), drawn at 2.2: they're what the path shows in D-screens.
export const D_ICON_PATHS: Readonly<Partial<Record<string, string>>> = {
  // a magnifier zooming in (D18: the minus read as zoom out)
  scan: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/><path d="M8.5 10.5h4M10.5 8.5v4"/>',
  corner: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M7.5 7.5h.01M16.5 7.5h.01M7.5 16.5h.01"/>',
  center: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8.5 12h7"/>',
  notes: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>',
  elim: '<path d="M7 17L17 7"/><path d="M8 7h9v9"/>',
  nakedsingle: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M14.5 7.5H10l-.5 4a3 3 0 113 4.5"/>',
  // a box with one place left for the digit (D18: the 3x3 grid was the Play tab's icon)
  hiddensingle:
    '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 8h.01M12 8h.01M16 8h.01M8 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/>',
};
