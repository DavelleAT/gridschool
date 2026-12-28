import { Suspense, useEffect, useRef } from 'react';
import { getSaveStore, useSaveStatus } from '../save';
import {
  ErrorBoundary,
  LoadingScreen,
  NotSavingBanner,
  OfflineBanner,
  SaveCover,
  SaveFailedToast,
  SettingsBridge,
} from '../screens/states/AppStates';
import { useOnline, useTabKeys } from '../screens/states/appHooks';
import { clearAnnounce } from '../ui/announce';
import { useHeldEnter } from '../ui/guard';
import { TabBar } from '../ui/TabBar';
import { ToastProvider } from '../ui/Toast';
import { loadMotion } from '../motion';
import { Travel } from '../motion/Travel';
import { useRoute } from './router';
import { requestTitleFocus } from './focus';
import { ScreenUp, useArrivals, warmLater, warmScreens } from './lazyScreen';
import { SCREEN_DEFS } from './screens';
import { useTheme } from './theme';
import './App.css';

// The offline note shows on these screens (it reassures; puzzles and lessons stay calm without it)
const OFFLINE_NOTE = new Set(['today', 'learn', 'settings']);

export function App() {
  const route = useRoute();
  useTheme(); // starts the theme store: applies the saved choice and follows the phone
  const def = SCREEN_DEFS[route.screen];
  const nav = typeof def.nav === 'function' ? def.nav(route.rest) : def.nav;
  const where = [route.screen, ...route.rest].join('/');
  const page = def.sheets?.includes(route.rest[0] ?? '') ? route.screen : where; // what's under a sheet
  const notes = nav || page === 'settings'; // the pages that say "not saving" and "offline" at the top
  // Learn, Keep sharp and Play show their own save-failed toast; a lesson, Keep sharp, What do you see? and Play their own
  // "open in another tab" line with Use this tab
  const ownOtherTab =
    route.screen === 'keep' ||
    route.screen === 'see' ||
    route.screen === 'play' ||
    (route.screen === 'learn' && route.rest.length > 0);
  const first = useRef(true);
  const online = useOnline();
  const saving = useSaveStatus();
  useArrivals(saving.writer !== 'starting');
  useTabKeys(nav);
  useHeldEnter();

  // A new page leaves the last page's news behind: a screen reader reading through the page doesn't find the old
  // line in the live region (B14). A line just sent (the new page's own, or the move that led here) still goes out.
  useEffect(() => {
    clearAnnounce();
  }, [where]);

  // A new install opens on Welcome (the app's own address, no screen asked for).
  useEffect(() => {
    if (!getSaveStore().get().app.welcomed && !window.location.hash.replace(/^#\/?/, ''))
      window.location.replace('#/welcome');
  }, []);

  // every screen's code, fetched while idle, so screens open offline later (CI offline test, 12/9)
  useEffect(warmScreens, []);
  useEffect(() => {
    warmLater(loadMotion);
  }, []);

  useEffect(() => {
    document.title = `${def.title} · Gridschool`;
  }, [def.title]);

  // A new screen starts at the top (unless it places itself: Learn's path), and focus moves to its title so screen
  // readers announce it. Not on first load: the page itself is announced then.
  const placesItself = def.placesItself?.(route.rest) ?? false;
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!placesItself) window.scrollTo(0, 0);
    requestTitleFocus();
  }, [page, placesItself]);

  const Screen = def.Component;
  return (
    <ToastProvider>
      <SettingsBridge />
      <SaveFailedToast />
      <Travel to={route} page={page} />
      <div className={'app-frame' + (nav ? ' app-frame-nav' : '')} data-screen={route.screen}>
        <main className="app-screen" id="main">
          {saving.temporary && notes ? <NotSavingBanner /> : null}
          {!online && notes && OFFLINE_NOTE.has(route.screen) && !saving.temporary ? <OfflineBanner /> : null}
          <ErrorBoundary resetKey={route.screen + '/' + route.rest.join('/')}>
            {/* keyed by screen: the old screen unmounts at once instead of hiding while the next one loads */}
            <Suspense key={route.screen} fallback={<LoadingScreen />}>
              <Screen />
              <ScreenUp />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      {nav ? <TabBar current={route.screen} /> : null}
      <SaveCover inline={ownOtherTab} backingUp={route.screen === 'settings' && route.rest[0] === 'backup'} />
    </ToastProvider>
  );
}
