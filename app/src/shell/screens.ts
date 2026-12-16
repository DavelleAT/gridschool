// The screen registry: which component and document title each route gets.
// Screens are lazy-loaded so each one's code arrives when it's opened (or while idle, see lazyScreen).
import type { ComponentType, LazyExoticComponent } from 'react';
import { lazyScreen } from './lazyScreen';
import type { ScreenId } from './router';

export interface ScreenDef {
  title: string;
  /** Shows the tab pill / rail. Full-screen flows (a lesson, Solved) set this false; a function decides by route. */
  nav: boolean | ((rest: readonly string[]) => boolean);
  /**
   * The screen sets its own scroll when it opens (Learn's path, D14): the shell doesn't move it back to the top, which
   * came after the screen had placed itself (R4-C3).
   */
  placesItself?: (rest: readonly string[]) => boolean;
  /** Pip peeks over the tab pill (Learn's path). */
  peek?: (rest: readonly string[]) => boolean;
  Component: LazyExoticComponent<ComponentType>;
}

export const SCREEN_DEFS: Record<ScreenId, ScreenDef> = {
  today: {
    title: 'Today',
    nav: true,
    Component: lazyScreen(() => import('../screens/TodayScreen')),
  },
  learn: {
    title: 'Learn',
    // #/learn is the path; #/learn/<skill>[/<step>] is a lesson, full screen
    nav: (rest) => rest.length === 0,
    placesItself: (rest) => rest.length === 0,
    Component: lazyScreen(() => import('../screens/LearnScreen')),
  },
  play: {
    title: 'Play',
    nav: (rest) => rest[0] !== 'game',
    Component: lazyScreen(() => import('../screens/PlayScreen')),
  },
  settings: {
    title: 'Settings',
    // Settings' own pages (backup, restore, about) are full screens without the tab pill (D-screens)
    nav: (rest) => rest.length === 0,
    Component: lazyScreen(() => import('../screens/SettingsScreen')),
  },
  keep: {
    title: 'Keep sharp',
    nav: false,
    Component: lazyScreen(() => import('../screens/KeepScreen')),
  },
  welcome: {
    title: 'Welcome',
    nav: false,
    Component: lazyScreen(() => import('../screens/WelcomeScreen')),
  },
  intro: {
    title: 'How sudoku works',
    nav: false,
    Component: lazyScreen(() => import('../screens/intro/IntroScreen')),
  },
};
