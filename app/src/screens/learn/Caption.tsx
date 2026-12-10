// A caption from the engine, word for word. "{gold}", "{red}", "{bwing}"… before a word become a small color chip
// that matches the board (glued to the word, so a line never ends on a lone chip), as the live app's capHtml does.
import { Fragment } from 'react';

const CHIP = /\{(\w+)\}(\S*)/g;

export function Caption({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(CHIP)) {
    const i = m.index;
    // the space before a chip goes inside its span: WebKit dropped it otherwise, and screen readers heard "intwo"
    // (fix T15)
    const before = text.slice(at, i);
    const space = /\s$/.test(before);
    if (before.trimEnd()) out.push(before.trimEnd());
    out.push(
      <span key={i} className="cap-nw">
        {space ? ' ' : null}
        <i className={`cap-chip cap-chip-${m[1] ?? ''}`} aria-hidden="true" />
        {m[2]}
      </span>,
    );
    at = i + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return <Fragment>{out}</Fragment>;
}
