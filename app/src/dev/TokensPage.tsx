// The design tokens, shown: open the app with ?tokens (dev: http://localhost:5173/gridschool/?tokens).
// Light and dark side by side, each color's contrast computed from the live CSS variables, not copied numbers.
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { contrast, rate } from '../styles/contrast';
import './TokensPage.css';

type Check = { kind: 'text'; on: string } | { kind: 'fill'; ink: string } | { kind: 'none' };

const COLORS: [token: string, label: string, check: Check][] = [
  ['--paper', 'the page', { kind: 'none' }],
  ['--wash', 'quiet buttons, keys', { kind: 'none' }],
  ['--cell', 'a board square', { kind: 'none' }],
  ['--ink', 'words, given numbers', { kind: 'text', on: '--paper' }],
  ['--ink-2', 'second-level words', { kind: 'text', on: '--paper' }],
  ['--line', 'thin lines', { kind: 'none' }],
  ['--rule', 'box lines', { kind: 'none' }],
  ['--seen', 'seen, done', { kind: 'fill', ink: '--seen-ink' }],
  ['--beam', 'being looked along', { kind: 'fill', ink: '--ink' }],
  ['--peer', 'its quiet version', { kind: 'fill', ink: '--ink' }],
  ['--field', 'the large green area', { kind: 'fill', ink: '--field-ink' }],
  ['--mine', 'numbers you placed', { kind: 'text', on: '--cell' }],
  ['--open', 'open, next', { kind: 'fill', ink: '--open-ink' }],
  ['--open-soft', 'the open square', { kind: 'fill', ink: '--ink' }],
  ['--open-press', 'the main button, pressed', { kind: 'fill', ink: '--open-ink' }],
  ['--bad', 'a wrong number', { kind: 'fill', ink: '--bad-ink' }],
  ['--d1', 'Basics', { kind: 'fill', ink: '--d1i' }],
  ['--d2', 'Intermediate', { kind: 'fill', ink: '--d2i' }],
  ['--d3', 'Advanced', { kind: 'fill', ink: '--d3i' }],
  ['--d4', 'Expert', { kind: 'fill', ink: '--d4i' }],
  ['--d5', 'Final step', { kind: 'fill', ink: '--d5i' }],
];

const TYPE: [token: string, use: string, sample: string][] = [
  ['--type-welcome', 'Welcome', 'grid'],
  ['--type-today', 'Today', 'Day 3'],
  ['--type-page', 'Learn, Play', 'Learn'],
  ['--type-sub', 'a page with Back', 'Settings'],
  ['--type-time', 'the Solved time', '4:12'],
  ['--type-next', 'the next skill', 'X-Wing'],
  ['--type-sheet', 'a sheet', 'Leave puzzle?'],
  ['--type-section', 'a section', 'Basics'],
  ['--type-key', 'a pad number', '7'],
  ['--type-body', 'reading', 'Only one square in this box can hold a 7.'],
  ['--type-teach-line', 'under a lesson headline', 'Look along row 4.'],
  ['--type-button', 'a button', 'Start puzzle'],
  ['--type-word', 'a text button', 'Skip'],
  ['--type-row', 'a settings row', 'Auto-notes'],
  ['--type-voice', 'under the board', 'Row 4 already has a 7.'],
  ['--type-skill', 'a skill’s tile', 'Hidden singles'],
  ['--type-tab', 'a tab, a tool', 'Today'],
];

const RADII = ['--r-sheet', '--r-tabs', '--r-btn', '--r-key', '--r-box'];
const SPACE = ['--gap', '--sp-1', '--sp-2', '--sp-3', '--sp-4', '--sp-5', '--sp-6', '--sp-7', '--sp-8'];
const MOTION: [token: string, use: string][] = [
  ['--t-press', 'a button goes down'],
  ['--t-back', 'and springs back'],
  ['--t-say', 'words change'],
  ['--t-shake', 'a wrong square'],
  ['--t-slide', 'a switch, the toast'],
  ['--t-sheet', 'a sheet rises'],
  ['--t-enter', 'a page arrives'],
  ['--t-lit', 'a line is looked along'],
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

const ALL = COLORS.flatMap(([t, , c]) => (c.kind === 'fill' ? [t, c.ink] : c.kind === 'text' ? [t, c.on] : [t]));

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
      <h3 className="tokens-pane-title">{theme === 'light' ? 'Light' : 'Dark'}</h3>
      <ul className="tokens-colors">
        {COLORS.map(([token, label, check]) => (
          <li key={token} className="tokens-color">
            <i className="tokens-swatch" style={{ background: `var(${token})` }} />
            <span>
              <b>{label}</b> <code>{token}</code> <code>{v[token]}</code>
            </span>
            {check.kind === 'text' ? <Ratio fg={v[token]} bg={v[check.on]} /> : null}
            {check.kind === 'fill' ? <Ratio fg={v[check.ink]} bg={v[token]} /> : null}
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
      <h3 className="tokens-pane-title">Spacing</h3>
      {SPACE.map((s) => (
        <div key={s} className="tokens-space">
          <code>{s}</code>
          <i style={{ width: `var(${s})` }} />
        </div>
      ))}
      <h3 className="tokens-pane-title">Surfaces</h3>
      <div className="tokens-row">
        <button type="button" className="tokens-btn">
          Start puzzle
        </button>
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
        Easing: <code>--spring</code> for things you touch, <code>--glide</code> for things that travel. With gentle
        motion (the phone’s setting or data-motion=&quot;off&quot;) nothing moves; things only fade.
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
        From src/styles/tokens.css. Contrast is computed from the live CSS: text tokens on the page or the surface they
        sit on, fills with their own ink on them. AA needs 4.5:1 for text, 3:1 for large text and UI parts.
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
