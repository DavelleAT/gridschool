// The screen registry: which component, document title and backdrop each route gets.
// Screens are lazy-loaded so each one's code arrives when it's opened (or while idle, see lazyScreen).
import type { ComponentType, LazyExoticComponent } from 'react';
import { lazyScreen } from './lazyScreen';
import type { BackdropKind } from '../ui/Backdrop';
import type { ScreenId } from './router';

export interface ScreenDef {
  title: string;
  backdrop: BackdropKind;
  /** Shows the tab pill / rail. Full-screen flows (a lesson, Solved) set this false; a function decides by route. */
  nav: boolean | ((rest: readonly string[]) => boolean);
  /** The backdrop by route, when it differs from `backdrop` (a lesson inside #/learn). */
  backdropFor?: (rest: readonly string[]) => BackdropKind;
  /** Pip peeks over the tab pill (Learn's path). */
  peek?: (rest: readonly string[]) => boolean;
  Component: LazyExoticComponent<ComponentType>;
}

export const SCREEN_DEFS: Record<ScreenId, ScreenDef> = {
  today: {
    title: 'Today',
    backdrop: 'today',
    nav: true,
    Component: lazyScreen(() => import('../screens/TodayScreen')),
  },
  learn: {
    title: 'Learn',
    backdrop: 'learn',
    // #/learn is the path; #/learn/<skill>[/<step>] is a lesson, full screen
    nav: (rest) => rest.length === 0,
    backdropFor: (rest) => (rest.length ? 'question' : 'learn'),
    peek: (rest) => rest.length === 0,
    Component: lazyScreen(() => import('../screens/LearnScreen')),
  },
  play: {
    title: 'Play',
    backdrop: 'question',
    nav: (rest) => rest[0] !== 'game',
    Component: lazyScreen(() => import('../screens/PlayScreen')),
  },
  settings: {
    title: 'Settings',
    backdrop: 'page',
    // Settings' own pages (backup, restore, about) are full screens without the tab pill (D-screens)
    nav: (rest) => rest.length === 0,
    Component: lazyScreen(() => import('../screens/SettingsScreen')),
  },
  keep: {
    title: 'Keep sharp',
    backdrop: 'question',
    nav: false,
    Component: lazyScreen(() => import('../screens/KeepScreen')),
  },
  welcome: {
    title: 'Welcome',
    backdrop: 'page',
    nav: false,
    Component: lazyScreen(() => import('../screens/WelcomeScreen')),
  },
  intro: {
    title: 'How sudoku works',
    backdrop: 'page',
    nav: false,
    Component: lazyScreen(() => import('../screens/intro/IntroScreen')),
  },
};
