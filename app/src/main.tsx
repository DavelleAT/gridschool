import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import { App } from './shell/App';
import { registerServiceWorker } from './shell/registerSW';

// ?tokens shows the design tokens page (light and dark, contrast computed) instead of the app.
const TokensPage = lazy(() => import('./dev/TokensPage'));
const showTokens = new URLSearchParams(window.location.search).has('tokens');

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing from index.html');

createRoot(root).render(
  <StrictMode>
    {showTokens ? (
      <Suspense fallback={null}>
        <TokensPage />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);

registerServiceWorker();
