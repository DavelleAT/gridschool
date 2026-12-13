// The 22 skill glyphs in the engine's T order: the offset-print icons where the Alive direction drew one, D-screens'
// own for Corner and Center marks, the live app's (js/lessons.js
// GLYPH, the approved path-v2 sheet) for the rest.
// Each is drawn as what it's named for: line art in currentColor. Static strings from the app's own source.
import type { CSSProperties } from 'react';
import { IDS } from '../engine';
import { SKILL_PRINT, printInner } from '../ui/printIcons';
import '../ui/icons.css';
import { D_ICON_PATHS } from './learn/skillIconPaths';

const GLYPHS: readonly (readonly [number, string])[] = [
  [
    2.6,
    '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/><text x="10.5" y="13.6" font-family="Gabarito,sans-serif" font-size="9" font-weight="900" text-anchor="middle" fill="currentColor" stroke="none">5</text>',
  ],
  [
    2.3,
    '<path d="M5 19.5l1-4.2L15.6 5.7a2 2 0 012.8 0l.1.1a2 2 0 010 2.8L8.9 18.2 5 19.5z"/><path d="M13.8 7.5l2.9 2.9"/>',
  ],
  [
    2.2,
    '<rect x="3" y="3" width="18" height="18" rx="4.5"/><text x="12" y="17.2" font-family="Gabarito,sans-serif" font-size="13" font-weight="900" text-anchor="middle" fill="currentColor" stroke="none">5</text>',
  ],
  [
    2,
    '<rect x="3" y="3" width="18" height="18" rx="4" opacity=".55"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" opacity=".55" stroke-width="1.6"/><rect x="14.6" y="14.6" width="6.4" height="6.4" rx="1.6" fill="currentColor" stroke="none"/>',
  ],
  [
    2.6,
    '<text x="11" y="18.5" font-family="Gabarito,sans-serif" font-size="17" font-weight="900" text-anchor="middle" fill="currentColor" stroke="none">7</text><path d="M4.5 20L19.5 4"/>',
  ],
  [
    2.2,
    '<rect x="2.5" y="6" width="8.5" height="12" rx="2.5"/><rect x="13" y="6" width="8.5" height="12" rx="2.5"/><circle cx="6.75" cy="9.8" r="1.6" fill="currentColor" stroke="none"/><circle cx="6.75" cy="14.2" r="1.6" fill="currentColor" stroke="none"/><circle cx="17.25" cy="9.8" r="1.6" fill="currentColor" stroke="none"/><circle cx="17.25" cy="14.2" r="1.6" fill="currentColor" stroke="none"/>',
  ],
  [
    2,
    '<rect x="1.5" y="5" width="21" height="14" rx="4" stroke-dasharray="2 2.6" opacity=".7" stroke-width="1.8"/><rect x="5" y="8.5" width="5.5" height="7" rx="1.8" fill="currentColor" stroke="none"/><rect x="13.5" y="8.5" width="5.5" height="7" rx="1.8" fill="currentColor" stroke="none"/>',
  ],
  [
    2.3,
    '<rect x="2.5" y="2.5" width="11" height="11" rx="3" opacity=".6"/><circle cx="6" cy="8" r="2.4" fill="currentColor" stroke="none"/><circle cx="10.5" cy="8" r="2.4" fill="currentColor" stroke="none"/><path d="M15.5 8h6M18.8 5.2L21.6 8l-2.8 2.8"/>',
  ],
  [
    2.3,
    '<rect x="6" y="3" width="12" height="18" rx="3" opacity=".6"/><path d="M1.5 8h21"/><circle cx="10" cy="8" r="2.4" fill="currentColor" stroke="none"/><circle cx="14" cy="8" r="2.4" fill="currentColor" stroke="none"/><path d="M12 12.5v5.5M9.8 15.8L12 18l2.2-2.2"/>',
  ],
  [
    2.4,
    '<path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/><circle cx="5.5" cy="5.5" r="3" fill="currentColor" stroke="none"/><circle cx="18.5" cy="5.5" r="3" fill="currentColor" stroke="none"/><circle cx="5.5" cy="18.5" r="3" fill="currentColor" stroke="none"/><circle cx="18.5" cy="18.5" r="3" fill="currentColor" stroke="none"/>',
  ],
  [
    2.2,
    '<path d="M5 12c3.2-5.2 9-5.2 12.5 0-3.5 5.2-9.3 5.2-12.5 0z"/><path d="M17.5 12l4-4v8z" fill="currentColor"/><path d="M5 12H1.5"/><circle cx="8.6" cy="11" r="1.3" fill="currentColor" stroke="none"/>',
  ],
  [
    2.4,
    '<path d="M5 5l7 13 7-13"/><circle cx="5" cy="5" r="2.8" fill="currentColor" stroke="none"/><circle cx="19" cy="5" r="2.8" fill="currentColor" stroke="none"/><circle cx="12" cy="18" r="3.4" fill="currentColor" stroke="none"/>',
  ],
  [
    2,
    '<path d="M4 7.5h4.2a2.6 2.6 0 115 0h4.3v4.3a2.6 2.6 0 110 5V21H13.3a2.6 2.6 0 10-5 0H4v-4.2a2.6 2.6 0 100-5z" fill="currentColor" stroke="none"/>',
  ],
  [2.5, '<rect x="2" y="8" width="11.5" height="8" rx="4"/><rect x="10.5" y="8" width="11.5" height="8" rx="4"/>'],
  [
    2.2,
    '<rect x="4" y="9" width="6.5" height="12" rx="1.5"/><rect x="13.5" y="3" width="6.5" height="18" rx="1.5"/><path d="M2 21h20"/><circle cx="7.25" cy="13" r="1.1" fill="currentColor" stroke="none"/><circle cx="7.25" cy="17" r="1.1" fill="currentColor" stroke="none"/><circle cx="16.75" cy="7" r="1.1" fill="currentColor" stroke="none"/><circle cx="16.75" cy="11" r="1.1" fill="currentColor" stroke="none"/><circle cx="16.75" cy="15" r="1.1" fill="currentColor" stroke="none"/>',
  ],
  [
    2.2,
    '<path d="M12 2L19 9.5 12 16.5 5 9.5z"/><path d="M12 2v14.5M5 9.5h14" opacity=".55" stroke-width="1.6"/><path d="M12 16.5c-1.5 1.6 1.5 2.4 0 4M12 20.5c1 .4 1.8.3 2.6-.2"/>',
  ],
  [
    2.3,
    '<path d="M19.5 3.5l-8.2 8.2"/><path d="M11.3 11.7c-2.6-.5-5 1.2-5.2 4-.2 2.2-1.2 3.4-3 4.3 3.9.8 8.2-.3 8.9-3.9.3-1.5 0-3.1-.7-4.4z" fill="currentColor"/>',
  ],
  [
    2.3,
    '<path d="M5 5l7 13 7-13M12 4v14"/><circle cx="5" cy="5" r="2.6" fill="currentColor" stroke="none"/><circle cx="19" cy="5" r="2.6" fill="currentColor" stroke="none"/><circle cx="12" cy="4" r="2.6" fill="currentColor" stroke="none"/><circle cx="12" cy="18" r="3.4" fill="currentColor" stroke="none"/>',
  ],
  [
    2.2,
    '<rect x="3" y="3" width="18" height="18" rx="4.5"/><text x="7.6" y="10" font-family="Gabarito,sans-serif" font-size="6.2" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none">1</text><text x="16.4" y="10" font-family="Gabarito,sans-serif" font-size="6.2" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none">4</text><text x="7.6" y="18.6" font-family="Gabarito,sans-serif" font-size="6.2" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none">7</text>',
  ],
  [
    2.2,
    '<rect x="3" y="3" width="18" height="18" rx="4.5"/><text x="12" y="14.4" font-family="Gabarito,sans-serif" font-size="7.4" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none">26</text>',
  ],
  [
    2.5,
    '<path d="M3 5l4.5 14L12 9l4.5 10L21 5"/><circle cx="3" cy="5" r="2.6" fill="currentColor" stroke="none"/><circle cx="21" cy="5" r="2.6" fill="currentColor" stroke="none"/>',
  ],
  [
    2.2,
    '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 3v18M3 9h18"/><rect x="12.3" y="12.3" width="6.2" height="6.2" rx="1.4" stroke-dasharray="2 2" stroke-width="1.7"/>',
  ],
];

/** Keep sharp's icon: a dart in a target (no skill uses it). */
const KEEP =
  '<circle cx="10.5" cy="13.5" r="7.5"/><circle cx="10.5" cy="13.5" r="3"/><path d="M10.5 13.5L20 4"/><path d="M16.5 3.5v4h4"/>';

/** A skill glyph (t: the engine's technique number), or Keep sharp's. Decorative. */
/**
 * The Basics on the path draw D-screens' own icons (d.js I.scan ... I.hidden): the Learn path's, so a skill looks the
 * same on Today and on Learn (review2 #8: Today's Scanning still had the old zoom-out minus).
 */
const basicsGlyph = (t: number): readonly [number, string] | undefined => {
  const d = D_ICON_PATHS[IDS[t] ?? ''];
  return d ? [2.4, d] : undefined;
};

export function SkillGlyph({ t, className, style }: { t: number | 'keep'; className?: string; style?: CSSProperties }) {
  const p = t === 'keep' ? undefined : SKILL_PRINT[IDS[t] ?? ''];
  if (p)
    return (
      <svg
        className={'skill-glyph ic' + (className ? ' ' + className : '')}
        style={style}
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        dangerouslySetInnerHTML={{ __html: printInner(p) }}
      />
    );
  const [w, g] = t === 'keep' ? [2.3, KEEP] : (basicsGlyph(t) ?? GLYPHS[t] ?? GLYPHS[0] ?? [2, '']);
  return (
    <svg
      className={'skill-glyph' + (className ? ' ' + className : '')}
      style={style}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={w}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: g }}
    />
  );
}
