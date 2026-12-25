// Things moved by dragging: a list item (with all it holds), or a block on
// lines of its own (a code block, a table, a component, a formula on a row;
// a paragraph, a heading, a quote of the top of the text).
// Design: code-mirror/doc/list.md#moving-by-dragging
//
//   a grip       shown beside the thing the pointer is over (left of the bullet
//                of an item, left of a block, left of the first line of a
//                paragraph); pressed and moved, it drags the thing
//   where        at every edge between two rows: under a thing, over one, between
//                empty lines. at a depth the pointer chooses by going right or
//                left: an item of the list it is at, a child of the item above, an
//                item of a list further out, or, furthest left, no item at all: a
//                block of the top. the line drawn stands where the thing will
//                over a component that holds things (a folder), into it: what it
//                takes, and where, is its own (drag/hold.js)
//   what it      an item dropped in a list is an item of it, apart from any list a
//   becomes      list of its own, at the left edge what it holds: a block, its
//                text, with the list that was under it. a block dropped in a list
//                becomes an item of it (the block beside the bullet)
//
// What holds for every move (test/behavior/drag-place.test.js):
//   - let go where it stands, nothing changes
//   - nothing else changes: every other thing keeps its text and what it is under
//   - no empty line is made, but where two texts would run together without one.
//     a thing that stood apart (an empty line on both sides, one of which goes
//     with it) stands apart again among things that do
//
// The move is one change of the text (one step of undo): the thing taken
// out, written where it is dropped at the indentation of its place, its
// marker the list's own (numbers counted again).

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { MapMode } from '@codemirror/state';
import { ViewPlugin } from '@codemirror/view';
import { leadColumnGet, leadCut, leadLengthGet as leadGet } from '../kind/column.js';
import { listItemRead } from '../kind/kind-list.js';
import { listItemNodeAt, listRenumberChangesGet } from './list-command.js';
import { liveBlockField, liveInLineListGet, liveUnitListGet } from '../core/draw.js';
import { inLineMeant, IN_LINE_MARKER, IN_LINE_ROW, IN_LINE_TEXT, IN_LINE_UNIT } from '../core/in-line.js';
import { unitBoxGet } from '../core/unit.js';
import { liveOneLineIs } from '../core/one-line.js';
import { pieceOfDragSource } from '../drag/piece.js';
import { dragGhostShow, dropMarkShow } from '../drag/drop-zone.js';
import { lineTextWordsGet } from '../comp/line-element.js';
import { dragAllowedIs, holdDropSpecGet, holdTargetGet, scrollParentGet } from '../drag/drag-session.js';
import { contextMenuOpenAt } from '../menu/context-menu.js';

const treeGet = (state) => ensureSyntaxTree(state, state.doc.length, 200) || syntaxTree(state);
const blankIs = (line) => line.text.trim() === '';


// what an item says of itself, for moving it and for what is put beside it
function itemDataGet(state, node) {
  const data = listItemRead(node, { doc: state.doc });
  if (!data) return null;
  const lineFrom = state.doc.lineAt(node.from).from;
  // firstLength: the characters from its marker to its text
  const firstLength = Math.max(data.contentFrom, data.markTo + 1) - data.markFrom;
  return { ...data, from: node.from, to: node.to, lineFrom, firstLength };
}

// the last line with text of a range
function lineLastGet(doc, from, to) {
  let line = doc.lineAt(to);
  const first = doc.lineAt(from).number;
  while (line.number > first && blankIs(line)) line = doc.line(line.number - 1);
  return line;
}

// ---- what is dragged ----

// the blocks of text moved as a block: of the top of the text only (in an
// item, the item is moved; in a quote, the quote)
const TEXT_BLOCK_NAME_SET = new Set([
  'Paragraph', 'Blockquote',
  'ATXHeading1', 'ATXHeading2', 'ATXHeading3', 'ATXHeading4', 'ATXHeading5', 'ATXHeading6', 'SetextHeading1', 'SetextHeading2',
]);

// rows of text with a block drawn in their line (core/in-line.js): what is one on
// the page is one to be moved. [{ from, to, isAlone }], from the first line of the
// text joined to the last; isAlone: such a block on a row of its own
function inLineRowListGet(state) {
  const { doc } = state;
  const rowList = [];
  for (const place of liveInLineListGet(state)) {
    const isAbove = place.above === IN_LINE_TEXT || place.above === IN_LINE_UNIT;
    const from = isAbove ? doc.lineAt(place.aboveFrom).from : place.lineFrom;
    const to = doc.lineAt(place.under === IN_LINE_TEXT ? place.underTo : place.lineTo).to;
    const last = rowList[rowList.length - 1];
    if (last && isAbove && from <= last.to) Object.assign(last, { to, isAlone: false });
    else rowList.push({ from, to, isAlone: place.above === IN_LINE_ROW && place.under === IN_LINE_ROW, isMarker: place.above === IN_LINE_MARKER });
  }
  return rowList;
}

// the block of text of the top holding the line of a position, or null
function textBlockAt(state, pos) {
  const line = state.doc.lineAt(pos);
  if (blankIs(line)) return null;
  for (let node = treeGet(state).resolveInner(line.from + leadGet(line.text), 1); node; node = node.parent) {
    if (node.parent?.name !== 'Document') continue;
    return TEXT_BLOCK_NAME_SET.has(node.name) ? node : null;
  }
  return null;
}

// the thing dragged from a position: a block on lines of its own holding it,
// else the innermost item holding it, else a block of text of the top (a
// paragraph, a heading, a quote), else null.
//   { kind: 'item' | 'block', lineFrom, lineTo, item, isText, level }   lineTo: the end of its last line with text
//   isText: a block of text, drawn as its lines (its grip beside its first line)
//   isInLine: with a block drawn in its line (core/in-line.js); isAlone: that block alone
//   level: how many items it is one of or in (0: a block of the top)
export function dragSourceAt(state, pos) {
  const source = sourceAt(state, pos);
  if (!source) return null;
  const at = source.item ? source.item.from : source.lineFrom + leadGet(state.doc.lineAt(source.lineFrom).text);
  return { ...source, level: itemChainAt(state, at, 1).length };
}

// the items a position stands in, outermost first
function itemChainAt(state, pos, side) {
  const chain = [];
  for (let node = treeGet(state).resolveInner(pos, side); node; node = node.parent) {
    if (node.name !== 'ListItem') continue;
    const data = itemDataGet(state, node);
    if (data) chain.unshift({ ...data, listFrom: node.parent.from });
  }
  return chain;
}

function sourceAt(state, posAsked) {
  const { doc } = state;
  // a row is one thing's all along: what stands before its first character (its
  // indentation, the place right before its bullet) is, to Markdown, of the item
  // around it, so the row is asked for past that character
  const lineAsked = doc.lineAt(posAsked);
  const pos = Math.max(posAsked, Math.min(lineAsked.to, lineAsked.from + leadGet(lineAsked.text) + 1));
  for (const unit of liveUnitListGet(state)) {
    if (pos < unit.from || pos > unit.to) continue;
    const line = doc.lineAt(unit.from);
    // a block beside a bullet is the text of its item: the item is dragged
    if (doc.sliceString(line.from, unit.from).trim() !== '') break;
    // a rule is no element of a list: it goes between blocks only
    return { kind: 'block', lineFrom: line.from, lineTo: lineLastGet(doc, unit.from, unit.to).to, item: null, isTopOnly: unit.type === 'rule' };
  }
  const row = inLineRowListGet(state).find((one) => pos >= one.from && pos <= one.to);
  if (row?.isAlone) return { kind: 'block', lineFrom: row.from, lineTo: row.to, item: null, isText: true, isInLine: true, isAlone: true };
  // the innermost item of the line (its end too, and its bullet)
  const node = listItemNodeAt(state, pos) || null;
  const item = node ? itemDataGet(state, node) : null;
  if (item) return { kind: 'item', lineFrom: item.lineFrom, lineTo: lineLastGet(doc, node.from, node.to).to, item };
  if (row) return { kind: 'block', lineFrom: row.from, lineTo: row.to, item: null, isText: true, isInLine: true };
  const block = textBlockAt(state, pos);
  if (!block) return null;
  return { kind: 'block', lineFrom: doc.lineAt(block.from).from, lineTo: lineLastGet(doc, block.from, block.to).to, item: null, isText: true };
}

// ---- where it may go ----

// the empty lines that are no line on the page (kind/kind-util.js), by number
// (read once for a state: a drop asks for it at every hidden line)
const hiddenSetByState = new WeakMap();
function hiddenSetGet(state) {
  if (!hiddenSetByState.has(state)) {
    const seamList = state.field(liveBlockField, false)?.seamList || [];
    hiddenSetByState.set(state, new Set(seamList.filter((seam) => seam.isBlankLine).map((seam) => state.doc.lineAt(seam.to).number)));
  }
  return hiddenSetByState.get(state);
}

// the gaps between things: [{ above, below }], the line with text above a gap and
// the one below it (null at an end), the lines of the thing dragged left out
function gapListGet(state, source) {
  const { doc } = state;
  const srcFirst = doc.lineAt(source.lineFrom).number;
  const srcLast = doc.lineAt(source.lineTo).number;
  const isSkipped = (line) => blankIs(line) || (line.number >= srcFirst && line.number <= srcLast);
  // where blocks start and end: items, the blocks of the top, units
  const posSet = new Set([0, doc.length]);
  const edgeAdd = (from, to) => {
    posSet.add(doc.lineAt(from).from);
    const last = lineLastGet(doc, from, to);
    posSet.add(Math.min(doc.length, last.to + 1));
  };
  treeGet(state).iterate({
    enter(node) {
      if (node.name === 'Document' || node.name === 'BulletList' || node.name === 'OrderedList') return undefined;
      if (node.name === 'ListItem') {
        edgeAdd(node.from, node.to);
        return undefined;
      }
      if (node.node.parent?.name === 'Document') edgeAdd(node.from, node.to);
      return false;
    },
  });
  // no place inside a block drawn as one (a component's tags, a code block's lines)
  const unitList = [
    ...liveUnitListGet(state).map((unit) => ({ from: doc.lineAt(unit.from).from, to: lineLastGet(doc, unit.from, unit.to).to })),
    // nor in a row with a block drawn in its line
    ...inLineRowListGet(state).map(({ from, to }) => ({ from, to })),
  ];
  for (const unit of unitList) posSet.add(unit.from);
  const gapList = [];
  const seenSet = new Set();
  for (const pos of [...posSet].sort((a, b) => a - b)) {
    if (unitList.some((unit) => pos > unit.from && pos <= unit.to)) continue;
    if (pos > source.lineFrom && pos <= Math.min(doc.length, source.lineTo + 1)) continue;
    let above = null;
    for (let number = pos === 0 ? 0 : doc.lineAt(pos - 1).number; number >= 1 && !above; number -= 1) {
      const line = doc.line(number);
      if (line.from < pos && !isSkipped(line)) above = line;
    }
    let below = null;
    for (let number = pos >= doc.length ? doc.lines + 1 : doc.lineAt(pos).number; number <= doc.lines && !below; number += 1) {
      const line = doc.line(number);
      if (!isSkipped(line)) below = line;
    }
    const key = `${above ? above.number : 0}/${below ? below.number : 0}`;
    if (seenSet.has(key)) continue;
    seenSet.add(key);
    gapList.push({ above, below });
  }
  return gapList;
}

// the places a thing may be dropped: every edge between two rows of the page
// outside the things that are one. [{
//   aboveTo, belowFrom   the lines with text around it: the end of the one above, the
//                        start of the one below; null at an end of the text
//   levelList            how deep it may go there: 0 a block of the top, 1 an item of
//                        a list of the top, 2 a child of the item of level 1 above, …
//   chain, itemBelow     the items above it, outermost first, and the one under it,
//                        whose lists it may join there
//   pos, posApart        where it is written: right under the line above, or after an
//                        empty line there that is no line on the page
//   isApart              among things that stand apart: an empty line in the gap
//   isOwn                where the thing stands now
//   edge                 { line, isBottom }: the row and its edge, where the line is drawn
// }]
export function dropPlaceListGet(state, source) {
  const { doc } = state;
  const srcFirst = doc.lineAt(source.lineFrom).number;
  const srcLast = doc.lineAt(source.lineTo).number;
  const hiddenSet = hiddenSetGet(state);
  // an item with nothing in it is nothing without its marker
  const isEmptyItem = Boolean(source.item) && doc.sliceString(source.item.contentFrom, source.item.to).trim() === '';
  const placeList = [];
  for (const { above, below } of gapListGet(state, source)) {
    const chain = above ? itemChainAt(state, above.to, -1) : [];
    const chainBelow = below ? itemChainAt(state, below.from + leadGet(below.text), 1) : [];
    const itemBelow = chainBelow.length > 0 && doc.lineAt(chainBelow[chainBelow.length - 1].from).number === below.number
      ? { ...chainBelow[chainBelow.length - 1], level: chainBelow.length } : null;
    // in a list: what is under the place stays under what it is under now
    const isInside = chain.length > 0 && chainBelow.length > 0 && chain[0].listFrom === chainBelow[0].listFrom;
    const levelMin = isInside ? (itemBelow ? itemBelow.level : chainBelow.length + 1) : 1;

    // the edges between the rows of the gap: the empty lines it has, the thing itself
    const numberEnd = below ? below.number : blankIs(doc.line(doc.lines)) ? doc.lines : doc.lines + 1;
    const edgeList = [];
    let blankCount = 0;
    for (let number = above ? above.number + 1 : 1; number <= numberEnd; number += 1) {
      if (number > srcFirst && number <= srcLast) continue;
      const isPast = number > srcLast;
      const isAfterSource = number === srcLast + 1;
      const last = edgeList[edgeList.length - 1];
      if (last && last.blankCount === blankCount && last.isPast === isPast && !last.isEnded) {
        last.posApart = number > doc.lines ? doc.length : doc.line(number).from;
      } else {
        const pos = number > doc.lines ? doc.length : doc.line(number).from;
        const edge = number === srcFirst ? { line: srcFirst, isBottom: false }
          : isAfterSource ? { line: srcLast, isBottom: true }
            : above && blankCount === 0 && number > above.number && (srcFirst > number || srcLast < above.number) ? { line: above.number, isBottom: true }
              : number > doc.lines ? { line: doc.lines, isBottom: true } : { line: number, isBottom: false };
        edgeList.push({ pos, posApart: pos, blankCount, isPast, edge, isOwn: number === srcFirst || isAfterSource });
      }
      if (number === srcFirst) edgeList[edgeList.length - 1].isEnded = true;
      else if (number < numberEnd && !hiddenSet.has(number)) {
        blankCount += 1;
      }
    }

    for (const { pos, posApart, edge, isOwn, blankCount: before } of edgeList) {
      const isUnder = before === 0;
      const isOver = before === blankCount;
      const isJoinAbove = chain.length > 0 && isUnder;
      const isJoinBelow = !isJoinAbove && isOver && itemBelow?.level === 1;
      const levelList = [];
      if (isInside) {
        if (!isUnder) continue;
        // an item may leave the list here too, which is cut in two (what is under the
        // place is of the top as well). a block put between items is meant to be one
        if (levelMin === 1 && source.item && !isEmptyItem) levelList.push(0);
        for (let level = levelMin; level <= chain.length + 1; level += 1) levelList.push(level);
      } else {
        if (!isEmptyItem) levelList.push(0);
        if (isJoinAbove) for (let level = 1; level <= chain.length + 1; level += 1) levelList.push(level);
        else if (isJoinBelow) levelList.push(1);
        // a list of its own, where no list is near that it would run together with
        else if (source.item && chain.length === 0 && chainBelow.length === 0) levelList.push(1);
      }
      const levelAllowed = source.isTopOnly ? levelList.filter((level) => level === 0) : levelList;
      if (levelAllowed.length === 0) continue;
      placeList.push({
        aboveTo: above ? above.to : null,
        belowFrom: below ? below.from : null,
        chain: isJoinAbove || isInside ? chain : [],
        itemBelow: isInside || isJoinBelow ? itemBelow : null,
        isJoined: isInside || isJoinAbove || isJoinBelow,
        isApart: blankCount > 0 || !above || !below,
        levelList: levelAllowed,
        pos,
        posApart,
        edge,
        isOwn,
      });
    }
  }
  return placeList;
}

// ---- the move ----

const numberRead = (markText) => /^(\d+)([.)])$/.exec(markText);

// the column and the marker of an item put at a level of a place
function markAtGet(place, level, source) {
  const { chain, itemBelow } = place;
  if (level <= chain.length) {
    const sibling = chain[level - 1];
    const number = numberRead(sibling.markText);
    return { markCol: sibling.markCol, marker: number ? `${Number(number[1]) + 1}${number[2]}` : sibling.markText };
  }
  const markCol = chain.length > 0 ? chain[chain.length - 1].textCol : 0;
  if (itemBelow && itemBelow.level === level) return { markCol, marker: itemBelow.markText };
  if (source.item) {
    const number = numberRead(source.item.markText);
    return { markCol, marker: number ? `1${number[2]}` : source.item.markText };
  }
  return { markCol, marker: '-' };
}

// the text of the thing as it is written at a level of a place, and where
// its text starts in it
function textAtGet(state, source, place, level) {
  const { doc } = state;
  const lineList = [];
  for (let number = doc.lineAt(source.lineFrom).number; number <= doc.lineAt(source.lineTo).number; number += 1) lineList.push(doc.line(number).text);
  const baseCol = source.item ? source.item.markCol : leadColumnGet(lineList[0]);
  const norm = lineList.map((text) => leadCut(text, baseCol));
  if (level === 0) {
    if (!source.item) return { text: norm.join('\n'), contentOffset: 0 };
    // out of every list: what the item holds, its marker gone
    const relOwn = source.item.textCol - source.item.markCol;
    return { text: norm.map((text, index) => (index === 0 ? text.slice(source.item.firstLength) : leadCut(text, relOwn))).join('\n'), contentOffset: 0 };
  }
  const { markCol, marker } = markAtGet(place, level, source);
  // the text column of the thing, from its marker (an item), or none (a block)
  const relOld = source.item ? source.item.textCol - source.item.markCol : 0;
  const relNew = marker.length + 1;
  const first = source.item ? norm[0].slice(source.item.firstLength) : norm[0];
  const rest = norm.slice(1).map((text) => {
    if (text.trim() === '') return '';
    const body = source.item ? leadCut(text, relOld) : text;
    return ' '.repeat(markCol + relNew) + body;
  });
  return { text: [`${' '.repeat(markCol)}${marker} ${first}`, ...rest].join('\n'), contentOffset: markCol + relNew };
}

// the thing taken out: its lines, and a blank line it leaves double
export function removalGet(state, source) {
  const { doc } = state;
  const first = doc.lineAt(source.lineFrom);
  const last = doc.lineAt(source.lineTo);
  if (last.to >= doc.length) return { from: Math.max(0, first.from - 1), to: last.to };
  let to = last.to + 1;
  let from = first.from;
  const lineAfter = doc.line(last.number + 1);
  const lineBefore = first.number > 1 ? doc.line(first.number - 1) : null;
  if (blankIs(lineAfter) && (!lineBefore || blankIs(lineBefore))) {
    // the last thing of the text: the blank line before it goes, the text ends as it did
    if (lineAfter.number === doc.lines) from = lineBefore ? lineBefore.from : from;
    else to = lineAfter.to + 1;
  }
  return { from, to };
}

// an item taken out of its list: a ChangeSet. the item of a numbered list
// that takes its place takes its number: the list still starts where it did
//   removal   { from, to }: its lines
//   item      { markText, markCol, lineFrom }, or null (no item)
export function itemRemovalChangesGet(state, removal, item) {
  const changes = state.changes({ from: removal.from, to: removal.to });
  const numberOld = item ? numberRead(item.markText) : null;
  if (!numberOld) return changes;
  const state1 = state.update({ changes, filter: false }).state;
  const lineNext = state1.doc.lineAt(Math.min(changes.mapPos(item.lineFrom, 1), state1.doc.length));
  const leadNext = leadGet(lineNext.text);
  const numberNext = /^(\d+)[.)]/.exec(lineNext.text.slice(leadNext));
  if (leadColumnGet(lineNext.text) !== item.markCol || !numberNext || numberNext[1] === numberOld[1]) return changes;
  const from = lineNext.from + leadNext;
  return changes.compose(state1.changes({ from, to: from + numberNext[1].length, insert: numberOld[1] }));
}

// the item of a list a position stands in, as itemRemovalChangesGet takes it
export function itemAt(state, pos) {
  const node = listItemNodeAt(state, pos);
  return node ? itemDataGet(state, node) : null;
}

// the names of the blocks of the top, one after the other: whether blocks run
// together is seen by it
const blockNameListOf = (state) => {
  const nameList = [];
  for (let node = treeGet(state).topNode.firstChild; node; node = node.nextSibling) nameList.push(node.name);
  return nameList.join();
};

// a thing written among the blocks of the top, as a block or a list of its own:
// { insert, textAt } (textAt: where its text starts in it), with the empty
// lines it needs and no more
//   isApart   it stood apart, and the things here do: an empty line on both sides
function apartInsertGet(state, pos, text, isApart) {
  const { doc } = state;
  const line = doc.lineAt(pos);
  const isAtEnd = pos !== line.from;
  const lineBefore = isAtEnd ? line : line.number > 1 ? doc.line(line.number - 1) : null;
  const isBeforeText = Boolean(lineBefore) && !blankIs(lineBefore);
  const isAfterText = !isAtEnd && !blankIs(line);
  const insertGet = (isBlankBefore, isBlankAfter) => {
    const before = (isAtEnd ? '\n' : '') + (isBlankBefore && isBeforeText ? '\n' : '');
    return { insert: `${before}${text}${isAtEnd ? '' : '\n'}${isBlankAfter && isAfterText ? '\n' : ''}`, textAt: before.length };
  };
  const whole = insertGet(true, true);
  if (isApart) return whole;
  const namesOf = ({ insert }) => blockNameListOf(state.update({ changes: { from: pos, insert }, filter: false }).state);
  const names = namesOf(whole);
  return [[false, false], [false, true], [true, false]].map(([before, after]) => insertGet(before, after)).find((one) => namesOf(one) === names) || whole;
}

// an empty line that was no line on the page (the one that ends a list, a quote)
// and is one after a change goes with the change, where nothing needs it
function hiddenBlankTidy(state, changes) {
  let changesAll = changes;
  let next = state.update({ changes, filter: false }).state;
  for (const number of [...hiddenSetGet(state)].sort((x, y) => y - x)) {
    const { from } = state.doc.line(number);
    // the line is there still: a deletion did not take it
    if (changesAll.mapPos(from, 1, MapMode.TrackDel) === null) continue;
    const line = next.doc.lineAt(changesAll.mapPos(from, 1));
    if (!blankIs(line) || line.number === next.doc.lines || hiddenSetGet(next).has(line.number)) continue;
    const without = next.changes({ from: line.from, to: line.to + 1 });
    const tidied = next.update({ changes: without, filter: false }).state;
    if (blockNameListOf(tidied) !== blockNameListOf(next)) continue;
    changesAll = changesAll.compose(without);
    next = tidied;
  }
  return changesAll;
}

// a thing taken out, the numbers of its list as they were: { changes, isBlankTaken }
//   isBlankTaken   an empty line of the page went with it: it stood apart, between two
function sourceTakeGet(state, source) {
  const { doc } = state;
  const range = removalGet(state, source);
  const first = doc.lineAt(source.lineFrom).number;
  const last = doc.lineAt(source.lineTo).number;
  const isBlankTaken = range.to - range.from > source.lineTo - source.lineFrom + 1
    && !hiddenSetGet(state).has(range.from < source.lineFrom ? first - 1 : last + 1);
  return { changes: itemRemovalChangesGet(state, range, source.item), isBlankTaken };
}

// the change that takes a thing away for good, from the menu of the text (menu/text-menu.js)
export const sourceRemovalGet = (state, source) => hiddenBlankTidy(state, sourceTakeGet(state, source).changes);

// the change that moves a thing to a place at a level: { changes, selection },
// or null when it would stay as it is
export function dropSpecGet(state, source, place, level) {
  if (place.isOwn && level === source.level) return null;
  const { text, contentOffset } = textAtGet(state, source, place, level);
  const { changes: removal, isBlankTaken } = sourceTakeGet(state, source);
  const state1 = state.update({ changes: removal, filter: false }).state;
  const doc1 = state1.doc;
  let insertAt;
  let insert;
  let textFrom;
  if (level > 0 && place.isJoined) {
    // next to an item: no empty line (the list stays tight)
    insertAt = removal.mapPos(place.itemBelow && place.chain.length === 0 ? place.posApart : place.pos, 1);
    const isAtEnd = insertAt !== doc1.lineAt(insertAt).from;
    insert = isAtEnd ? `\n${text}` : `${text}\n`;
    textFrom = insertAt + (isAtEnd ? 1 : 0);
  } else {
    // an empty line it took along comes back with it
    insertAt = removal.mapPos(place.posApart, 1);
    const at = apartInsertGet(state1, insertAt, text, isBlankTaken && place.isApart);
    insert = at.insert;
    textFrom = insertAt + at.textAt;
  }
  const insertChanges = state1.changes({ from: insertAt, insert });
  const state2 = state1.update({ changes: insertChanges, filter: false }).state;
  let changes = removal.compose(insertChanges);
  // the numbers of the lists it left and went into, counted again
  let anchor = textFrom + contentOffset;
  let stateNow = state2;
  for (const pos of [anchor, insertChanges.mapPos(removal.mapPos(source.lineFrom, -1), -1)]) {
    const renumber = listRenumberChangesGet(stateNow, Math.min(pos, stateNow.doc.length));
    if (renumber.empty) continue;
    changes = changes.compose(renumber);
    anchor = renumber.mapPos(anchor, 1);
    stateNow = stateNow.update({ changes: renumber, filter: false }).state;
  }
  const tidied = hiddenBlankTidy(state, changes);
  if (tidied !== changes) {
    // from where the thing stands now to where it stands once the empty line is gone
    const line = stateNow.doc.lineAt(Math.min(anchor, stateNow.doc.length));
    const next = state.update({ changes: tidied, filter: false }).state;
    const lineAfter = [0, 1, 2].map((less) => line.number - less).find((number) => number >= 1 && number <= next.doc.lines && next.doc.line(number).text === line.text);
    if (lineAfter) anchor = next.doc.line(lineAfter).from + (anchor - line.from);
    stateNow = next;
    changes = tidied;
  }
  if (stateNow.doc.eq(state.doc)) return null;
  // what is moved by its grip is rows, also beside a block drawn in the line
  return { changes, selection: { anchor: Math.min(anchor, stateNow.doc.length) }, annotations: inLineMeant.of('apart') };
}

// what a place makes of the thing, said beside the pointer ('' where it is
// only moved)
function placeNoteGet(state, source, place, level) {
  if (level === 0) return source.item ? 'out of the list' : '';
  if (level <= place.chain.length || (place.itemBelow && place.itemBelow.level === level)) return source.item ? '' : 'as a list element';
  if (place.chain.length === 0) return source.level === 1 ? '' : 'a list of its own';
  const parent = place.chain[place.chain.length - 1];
  const words = lineTextWordsGet(state.doc.sliceString(parent.contentFrom, state.doc.lineAt(parent.contentFrom).to));
  return words ? `under “${words.length > 24 ? `${words.slice(0, 23)}…` : words}”` : 'a level in';
}

// ---- the grip, and dragging ----

const GRIP_SIZE = 18;

// the box of a thing on the screen, and where its text starts: { left, top, bottom, textLeft }
function sourceBoxGet(view, source) {
  const { state } = view;
  const top = view.lineBlockAt(source.lineFrom).top + view.documentTop;
  const bottom = view.lineBlockAt(source.lineTo).bottom + view.documentTop;
  if (source.isText) {
    // where its lines start, and its first line on the screen (a heading's
    // marks hidden: where its text starts)
    const lineEl = lineElGet(view, source.lineFrom);
    if (!lineEl) return null;
    const style = getComputedStyle(lineEl);
    const left = lineEl.getBoundingClientRect().left + (parseFloat(style.getPropertyValue('--lv-pad-base')) || 0);
    const line = state.doc.lineAt(source.lineFrom);
    const first = view.coordsAtPos(Math.min(line.to, line.from + leadGet(line.text)), 1) || view.coordsAtPos(line.from, 1);
    const markTop = first ? first.top : top;
    return { left, top, bottom, textLeft: left, lineHeight: first ? first.bottom - first.top : 24, markTop };
  }
  if (source.kind === 'block') {
    const unit = liveUnitListGet(state).find((one) => state.doc.lineAt(one.from).from === source.lineFrom);
    const box = unit ? unitBoxGet(view, unit) : null;
    if (box) return { left: box.left, top: box.top, bottom: box.bottom, textLeft: box.left, lineHeight: 24 };
    return null;
  }
  const lineEl = lineElGet(view, source.lineFrom);
  const markEl = lineEl?.querySelector('.lv-li-mark');
  if (!lineEl || !markEl) return null;
  const markRect = markEl.getBoundingClientRect();
  return { left: markRect.left, top, bottom, textLeft: markRect.right, lineHeight: markRect.height || 24, markTop: markRect.top };
}

// the element of the line starting at a position, when it is drawn
function lineElGet(view, lineFrom) {
  for (const el of view.contentDOM.children) {
    if (!el.classList.contains('cm-line')) continue;
    try {
      if (view.posAtDOM(el) === lineFrom) return el;
    } catch {
      // an element about to be taken away
    }
  }
  return null;
}

const blockDragPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.source = null;
    this.drag = null;
    this.grip = document.createElement('div');
    this.grip.className = 'lv-drag-grip';
    this.grip.title = 'Drag to move';
    this.grip.setAttribute('aria-hidden', 'true');
    this.indicator = document.createElement('div');
    this.indicator.className = 'lv-drag-line';
    this.shade = document.createElement('div');
    this.shade.className = 'lv-drag-shade';
    this.onMove = (event) => this.hover(event);
    this.onLeave = (event) => {
      if (event.relatedTarget === this.grip || this.drag) return;
      this.gripHide();
    };
    this.onGripLeave = (event) => {
      if (this.drag || (event.relatedTarget instanceof Node && view.dom.contains(event.relatedTarget))) return;
      this.gripHide();
    };
    this.onDown = (event) => this.dragStart(event);
    this.onDragMove = (event) => this.dragMove(event);
    this.onUp = (event) => this.dragEnd(event, true);
    this.onCancel = (event) => this.dragEnd(event, false);
    this.onKey = (event) => {
      if (event.key === 'Escape' && this.drag) this.dragEnd(event, false);
    };
    view.dom.addEventListener('mousemove', this.onMove);
    view.dom.addEventListener('mouseleave', this.onLeave);
    this.grip.addEventListener('mouseleave', this.onGripLeave);
    this.grip.addEventListener('pointerdown', this.onDown);
    this.grip.addEventListener('contextmenu', (event) => contextMenuOpenAt(view, event));
  }

  rootGet() {
    const root = this.view.dom.closest('.lv-root') || this.view.dom.parentElement;
    for (const el of [this.grip, this.indicator, this.shade]) if (el.parentElement !== root) root.appendChild(el);
    return root;
  }

  // a field of one line (a cell, a thing of a folder) has nothing to move in it
  isEditable() {
    return dragAllowedIs(this.view) && !liveOneLineIs(this.view.state);
  }

  hover(event) {
    if (this.drag) return;
    if (event.buttons !== 0 || !this.isEditable()) {
      this.gripHide();
      return;
    }
    const pos = this.view.posAtCoords({ x: event.clientX, y: event.clientY }, false);
    const source = pos === null ? null : dragSourceAt(this.view.state, pos);
    if (!source) {
      this.gripHide();
      return;
    }
    const box = sourceBoxGet(this.view, source);
    if (!box) {
      this.gripHide();
      return;
    }
    this.source = source;
    this.gripPlace(source, box, this.rootGet().getBoundingClientRect());
  }

  // the grip beside a thing: left of its bullet (its box), at its first line
  gripPlace(source, box, rootRect) {
    const centerY = box.markTop !== undefined ? box.markTop + box.lineHeight / 2 : box.top + 12;
    // the space between the grip and its thing: 4, or what the place of the document leaves it
    const gap = parseFloat(getComputedStyle(this.grip).getPropertyValue('--lv-grip-gap'));
    this.grip.style.left = `${box.left - GRIP_SIZE - (Number.isNaN(gap) ? 4 : gap) - rootRect.left}px`;
    this.grip.style.top = `${centerY - GRIP_SIZE / 2 - rootRect.top}px`;
    this.grip.classList.add('is-shown');
  }

  // the grip shown goes along with its thing when the text changes (Enter
  // above an item pushes it down) or what is on the page moves: placed again
  // where the thing now stands, or hidden when it is gone
  update(update) {
    if (this.drag || !this.source || !this.grip.classList.contains('is-shown')) return;
    if (update.docChanged) {
      const { source } = this;
      // an item: its first line; a block: inside it (its last line)
      const pos = source.kind === 'block' ? update.changes.mapPos(source.lineTo, -1) : update.changes.mapPos(source.lineFrom, 1);
      const next = dragSourceAt(update.state, pos);
      if (!next || next.kind !== source.kind) {
        this.gripHide();
        return;
      }
      this.source = next;
    }
    if (!update.docChanged && !update.geometryChanged && !update.viewportChanged) return;
    this.view.requestMeasure({
      key: this.gripMeasureKey || (this.gripMeasureKey = {}),
      read: (view) => {
        const source = this.source;
        const root = view.dom.closest('.lv-root') || view.dom.parentElement;
        const box = source && root ? sourceBoxGet(view, source) : null;
        return box ? { source, box, rootRect: root.getBoundingClientRect() } : null;
      },
      write: (measured) => {
        if (this.drag) return;
        if (!measured || measured.source !== this.source) {
          if (!measured) this.gripHide();
          return;
        }
        this.gripPlace(measured.source, measured.box, measured.rootRect);
      },
    });
  }

  gripHide() {
    this.grip.classList.remove('is-shown');
    if (!this.drag) this.source = null;
  }

  // the x of where the text of things at each level starts
  levelX(place, level) {
    const { view } = this;
    const contentRect = view.contentDOM.getBoundingClientRect();
    const style = getComputedStyle(view.contentDOM);
    const x0 = contentRect.left + (parseFloat(style.paddingLeft) || 0);
    const step = parseFloat(style.getPropertyValue('--lv-li-step')) || 16;
    if (level === 0) return { marker: x0, text: x0 };
    if (level === 1) return { marker: x0, text: x0 + step };
    const parent = place.chain[level - 2];
    const lineEl = parent ? lineElGet(view, parent.lineFrom) : null;
    const parentText = lineEl
      ? lineEl.getBoundingClientRect().left + (parseFloat(getComputedStyle(lineEl).getPropertyValue('--lv-edge')) || 0)
      : x0 + (level - 1) * step;
    return { marker: parentText, text: parentText + step };
  }

  // whether a drop there changes anything (not at its own place, nor beside it
  // where the text comes out the same): no line is shown where it does not.
  // past a line of words it always does: worked out near its own place only,
  // and once for a place and a level of it
  dropChangeIs(place, level) {
    const { drag, view } = this;
    if (!place.isOwn && !this.placeNearIs(place)) return true;
    const key = `${drag.placeList.indexOf(place)}/${level}`;
    if (!drag.changeByKey.has(key)) drag.changeByKey.set(key, dropSpecGet(view.state, drag.source, place, level) !== null);
    return drag.changeByKey.get(key);
  }

  // only empty lines between the thing dragged and a place
  placeNearIs(place) {
    const { doc } = this.view.state;
    const { source } = this.drag;
    const isBelow = place.pos > source.lineTo;
    const step = isBelow ? 1 : -1;
    const last = doc.lineAt(place.pos).number;
    for (let number = doc.lineAt(isBelow ? source.lineTo : source.lineFrom).number + step; isBelow ? number < last : number >= last; number += step) {
      if (number >= 1 && !blankIs(doc.line(number))) return false;
    }
    return true;
  }

  // where a place is on the screen: the edge between the two rows it is between
  placeY(place) {
    const { view } = this;
    const block = view.lineBlockAt(view.state.doc.line(place.edge.line).from);
    return (place.edge.isBottom ? block.bottom : block.top) + view.documentTop;
  }

  dragStart(event) {
    if (event.button !== 0 || !this.source || !this.isEditable()) return;
    event.preventDefault();
    event.stopPropagation();
    const box = sourceBoxGet(this.view, this.source);
    if (!box) return;
    this.grip.setPointerCapture(event.pointerId);
    this.drag = {
      source: this.source,
      placeList: dropPlaceListGet(this.view.state, this.source),
      startX: event.clientX,
      textLeft: box.textLeft,
      target: null,
      changeByKey: new Map(),
      // what it is for a component that takes things (a folder)
      piece: pieceOfDragSource(this.view.state, this.source),
    };
    this.grip.addEventListener('pointermove', this.onDragMove);
    this.grip.addEventListener('pointerup', this.onUp);
    this.grip.addEventListener('pointercancel', this.onCancel);
    window.addEventListener('keydown', this.onKey, true);
    document.body.classList.add('lv-dragging');
    const root = this.rootGet();
    const rootRect = root.getBoundingClientRect();
    const contentRect = this.view.contentDOM.getBoundingClientRect();
    this.shade.style.left = `${contentRect.left - rootRect.left}px`;
    this.shade.style.width = `${contentRect.width}px`;
    this.shade.style.top = `${box.top - rootRect.top}px`;
    this.shade.style.height = `${Math.max(8, box.bottom - box.top)}px`;
    this.shade.classList.add('is-shown');
    this.dragMove(event);
  }

  dragMove(event) {
    const { drag } = this;
    if (!drag) return;
    // the page scrolled near its edges
    const scroller = scrollParentGet(this.view.dom);
    const scrollRect = scroller === document.scrollingElement || scroller === document.documentElement
      ? { top: 0, bottom: window.innerHeight }
      : scroller.getBoundingClientRect();
    if (event.clientY < scrollRect.top + 40) scroller.scrollTop -= 14;
    else if (event.clientY > scrollRect.bottom - 40) scroller.scrollTop += 14;
    this.point = { clientX: event.clientX, clientY: event.clientY };
    if (this.holdTargetRead()) return;
    // the place nearest the pointer, and the level its text start points at
    let best = null;
    for (const place of drag.placeList) {
      const y = this.placeY(place);
      const distance = Math.abs(event.clientY - y);
      if (!best || distance < best.distance) best = { place, y, distance };
    }
    if (!best) return;
    const { place } = best;
    const moveX = event.clientX - drag.startX;
    const contentRect = this.view.contentDOM.getBoundingClientRect();
    const step = parseFloat(getComputedStyle(this.view.contentDOM).getPropertyValue('--lv-li-step')) || 16;
    // where it stands, not moved to a side: it stays, and no line says otherwise
    const isStay = place.isOwn && Math.abs(moveX) < step / 2;
    let level = place.levelList[0];
    let distanceBest = Infinity;
    for (const candidate of place.levelList) {
      const distance = Math.abs(drag.textLeft + moveX - this.levelX(place, candidate).text);
      if (distance < distanceBest) {
        distanceBest = distance;
        level = candidate;
      }
    }
    drag.target = isStay || !this.dropChangeIs(place, level) ? null : { place, level };
    const note = drag.target ? placeNoteGet(this.view.state, drag.source, place, level) : 'stays where it is';
    dragGhostShow({ name: drag.piece.name, note, x: event.clientX, y: event.clientY });
    this.indicator.classList.toggle('is-shown', Boolean(drag.target));
    if (!drag.target) return;
    const rootRect = this.rootGet().getBoundingClientRect();
    const markerX = this.levelX(place, level).marker;
    // an item: its bullet at the start of the line
    this.indicator.classList.toggle('is-item', level > 0);
    this.indicator.style.left = `${markerX - rootRect.left}px`;
    this.indicator.style.width = `${Math.max(24, contentRect.right - markerX)}px`;
    this.indicator.style.top = `${best.y - rootRect.top - 1}px`;
  }

  // over a component that takes things: where in it, instead of a place
  // between lines. read again every frame while the pointer is over it (a
  // folder opens under a pointer that stays)
  holdTargetRead() {
    const { drag, view } = this;
    cancelAnimationFrame(this.frame);
    const { clientX: x, clientY: y } = this.point;
    const target = holdTargetGet(view, { x, y, piece: drag.piece, rangeOwn: { from: drag.source.lineFrom, to: drag.source.lineTo } });
    drag.holdTarget = target;
    dropMarkShow(target?.mark || null);
    if (target) dragGhostShow({ name: drag.piece.name, why: target.why, x, y });
    if (!target) return false;
    drag.target = null;
    this.indicator.classList.remove('is-shown');
    this.frame = requestAnimationFrame(() => { if (this.drag) this.holdTargetRead(); });
    return true;
  }

  dragEnd(event, isDropped) {
    const { drag, view } = this;
    if (!drag) return;
    this.drag = null;
    cancelAnimationFrame(this.frame);
    dropMarkShow(null);
    dragGhostShow(null);
    if (this.grip.hasPointerCapture?.(event.pointerId)) this.grip.releasePointerCapture(event.pointerId);
    this.grip.removeEventListener('pointermove', this.onDragMove);
    this.grip.removeEventListener('pointerup', this.onUp);
    this.grip.removeEventListener('pointercancel', this.onCancel);
    window.removeEventListener('keydown', this.onKey, true);
    document.body.classList.remove('lv-dragging');
    this.indicator.classList.remove('is-shown');
    this.shade.classList.remove('is-shown');
    this.gripHide();
    if (isDropped && drag.holdTarget) {
      if (drag.holdTarget.why !== undefined) return;
      const removal = { ...removalGet(view.state, drag.source), isItem: drag.source.kind === 'item' };
      const holdSpec = holdDropSpecGet(view, drag.holdTarget, { piece: drag.piece, takeChange: removal });
      if (!holdSpec) return;
      view.dispatch({ ...holdSpec, userEvent: 'move.drop', filter: false });
      view.focus();
      return;
    }
    if (!isDropped || !drag.target) return;
    const spec = dropSpecGet(view.state, drag.source, drag.target.place, drag.target.level);
    if (!spec) return;
    view.dispatch({ ...spec, userEvent: 'move.drop', scrollIntoView: true, filter: false });
    view.focus();
  }

  destroy() {
    const { view } = this;
    view.dom.removeEventListener('mousemove', this.onMove);
    view.dom.removeEventListener('mouseleave', this.onLeave);
    window.removeEventListener('keydown', this.onKey, true);
    cancelAnimationFrame(this.frame);
    if (this.drag) {
      dropMarkShow(null);
      dragGhostShow(null);
    }
    for (const el of [this.grip, this.indicator, this.shade]) el.remove();
  }
});

export const blockDragExtension = [blockDragPlugin];
