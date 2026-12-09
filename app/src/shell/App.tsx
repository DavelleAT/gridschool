import { Suspense, useEffect, useRef } from 'react';
import { Backdrop } from '../ui/Backdrop';
import { TabBar } from '../ui/TabBar';
import { Pip } from '../ui/pip/Pip';
import { useRoute } from './router';
import { requestTitleFocus } from './focus';
import { SCREEN_DEFS } from './screens';
import { useTheme } from './theme';
import './App.css';

export function App() {
  const route = useRoute();
  useTheme(); // starts the theme store: applies the saved choice and follows the phone
  const def = SCREEN_DEFS[route.screen];
  const nav = typeof def.nav === 'function' ? def.nav(route.rest) : def.nav;
  const backdrop = def.backdropFor ? def.backdropFor(route.rest) : def.backdrop;
  const peek = def.peek?.(route.rest) ?? false;
  const where = [route.screen, ...route.rest].join('/');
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
    requestTitleFocus();
  }, [where]);

  const Screen = def.Component;
  return (
    <>
      <Backdrop kind={backdrop} />
      <div className={'app-frame' + (nav ? ' app-frame-nav' : '')} data-screen={route.screen}>
        <main className="app-screen" id="main">
          {/* keyed by screen: the old screen unmounts at once instead of hiding while the next one loads */}
          <Suspense key={route.screen} fallback={null}>
            <Screen />
          </Suspense>
        </main>
      </div>
      {nav ? (
        <TabBar
          current={route.screen}
          {...(peek ? { peek: <Pip pose="pointing" size={54} standing={false} /> } : {})}
        />
      ) : null}
    </>
  );
}
