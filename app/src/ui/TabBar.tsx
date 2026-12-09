// Main navigation, D-blend: the floating tab pill on phones and tablets, the rail at 900px and wider.
// Both are rendered; CSS shows one (a display:none nav is out of the accessibility tree too).
import type { ReactElement } from 'react';
import { hrefFor, type ScreenId } from '../shell/router';
import { IconGear, IconLearn, IconPlay, IconToday } from './icons';
import './TabBar.css';

const TABS: readonly { id: ScreenId; label: string; Icon: () => ReactElement }[] = [
  { id: 'today', label: 'Today', Icon: IconToday },
  { id: 'learn', label: 'Learn', Icon: IconLearn },
  { id: 'play', label: 'Play', Icon: IconPlay },
];

function Tabs({ current, prefix }: { current: ScreenId; prefix: 'tabbar' | 'rail' }) {
  return TABS.map(({ id, label, Icon }) => (
    <a
      key={id}
      className={`${prefix}-tab`}
      href={hrefFor(id)}
      data-tab={id}
      aria-current={current === id ? 'page' : undefined}
    >
      <Icon />
      <span>{label}</span>
    </a>
  ));
}

export function TabBar({ current }: { current: ScreenId }) {
  return (
    <>
      <nav className="tabbar" aria-label="Main">
        <Tabs current={current} prefix="tabbar" />
      </nav>
      <nav className="rail" aria-label="Main">
        <img className="rail-logo" src={`${import.meta.env.BASE_URL}icons/mark.svg`} alt="Gridschool" />
        <Tabs current={current} prefix="rail" />
        <a
          className="rail-gear"
          href={hrefFor('settings')}
          aria-label="Settings"
          aria-current={current === 'settings' ? 'page' : undefined}
        >
          <IconGear />
        </a>
      </nav>
    </>
  );
}
