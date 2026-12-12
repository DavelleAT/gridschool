// The design tokens, shown: open the app with ?tokens (dev: http://localhost:5173/gridschool/?tokens).
// Light and dark side by side, each color's contrast computed from the live CSS variables, not copied numbers.
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { contrast, rate } from '../styles/contrast';
import './TokensPage.css';

type Check = { kind: 'text'; on: string } | { kind: 'fill' } | { kind: 'none' };

const COLORS: [token: string, label: string, check: Check][] = [
  ['--bg', 'page', { kind: 'none' }],
  ['--surface', 'surface', { kind: 'none' }],
  ['--surface-2', 'surface 2', { kind: 'none' }],
  ['--line', 'line', { kind: 'none' }],
  ['--ink', 'ink (text)', { kind: 'text', on: '--bg' }],
  ['--muted', 'muted text', { kind: 'text', on: '--bg' }],
  ['--grape-ink', 'violet text', { kind: 'text', on: '--bg' }],
  ['--mint-ink', 'mint text', { kind: 'text', on: '--surface' }],
  ['--tomato', 'tomato (wrong digit)', { kind: 'text', on: '--surface' }],
  ['--grape', 'grape (fills)', { kind: 'none' }],
  ['--grape-deep', 'grape deep', { kind: 'none' }],
  ['--sun', 'sun, ink on it', { kind: 'fill' }],
  ['--mint', 'mint, ink on it', { kind: 'fill' }],
  ['--tang', 'tang, ink on it', { kind: 'fill' }],
  ['--pink', 'pink', { kind: 'none' }],
  ['--blue', 'blue (focus)', { kind: 'text', on: '--bg' }],
  ['--tab-on', 'current tab', { kind: 'none' }],
  ['--tab-on-ink', 'current tab text', { kind: 'text', on: '--tab-on' }],
  ['--tab-ink', 'tab text', { kind: 'text', on: '--surface' }],
  ['--board-box', 'board box lines', { kind: 'text', on: '--board' }],
  ['--given', 'given digit', { kind: 'text', on: '--board' }],
  ['--user', 'your digit', { kind: 'text', on: '--board' }],
  ['--note', 'notes on a peer', { kind: 'text', on: '--cell-peer' }],
  ['--cell-sel', 'selected square', { kind: 'fill' }],
];

const TYPE: [token: string, label: string, sample: string][] = [
  ['--type-huge', 'Huge 900 (Welcome, Solved, Mastered)', 'Solved!'],
  ['--type-title', 'Title 28 / 800', 'Your path'],
  ['--type-section', 'Section 21 / 800', 'Which digit goes here?'],
  ['--type-h3', 'H3 17 / 800', 'Hidden single'],
  ['--type-body', 'Body 17 / 400', 'Only one square in this box can hold a 7.'],
  ['--type-small', 'Small 15 / 400', 'Two of three done today.'],
  ['--type-label', 'Label 13 / 600', 'Skill 3'],
  ['--type-button', 'Button 18 / 800', 'Start'],
];

const RADII = ['--r-board', '--r-key', '--r-card', '--r-sheet', '--r-pill', '--r-chip'];
const SPACE = ['--sp-1', '--sp-2', '--sp-3', '--sp-4', '--sp-5', '--sp-6', '--sp-7', '--sp-8', '--sp-10', '--sp-12'];
const MOTION: [token: string, use: string][] = [
  ['--t-fast', 'press'],
  ['--t-base', 'color and state'],
  ['--t-pop', 'a digit pops in'],
  ['--t-shake', 'a wrong digit shakes'],
  ['--t-rise', 'a panel rises'],
  ['--t-slow', 'big moments'],
];

type Values = Record<string, string>;

function useTokenValues(ref: React.RefObject<HTMLElement | null>, names: string[]): Values {
  const [values, setValues] = useState<Values>({});
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const cs = getComputedStyle(el);
    const out: Values = {};
    for (const n of names) out[n] = cs.getPropertyValue(n).trim();
    setValues(out);
    // names is a module constant
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref]);
  return values;
}

const ALL = [...COLORS.map(([t]) => t), '--ink-fixed', '--bg', '--surface', '--board', '--cell-peer', '--tab-on'];

function Ratio({ fg, bg }: { fg: string | undefined; bg: string | undefined }) {
  if (!fg || !bg) return null;
  const r = contrast(fg, bg);
  const grade = rate(r);
  return (
    <span className="tokens-ratio" data-grade={grade.replace(' ', '-').toLowerCase()}>
      {r.toFixed(1)}:1 {grade}
    </span>
  );
}

function ColorPane({ theme }: { theme: 'light' | 'dark' }) {
  const ref = useRef<HTMLDivElement>(null);
  const v = useTokenValues(ref, ALL);
  return (
    <div ref={ref} className="tokens-pane" data-theme={theme}>
      <h3 className="tokens-pane-title">{theme === 'light' ? 'Light, on lilac' : 'Dark, ink night'}</h3>
      <ul className="tokens-colors">
        {COLORS.map(([token, label, check]) => (
          <li key={token} className="tokens-color">
            <i className="tokens-swatch" style={{ background: `var(${token})` }} />
            <span>
              <b>{label}</b> <code>{token}</code> <code>{v[token]}</code>
            </span>
            {check.kind === 'text' ? <Ratio fg={v[token]} bg={v[check.on]} /> : null}
            {check.kind === 'fill' ? <Ratio fg={v['--ink-fixed']} bg={v[token]} /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SamplePane({ theme }: { theme: 'light' | 'dark' }) {
  const [moving, setMoving] = useState(0);
  return (
    <div className="tokens-pane" data-theme={theme}>
      <h3 className="tokens-pane-title">Type</h3>
      {TYPE.map(([token, label, sample]) => (
        <div key={token} className="tokens-type-row">
          <p className="tokens-meta">
            {label} <code>{token}</code>
          </p>
          <p style={{ font: `var(${token})` }}>{sample}</p>
        </div>
      ))}
      <h3 className="tokens-pane-title">Radii</h3>
      <div className="tokens-row">
        {RADII.map((r) => (
          <div key={r} className="tokens-radius" style={{ borderRadius: `var(${r})` }}>
            <code>{r.replace('--r-', '')}</code>
          </div>
        ))}
      </div>
      <h3 className="tokens-pane-title">Spacing (4px base)</h3>
      {SPACE.map((s) => (
        <div key={s} className="tokens-space">
          <code>{s}</code>
          <i style={{ width: `var(${s})` }} />
        </div>
      ))}
      <h3 className="tokens-pane-title">Lips and surfaces</h3>
      <div className="tokens-row">
        <button type="button" className="tokens-btn">
          Sticker button
        </button>
        <span className="tokens-card">Card</span>
        <span className="tokens-outline">Outlined row</span>
        <span className="tokens-key">7</span>
      </div>
      <h3 className="tokens-pane-title">Motion (tap to play)</h3>
      <div className="tokens-motion">
        {MOTION.map(([t, use]) => (
          <button
            type="button"
            key={t + String(moving)}
            className="tokens-motion-row"
            onClick={() => {
              setMoving((m) => m + 1);
            }}
          >
            <code>{t}</code>
            <span>{use}</span>
            <i style={{ '--d': `var(${t})` } as CSSProperties} />
          </button>
        ))}
      </div>
      <p className="tokens-meta">
        Easing: <code>--e-out</code> <code>--e-in</code>, and the springs <code>--e-pop</code> <code>--e-press</code>{' '}
        <code>--e-rise</code> <code>--e-wobble</code> (celebrations only). With gentle motion (phone setting or
        data-motion=&quot;off&quot;) nothing moves; colors and fades take 150-180ms.
      </p>
    </div>
  );
}

export default function TokensPage() {
  useLayoutEffect(() => {
    document.title = 'Tokens · Gridschool';
  }, []);
  return (
    <main className="tokens-page">
      <h1 className="tokens-title">Design tokens</h1>
      <p className="tokens-meta">
        From direction D (the blend). Contrast is computed from the live CSS: text tokens on the page or the surface
        they sit on, fills with ink text on them. AA needs 4.5:1 for text, 3:1 for large text and UI parts.
      </p>
      <div className="tokens-grid">
        <ColorPane theme="light" />
        <ColorPane theme="dark" />
        <SamplePane theme="light" />
        <SamplePane theme="dark" />
      </div>
    </main>
  );
}
