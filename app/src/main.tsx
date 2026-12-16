import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import { App } from './shell/App';
import { registerServiceWorker } from './shell/registerSW';

// ?tokens shows the design tokens page (light and dark, contrast computed) instead of the app.
// ?ui shows the UI kit gallery (every component in every state, light and dark).
const TokensPage = import.meta.env.DEV && lazy(() => import('./dev/TokensPage'));
const UiGallery = import.meta.env.DEV && lazy(() => import('./dev/UiGallery'));
const query = new URLSearchParams(window.location.search);
const showTokens = query.has('tokens');
const showUi = query.has('ui');

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing from index.html');

createRoot(root).render(
  <StrictMode>
    {TokensPage && UiGallery && (showTokens || showUi) ? (
      <Suspense fallback={null}>{showUi ? <UiGallery /> : <TokensPage />}</Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);

registerServiceWorker();
