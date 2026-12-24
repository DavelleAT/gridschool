// "Explain a move": the question, one right sentence and three wrong ones, each with the reason it's wrong. Practice
// shows the right one and two of the others (ask.ts). A reason is a headline and, often, a line under it; what it points
// at is on the board: `outline` areas and `miss` squares are outlined, the pattern's squares are green, the notes that
// go are struck.
import { S } from './curriculum';
import {
  boxOf,
  cap,
  colOf,
  hash,
  list,
  numWord,
  rowOf,
  seededShuffle,
  unitKind,
  unitSay,
  unitsOfCell,
  aN,
} from './words';
import { bit, box, choose, col, digits, peers, row, size, units, values } from './solver';
import { commonUnits, kiteCrossingCut, scanVia, setName } from './facts';
import { blockersOf } from './position';
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Catalog invariants and legacy message interpolation. */
import type { AnswerOption, FeedbackMarks, Position, Words } from './question';
import type { CellDigit } from './types';

/** "the outlined square has no 5 in its row", for one or several. */
const lacks = (squares: number[], n: number | undefined, where: string, but = '') =>
  squares.length === 1
    ? `The outlined square has no ${String(n)} in its ${where}${but}.`
    : `The outlined squares have no ${String(n)} in their ${where}${but}.`;

export function explainSet(x: Position) {
  const { t, b, m, move, facts: f } = x;
  const n = f?.digit;
  const N = String(n);
  const opts: AnswerOption[] = [];
  let q = '',
    right: string | string[] = '';
  const W = (text: string, say: Words, marks: FeedbackMarks = {}, valid = true) => {
    if (valid) opts.push({ text, say, marks });
  };
  /** the struck notes the question is about */
  const struck = move && move.cut.length > 1 ? `the struck ${N}s` : `the struck ${N}`;
  if (t === S.SCAN) {
    const u = x.unit,
      K = unitKind(u),
      i = move!.put![0];
    const blank = units[u]!.filter((j) => !b[j] && j !== i);
    // C17 (Review 4): one way of saying it for every option ("sees a 5 in its …"), so they differ by the idea (which
    // lines, or how many squares), not by wording; a right wording without "or" and a wrong one with it, so no one word
    // gives the answer away (Codex R5 #2)
    q = `Why must the ${N} go in the pink square?`;
    right = [
      'Every other empty square sees ' + aN(n) + ' in its ' + scanVia(u) + '.',
      'The other empty squares can’t be ' + n + ': each one sees ' + aN(n) + '.',
    ];
    W(
      'It’s the only empty square left in the ' + K + '.',
      [`There are ${numWord(blank.length + 1)} empty squares.`, `Look along the outlined ${K} again.`],
      { outline: [u] },
    );
    W(
      'It sees no ' + n + ' in its ' + scanVia(u) + '.',
      ['True, but that’s not enough.', `It says the ${N} can go here, not that it must.`],
      { outline: [u] },
    );
    const lineKind = u < 9 ? 'column' : 'row',
      lineOf = u < 9 ? col : row;
    const notByLine = blank.filter((j) => !b.some((v, k) => v === n && lineOf(k) === lineOf(j)));
    W(
      'Every other empty square sees ' + aN(n) + ' in its ' + lineKind + '.',
      ['Not every one.', lacks(notByLine, n, lineKind)],
      { miss: notByLine },
      notByLine.length > 0 && u < 18,
    );
    const boxFree = blank.filter((j) => !units[boxOf(j)]!.some((k) => b[k] === n));
    W(
      'It’s the only square in the ' + K + ' with no ' + n + ' in its box.',
      ['It’s not the only one.', lacks(boxFree, n, 'box', ' either')],
      { miss: boxFree },
      boxFree.length > 0 && u < 18,
    );
    if (u >= 18) {
      for (const [K2, of] of [
        ['row', rowOf],
        ['column', colOf],
      ] as const) {
        const without = blank.filter((j) => !units[of(j)]!.some((k) => b[k] === n));
        W(
          'Every other empty square sees ' + aN(n) + ' in its ' + K2 + '.',
          ['Not every one.', lacks(without, n, K2)],
          { miss: without },
          without.length > 0,
        );
      }
    } else
      W(
        'Every other empty square sees ' + aN(n) + ' in its box.',
        ['Not every one.', lacks(boxFree, n, 'box')],
        { miss: boxFree },
        boxFree.length > 0,
      );
  }
  if (t === S.NOTES) {
    const i = x.cell,
      d = x.missing![hash(x.id) % x.missing!.length];
    const kind = unitKind(blockersOf(b, i, d!)[0]!);
    x.askDigit = d;
    q = `Why can’t the pink square be ${String(d)}?`;
    right = 'There’s already ' + aN(d) + ' in this square’s ' + kind + '.';
    for (const k of ['row', 'column', 'box'])
      if (k !== kind)
        W(
          'There’s already ' + aN(d) + ' in this square’s ' + k + '.',
          [`There’s no ${String(d)} in its ${k}.`, `Look along the outlined ${k} again.`],
          { outline: [{ row: rowOf(i), column: colOf(i), box: boxOf(i) }[k]!] },
        );
    W(
      'A square in its row already has ' + d + ' as a note.',
      ['A note is only a maybe.', `Only a placed number stops a square from being ${String(d)}.`],
      {},
    );
  }
  if (t === S.NAKED_SINGLE) {
    const i = move!.put![0];
    q = `Why must ${N} go in the pink square?`;
    right = [
      'Its row, column and box have every number except ' + n + '.',
      'This square has only one note left, and that’s ' + n + '.',
    ];
    const rowMissing = digits.filter((d) => !units[rowOf(i)]!.some((j) => b[j] === d));
    W(
      n + ' is the only number missing from this square’s row.',
      ['The row needs more than that.', `The outlined row is still missing ${list(rowMissing)}.`],
      { outline: [rowOf(i)] },
      rowMissing.length > 1,
    );
    const others = units[boxOf(i)]!.filter((j) => j !== i && m![j]! & bit(n!));
    W(
      'No other square in its box has ' + aN(n) + ' note.',
      [
        'Look at the box again.',
        others.length === 1 ? `The outlined square has a ${N} note too.` : `The outlined squares have ${N} notes too.`,
      ],
      { miss: others },
      others.length > 0,
    );
    const colMissing = digits.filter((d) => !units[colOf(i)]!.some((j) => b[j] === d));
    W(
      n + ' is the only number missing from this square’s column.',
      ['The column needs more than that.', `The outlined column is still missing ${list(colMissing)}.`],
      { outline: [colOf(i)] },
      colMissing.length > 1,
    );
    const empty = units[boxOf(i)]!.filter((j) => !b[j]).length;
    W(
      'Its box is missing only one number, and that is ' + n + '.',
      ['The box needs more than one.', `The outlined box has ${numWord(empty)} empty squares.`],
      { outline: [boxOf(i)] },
      empty > 1,
    );
  }
  if (t === S.HIDDEN_SINGLE) {
    const i = move!.put![0],
      u = f!.unit!,
      U = unitSay(u),
      K = unitKind(u),
      ns = values(m![i]!),
      empty = units[u]!.filter((j) => !b[j]).length;
    q = `Why must ${N} go in the pink square?`;
    // short enough that the right one isn't always the longest (Codex R5 #2, fresh Claude #57)
    right = [`The ${K}’s ${N} can’t go anywhere else.`, `In ${U}, no other square has ${aN(n)} note.`];
    W(
      'This square has only one note left, and that’s ' + n + '.',
      ['It has more than one note.', `The pink square could still be ${list(ns, 'or')}.`],
      {},
      ns.length > 1,
    );
    W(
      `${N} is the only number missing from ${U}.`,
      [`The ${K} needs more than one.`, `The outlined ${K} has ${numWord(empty)} empty squares.`],
      { outline: [u] },
      empty > 1,
    );
    W(
      'Its row, column and box have every number except ' + n + '.',
      ['That would be a naked single.', `The pink square still has ${list(ns)} as notes.`],
      { outline: [u] },
      ns.length > 1,
    );
    const elsewhere = unitsOfCell(i).filter((v) => v !== u && units[v]!.filter((j) => m![j]! & bit(n!)).length > 1);
    const e = elsewhere[0] ?? u;
    W(
      'In its row, column and box, ' + n + ' has just this one place.',
      ['Not in all three.', `In the outlined ${unitKind(e)}, the ${N} has other places too.`],
      { outline: [e] },
      elsewhere.length > 0,
    );
  }
  if (t === S.ELIM) {
    q = `Why can ${struck} go?`;
    right = [
      'Each one shares a row, column or box with the new ' + n + '.',
      'They all see the new ' + n + ', and an area holds just one ' + n + '.',
    ];
    W(
      'Every note next to a new number has to go.',
      [`Only the ${N}s go.`, `A new ${N} says nothing about the other numbers, so they stay.`],
      {},
    );
    W(
      'There’s just one ' + n + ' on the whole board, so the rest go.',
      ['There are nine of them.', `A finished board has nine ${N}s, not just one.`],
      {},
    );
    const at = move!.key[0]!;
    W(
      'Each one shares a box and a line with the new ' + n + '.',
      ['Not all of them.', `Some of the struck ${N}s share only one of those with the new ${N}.`],
      {},
      move!.cut.some(([j]) => !(box(j) === box(at) && (row(j) === row(at) || col(j) === col(at)))),
    );
    W(
      'They’re all in the same box as the new ' + n + '.',
      ['Not all of them.', `Some of the struck ${N}s are outside its box.`],
      {},
      move!.cut.some(([j]) => box(j) !== box(at)),
    );
  }
  if (t === S.NAKED_SUBSET) {
    const D = f!.group,
      k = move!.key.length,
      K = unitKind(f!.unit!);
    // the areas the group erases in (a pair in one column and one box uses its digits up in both)
    const cutIn = commonUnits(move!.key).filter((u) => move!.cut.some(([j]) => units[u]!.includes(j))),
      KA = list((cutIn.length ? cutIn : [f!.unit!]).map(unitKind));
    q = 'Why can the struck notes go?';
    right = [
      'The pattern squares use up ' + list(D) + ' in the ' + KA + '.',
      cap(numWord(k)) + ' squares hold just ' + numWord(k) + ' numbers between them.',
    ];
    W(
      'The pattern squares share a note, so it stays there.',
      ['Sharing one note isn’t enough.', 'Count how many numbers the green squares hold between them.'],
      {},
    );
    W(
      'Seeing one pattern square rules out ' + list(D) + '.',
      [
        'Seeing one isn’t enough.',
        `That one might be a different number. A square has to see ${k === 2 ? 'both' : 'all ' + numWord(k)} green squares.`,
      ],
      { outline: commonUnits(move!.key) },
    );
    W(
      list(D) + ' have nowhere else to go in the ' + K + '.',
      ['That’s a hidden group.', `Here, the rest of the outlined ${K} still has ${list(D, 'or')} notes.`],
      { outline: [f!.unit!] },
    );
  }
  if (t === S.HIDDEN_SUBSET) {
    const D = f!.group,
      K = unitKind(f!.unit!);
    q = 'Why can the struck notes go?';
    right = [
      'No other square in the ' + K + ' can be ' + list(D, 'or') + '.',
      list(D) + ' need all the pattern squares.',
    ];
    W(
      'The pattern squares hold only ' + list(D) + '.',
      ['They have other notes too.', `The struck ones aren’t ${list(D, 'or')}.`],
      {},
    );
    W(
      'The rest of the ' + K + ' loses its ' + list(D) + ' notes.',
      [
        'The rest has none to lose.',
        `In the outlined ${K}, only the green squares have ${list(D, 'or')}. The struck notes are in those squares.`,
      ],
      { outline: [f!.unit!] },
    );
    W(
      'Every other square in the ' + K + ' is full.',
      ['Not every one.', `Other squares in the outlined ${K} are still empty.`],
      { outline: [f!.unit!] },
      units[f!.unit!]!.some((i) => !b[i] && !move!.key.includes(i)),
    );
  }
  // Pointing, Box/Line, X-Wing and Swordfish: where the pattern's numbers go can be told from either side, and both
  // tellings are true (Codex R7b #2). So a wrong option here says something about the notes, or the squares, that this
  // board shows is false, and it's offered only on a board that does
  if (t === S.POINTING || t === S.BOXLINE) {
    const LK = unitKind(f!.line!),
      pointing = t === S.POINTING,
      // the pattern's n's all sit where these two cross: they're all of `from`'s, so `to` loses its others
      from = pointing ? f!.box! : f!.line!,
      to = pointing ? f!.line! : f!.box!,
      F = pointing ? 'box' : LK,
      TO = pointing ? LK : 'box',
      one = move!.cut.length === 1;
    q = `Why can ${struck} go?`;
    right = [
      'Every ' + n + ' note in the ' + F + ' is in one ' + TO + '.',
      'The ' + F + '’s ' + n + ' goes in the ' + TO + ', which gets one ' + n + '.',
    ];
    W(
      'Every ' + n + ' note in the ' + TO + ' is in one ' + F + '.',
      ['Not every one.', `The outlined ${TO} has ${N} notes outside the ${F} too.`],
      { outline: [to] },
      move!.cut.some(([j]) => !units[from]!.includes(j)),
    );
    const near = (j: number) => move!.key.filter((k) => peers[j]!.includes(k)).length,
      stays = units.flat().filter((j) => {
        return !b[j] && m![j]! & bit(n!) && !move!.key.includes(j) && near(j) && near(j) < move!.key.length;
      });
    W(
      'Seeing one pattern square is enough to lose ' + aN(n) + '.',
      ['Seeing one isn’t enough.', `The ${N} might be in another green square. It has to see them all.`],
      { outline: [to] },
      stays.length > 0,
    );
    W(
      'The ' + F + ' already has its ' + n + '.',
      [`This ${F} has no ${N} yet.`, `That’s why the green squares could still be ${N}.`],
      { outline: [from] },
      !units[from]!.some((j) => b[j] === n),
    );
    W(
      'They’re in the same ' + F + ' as the pattern squares.',
      [
        `Not in the same ${F}.`,
        `${one ? 'The struck one is' : 'The struck ones are'} in the same ${TO}, outside the outlined ${F}.`,
      ],
      { outline: [from] },
      move!.cut.some(([j]) => !units[from]!.includes(j)),
    );
  }
  if (t === S.XWING || t === S.SWORDFISH) {
    const s = f!.shape,
      K = numWord(s!.bases!.length),
      BK = s!.baseKind + 's',
      CK = s!.crossKind + 's',
      cut = move!.cut.map(([j]) => j);
    q = `Why can ${struck} go?`;
    right = [
      'The ' + K + ' ' + BK + ' put their ' + n + 's in these ' + CK + ', one in each.',
      'Each of these ' + CK + ' gets its ' + n + ' from the ' + K + ' ' + BK + '.',
    ];
    W(
      'These ' + CK + ' have no ' + n + ' notes outside the ' + K + ' ' + BK + '.',
      ['They do have some.', `The outlined ${CK} have ${N}s outside the green squares too.`],
      { outline: s!.crossU },
      cut.length > 0,
    );
    const span = (of: (j: number) => number) => {
      const at = move!.key.map(of);
      return (j: number) => of(j) >= Math.min(...at) && of(j) <= Math.max(...at);
    };
    const inRows = span(row),
      inCols = span(col);
    W(
      'They’re all inside the pattern’s ' + (t === S.XWING ? 'rectangle.' : 'grid.'),
      ['The shape rules nothing out.', `Look at where the outlined ${BK} can put their ${N}s.`],
      { outline: s!.baseU },
      cut.some((j) => !inRows(j) || !inCols(j)),
    );
    W(
      'The ' + K + ' ' + BK + ' already have their ' + n + 's.',
      ['Not yet.', `The outlined ${BK} have no ${N} placed.`],
      { outline: s!.baseU },
      s!.baseU.every((u) => !units[u]!.some((j) => b[j] === n)),
    );
    W(
      'Each one shares a box with a pattern square.',
      ['Not all of them.', 'And boxes aren’t part of this pattern.'],
      {},
      cut.some((j) => !move!.key.some((k) => box(k) === box(j))),
    );
    W(
      'Seeing one pattern square is enough to lose ' + aN(n) + '.',
      ['Seeing one isn’t enough.', `That square might not be ${N}. Only the rest of the outlined ${CK} can lose it.`],
      { outline: s!.crossU },
      move!.key.some((k) => peers[k]!.some((j) => m![j]! & bit(n!) && !move!.key.includes(j) && !cut.includes(j))),
    );
  }
  if (t === S.KITE) {
    q = `Why can ${struck} go?`;
    right = ['At least one free end is ' + n + '.', 'The box holds just one ' + n + ', so a free end is ' + n + '.'];
    W(
      'Both knot squares must be ' + n + '.',
      ['They can’t both be.', `The outlined squares share a box, and a box gets one ${N}.`],
      { outline: [f!.kite!.knotBox] },
    );
    W(
      'Every square in the kite is ' + n + '.',
      ['Only one on each line.', `The row and the column each get one ${N}.`],
      { outline: [f!.kite!.rowU!, f!.kite!.colU] },
    );
    W(
      'Seeing just one free end is enough.',
      ['Seeing one isn’t enough.', `That end might not be ${N}. Only a square that sees both green squares is safe.`],
      {},
    );
    W(
      'The ' + n + ' where the row and column cross always goes.',
      ['That square isn’t special.', 'Only a square that sees both green squares loses its note.'],
      { outline: [f!.kite!.rowU!, f!.kite!.colU] },
      !kiteCrossingCut(move!, f!),
    );
  }
  if (t === S.COLORING) {
    const c = f!.colour;
    q = `Why can ${struck} go?`;
    const both = 'Each strong link has ' + aN(n) + ' at both ends.',
      bothWhy: Words = ['Only at one end.', `One end of a strong link is ${N}. The other never is.`];
    if (c!.rule === 'wrap') {
      const C = setName(c!.clash!.side),
        O = setName(1 - c!.clash!.side),
        K = unitKind(c!.clash!.u);
      const shape = (side: string) => side + ' ' + (side === 'green' ? 'circles' : 'diamonds');
      right = [
        cap(C) + ' can’t be ' + n + ': two ' + shape(C) + ' share an area.',
        'If ' + shape(C) + ' were ' + n + ', an area would have two ' + n + 's.',
      ];
      W(
        'Two ' + shape(C) + ' share an area, so ' + C + ' must be ' + n + '.',
        [`Then the ${K} has two ${N}s.`, `Two ${shape(C)} are in the outlined ${K}, so ${C} can’t be ${N}.`],
        { outline: [c!.clash!.u] },
      );
      W(
        cap(shape(O)) + ' lose their ' + n + 's: they see ' + shape(C) + '.',
        [`The ${shape(O)} stay.`, `Seeing the other color doesn’t rule ${O} out.`],
        {},
      );
      W(both, bothWhy, {});
    } else {
      right = [
        'Whichever color is ' + n + ', these squares see it.',
        'One color is ' + n + ', and these squares see both colors.',
      ];
      W(
        'Green (circles) is ' + n + ', and these squares see green.',
        ['You don’t know that yet.', `Either color could be the ${N}s.`],
        {},
      );
      W(
        'Both colors are ' + n + ', so everything near them loses ' + n + '.',
        ['Only one color is.', `If the green circles are ${N}, the pink diamonds aren’t.`],
        {},
      );
      W(both, bothWhy, {});
    }
  }
  if (t === S.SKYSCRAPER) {
    const sk = f!.sky;
    q = `Why can ${struck} go?`;
    right = ['At least one roof square is ' + n + '.', 'If one roof square isn’t ' + n + ', the other one is.'];
    W(
      'Each floor square is ' + n + '.',
      ['They can’t both be.', `The outlined floor squares share a ${unitKind(sk!.floorU!)}, so only one can be ${N}.`],
      {},
    );
    W(
      'Seeing just one roof square would be enough.',
      ['Seeing one isn’t enough.', `That one might not be ${N}. Only a square that sees both green squares is safe.`],
      {},
    );
    W(
      'Each ' + sk!.baseKind + ' has two ' + n + 's, so all four squares are ' + n + '.',
      [`Each ${sk!.baseKind} gets one ${N}.`, `So only two of the four squares are ${N}.`],
      { outline: sk!.baseU },
    );
    W(
      'The four squares make a rectangle, like an X-Wing.',
      ['It isn’t a rectangle.', 'The green roof squares don’t line up.'],
      {},
    );
  }
  if (t === S.XYWING) {
    const [px, py, z] = f!.xyz!;
    q = `Why can ${struck} go?`;
    right = [
      'The pivot is ' + px + ' or ' + py + '. Either way, one wing is ' + z + '.',
      'One of the wings has to be ' + z + '.',
    ];
    W(
      'Seeing just one wing would be enough.',
      ['Seeing one isn’t enough.', `The ${z} might be in the other green wing. A square has to see both.`],
      {},
    );
    W(
      'The pivot has two notes, so guess that it’s ' + px + '.',
      ['Never guess.', `The outlined pivot could just as well be ${py}.`],
      {},
    );
    W(
      'The wings and the pivot share ' + z + ', so the pivot is ' + z + '.',
      ['The pivot can’t be.', `The outlined pivot has no ${z} note at all.`],
      {},
    );
    W(
      'Both wings have ' + aN(z) + ' note, so neither is ' + z + '.',
      ['Either wing still can be.', `Sharing a note doesn’t rule the ${z} out.`],
      {},
    );
  }
  if (t === S.XYZWING) {
    const [, , z] = f!.xyz!;
    q = `Why can ${struck} go?`;
    right = ['The ' + z + ' is in the pivot or in a wing.', 'One of the three squares has to be ' + z + '.'];
    W(
      'Seeing just the two wings would be enough.',
      ['The pivot counts too.', `The ${z} could be in the outlined pivot. A square has to see all three.`],
      {},
    );
    W(
      'The pivot has three notes, so it can’t be ' + z + '.',
      ['It still can be.', `${z} is one of the outlined pivot’s three notes.`],
      {},
    );
    W(
      'The wings share ' + z + ', so the pivot can drop its ' + z + '.',
      ['The pivot keeps it.', `The outlined pivot can still be ${z}. The wings don’t change that.`],
      {},
    );
    W(
      'All three squares are ' + z + '.',
      ['Only one can be.', 'The outlined pivot shares an area with each green wing.'],
      {},
    );
  }
  if (t === S.WWING) {
    const w = f!.ww,
      X = w!.x,
      Y = w!.y;
    q = `Why can ${struck} go?`;
    right = [
      'One of the wings has to be ' + X + '.',
      'If neither wing is ' + X + ', the link can’t have its ' + Y + '.',
    ];
    W(
      'Both wings are ' + X + ', so everything near them loses ' + X + '.',
      ['Only one has to be.', `You don’t know which of the green wings is ${X}.`],
      {},
    );
    W('The wings are a naked pair.', ['They aren’t a pair.', 'The green wings don’t share a row, column or box.'], {});
    W(
      'Seeing one end of the link would be enough.',
      ['The link is on another number.', `It’s about ${Y}. Seeing one of its ends says nothing about ${X}.`],
      {},
    );
    W(
      'Both ends of the link are ' + Y + ', so neither wing can be ' + Y + '.',
      ['Only one end is.', `One end of a strong link is ${Y}. The other never is.`],
      {},
    );
    W(
      'Seeing just one wing would be enough.',
      ['Seeing one isn’t enough.', `You don’t know which green wing will be ${X}.`],
      {},
    );
  }
  if (t === S.ER) {
    const e = f!.er;
    q = `Why can ${struck} go?`;
    right = [
      'If it were ' + n + ', the box’s ' + n + ' would have no place.',
      'Whichever end of the link is ' + n + ', this square sees ' + aN(n) + '.',
    ];
    W(
      'The box’s ' + n + 's all sit in one line.',
      ['They’re in two lines.', `The green ${N}s are in a row and a column of the box.`],
      { outline: [e!.boxU] },
    );
    W(
      'This square sees both ends of the strong link.',
      ['It sees only the far end.', 'The end in line with the box doesn’t see it.'],
      {},
    );
    W(
      'Both ends of the link are ' + n + '.',
      ['Only one end is.', `One end of a strong link is ${N}. The other never is.`],
      {},
    );
    W(
      'The box’s ' + n + ' must be in ' + unitSay(e!.nearU) + '.',
      ['You don’t know that yet.', `The box’s ${N} could be in its row or in its column.`],
      { outline: [e!.boxU] },
    );
    W(
      'The empty part has no ' + n + ', so this square can’t be ' + n + '.',
      ['That rules nothing out.', `The empty part of the box just has no ${N} notes.`],
      { outline: [e!.boxU] },
    );
  }
  if (t === S.STRONG) {
    const U = unitSay(x.unit),
      K = unitKind(x.unit),
      [a, c] = move!.key as CellDigit,
      both = size(m![a]!) === 2 && size(m![c]!) === 2;
    q = 'Why is this a strong link?';
    right = [`The ${N} has no other place to go in ${U}.`, `Only these two squares in ${U} can be ${N}.`];
    W(
      'Both squares have exactly two notes.',
      [
        'Other notes don’t matter.',
        `One could be ${list(values(m![a]!), 'or')}, the other ${list(values(m![c]!), 'or')}.`,
      ],
      {},
      !both,
    );
    W(
      'Both of these squares in the ' + K + ' will end up as ' + n + '.',
      ['They can’t both be.', `They share the ${K}, and it gets one ${N}.`],
      {},
    );
    for (const v of commonUnits(move!.key).filter((v) => v !== x.unit)) {
      const o = units[v]!.filter((i) => !b[i] && m![i]! & bit(n!));
      W(
        `Only these two squares in ${unitSay(v)} can be ${N}.`,
        [
          `Not in that ${unitKind(v)}.`,
          `The outlined ${unitKind(v)} has ${numWord(o.length)} places for ${N}. Count the ${K}.`,
        ],
        { outline: [v] },
        o.length > 2 && !units[v]!.some((i) => b[i] === n),
      );
    }
    W(
      'No other square on the whole board can still be ' + n + '.',
      ['Only the ' + K + ' matters.', `Other squares on the board can still be ${N}.`],
      {},
    );
  }
  if (t === S.CORNER) {
    const UK = unitKind(x.unit),
      k = move!.key.length,
      K = numWord(k),
      blank = units[x.unit]!.filter((j) => !b[j]),
      all = k === 2 ? 'both' : 'all three';
    q = `Why do these ${K} squares get a corner ${N}?`;
    right = [
      'Only these squares in the ' + UK + ' can still take ' + aN(n) + '.',
      'Every other empty square in the ' + UK + ' already sees ' + aN(n) + '.',
    ];
    W(
      'The ' + n + ' goes in ' + all + ' of them.',
      [`It can’t go in ${all}.`, `A box gets just one ${N}. A corner note is only a maybe.`],
      {},
    );
    W(
      'The ' + UK + ' has just ' + K + ' empty squares left.',
      [`There are ${numWord(blank.length)} empty squares.`, `Look at the outlined ${UK} again.`],
      { outline: [x.unit] },
      blank.length > k,
    );
    for (const [w, U2, other] of [
      ['row', rowOf, 'column'],
      ['column', colOf, 'row'],
    ] as const) {
      const o = blank.filter((j) => !move!.key.includes(j) && !units[U2(j)]!.some((c) => b[c] === n));
      W(
        'Only these squares in the ' + UK + ' have no ' + n + ' in their ' + w + '.',
        [
          'Not the only ones.',
          o.length === 1
            ? `The outlined square has no ${N} in its ${w} either. Its ${other} rules it out.`
            : `The outlined squares have no ${N} in their ${w} either. A ${other} rules each one out.`,
        ],
        { miss: o },
        o.length > 0,
      );
    }
    W(
      'Every square that could be ' + aN(n) + ' gets a corner note.',
      ['Only in some boxes.', 'A box gets corner notes once a number is down to two or three places.'],
      {},
    );
  }
  if (t === S.CENTER) {
    const i = x.cell,
      ns = x.notes,
      D = list(ns!),
      missing = (u: number) => digits.filter((d) => !units[u]!.some((j) => b[j] === d));
    q = 'Why are ' + D + ' the center notes here?';
    right = [
      'Every other number is already in its row, column or box.',
      'Its box, row and column hold every other number.',
    ];
    for (const [u, w] of [
      [rowOf(i), 'row'],
      [colOf(i), 'column'],
      [boxOf(i), 'box'],
    ] as const) {
      const M = missing(u);
      W(
        'Only ' + D + ' are missing from its ' + w + '.',
        [`The ${w} needs more than that.`, `The outlined ${w} is still missing ${list(M)}.`],
        { outline: [u] },
        M.length > ns!.length,
      );
    }
    const rc = digits.filter((d) => ![rowOf(i), colOf(i)].some((u) => units[u]!.some((j) => b[j] === d))),
      boxOnly = rc.filter((d) => !ns!.includes(d));
    W(
      'Only ' + D + ' are missing from its row and column.',
      ['The box helps too.', `The outlined row and column still leave ${list(rc)}.`],
      { outline: [rowOf(i), colOf(i)] },
      boxOnly.length > 0,
    );
    W(
      'Center notes list every other number, not what fits.',
      ['It’s the other way round.', 'Center notes are what a square can still be.'],
      {},
    );
  }
  // a wording of the right answer and three wrong ones, picked per board so a round can't be learned by heart
  const answer = Array.isArray(right) ? right[hash(x.id + 'r') % right.length]! : right;
  // three wrong ones whose lengths keep the right answer from standing out
  const pool_ = seededShuffle(opts, hash(x.id + 'w')),
    fits = (w: AnswerOption[]) => {
      const avg = w.reduce((a, o) => a + o.text.length, 0) / w.length;
      return answer.length <= avg * 1.6 && answer.length >= avg * 0.6;
    };
  const wrongs = [...choose(pool_, 3)].find(fits) ?? pool_.slice(0, 3);
  const all = seededShuffle([{ text: answer, right: true }, ...wrongs], hash(x.id + 'opts'));
  return { q, all };
}
