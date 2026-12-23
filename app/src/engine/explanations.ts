import { S } from './curriculum';
import {
  aN,
  boxOf,
  cap,
  colOf,
  hash,
  list,
  numWord,
  plural,
  rowOf,
  seededShuffle,
  unitKind,
  unitName,
  unitsOfCell,
} from './words';
import { bit, box, choose, col, digits, peers, row, size, units, values } from './solver';
import { colourName, commonUnits, kiteCrossingCut, lineList, scanVia } from './facts';
import { blockersOf } from './position';
/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/restrict-plus-operands -- Catalog invariants and legacy message interpolation. */
import type { AnswerOption, FeedbackMarks, Position } from './question';
import type { CellDigit } from './types';
export function explainSet(x: Position) {
  const { t, b, m, move, facts: f } = x;
  const n = f?.digit;
  const opts: AnswerOption[] = [];
  let q = '',
    right: string | string[] = '';
  const W = (text: string, why: string, marks: FeedbackMarks = {}, valid = true) => {
    if (valid) opts.push({ text, why, marks });
  };
  if (t === S.SCAN) {
    const u = x.unit,
      U = unitName(u),
      i = move!.put![0];
    const blank = units[u]!.filter((j) => !b[j] && j !== i);
    const K = unitKind(u);
    // C17 (Review 4): one way of saying it for every option ("sees a 5 in its …"), so they differ by the idea (which
    // lines, or how many squares), not by wording. The area is in the question, so the options lead with what differs;
    // a right wording without "or" and a wrong one with it, so no one word gives the answer away (Codex R5 #2)
    q = 'Why must ' + U + '’s ' + n + ' go here?';
    right = [
      'Every other empty square sees ' + aN(n) + ' in its ' + scanVia(u) + '.',
      'The other empty squares can’t be ' + n + ': each one sees ' + aN(n) + '.',
    ];
    W(
      'It’s the only empty square left in the ' + K + '.',
      cap(U) + ' has ' + numWord(blank.length + 1) + ' empty squares, not just this one.',
      { outline: [u] },
    );
    W(
      'It sees no ' + n + ' in its ' + scanVia(u) + '.',
      'True, but that says only that ' + n + ' can go here, not that it must.',
      { outline: [u] },
    );
    const lineKind = u < 9 ? 'column' : 'row',
      lineOf = u < 9 ? col : row;
    const notByLine = blank.filter((j) => !b.some((v, k) => v === n && lineOf(k) === lineOf(j)));
    W(
      'Every other empty square sees ' + aN(n) + ' in its ' + lineKind + '.',
      'Not all of them: the outlined ' +
        plural(notByLine.length, 'square') +
        ' ' +
        (notByLine.length === 1 ? 'has' : 'have') +
        ' no ' +
        n +
        ' in ' +
        (notByLine.length === 1 ? 'its' : 'their') +
        ' ' +
        lineKind +
        '.',
      { miss: notByLine },
      notByLine.length > 0 && u < 18,
    );
    const boxFree = blank.filter((j) => !units[boxOf(j)]!.some((k) => b[k] === n));
    W(
      'It’s the only square in the ' + K + ' with no ' + n + ' in its box.',
      'The outlined ' +
        plural(boxFree.length, 'square') +
        ' ' +
        (boxFree.length === 1 ? 'has' : 'have') +
        ' no ' +
        n +
        ' in ' +
        (boxFree.length === 1 ? 'its' : 'their') +
        ' box either.',
      { miss: boxFree },
      boxFree.length > 0 && u < 18,
    );
    const boxNotByBox = blank.filter((j) => !units[boxOf(j)]!.some((k) => b[k] === n));
    if (u >= 18) {
      const notByRow = blank.filter((j) => !units[rowOf(j)]!.some((k) => b[k] === n));
      W(
        'Every other empty square sees ' + aN(n) + ' in its row.',
        'Not all of them: the outlined ' +
          plural(notByRow.length, 'square') +
          ' ' +
          (notByRow.length === 1 ? 'has' : 'have') +
          ' no ' +
          n +
          ' in ' +
          (notByRow.length === 1 ? 'its' : 'their') +
          ' row.',
        { miss: notByRow },
        notByRow.length > 0,
      );
      const notByCol = blank.filter((j) => !units[colOf(j)]!.some((k) => b[k] === n));
      W(
        'Every other empty square sees ' + aN(n) + ' in its column.',
        'Not all of them: the outlined ' +
          plural(notByCol.length, 'square') +
          ' ' +
          (notByCol.length === 1 ? 'has' : 'have') +
          ' no ' +
          n +
          ' in ' +
          (notByCol.length === 1 ? 'its' : 'their') +
          ' column.',
        { miss: notByCol },
        notByCol.length > 0,
      );
    } else
      W(
        'Every other empty square sees ' + aN(n) + ' in its box.',
        'Not all of them: the outlined ' +
          plural(boxNotByBox.length, 'square') +
          ' ' +
          (boxNotByBox.length === 1 ? 'has' : 'have') +
          ' no ' +
          n +
          ' in ' +
          (boxNotByBox.length === 1 ? 'its' : 'their') +
          ' box.',
        { miss: boxNotByBox },
        boxNotByBox.length > 0,
      );
  }
  if (t === S.NOTES) {
    const i = x.cell,
      d = x.missing![hash(x.id) % x.missing!.length];
    const kind = unitKind(blockersOf(b, i, d!)[0]!);
    x.askDigit = d;
    q = 'Why isn’t ' + d + ' one of this square’s notes?';
    right = 'There’s already ' + aN(d) + ' in this square’s ' + kind + '.';
    for (const k of ['row', 'column', 'box'])
      if (k !== kind)
        W(
          'There’s already ' + aN(d) + ' in this square’s ' + k + '.',
          'Check the ' + k + ' again (outlined): there’s no ' + d + ' in it.',
          { outline: [{ row: rowOf(i), column: colOf(i), box: boxOf(i) }[k]!] },
        );
    W(
      'A square in its row already has ' + d + ' as a note.',
      'A note is only a maybe. Only a placed number stops a square from being ' + d + '.',
      {},
    );
  }
  if (t === S.NAKED_SINGLE) {
    const i = move!.put![0];
    q = 'Why must ' + n + ' go here?';
    right = [
      'Its row, column and box have every number except ' + n + '.',
      'This square has only one note left, and that’s ' + n + '.',
    ];
    const rowMissing = digits.filter((d) => !units[rowOf(i)]!.some((j) => b[j] === d));
    W(
      n + ' is the only number missing from this square’s row.',
      'The row alone is still missing ' + list(rowMissing) + '.',
      { outline: [rowOf(i)] },
      rowMissing.length > 1,
    );
    const others = units[boxOf(i)]!.filter((j) => j !== i && m![j]! & bit(n!));
    W(
      'No other square in its box has ' + aN(n) + ' note.',
      'Other squares in the box have ' + n + ' notes too (outlined).',
      { miss: others },
      others.length > 0,
    );
    const colMissing = digits.filter((d) => !units[colOf(i)]!.some((j) => b[j] === d));
    W(
      n + ' is the only number missing from this square’s column.',
      'The column alone is still missing ' + list(colMissing) + '.',
      { outline: [colOf(i)] },
      colMissing.length > 1,
    );
    W(
      'Its box is missing only one number, and that is ' + n + '.',
      'The box has ' +
        numWord(units[boxOf(i)]!.filter((j) => !b[j]).length) +
        ' empty squares, so it’s missing more than one number.',
      { outline: [boxOf(i)] },
      units[boxOf(i)]!.filter((j) => !b[j]).length > 1,
    );
  }
  if (t === S.HIDDEN_SINGLE) {
    const i = move!.put![0],
      u = f!.unit,
      U = unitName(u!),
      ns = values(m![i]!);
    q = 'Why must ' + n + ' go here?';
    // short enough that the right one isn't always the longest (Codex R5 #2, fresh Claude #57)
    right = [cap(U) + '’s ' + n + ' can’t go anywhere else.', 'In ' + U + ', no other square has ' + aN(n) + ' note.'];
    W(
      'This square has only one note left, and that’s ' + n + '.',
      'This square still has ' + list(ns) + '.',
      {},
      ns.length > 1,
    );
    W(
      n + ' is the only number missing from ' + U + '.',
      cap(U) +
        ' has ' +
        numWord(units[u!]!.filter((j) => !b[j]).length) +
        ' empty squares, so it’s missing more than one number.',
      { outline: [u!] },
      units[u!]!.filter((j) => !b[j]).length > 1,
    );
    W(
      'Its row, column and box have every number except ' + n + '.',
      'That would make it a naked single, but this square still has ' + list(ns) + ' as notes.',
      { outline: [u!] },
      ns.length > 1,
    );
    const elsewhere = unitsOfCell(i).filter((v) => v !== u && units[v]!.filter((j) => m![j]! & bit(n!)).length > 1);
    W(
      'In its row, column and box, ' + n + ' has just this one place.',
      'Not every one: in ' + unitName(elsewhere[0]!) + ' the ' + n + ' has other places too (outlined).',
      { outline: [elsewhere[0]!] },
      elsewhere.length > 0,
    );
  }
  if (t === S.ELIM) {
    q = 'Why can the marked ' + n + 's be erased?';
    right = [
      'Each one shares a row, column or box with the new ' + n + '.',
      'They all see the new ' + n + ', and an area holds just one ' + n + '.',
    ];
    W(
      'Every note next to a new number has to go.',
      'A new ' + n + ' says nothing about the other numbers, so they stay.',
      {},
    );
    W(
      'There’s just one ' + n + ' on the whole board, so the rest go.',
      'There are nine ' + n + 's on a finished board, not just one.',
      {},
    );
    W(
      'Each one shares a box and a line with the new ' + n + '.',
      'Some of the marked ' + n + 's share only one of those with the new ' + n + '.',
      {},
      move!.cut.some(
        ([j]) => !(box(j) === box(move!.key[0]!) && (row(j) === row(move!.key[0]!) || col(j) === col(move!.key[0]!))),
      ),
    );
    W(
      'They’re all in the same box as the new ' + n + '.',
      'Some of the marked ' + n + 's are outside its box.',
      {},
      move!.cut.some(([j]) => box(j) !== box(move!.key[0]!)),
    );
  }
  if (t === S.NAKED_SUBSET) {
    const D = f!.group,
      k = move!.key.length,
      U = unitName(f!.unit!);
    // the areas the group erases in (a pair in one column and one box uses its digits up in both)
    const cutIn = commonUnits(move!.key).filter((u) => move!.cut.some(([j]) => units[u]!.includes(j))),
      KA = list((cutIn.length ? cutIn : [f!.unit!]).map(unitKind));
    q = 'Why can the marked notes be erased?';
    right = [
      'The pattern squares use up ' + list(D) + ' in the ' + KA + '.',
      cap(numWord(k)) + ' squares hold just ' + numWord(k) + ' numbers between them.',
    ];
    W(
      'The pattern squares share a note, so it stays there.',
      'Sharing one note isn’t enough: squares share notes all the time. Count how many numbers the pattern squares hold between them.',
      {},
    );
    W(
      'Seeing one pattern square rules out ' + list(D) + '.',
      'Seeing just one pattern square isn’t enough: that square might be a different number from the one you’d erase. Only a square in ' +
        list(commonUnits(move!.key).map(unitName), 'or') +
        ' (outlined) sees ' +
        (k === 2 ? 'both' : 'all ' + numWord(k)) +
        '.',
      { outline: commonUnits(move!.key) },
    );
    W(
      list(D) + ' have nowhere else to go in the ' + unitKind(f!.unit!) + '.',
      'That’s a hidden group. The pattern squares hold only ' +
        list(D) +
        ', and the rest of ' +
        U +
        ' (outlined) still has ' +
        list(D, 'or') +
        ' notes.',
      { outline: [f!.unit!] },
    );
  }
  if (t === S.HIDDEN_SUBSET) {
    const D = f!.group,
      U = unitName(f!.unit!);
    q = 'Why can the marked notes be erased?';
    right = [
      'No other square in the ' + unitKind(f!.unit!) + ' can be ' + list(D, 'or') + '.',
      list(D) + ' need all the pattern squares.',
    ];
    W(
      'The pattern squares hold only ' + list(D) + '.',
      'The pattern squares have other notes too, not only ' + list(D) + '.',
      {},
    );
    W(
      'The rest of the ' + unitKind(f!.unit!) + ' loses its ' + list(D) + ' notes.',
      'No other square in ' +
        U +
        ' (outlined) has ' +
        list(D, 'or') +
        ' notes. The notes to erase (red) are in the pattern squares.',
      { outline: [f!.unit!] },
    );
    W(
      'Every other square in the ' + unitKind(f!.unit!) + ' is full.',
      'Other squares in ' + U + ' are still empty.',
      {},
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
      TO = pointing ? LK : 'box';
    q = 'Why can the marked ' + n + 's be erased?';
    right = [
      'Every ' + n + ' note in the ' + F + ' is in one ' + TO + '.',
      'The ' + F + '’s ' + n + ' goes in the ' + TO + ', so it’s the ' + TO + '’s ' + n + ' too.',
    ];
    W(
      'Every ' + n + ' note in the ' + TO + ' is in one ' + F + '.',
      'Check ' + unitName(to) + ' (outlined): it has ' + n + 's outside the ' + F + ' too.',
      { outline: [to] },
      move!.cut.some(([j]) => !units[from]!.includes(j)),
    );
    const near = (j: number) => move!.key.filter((k) => peers[j]!.includes(k)).length,
      stays = units.flat().filter((j) => {
        return !b[j] && m![j]! & bit(n!) && !move!.key.includes(j) && near(j) && near(j) < move!.key.length;
      });
    W(
      'Seeing one pattern square is enough to lose ' + aN(n) + '.',
      'It isn’t: the ' +
        n +
        ' might be in another pattern square. Only squares that see every pattern square can lose it.',
      { outline: [to] },
      stays.length > 0,
    );
    W(
      'The ' + F + ' already has its ' + n + '.',
      cap(unitName(from)) + ' has no ' + n + ' placed yet.',
      {},
      !units[from]!.some((j) => b[j] === n),
    );
    W(
      'They’re in the same ' + F + ' as the pattern squares.',
      'They’re in the same ' + TO + ', not the same ' + F + '.',
      { outline: [from] },
      move!.cut.some(([j]) => !units[from]!.includes(j)),
    );
  }
  if (t === S.XWING || t === S.SWORDFISH) {
    const s = f!.shape,
      B = lineList(s!.baseKind, s!.bases!),
      C = lineList(s!.crossKind, s!.crosses!),
      K = numWord(s!.bases!.length),
      BK = s!.baseKind + 's',
      CK = s!.crossKind + 's',
      cut = move!.cut.map(([j]) => j);
    q = 'Why can the marked ' + n + 's be erased?';
    right = [
      'The ' + K + ' ' + BK + ' put their ' + n + 's in these ' + CK + ', one in each.',
      'Each of these ' + CK + ' gets its ' + n + ' from the ' + K + ' ' + BK + '.',
    ];
    W(
      'These ' + CK + ' have no ' + n + ' notes outside the ' + K + ' ' + BK + '.',
      'Check ' + C + ' (outlined): they have ' + n + 's outside the pattern squares too.',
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
      'They’re all inside the ' + (t === S.XWING ? 'rectangle' : 'grid') + ' the pattern squares make.',
      'Not all of them, and the shape alone rules nothing out. Look at where ' +
        B +
        ' (outlined) can put their ' +
        n +
        's.',
      { outline: s!.baseU },
      cut.some((j) => !inRows(j) || !inCols(j)),
    );
    W(
      'The ' + K + ' ' + BK + ' already have their ' + n + 's.',
      cap(B) + ' have no ' + n + ' placed yet.',
      { outline: s!.baseU },
      s!.baseU.every((u) => !units[u]!.some((j) => b[j] === n)),
    );
    W(
      'Each one shares a box with a pattern square.',
      'Not all of them, and boxes aren’t part of this pattern.',
      {},
      cut.some((j) => !move!.key.some((k) => box(k) === box(j))),
    );
    W(
      'Seeing one pattern square is enough to lose ' + aN(n) + '.',
      'It isn’t: that square might not be ' + n + '. Only the rest of ' + C + ' (outlined) can lose it.',
      { outline: s!.crossU },
      move!.key.some((k) => peers[k]!.some((j) => m![j]! & bit(n!) && !move!.key.includes(j) && !cut.includes(j))),
    );
  }
  if (t === S.KITE) {
    const K = unitName(f!.kite!.knotBox);
    q = 'Why can ' + n + 's that see both free ends be erased?';
    right = ['At least one free end is ' + n + '.', 'The box holds just one ' + n + ', so a free end is ' + n + '.'];
    W(
      'Both knot squares must be ' + n + '.',
      'The knot squares share ' + K + ', so at most one of them can be ' + n + '.',
      {},
    );
    W(
      'Every square in the kite is ' + n + '.',
      'Each string holds just one ' + n + ', so not every square in the kite can be ' + n + '.',
      {},
    );
    W(
      'Seeing just one free end is enough.',
      'At least one free end is ' +
        n +
        ', but the other one might not be. So only a square that sees both is safe to erase from.',
      {},
    );
    W(
      'The ' + n + ' where the row and column cross always goes.',
      'Where the row and column cross isn’t special on its own.',
      {},
      !kiteCrossingCut(move!, f!),
    );
  }
  if (t === S.COLORING) {
    const c = f!.colour;
    q = 'Why can the marked ' + n + 's be erased?';
    const both = 'Each strong link has ' + aN(n) + ' at both ends.',
      bothWhy = 'A strong link means exactly one end is ' + n + ', never both.';
    if (c!.rule === 'wrap') {
      const C = colourName(c!.clash!.side),
        O = colourName(1 - c!.clash!.side),
        U = unitName(c!.clash!.u);
      const shape = (side: string) => side + ' ' + (side === 'blue' ? 'circles' : 'diamonds');
      right = [
        cap(C) + ' can’t be ' + n + ': two ' + shape(C) + ' share an area.',
        'If ' + shape(C) + ' were ' + n + ', an area would have two ' + n + 's.',
      ];
      W(
        'Two ' + shape(C) + ' share an area, so ' + C + ' must be ' + n + '.',
        'If ' + C + ' were ' + n + ', ' + U + ' would hold two ' + n + 's.',
        {},
      );
      W(
        cap(shape(O)) + ' lose their ' + n + 's: they see ' + shape(C) + '.',
        'Seeing the other color doesn’t rule ' + O + ' out.',
        {},
      );
      W(both, bothWhy, {});
    } else {
      right = [
        'Whichever color is ' + n + ', these squares see it.',
        'One color is ' + n + ', and these squares see both colors.',
      ];
      W('Blue (circles) is ' + n + ', and these squares see blue.', 'You don’t know yet which color is ' + n + '.', {});
      W(
        'Both colors are ' + n + ', so everything near them loses ' + n + '.',
        'Only one color of the chain is ' + n + ', never both.',
        {},
      );
      W(both, bothWhy, {});
    }
  }
  if (t === S.SKYSCRAPER) {
    const sk = f!.sky;
    q = 'Why can ' + n + 's that see both roof squares be erased?';
    right = ['At least one roof square is ' + n + '.', 'If one roof square isn’t ' + n + ', the other one is.'];
    W(
      'Each floor square is ' + n + '.',
      'The floor squares share a ' + unitKind(sk!.floorU!) + ', so they can’t both be ' + n + '.',
      {},
    );
    W(
      'Seeing just one roof square would be enough.',
      'At least one roof square is ' +
        n +
        ', but the other one might not be. So only a square that sees both is safe to erase from.',
      {},
    );
    W(
      'Each ' + sk!.baseKind + ' has two ' + n + 's, so all four squares are ' + n + '.',
      'Each ' + sk!.baseKind + ' holds just one ' + n + ', so only two of the four squares are ' + n + '.',
      {},
    );
    W(
      'The four squares make a rectangle, like an X-Wing.',
      'It isn’t a rectangle. The roof squares don’t line up.',
      {},
    );
  }
  if (t === S.XYWING) {
    const [px, py, z] = f!.xyz!;
    q = 'Why can ' + z + 's that see both wings be erased?';
    right = [
      'The pivot is ' + px + ' or ' + py + '. Either way, one wing is ' + z + '.',
      'One of the wings has to be ' + z + '.',
    ];
    W(
      'Seeing just one wing would be enough.',
      'Seeing one wing isn’t enough: that wing might be its other number, with the ' +
        z +
        ' in the other wing. A square has to see both.',
      {},
    );
    W(
      'The pivot has two notes, so guess that it’s ' + px + '.',
      'Never assume: the pivot could just as well be ' + py + '.',
      {},
    );
    W(
      'The wings and the pivot share ' + z + ', so the pivot is ' + z + '.',
      'The pivot has no ' + z + ' note at all.',
      {},
    );
    W(
      'Both wings have ' + aN(z) + ' note, so neither is ' + z + '.',
      'Sharing a note doesn’t rule it out: either wing can still be ' + z + '.',
      {},
    );
  }
  if (t === S.XYZWING) {
    const [, , z] = f!.xyz!;
    q = 'Why can ' + z + 's that see all three squares be erased?';
    right = ['The ' + z + ' is in the pivot or in a wing.', 'One of the three squares has to be ' + z + '.'];
    W(
      'Seeing just the two wings would be enough.',
      'The ' +
        z +
        ' could be in the pivot instead: it has ' +
        aN(z) +
        ' note too. A square has to see the pivot as well.',
      {},
    );
    W(
      'The pivot has three notes, so it can’t be ' + z + '.',
      'Three notes alone don’t rule out ' + z + ': it’s still one of the pivot’s notes.',
      {},
    );
    W(
      'The wings share ' + z + ', so the pivot can drop its ' + z + '.',
      'The pivot can still be ' + z + '. The wings sharing it doesn’t change that.',
      {},
    );
    W('All three squares are ' + z + '.', 'They can’t all be ' + z + ': the pivot shares an area with each wing.', {});
  }
  if (t === S.WWING) {
    const w = f!.ww,
      X = w!.x,
      Y = w!.y;
    q = 'Why can ' + X + 's that see both wings be erased?';
    right = [
      'One of the wings has to be ' + X + '.',
      'If neither wing is ' + X + ', the link can’t have its ' + Y + '.',
    ];
    W(
      'Both wings are ' + X + ', so everything near them loses ' + X + '.',
      'Only one wing needs to be ' + X + ', and you don’t know which.',
      {},
    );
    W('The wings are a naked pair.', 'They don’t share a row, column or box, so they aren’t a pair.', {});
    W(
      'Seeing one end of the link would be enough.',
      'The link is about ' + Y + ', not ' + X + '. Seeing one of its ends says nothing about ' + X + '.',
      {},
    );
    W(
      'Both ends of the link are ' + Y + ', so neither wing can be ' + Y + '.',
      'A strong link means exactly one end is ' + Y + ', never both.',
      {},
    );
    W(
      'Seeing just one wing would be enough.',
      'You don’t know which wing it’ll be, so seeing just one isn’t enough.',
      {},
    );
  }
  if (t === S.ER) {
    const e = f!.er,
      NL = unitName(e!.nearU);
    q = 'Why can the marked ' + n + ' be erased?';
    right = [
      'If it were ' + n + ', the box’s ' + n + ' would have no place.',
      'Whichever end of the link is ' + n + ', this square sees ' + aN(n) + '.',
    ];
    W('The box’s ' + n + 's all sit in one line.', 'They sit in a row and a column, not in one line.', {
      outline: [e!.boxU],
    });
    W('This square sees both ends of the strong link.', 'It doesn’t see the near end of the link.', {});
    W('Both ends of the link are ' + n + '.', 'A strong link means exactly one end is ' + n + ', never both.', {});
    W('The box’s ' + n + ' must be in ' + NL + '.', 'You don’t know yet which line holds the box’s ' + n + '.', {});
    W(
      'The empty part has no ' + n + ', so this square can’t be ' + n + '.',
      'The empty part just has no ' + n + ' notes. On its own it rules nothing out.',
      { outline: [e!.boxU] },
    );
  }
  if (t === S.STRONG) {
    const U = unitName(x.unit),
      [a, c] = move!.key as CellDigit,
      both = size(m![a]!) === 2 && size(m![c]!) === 2;
    q = 'Why is this a strong link?';
    right = [
      'The ' + n + ' has no other place to go in ' + U + '.',
      'Only these two squares in ' + U + ' can be ' + n + '.',
    ];
    W(
      'Both squares have exactly two notes.',
      'Count the notes: ' + list(values(m![a]!)) + ' in one, ' + list(values(m![c]!)) + ' in the other.',
      {},
      !both,
    );
    W(
      'Both of these squares in the ' + unitKind(x.unit) + ' will end up as ' + n + '.',
      'They share ' + U + ', so they can’t both be ' + n + '.',
      {},
    );
    for (const v of commonUnits(move!.key).filter((v) => v !== x.unit)) {
      const o = units[v]!.filter((i) => !b[i] && m![i]! & bit(n!));
      W(
        'Only these two squares in ' + unitName(v) + ' can be ' + n + '.',
        'Not in ' +
          unitName(v) +
          ': it has ' +
          numWord(o.length) +
          ' ' +
          n +
          ' notes (outlined). Count them in ' +
          U +
          '.',
        { outline: [v] },
        o.length > 2 && !units[v]!.some((i) => b[i] === n),
      );
    }
    W(
      'No other square on the whole board can still be ' + n + '.',
      'Other squares on the board can still be ' + n + '.',
      {},
    );
  }
  if (t === S.CORNER) {
    const U = unitName(x.unit),
      UK = unitKind(x.unit),
      k = move!.key.length,
      K = numWord(k),
      blank = units[x.unit]!.filter((j) => !b[j]);
    q = 'Why mark ' + aN(n) + ' in these ' + K + ' squares?';
    right = [
      'Only these squares in the ' + UK + ' can still take ' + aN(n) + '.',
      'Every other empty square in the ' + UK + ' already sees ' + aN(n) + '.',
    ];
    W(
      'The ' + n + ' goes in ' + (k === 2 ? 'both' : 'all three') + ' of them.',
      'A box holds just one ' + n + ', so it can’t go in ' + (k === 2 ? 'both' : 'all three') + '.',
      {},
    );
    W(
      'The ' + UK + ' has just ' + K + ' empty squares left.',
      cap(U) + ' has ' + numWord(blank.length) + ' empty squares.',
      { outline: [x.unit] },
      blank.length > k,
    );
    for (const [w, U2] of [
      ['row', rowOf],
      ['column', colOf],
    ] as const) {
      const o = blank.filter((j) => !move!.key.includes(j) && !units[U2(j)]!.some((c) => b[c] === n));
      W(
        'Only these squares in the ' + UK + ' have no ' + n + ' in their ' + w + '.',
        'Not the only ones: the outlined ' +
          plural(o.length, 'square') +
          ' ' +
          (o.length === 1 ? 'has' : 'have') +
          ' no ' +
          n +
          ' in ' +
          (o.length === 1 ? 'its' : 'their') +
          ' ' +
          w +
          ' either. ' +
          (o.length === 1 ? 'It’s' : 'They’re') +
          ' blocked by ' +
          aN(n) +
          ' in ' +
          (o.length === 1 ? 'its' : 'their') +
          ' ' +
          (w === 'row' ? 'column' : 'row') +
          '.',
        { miss: o },
        o.length > 0,
      );
    }
    W(
      'Every square that could be ' + aN(n) + ' gets a corner mark.',
      'Only a box that’s down to two or three places gets marks. More than that is just clutter.',
      {},
    );
  }
  if (t === S.CENTER) {
    const i = x.cell,
      ns = x.notes,
      D = list(ns!),
      missing = (u: number) => digits.filter((d) => !units[u]!.some((j) => b[j] === d));
    q = 'Why are ' + D + ' the center marks here?';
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
        'Its ' + w + ' alone is still missing ' + list(M) + '.',
        { outline: [u] },
        M.length > ns!.length,
      );
    }
    const rc = digits.filter((d) => ![rowOf(i), colOf(i)].some((u) => units[u]!.some((j) => b[j] === d))),
      boxOnly = rc.filter((d) => !ns!.includes(d));
    W(
      'Only ' + D + ' are missing from its row and column.',
      'Its row and column still leave ' + list(rc) + '.',
      { outline: [rowOf(i), colOf(i)] },
      boxOnly.length > 0,
    );
    W(
      'Center marks list every other number, not what fits.',
      'It’s the other way round: center marks are what a square can still be.',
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
