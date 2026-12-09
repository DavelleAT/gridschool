import { Suspense, useEffect, useRef } from 'react';
import { Backdrop } from '../ui/Backdrop';
import { TabBar } from '../ui/TabBar';
import { useRoute } from './router';
import { SCREEN_DEFS } from './screens';
import { useTheme } from './theme';
import './App.css';

export function App() {
  const route = useRoute();
  useTheme(); // starts the theme store: applies the saved choice and follows the phone
  const def = SCREEN_DEFS[route.screen];
  const first = useRef(true);

  useEffect(() => {
    document.title = `${def.title} · Gridschool`;
  }, [def.title]);

  // A new screen starts at the top, and focus moves to its title so screen readers announce it.
  // Not on first load: the page itself is announced then.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    const focusTitle = () => document.getElementById('screen-title')?.focus({ preventScroll: true });
    // the lazy screen may still be loading: try now and on the next frames
    focusTitle();
    const raf = requestAnimationFrame(focusTitle);
    const t = window.setTimeout(focusTitle, 120);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [route.screen]);

  const Screen = def.Component;
  return (
    <>
      <Backdrop kind={def.backdrop} />
      <div className={'app-frame' + (def.nav ? ' app-frame-nav' : '')} data-screen={route.screen}>
        <main className="app-screen" id="main">
          <Suspense fallback={null}>
            <Screen />
          </Suspense>
        </main>
      </div>
      {def.nav ? <TabBar current={route.screen} /> : null}
    </>
  );
}
