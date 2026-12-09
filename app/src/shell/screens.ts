// The screen registry: which component, document title and backdrop each route gets.
// Screens are lazy-loaded so each one's code arrives only when it's opened.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { BackdropKind } from '../ui/Backdrop';
import type { ScreenId } from './router';

export interface ScreenDef {
  title: string;
  backdrop: BackdropKind;
  /** Shows the tab pill / rail. Full-screen flows (a lesson, Solved) set this false; a function decides per route. */
  nav: boolean | ((rest: readonly string[]) => boolean);
  Component: LazyExoticComponent<ComponentType>;
}

export const SCREEN_DEFS: Record<ScreenId, ScreenDef> = {
  today: { title: 'Today', backdrop: 'today', nav: true, Component: lazy(() => import('../screens/TodayScreen')) },
  learn: { title: 'Learn', backdrop: 'learn', nav: true, Component: lazy(() => import('../screens/LearnScreen')) },
  play: { title: 'Play', backdrop: 'question', nav: true, Component: lazy(() => import('../screens/PlayScreen')) },
  settings: {
    title: 'Settings',
    backdrop: 'page',
    // Settings' own pages (backup, restore, about) are full screens without the tab pill (D-screens)
    nav: (rest) => rest.length === 0,
    Component: lazy(() => import('../screens/SettingsScreen')),
  },
  welcome: {
    title: 'Welcome',
    backdrop: 'page',
    nav: false,
    Component: lazy(() => import('../screens/WelcomeScreen')),
  },
  intro: {
    title: 'How sudoku works',
    backdrop: 'page',
    nav: false,
    Component: lazy(() => import('../screens/intro/IntroScreen')),
  },
};
