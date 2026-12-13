// The offset-print icons (the Alive direction's final pick, direction/js/icons.js, drawn there with no icon library):
// a chunky ink line (2.6, round ends) over a flat sticker-color shape printed 1.3px off register, down and right,
// like a sticker on paper. 24px grid. On a colored sticker only the line shows (icons.css hides .ic-fill there).
// Colors are classes (pf-sun, pf-mint...) styled in icons.css, so a theme swap recolors them.
export interface PrintIcon {
  /** The color shape, drawn 1.3px off register. Empty for line-only icons (Undo, Redo, Back). */
  fill: string;
  /** The ink line. */
  line: string;
}

const dots = (pts: readonly (readonly [number, number])[], r = 1.45) =>
  pts
    .map(([x, y]) => `<circle cx="${String(x)}" cy="${String(y)}" r="${String(r)}" fill="currentColor" stroke="none"/>`)
    .join('');
const grid3 = [7.6, 12, 16.4].flatMap((y) => [7.6, 12, 16.4].map((x) => [x, y] as const));

export const PRINT = {
  today: {
    fill: '<circle class="pf-sun" cx="12" cy="12" r="5.6"/>',
    line: '<circle cx="12" cy="12" r="5"/><path d="M12 2.6v1.8M12 19.6v1.8M2.6 12h1.8M19.6 12h1.8M5.4 5.4l1.3 1.3M17.3 17.3l1.3 1.3M5.4 18.6l1.3-1.3M17.3 6.7l1.3-1.3"/>',
  },
  learn: {
    fill: '<rect class="pf-mint" x="2.6" y="14" width="5.4" height="7.4" rx="1.6"/><rect class="pf-mint" x="9.3" y="9" width="5.4" height="12.4" rx="1.6"/>',
    line: '<rect x="2.6" y="14" width="5.4" height="7.4" rx="1.6"/><rect x="9.3" y="9" width="5.4" height="12.4" rx="1.6"/><rect x="16" y="3.6" width="5.4" height="17.8" rx="1.6"/>',
  },
  play: {
    fill: '<rect class="pf-sun" x="9" y="9" width="6" height="6"/>',
    line: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 3.5v17M15 3.5v17M3.5 9h17M3.5 15h17" stroke-width="1.7"/>',
  },
  settings: {
    fill: '<circle class="pf-sun" cx="8.5" cy="7.5" r="3.2"/><circle class="pf-blue" cx="15.5" cy="16.5" r="3.2"/>',
    line: '<path d="M3.5 7.5h2M11.7 7.5h8.8M3.5 16.5h8.8M18.7 16.5h1.8"/><circle cx="8.5" cy="7.5" r="3.2"/><circle cx="15.5" cy="16.5" r="3.2"/>',
  },
  hint: {
    fill: '<path class="pf-sun" d="M3 15.5h11.5v5H3z"/>',
    line: '<path d="M11.6 4.3l7.9 7.9-6.8 6.8H8.2L6 16.8v-4.5z"/><path d="M14.2 6.9l3.5-3.5 2.9 2.9-3.5 3.5"/><path d="M3.5 21h17"/>',
  },
  undo: {
    fill: '',
    line: '<path d="M8.5 4.5L3.6 9.4l4.9 4.9" stroke-width="2.9"/><path d="M4 9.4h10a5.6 5.6 0 0 1 0 11.2h-4" stroke-width="2.9"/>',
  },
  redo: {
    fill: '',
    line: '<g transform="matrix(-1 0 0 1 24 0)"><path d="M8.5 4.5L3.6 9.4l4.9 4.9" stroke-width="2.9"/><path d="M4 9.4h10a5.6 5.6 0 0 1 0 11.2h-4" stroke-width="2.9"/></g>',
  },
  notes: {
    fill: '<rect class="pf-blue pf-half" x="3" y="3" width="18" height="18" rx="4"/>',
    line:
      '<rect x="3" y="3" width="18" height="18" rx="4"/>' +
      dots([
        [8, 8],
        [12, 8],
        [16, 8],
        [8, 12],
        [12, 12],
        [8, 16],
      ]),
  },
  erase: {
    fill: '<path class="pf-pink" d="M3.4 15.6l4.6-4.6 6 6-2.4 2.4H6.4z"/>',
    line: '<path d="M3.4 15.6l8.3-8.3a2.2 2.2 0 0 1 3.1 0l3.4 3.4a2.2 2.2 0 0 1 0 3.1L12.4 19.6H6.4z"/><path d="M8 11l6 6"/><path d="M14.5 20.6h6"/>',
  },
  back: { fill: '', line: '<path d="M15 4.2L7.2 12l7.8 7.8" stroke-width="3"/>' },
  book: {
    fill: '<path class="pf-sun" d="M12 5.6c2.6-1.6 5.6-1.8 8.6-.6v13.6c-3-1.2-6-1-8.6.6z"/>',
    line: '<path d="M12 5.6c-2.6-1.6-5.6-1.8-8.6-.6v13.6c3-1.2 6-1 8.6.6zM12 5.6c2.6-1.6 5.6-1.8 8.6-.6v13.6c-3-1.2-6-1-8.6.6z"/><path d="M14.6 9.6h3.6M14.6 13h3.6M16.4 8v6.6" stroke-width="1.6"/>',
  },
  // the skills, each drawn from its own pattern (keys are the engine's skill ids)
  scan: {
    fill: '<rect class="pf-sun" x="13.5" y="13.5" width="6" height="6" rx="1.2"/>',
    line: '<rect x="3" y="3" width="18" height="18" rx="3.4"/><path d="M3.5 8h11.5M8 3.5v11.5" stroke-width="2.2" stroke-dasharray="0.1 3.4"/>',
  },
  notes_skill: {
    fill: '<rect class="pf-blue pf-half" x="3" y="3" width="18" height="18" rx="3.4"/>',
    line: '<rect x="3" y="3" width="18" height="18" rx="3.4"/>' + dots(grid3, 1.3),
  },
  nakedsingle: {
    fill: '<rect class="pf-sun" x="3" y="3" width="18" height="18" rx="3.4"/>',
    line: '<rect x="3" y="3" width="18" height="18" rx="3.4"/><path d="M10 9.2l2.6-2v10.6M9.6 17.8h6" stroke-width="2.4"/>',
  },
  hiddensingle: {
    // a row of three squares: two ruled out (struck), the one place left gets the sticker
    fill: '<rect class="pf-mint" x="15.6" y="6" width="6" height="12" rx="1.6"/>',
    line: '<rect x="2.4" y="6" width="6" height="12" rx="1.6"/><rect x="9" y="6" width="6" height="12" rx="1.6"/><rect x="15.6" y="6" width="6" height="12" rx="1.6"/><path d="M3.6 16.8l3.6-9.6M10.2 16.8l3.6-9.6" stroke-width="2"/>',
  },
  elim: {
    fill: '<rect class="pf-pink pf-strong" x="3" y="3" width="18" height="18" rx="3.4"/>',
    line:
      '<rect x="3" y="3" width="18" height="18" rx="3.4"/>' +
      dots(
        [
          [8.4, 8.6],
          [15.6, 8.6],
          [8.4, 15.4],
        ],
        1.6,
      ) +
      '<path d="M13.6 13.4l4 4M17.6 13.4l-4 4" stroke-width="2.2"/>',
  },
  xwing: {
    // two rows, two columns: four corners joined into a rectangle
    fill: '<rect class="pf-blue pf-light" x="5" y="5" width="14" height="14" rx="1"/>',
    line:
      '<path d="M3 6.5h18M3 17.5h18" stroke-width="1.8" opacity=".55"/><path d="M6.5 6.5v11M17.5 6.5v11" stroke-width="2.4"/>' +
      dots(
        [
          [6.5, 6.5],
          [17.5, 6.5],
          [6.5, 17.5],
          [17.5, 17.5],
        ],
        2.5,
      ),
  },
  colouring: {
    // a chain of links, alternating two colors
    fill: '<circle class="pf-blue" cx="5.5" cy="6" r="3.2"/><circle class="pf-blue" cx="12" cy="18" r="3.2"/><circle class="pf-tang" cx="18.5" cy="6" r="3.2"/>',
    line: '<circle cx="5.5" cy="6" r="3"/><circle cx="18.5" cy="6" r="3"/><circle cx="12" cy="18" r="3"/><path d="M8.5 6h7M7 8.8l3.6 6.6M17 8.8l-3.6 6.6"/>',
  },
} satisfies Record<string, PrintIcon>;

export type PrintIconName = keyof typeof PRINT;

/** The skills drawn in this style, by the engine's skill id (Full notes' id is "notes", like the tool). */
export const SKILL_PRINT: Readonly<Partial<Record<string, PrintIcon>>> = {
  scan: PRINT.scan,
  notes: PRINT.notes_skill,
  nakedsingle: PRINT.nakedsingle,
  hiddensingle: PRINT.hiddensingle,
  elim: PRINT.elim,
  xwing: PRINT.xwing,
  colouring: PRINT.colouring,
};

/** The inside of an offset-print svg (viewBox 0 0 24 24): the shifted color shape, then the ink line. */
export const printInner = (i: PrintIcon) =>
  `<g class="ic-fill" transform="translate(1.3 1.3)">${i.fill}</g>` +
  `<g class="ic-line" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${i.line}</g>`;
