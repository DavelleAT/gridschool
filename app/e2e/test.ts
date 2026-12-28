// Playwright's own test, on a page that waits: while one screen turns into the next (src/motion) a picture of the old one is
// still up, and `.stage` or `.board` would find two. What reads the page waits until it's gone; what the tests check is the
// same. motion.spec.ts is about that very moment and uses Playwright's as it comes.
import { test as base, type Page } from '@playwright/test';

export * from '@playwright/test';

const PICTURE = '.travel-layer';
/** These look once, at once: they wait here. Actions, and each expect that tries again, wait by the handler below. */
const READS = [
  ...['evaluate', 'evaluateAll', 'boundingBox', 'count', 'all', 'allInnerTexts', 'allTextContents', 'getAttribute'],
  ...['innerText', 'textContent', 'isVisible', 'isHidden', 'isEnabled', 'isDisabled'],
];
type Method = (...args: unknown[]) => Promise<unknown>;

function readsWait(page: Page): void {
  const look = page.evaluate.bind(page);
  const gone = () =>
    look(async (q) => {
      // 4 seconds: longer than any motion, and then the test says what's wrong
      for (let k = 0; k < 240 && document.querySelector(q); k++) await new Promise((r) => requestAnimationFrame(r));
    }, PICTURE).catch(() => undefined); // the page went elsewhere meanwhile: what's asked next says so
  const wrap = (on: Record<string, Method>, name: string) => {
    const was = on[name];
    if (!was) return;
    on[name] = async function (this: unknown, ...args) {
      await gone();
      return was.apply(this, args);
    };
  };
  wrap(page as unknown as Record<string, Method>, 'evaluate');
  const make = page.locator.bind(page);
  // every locator of this worker has one prototype: it's wrapped for each test, around the first one's own methods
  const proto = Object.getPrototypeOf(make('html')) as Record<string, Method>;
  own ??= Object.fromEntries(READS.map((name) => [name, proto[name] as Method]));
  Object.assign(proto, own);
  for (const name of READS) wrap(proto, name);
}
let own: Record<string, Method> | null = null;

export const test = base.extend({
  page: async ({ page }, give) => {
    readsWait(page);
    // having found it, Playwright waits for it to go before it carries on
    await page.addLocatorHandler(page.locator(PICTURE).first(), () => Promise.resolve());
    await give(page);
  },
});
