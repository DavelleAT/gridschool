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
import { bit, box, choose, col, digits, row, size, units, values } from './solver';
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
      'It’s the only empty square in the ' + K + ' with no ' + n + ' in its box.',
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
      'Its row, column and box already contain every number except ' + n + '.',
      'This square has only one note left, so ' + n + ' is all that fits.',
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
      'No other square in its box has ' + aN(n) + ' note, so the ' + n + ' goes here.',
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
      'Its box is missing only one number, and that number is ' + n + '.',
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
    right = [
      cap(U) + ' needs ' + aN(n) + ', and only this square in it can take one.',
      'In ' + U + ', no other square has ' + aN(n) + ' note.',
    ];
    W(
      'This square has only one note left, so ' + n + ' is all that fits.',
      'This square still has ' + list(ns) + '.',
      {},
      ns.length > 1,
    );
    W(
      cap(U) + ' is missing only one number, and that number is ' + n + '.',
      cap(U) +
        ' has ' +
        numWord(units[u!]!.filter((j) => !b[j]).length) +
        ' empty squares, so it’s missing more than one number.',
      { outline: [u!] },
      units[u!]!.filter((j) => !b[j]).length > 1,
    );
    W(
      'Its row, column and box already contain every number except ' + n + '.',
      'That would make it a naked single, but this square still has ' + list(ns) + ' as notes.',
      { outline: [u!] },
      ns.length > 1,
    );
    const elsewhere = unitsOfCell(i).filter((v) => v !== u && units[v]!.filter((j) => m![j]! & bit(n!)).length > 1);
    W(
      'In every row, column and box through this square, ' + n + ' has just this one place.',
      'Not every one: in ' + unitName(elsewhere[0]!) + ' the ' + n + ' has other places too (outlined).',
      { outline: [elsewhere[0]!] },
      elsewhere.length > 0,
    );
  }
  if (t === S.ELIM) {
    q = 'Why can the marked ' + n + 's be erased?';
    right = [
      'Each one shares a row, column or box with the ' + n + ' that was just placed.',
      'They can all see the new ' + n + ', and no row, column or box can hold two ' + n + 's.',
    ];
    W(
      'Every note in a square next to a new number has to be cleared.',
      'A new ' + n + ' says nothing about the other numbers, so they stay.',
      {},
    );
    W(
      cap(aN(n)) + ' appears once on the whole board, so every other ' + n + ' note goes.',
      'There are nine ' + n + 's on a finished board, not just one.',
      {},
    );
    W(
      'They’re out of date only where a square shares both a box and a row or column.',
      'Some of the marked ' + n + 's share only one of those with the new ' + n + '.',
      {},
      move!.cut.some(
        ([j]) => !(box(j) === box(move!.key[0]!) && (row(j) === row(move!.key[0]!) || col(j) === col(move!.key[0]!))),
      ),
    );
    W(
      'Only the ' + n + ' notes in the same box as the new ' + n + ' need to go.',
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
      UA = cutIn.length ? list(cutIn.map(unitName)) : U;
    q = 'Why can the marked notes be erased?';
    right = [
      'The ' + numWord(k) + ' pattern squares only hold ' + list(D) + ', so those numbers are used up in ' + UA + '.',
      cap(numWord(k)) +
        ' squares in ' +
        UA +
        ' share just ' +
        numWord(k) +
        ' numbers, ' +
        list(D) +
        ', so no other square there can be one of them.',
    ];
    W(
      'The pattern squares share a note, so that note can’t appear anywhere else in ' + U + '.',
      'Sharing one note isn’t enough: squares share notes all the time. Count how many numbers the pattern squares hold between them.',
      {},
    );
    W(
      'The pattern squares need ' + list(D) + ', so any square that sees one of them can drop those numbers.',
      'Seeing just one pattern square isn’t enough: that square might be a different number from the one you’d erase. Only a square in ' +
        list(commonUnits(move!.key).map(unitName), 'or') +
        ' (outlined) sees ' +
        (k === 2 ? 'both' : 'all ' + numWord(k)) +
        '.',
      { outline: commonUnits(move!.key) },
    );
    W(
      list(D) + ' have nowhere else to go in ' + U + ', so the pattern squares drop their other notes.',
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
      'In ' + U + ', ' + list(D) + ' only fit in the pattern squares, so those squares must hold ' + list(D) + '.',
      list(D) +
        ' have no other place in ' +
        U +
        ', so the pattern squares are taken by them and lose their other notes.',
    ];
    W(
      'The pattern squares hold only ' + list(D) + ', so those numbers can go from the rest of ' + U + '.',
      'The pattern squares have other notes too, not only ' + list(D) + '.',
      {},
    );
    W(
      'In ' +
        U +
        ', ' +
        list(D) +
        ' only fit in the pattern squares, so the other squares in ' +
        U +
        ' lose their ' +
        list(D, 'and') +
        ' notes.',
      'No other square in ' +
        U +
        ' (outlined) has ' +
        list(D, 'or') +
        ' notes. The notes to erase (red) are in the pattern squares.',
      { outline: [f!.unit!] },
    );
    W(
      'Every other square in ' + U + ' is full, so the pattern squares keep only ' + list(D) + '.',
      'Other squares in ' + U + ' are still empty.',
      {},
      units[f!.unit!]!.some((i) => !b[i] && !move!.key.includes(i)),
    );
  }
  if (t === S.POINTING || t === S.BOXLINE) {
    const B = unitName(f!.box!),
      L = unitName(f!.line!);
    const onLineAll = units[f!.line!]!.filter((i) => m![i]! & bit(n!)).every((i) => box(i) === box(move!.key[0]!));
    const inBoxAll = units[f!.box!]!.filter((i) => m![i]! & bit(n!)).every((i) => units[f!.line!]!.includes(i));
    const alt = hash(x.id + 'r') % 2;
    const pointRight = alt
      ? 'The box’s ' + n + ' has to land on ' + L + ', so no square on ' + L + ' outside ' + B + ' can be ' + n + '.'
      : 'Every ' + n + ' in ' + B + ' sits on ' + L + ', so the rest of ' + L + ' can’t be ' + n + '.';
    const claimRight = alt
      ? L.replace(/^the/, 'The') +
        '’s ' +
        n +
        ' has to land inside ' +
        B +
        ', so the box’s squares off the line can’t be ' +
        n +
        '.'
      : 'Every ' + n + ' on ' + L + ' sits in ' + B + ', so the box’s other squares can’t be ' + n + '.';
    q = 'Why can the marked ' + n + 's be erased?';
    if (t === S.POINTING) {
      right = pointRight;
      W(
        claimRight,
        'Check ' + L + ' (outlined): it has ' + n + 's outside the box too.',
        { outline: [f!.line!] },
        !onLineAll,
      );
    } else {
      right = claimRight;
      W(
        pointRight,
        'Check ' + B + ' (outlined): it has ' + n + 's off the line too.',
        { outline: [f!.box!] },
        !inBoxAll,
      );
    }
    W(
      'The pattern squares share ' + aN(n) + ', so any square that sees one of them loses its ' + n + '.',
      'Seeing one pattern square isn’t enough: the ' +
        n +
        ' might be in another pattern square. Only squares that see every pattern square can lose it.',
      { outline: [t === S.POINTING ? f!.line! : f!.box!] },
    );
    W(
      cap(t === S.POINTING ? B : L) + ' already has its ' + n + ', so the marked squares can’t be ' + n + '.',
      cap(t === S.POINTING ? B : L) + ' has no ' + n + ' placed yet.',
      {},
    );
  }
  if (t === S.XWING || t === S.SWORDFISH) {
    const s = f!.shape,
      B = lineList(s!.baseKind, s!.bases!),
      C = lineList(s!.crossKind, s!.crosses!);
    q = 'Why can the marked ' + n + 's be erased?';
    right = [
      cap(B) + ' must put their ' + n + 's in ' + C + ', so the rest of ' + C + ' can’t be ' + n + '.',
      'Between them, ' + B + ' fill ' + C + ' with one ' + n + ' each, so there’s no room for another ' + n + ' there.',
    ];
    const crossAlso = s!.crossU.every((u) =>
      units[u]!.filter((i) => m![i]! & bit(n!)).every((i) => move!.key.includes(i)),
    );
    W(
      cap(C) + ' must put their ' + n + 's in ' + B + ', so the rest of ' + B + ' can’t be ' + n + '.',
      'Check ' + C + ' (outlined): they have ' + n + 's outside the pattern squares too.',
      { outline: s!.crossU },
      !crossAlso,
    );
    W(
      'The pattern squares form a ' +
        (t === S.XWING ? 'rectangle' : 'grid') +
        ', so any ' +
        n +
        ' inside it can be erased.',
      'The shape alone rules nothing out. Look at where ' + B + ' (outlined) can put their ' + n + 's.',
      { outline: s!.baseU },
    );
    W(
      'Each of ' + B + ' has more than one ' + n + ', so those ' + n + 's can all go.',
      'If every ' + n + ' there went, those ' + s!.baseKind + 's would have nowhere left for the ' + n + '.',
      {},
    );
    W(
      'The ' + n + 's in ' + B + ' are in the same boxes, so the boxes can drop the rest.',
      'Boxes aren’t part of this pattern.',
      {},
    );
  }
  if (t === S.KITE) {
    const K = unitName(f!.kite!.knotBox);
    q = 'Why can the marked ' + n + 's be erased?';
    right = [
      'At least one free end must be ' + n + ', and these squares see both free ends.',
      'The knot box holds at most one ' + n + ', so a free end is ' + n + '. These squares see both free ends.',
    ];
    W(
      'Both knot squares must be ' + n + ', so the box is full of ' + n + 's.',
      'The knot squares share ' + K + ', so at most one of them can be ' + n + '.',
      {},
    );
    W(
      'Every square in the kite is ' + n + ', so everything near it loses ' + n + '.',
      'Each string holds just one ' + n + ', so not every square in the kite can be ' + n + '.',
      {},
    );
    W(
      'Both free ends are ' + n + ', so everything near them loses ' + n + '.',
      'Not both for sure: at least one free end is ' +
        n +
        ', but the other one might not be. So only a square that sees both is safe to erase from.',
      {},
    );
    W(
      'The square where the kite’s row and column cross always loses its ' + n + '.',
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
      right = [
        'Two ' + C + ' squares share ' + U + '. An area can’t hold two ' + n + 's, so ' + C + ' isn’t ' + n + '.',
        cap(C) + ' appears twice in ' + U + ', so ' + C + ' is the false color and loses its ' + n + 's.',
      ];
      W(
        'Two ' + C + ' squares share ' + U + ', so ' + C + ' must be ' + n + '.',
        'If ' + C + ' were ' + n + ', ' + U + ' would hold two ' + n + 's.',
        {},
      );
      W(
        'The ' + O + ' squares see the ' + C + ' ones, so ' + O + ' loses its ' + n + 's.',
        'Seeing the other color doesn’t rule ' + O + ' out.',
        {},
      );
      W(both, bothWhy, {});
    } else {
      right = [
        'One color is all ' + n + 's. Whichever it is, these squares see a square of that color.',
        'These squares see both colors, and one color is ' + n + ', so they can’t be ' + n + '.',
      ];
      W(
        'Blue is ' + n + ', so every square that sees a blue square loses ' + n + '.',
        'You don’t know yet which color is ' + n + '.',
        {},
      );
      W(
        'Every square in the chain is ' + n + ', so everything near it loses ' + n + '.',
        'Only one color of the chain is ' + n + ', never both.',
        {},
      );
      W(both, bothWhy, {});
    }
  }
  if (t === S.SKYSCRAPER) {
    const sk = f!.sky;
    q = 'Why can the marked ' + n + 's be erased?';
    right = [
      'At least one roof square must be ' + n + ', and these squares see both of them.',
      cap(aN(n)) + ' has to sit on the roof, and these squares see both roof squares.',
    ];
    W(
      'One floor square must be ' + n + ', and these squares see both of them.',
      'Nothing forces a floor square to be ' + n + ': both could be other numbers.',
      {},
    );
    W(
      'The roof squares are both ' + n + ', so everything near them loses ' + n + '.',
      'Not both for sure: at least one roof square is ' +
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
      'The four squares make a rectangle, so it works like an X-Wing.',
      'It isn’t a rectangle. The roof squares don’t line up.',
      {},
    );
  }
  if (t === S.XYWING) {
    const [px, py, z] = f!.xyz!;
    q = 'Why can the marked ' + z + 's be erased?';
    right = [
      'The pivot is ' +
        px +
        ' or ' +
        py +
        ', and either way a wing becomes ' +
        z +
        ', so squares seeing both wings lose ' +
        z +
        '.',
      'Whichever the pivot is, one wing ends up ' + z + '. These squares see both wings, so they can’t be ' + z + '.',
    ];
    W(
      'One wing will be ' + z + ', so any square that sees either wing can drop its ' + z + '.',
      'Seeing one wing isn’t enough: that wing might be its other number, with the ' +
        z +
        ' in the other wing. A square has to see both.',
      {},
    );
    W(
      'The pivot has two notes, so we can assume it’s ' + px + ' and follow that.',
      'Never assume: the pivot could just as well be ' + py + '.',
      {},
    );
    W(
      'The pivot and the wings all share ' + z + ', so the pivot is ' + z + '.',
      'The pivot has no ' + z + ' note at all.',
      {},
    );
    W(
      'The two wings share ' + z + ', so neither wing can actually be ' + z + '.',
      'Sharing a note doesn’t rule it out: either wing can still be ' + z + '.',
      {},
    );
  }
  if (t === S.XYZWING) {
    const [, , z] = f!.xyz!;
    q = 'Why can the marked ' + z + 's be erased?';
    right = [
      'The ' + z + ' is in the pivot or a wing, and these squares see all three.',
      'Whatever the pivot is, one of the three squares is ' + z + ', and these squares see all three.',
    ];
    W(
      'One wing will be ' + z + ', so any square that sees both wings loses its ' + z + '.',
      'The ' +
        z +
        ' could be in the pivot instead: it has ' +
        aN(z) +
        ' note too. A square has to see the pivot as well.',
      {},
    );
    W(
      'The pivot has three notes, so it can’t be ' + z + '. Only the wings can.',
      'Three notes alone don’t rule out ' + z + ': it’s still one of the pivot’s notes.',
      {},
    );
    W(
      'The wings share ' + z + ', so the pivot can drop its ' + z + '.',
      'The pivot can still be ' + z + '. The wings sharing it doesn’t change that.',
      {},
    );
    W(
      'All three squares will be ' + z + ', so everything near them loses ' + z + '.',
      'They can’t all be ' + z + ': the pivot shares an area with each wing.',
      {},
    );
  }
  if (t === S.WWING) {
    const w = f!.ww,
      X = w!.x,
      Y = w!.y;
    q = 'Why can the marked ' + X + 's be erased?';
    right = [
      'One wing must be ' + X + ', and these squares see both wings.',
      'If neither wing were ' +
        X +
        ', both would be ' +
        Y +
        ', and the link would have no ' +
        Y +
        '. So one wing is ' +
        X +
        '.',
    ];
    W(
      'Both wings are ' + X + ', so everything near them loses ' + X + '.',
      'Only one wing needs to be ' + X + ', and you don’t know which.',
      {},
    );
    W(
      'The wings hold the same two notes, so they’re a naked pair.',
      'They don’t share a row, column or box, so they aren’t a pair.',
      {},
    );
    W(
      'The link’s ends see the wings, so squares that see an end lose ' + X + '.',
      'The link is about ' + Y + ', not ' + X + '. Seeing one of its ends says nothing about ' + X + '.',
      {},
    );
    W(
      'Both ends of the link are ' + Y + ', so neither wing can be ' + Y + '.',
      'A strong link means exactly one end is ' + Y + ', never both.',
      {},
    );
    W(
      'One wing will be ' + X + ', so any square that sees either wing loses its ' + X + '.',
      'You don’t know which wing it’ll be, so seeing just one isn’t enough.',
      {},
    );
  }
  if (t === S.ER) {
    const e = f!.er,
      NL = unitName(e!.nearU),
      FL = unitName(e!.farU);
    q = 'Why can the marked ' + n + ' be erased?';
    right = [
      'If it were ' +
        n +
        ', the link’s ' +
        n +
        ' would be in ' +
        NL +
        ', and the box would have no room for ' +
        aN(n) +
        '.',
      'Whichever end of the link is ' +
        n +
        ', this square sees ' +
        aN(n) +
        ': the far end itself, or the box’s ' +
        n +
        ' in ' +
        FL +
        '.',
    ];
    W(
      'The box’s ' + n + 's all sit in one line, so the rest of that line loses its ' + n + '.',
      'They sit in a row and a column, not in one line.',
      { outline: [e!.boxU] },
    );
    W('This square sees both ends of the strong link.', 'It doesn’t see the near end of the link.', {});
    W(
      'Both ends of the link are ' + n + ', so squares near them lose ' + n + '.',
      'A strong link means exactly one end is ' + n + ', never both.',
      {},
    );
    W(
      'The box’s ' + n + ' must be in ' + NL + ', so ' + FL + ' loses its ' + n + 's.',
      'You don’t know yet which line holds the box’s ' + n + '.',
      {},
    );
    W(
      'The empty part of the box can’t hold ' + aN(n) + ', so squares in line with it can’t either.',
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
      'Both squares have exactly two notes each.',
      'Count the notes: ' + list(values(m![a]!)) + ' in one, ' + list(values(m![c]!)) + ' in the other.',
      {},
      !both,
    );
    W('Both squares will end up as ' + n + '.', 'They share ' + U + ', so they can’t both be ' + n + '.', {});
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
    W('No other square on the board can be ' + n + '.', 'Other squares on the board can still be ' + n + '.', {});
  }
  if (t === S.CORNER) {
    const U = unitName(x.unit),
      k = move!.key.length,
      K = numWord(k),
      blank = units[x.unit]!.filter((j) => !b[j]);
    q = 'Why mark ' + aN(n) + ' in these ' + K + ' squares?';
    right = [
      'They’re the only squares in ' + U + ' that can still take ' + aN(n) + '.',
      'Every other empty square in ' + U + ' already sees ' + aN(n) + ', so it’s one of these.',
    ];
    W(
      'The ' + n + ' goes in ' + (k === 2 ? 'both' : 'all three') + ' of them, so each one gets a mark.',
      'A box holds just one ' + n + ', so it can’t go in ' + (k === 2 ? 'both' : 'all three') + '.',
      {},
    );
    W(
      cap(U) + ' has just ' + K + ' empty squares left, so they get the marks.',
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
        'They’re the only squares in ' + U + ' with no ' + n + ' in their ' + w + '.',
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
      'Every square on the board that could be ' + aN(n) + ' gets a corner mark.',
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
      'Its row, column and box already hold every other number.',
    ];
    for (const [u, w] of [
      [rowOf(i), 'row'],
      [colOf(i), 'column'],
      [boxOf(i), 'box'],
    ] as const) {
      const M = missing(u);
      W(
        D + ' are the only numbers missing from its ' + w + '.',
        'Its ' + w + ' alone is still missing ' + list(M) + '.',
        { outline: [u] },
        M.length > ns!.length,
      );
    }
    const rc = digits.filter((d) => ![rowOf(i), colOf(i)].some((u) => units[u]!.some((j) => b[j] === d))),
      boxOnly = rc.filter((d) => !ns!.includes(d));
    W(
      D + ' are the only numbers its row and column don’t have.',
      'Its row and column still leave ' + list(rc) + '.',
      { outline: [rowOf(i), colOf(i)] },
      boxOnly.length > 0,
    );
    W(
      'Center marks list the numbers this square can’t be.',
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
