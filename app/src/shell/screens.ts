// The screen registry: which component, document title and backdrop each route gets.
// Screens are lazy-loaded so each one's code arrives only when it's opened.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { BackdropKind } from '../ui/Backdrop';
import type { ScreenId } from './router';

export interface ScreenDef {
  title: string;
  backdrop: BackdropKind;
  /** Shows the tab pill / rail. Full-screen flows (a lesson, Solved) will set this false, or decide by the route's
   * extra parts (Play's setup has the pill, a puzzle doesn't). */
  nav: boolean | ((rest: readonly string[]) => boolean);
  Component: LazyExoticComponent<ComponentType>;
}

export const SCREEN_DEFS: Record<ScreenId, ScreenDef> = {
  today: { title: 'Today', backdrop: 'today', nav: true, Component: lazy(() => import('../screens/TodayScreen')) },
  learn: { title: 'Learn', backdrop: 'learn', nav: true, Component: lazy(() => import('../screens/LearnScreen')) },
  play: {
    title: 'Play',
    backdrop: 'question',
    nav: (rest) => rest[0] !== 'game',
    Component: lazy(() => import('../screens/PlayScreen')),
  },
  settings: {
    title: 'Settings',
    backdrop: 'page',
    nav: true,
    Component: lazy(() => import('../screens/SettingsScreen')),
  },
};
