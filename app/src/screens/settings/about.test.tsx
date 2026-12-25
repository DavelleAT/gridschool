// About (owner, 12/25): the owner's words exactly, two numbers looking at each other, and the version. No fonts row.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AboutPage } from './AboutPage';

const env = vi.hoisted(() => ({ ios: false }));
vi.mock('../../shell/install', async (orig) => ({
  ...(await orig<typeof import('../../shell/install')>()),
  needsIosInstallHelp: () => env.ios,
}));
beforeEach(() => {
  env.ios = false;
});
afterEach(cleanup);

/** Everything on the page that's read out, a line for each. */
const lines = () =>
  [...document.querySelectorAll('.about h1, .about p, .about a')].map((e) => e.textContent.replace(/\s+/g, ' ').trim());

it('says the owner’s words, then the version, and nothing else (A1, A2, A4)', () => {
  const { container } = render(<AboutPage />);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hi, I’m Davelle.');
  expect(lines()).toEqual([
    'Hi, I’m Davelle.',
    'I’m a college senior. Gridschool started as a project in my software development class, but it became a passion project because my partner and I are addicted to getting good at sudoku.',
    'I made it with them in mind, and for us to play and learn together.',
    'Say hi on LinkedIn (opens outside the app)',
    'Version 3.0',
  ]);
  expect(container.textContent).not.toMatch(/Fonts|Unbounded|Why I made this/);
});

it('a 2 and a 3 look at each other, and are never read out (A3)', () => {
  const { container } = render(<AboutPage />);
  const pair = container.querySelector('.about-pair');
  expect(pair?.getAttribute('aria-hidden')).toBe('true');
  expect(pair?.textContent).toBe('23');
  const looks = [...(pair?.querySelectorAll<HTMLElement>('.board-eyes') ?? [])].map((e) =>
    Number(e.style.getPropertyValue('--lx')),
  );
  expect(looks).toEqual([1, -1]);
});

it('on an iPhone, how to add it to the Home Screen is just above the version', () => {
  env.ios = true;
  render(<AboutPage />);
  expect(lines().slice(-2)).toEqual(['Install the app Tap Share, then Add to Home Screen.', 'Version 3.0']);
});
