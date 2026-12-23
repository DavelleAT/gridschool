// The Use it screen at the moment the last number goes in (D6): where the board was, and copies of the board and of
// what sits beside it (coach, tools, keys), so the finished screen can move on from them instead of snapping.
export interface PlayPiece {
  node: HTMLElement;
  box: { left: number; top: number; width: number };
}
export interface PlayShot {
  /** The square the last number went in. */
  last: number;
  board: PlayPiece;
  side: PlayPiece;
}

function piece(el: HTMLElement): PlayPiece {
  const { left, top, width } = el.getBoundingClientRect();
  const node = el.cloneNode(true) as HTMLElement;
  node.style.margin = '0';
  node.style.width = `${String(width)}px`;
  // a copy never answers to an id or shares a control's name
  for (const x of node.querySelectorAll('[id], [name]')) {
    x.removeAttribute('id');
    x.removeAttribute('name');
  }
  return { node, box: { left, top, width } };
}

export function playShot(last: number): PlayShot | null {
  const board = document.querySelector<HTMLElement>('.use-wide .board');
  const side = document.querySelector<HTMLElement>('.use-side');
  return board && side ? { last, board: piece(board), side: piece(side) } : null;
}
