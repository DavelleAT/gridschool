// Main navigation: the floating glass pill, at every size (laptops too). Each place is one way a number sees: Today
// is a row, Learn a box, Play a column, drawn on a 3 by 3 grid. The current one has a green square behind it, and its
// label is always shown. Choosing a tab slides the green square over, and that icon's squares arrive.
// `placement="inline"` puts it in the page flow, for the gallery.
import { useState, type CSSProperties } from 'react';
import { hrefFor, type ScreenId } from '../shell/router';
import './TabBar.css';

interface Tab {
  id: ScreenId;
  label: string;
  /** Which of the nine squares are its own, the order they arrive in, and where they come from. */
  lit: (x: number, y: number) => boolean;
  order: (x: number, y: number) => number;
  from: readonly [number, number];
}
const TABS: readonly Tab[] = [
  { id: 'today', label: 'Today', lit: (_x, y) => y === 1, order: (x) => x, from: [-10, 0] },
  { id: 'learn', label: 'Learn', lit: () => true, order: (x, y) => (x + y) * 0.6, from: [0, 0] },
  { id: 'play', label: 'Play', lit: (x) => x === 1, order: (_x, y) => y, from: [0, -10] },
];

function TabIcon({ tab: { lit, order, from } }: { tab: Tab }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      {[0, 1, 2].map((y) =>
        [0, 1, 2].map((x) => (
          <rect
            key={x + y * 3}
            x={x * 9.6 + 0.4}
            y={y * 9.6 + 0.4}
            width="8"
            height="8"
            className={lit(x, y) ? 'is-lit' : undefined}
            style={
              { '--d': order(x, y), '--fx': `${String(from[0])}px`, '--fy': `${String(from[1])}px` } as CSSProperties
            }
          />
        )),
      )}
    </svg>
  );
}

export interface TabBarProps {
  current: ScreenId;
  placement?: 'fixed' | 'inline';
  /** The nav's spoken name (the gallery shows several). */
  label?: string;
  /** Instead of going to the tab's screen (the gallery). */
  onPick?: (id: ScreenId) => void;
}

export function TabBar({ current, placement = 'fixed', label = 'Main', onPick }: TabBarProps) {
  // the squares arrive only when a tab is chosen, not when the bar first shows
  const [shown, setShown] = useState(current);
  const [moved, setMoved] = useState(false);
  if (shown !== current) {
    setShown(current);
    setMoved(true);
  }
  const i = TABS.findIndex((t) => t.id === current);
  return (
    <nav className={'tabbar' + (placement === 'inline' ? ' tabbar-inline' : '')} aria-label={label}>
      {i < 0 ? null : <span className="tabbar-mark" style={{ '--i': i } as CSSProperties} aria-hidden="true" />}
      {TABS.map((tab) => {
        const on = tab.id === current;
        return (
          <a
            key={tab.id}
            className={'tabbar-tab' + (on && moved ? ' is-arriving' : '')}
            href={hrefFor(tab.id)}
            data-tab={tab.id}
            aria-current={on ? 'page' : undefined}
            onClick={
              onPick
                ? (e) => {
                    e.preventDefault();
                    onPick(tab.id);
                  }
                : undefined
            }
          >
            <TabIcon tab={tab} />
            <span>{tab.label}</span>
          </a>
        );
      })}
    </nav>
  );
}
