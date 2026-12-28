// The motions between screens, loaded once the first screen is up. The app reaches it only through index.ts, which carries
// on without it.
import { getSaveStore } from '../save';
import { cancelPull, installPull } from './pull';
import { settle } from './run';
import { onTap } from './trip';
import './motion.css';

export { settle } from './run';
export { sheetToTile, tileToSheet } from './skill';
export { arrive, arriveStill, leave, solve } from './trip';

/** Whatever was moving ends, on the right screen. */
const stop = () => {
  settle();
  cancelPull();
};

export function install(): void {
  document.addEventListener('click', onTap, true);
  installPull();
  // the window turned, or was made another size: every place has moved. A phone's own bars come and go by less than this
  let w = window.innerWidth,
    h = window.innerHeight;
  window.addEventListener('resize', () => {
    if (window.innerWidth === w && Math.abs(window.innerHeight - h) < 130) return;
    w = window.innerWidth;
    h = window.innerHeight;
    stop();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  // another tab saves now, or this one does again: the page changes under the motion
  const store = getSaveStore();
  let { writer } = store.getStatus();
  store.subscribe(() => {
    const now = store.getStatus().writer;
    if (now === writer) return;
    writer = now;
    stop();
  });
}
