// The screen registry: which component and document title each route gets.
// Screens are lazy-loaded so each one's code arrives when it's opened (or while idle, see lazyScreen).
import type { ComponentType, LazyExoticComponent } from 'react';
import { lazyScreen } from './lazyScreen';
import type { ScreenId } from './router';

export interface ScreenDef {
  title: string;
  /** Shows the tab bar. Full-screen flows (a lesson, Solved) set this false; a function decides by route. */
  nav: boolean | ((rest: readonly string[]) => boolean);
  /**
   * The screen sets its own scroll when it opens (Learn's path, D14): the shell doesn't move it back to the top, which
   * came after the screen had placed itself (R4-C3).
   */
  placesItself?: (rest: readonly string[]) => boolean;
  /** Addresses that open a sheet over the screen: it stays where it is under them, and the sheet has the focus. */
  sheets?: readonly string[];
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
    nav: (rest) => rest[0] !== 'game' && rest[0] !== 'skill' && !(rest[0] === 'x' && rest[1]),
    Component: lazyScreen(() => import('../screens/PlayScreen')),
  },
  type: {
    title: 'Type in a puzzle',
    nav: false,
    Component: lazyScreen(() => import('../screens/TypeScreen')),
  },
  // a puzzle's link: #/from/<code>
  from: {
    title: 'A puzzle sent to you',
    nav: false,
    Component: lazyScreen(() => import('../screens/FromScreen')),
  },
  settings: {
    title: 'Settings',
    // no tab bar, as in the approved design: Back goes where you came from
    nav: false,
    sheets: ['backup', 'restore'],
    Component: lazyScreen(() => import('../screens/SettingsScreen')),
  },
  keep: {
    title: 'Spot a mix of skills',
    nav: false,
    Component: lazyScreen(() => import('../screens/KeepScreen')),
  },
  see: {
    title: 'What do you see?',
    nav: false,
    Component: lazyScreen(() => import('../screens/SeeScreen')),
  },
  welcome: {
    title: 'Welcome',
    nav: false,
    sheets: ['where', 'restore'],
    Component: lazyScreen(() => import('../screens/WelcomeScreen')),
  },
  intro: {
    title: 'How sudoku works',
    nav: false,
    Component: lazyScreen(() => import('../screens/intro/IntroScreen')),
  },
};
