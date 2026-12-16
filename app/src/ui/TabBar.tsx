// Main navigation, D-blend / D-screens sheet ("Tab pill and laptop rail"): the floating tab pill on phones and
// tablets, the rail at 900px and wider. Pill: 6px padding, tabs 80x56, radius 20; the current tab is a violet fill
// with a 3px darker lip and a white (light) or ink (dark) label. Both navs are rendered; CSS shows one (a
// display:none nav is out of the accessibility tree too).
// `peek` puts something (Pip, on Learn) behind the pill's top edge so it peeks over it; it never takes taps.
// `layout`/`placement` are for the gallery: show just the pill or just the rail, in the page flow.
import type { ReactElement, ReactNode } from 'react';
import { hrefFor, navigate, type ScreenId } from '../shell/router';
import { canSlide, slideTab } from '../shell/slide';
import { IconGear, IconLearn, IconPlay, IconToday } from './icons';
import './TabBar.css';

const TABS: readonly { id: ScreenId; label: string; Icon: () => ReactElement }[] = [
  { id: 'today', label: 'Today', Icon: IconToday },
  { id: 'learn', label: 'Learn', Icon: IconLearn },
  { id: 'play', label: 'Play', Icon: IconPlay },
];

function Tabs({ current, prefix }: { current: ScreenId; prefix: 'tabbar' | 'tabbar-rail' }) {
  return TABS.map(({ id, label, Icon }) => (
    <a
      key={id}
      className={`${prefix}-tab`}
      href={hrefFor(id)}
      data-tab={id}
      aria-current={current === id ? 'page' : undefined}
      onClick={(e) => {
        // a plain tap slides (a new-tab click, or no view transitions, follows the link as before)
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !canSlide(current, id)) return;
        e.preventDefault();
        slideTab(current, id, () => {
          navigate(id);
        });
      }}
    >
      <Icon />
      <span>{label}</span>
    </a>
  ));
}

export interface TabBarProps {
  current: ScreenId;
  /** Shown peeking over the pill's top edge (phones only). Decorative. */
  peek?: ReactNode;
  layout?: 'auto' | 'pill' | 'rail';
  placement?: 'fixed' | 'inline';
  /** The nav's spoken name (the gallery shows several). */
  label?: string;
}

export function TabBar({ current, peek, layout = 'auto', placement = 'fixed', label = 'Main' }: TabBarProps) {
  const inline = placement === 'inline';
  return (
    <>
      {layout !== 'rail' && peek && !inline ? (
        <div className="tabbar-peek" aria-hidden="true">
          {peek}
        </div>
      ) : null}
      {layout !== 'rail' ? (
        <nav className={'tabbar' + (inline ? ' tabbar-inline' : '')} aria-label={label}>
          <Tabs current={current} prefix="tabbar" />
        </nav>
      ) : null}
      {layout !== 'pill' ? (
        <nav className={'tabbar-rail' + (inline ? ' tabbar-rail-inline' : '')} aria-label={label}>
          <img className="tabbar-rail-logo" src={`${import.meta.env.BASE_URL}icons/mark.svg`} alt="Gridschool" />
          <Tabs current={current} prefix="tabbar-rail" />
          <a
            className="tabbar-rail-gear"
            href={hrefFor('settings')}
            aria-label="Settings"
            aria-current={current === 'settings' ? 'page' : undefined}
          >
            <IconGear />
          </a>
        </nav>
      ) : null}
    </>
  );
}
