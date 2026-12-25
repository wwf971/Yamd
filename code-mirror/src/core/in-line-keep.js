// The rows around a block drawn in the line stay the rows they are.
// Design: code-mirror/doc/kind.md#a-block-in-the-line
//
// Whether such a block (core/in-line.js) shares the line of the text beside it
// follows from the text: no empty line between them. So a letter typed on the
// empty row under it, a heading made a paragraph, a code block shown as a label
// from now on would pull rows together; and a "- " typed right after it, its
// line emptied, would push one apart. After each change of the author's the
// line breaks around these blocks are looked at, as they were and as they are:
//
//   the end of a row, and now one line    an empty line is put there (no line on
//                                         the page): the rows stay two
//   one line, and now not                 its text emptied: the line goes. the text
//                                         after it made the start of another block
//                                         ("- ", "#"): a backslash before that. the
//                                         text before it made an item: the block goes
//                                         into the item
//
// What joins rows because it was asked says so (inLineMeant), or deletes what
// keeps them apart (a selection from one to the other). A line break the change
// itself puts in is read as it is written, but in what is moved (a row dragged
// stays a row). In the same change: one step of undo takes all of it back.
//
// While a word is composed the text is not touched: the line breaks are held
// as they look (core/in-line.js), and the text is put right once it is there.

import { syntaxTree } from '@codemirror/language';
import { StateEffect, StateField } from '@codemirror/state';
import { ViewPlugin } from '@codemirror/view';
import { columnGet, leadLengthUntil } from '../kind/column.js';
import { listItemRead } from '../kind/kind-list.js';
import { liveInLineListGet } from './draw.js';
import { inLineHoldAdd, inLineHoldClear, inLineHoldField, inLineHoldGet, inLineHoldIs, inLineMeant, IN_LINE_ROW, IN_LINE_TEXT, IN_LINE_UNIT } from './in-line.js';
import { inLinePosGet } from './in-line-edit.js';

const blankIs = (text) => text.trim() === '';
// how long after the end of a word the editor has read it from the page
const COMPOSE_END_MS = 80;
const joinedAboveIs = (place) => place.above === IN_LINE_TEXT || place.above === IN_LINE_UNIT;

// what starts another block at the start of a line, as a paragraph it is not:
// the length of what stands before the character to be escaped
const ESCAPE_AT = /^(?:([-+*])(?=[ \t]|$)|(>)|(#{1,6})(?=[ \t]|$)|(\d{1,9})(?=[.)](?:[ \t]|$))|(?:([-*_])[ \t]*)(?:\5[ \t]*){2,}$|(`{3,}|~{3,}))/;

// ---- what was joined while it was in the line, shown in full meanwhile ----

// a block joined to the text beside it, shown in full, then as a label again: it
// comes back to its line. [{ pos, isAbove, isUnder }]
const joinKeep = StateEffect.define({ map: (value, changes) => ({ ...value, pos: changes.mapPos(value.pos, 1) }) });
const inLineJoinField = StateField.define({
  create: () => [],
  update(value, transaction) {
    let next = value;
    if (next.length > 0 && transaction.docChanged) next = next.map((one) => ({ ...one, pos: transaction.changes.mapPos(one.pos, 1) }));
    for (const effect of transaction.effects) if (effect.is(joinKeep)) next = [...next.filter((one) => one.pos !== effect.value.pos), effect.value];
    return next;
  },
});

// ---- line breaks through a change ----

// a character of the text as it is where it was before a change, and the other
// way round: its position there, or null (it was not there, it is gone)
function charMapGet(changes) {
  const rangeList = [];
  changes.iterChangedRanges((fromA, toA, fromB, toB) => rangeList.push({ fromA, toA, fromB, toB }), true);
  const walk = (pos, from, to, shift) => {
    let offset = 0;
    for (const range of rangeList) {
      if (pos >= range[to]) offset = shift(range);
      else if (pos >= range[from]) return null;
      else break;
    }
    return pos + offset;
  };
  return {
    rangeList,
    oldOf: (pos) => walk(pos, 'fromB', 'toB', (range) => range.toA - range.toB),
    newOf: (pos) => walk(pos, 'fromA', 'toA', (range) => range.toB - range.toA),
  };
}

// what is to be changed beside a change, in the text it makes:
//   changeList   the changes; effectList: what is to be remembered
//   caret        where the caret goes (in that text), or null: where it is
//   apart, joined   the line breaks to be held instead, while a word is composed
// or null when every row is as it was
export function inLineKeepGet(startState, state, changes, { meant = '', isMove = false } = {}) {
  const oldList = liveInLineListGet(startState);
  const newList = liveInLineListGet(state);
  if (oldList.length === 0 && newList.length === 0) return null;
  const { doc } = state;
  // what was not parsed yet is not drawn: nothing is concluded from it
  if (syntaxTree(state).length < Math.min(doc.length, changes.empty ? doc.length : changes.mapPos(startState.doc.length, 1))) return null;
  const { rangeList, oldOf, newOf } = charMapGet(changes);
  const result = { changeList: [], effectList: [], caret: null, apart: [], joined: [] };
  const { main } = startState.selection;
  const { head } = state.selection.main;
  const heldList = startState.field(inLineJoinField, false) || [];
  const joinedOldIs = (pos) => oldList.some((one) => (joinedAboveIs(one) && one.from === pos) || (one.under === IN_LINE_TEXT && one.lineTo === pos));
  // inside what the change put in, as it is written there
  const withinIs = (pos) => rangeList.some(({ fromB, toB }) => {
    const text = doc.sliceString(fromB, toB);
    return pos >= fromB + /^\n*/.exec(text)[0].length && pos < toB - /\n[ \t]*$|$/.exec(text)[0].length;
  });

  const rowKeep = (place, pos, isAbove) => {
    const posOld = oldOf(pos);
    if (posOld === null) {
      if (meant !== 'apart' || withinIs(pos)) return;
    } else {
      if (joinedOldIs(posOld) || meant === 'joined') return;
      const held = heldList.find((one) => changes.mapPos(one.pos, 1) === place.openFrom);
      if (held && (isAbove ? held.isAbove : held.isUnder)) return;
      // a selection from the one to the other, taken away: they meet
      if (!main.empty && !isMove && oldList.some((one) => (isAbove ? one.from === main.to : one.to === main.from))) return;
    }
    result.changeList.push({ from: pos, insert: '\n' });
    result.apart.push(pos);
  };
  for (const place of newList) {
    if (joinedAboveIs(place)) rowKeep(place, place.from, true);
    if (place.under === IN_LINE_TEXT) rowKeep(place, place.lineTo, false);
  }

  // the line a joined text stood on is empty now: it goes, or is the empty line the rows need
  const emptied = (line, breakPos, isAbove, place, hidden) => {
    result.joined.push(breakPos);
    if (head >= line.from && head <= line.to) result.caret = isAbove ? place.openFrom : place.closeTo;
    if (hidden) return;
    result.changeList.push(isAbove ? { from: line.from, to: breakPos + 1 } : { from: breakPos, to: line.to });
  };
  for (const old of oldList) {
    const openFrom = changes.mapPos(old.openFrom, 1);
    const place = newList.find((one) => one.openFrom === openFrom);
    const isAbove = joinedAboveIs(old);
    const isUnder = old.under === IN_LINE_TEXT;
    if (!place) {
      let node = syntaxTree(state).resolveInner(openFrom, 1);
      while (node && node.name !== 'FencedCode') node = node.parent;
      if (node?.from === openFrom && (isAbove || isUnder)) result.effectList.push(joinKeep.of({ pos: openFrom, isAbove, isUnder }));
      continue;
    }
    const above = old.above === IN_LINE_TEXT ? newOf(old.from) : null;
    // (a line break put between them is asked for: the character beside it is there still)
    const textGoneIs = (pos, lineOld) => blankIs(lineOld.text) || newOf(pos) === null;
    if (above !== null) {
      const line = doc.lineAt(above);
      if (MARKER_ONLY.test(line.text) && columnGet(line.text) === old.pad && !MARKER_ONLY.test(startState.doc.lineAt(old.from).text)) {
        // the text of an item taken away: the block is the text of the item, beside its marker
        // ("- " alone under a paragraph would be read as the line under a heading)
        result.changeList.push({ from: line.to, to: place.openFrom });
        result.joined.push(above);
        if (head >= line.from && head <= line.to) result.caret = line.to;
      } else if (place.above === IN_LINE_ROW && blankIs(line.text)) {
        if (textGoneIs(old.from - 1, startState.doc.lineAt(old.from))) emptied(line, above, true, place, Boolean(place.blankBefore) && place.blankBefore[1] === line.to);
      } else if (place.above === IN_LINE_ROW) itemTake(state, line, place, changes.mapPos(rowEndGet(oldList, old), 1), result);
    }
    const under = isUnder ? newOf(old.lineTo) : null;
    if (under !== null && place.under === IN_LINE_ROW) {
      const line = doc.line(doc.lineAt(under).number + 1);
      if (blankIs(line.text)) {
        if (textGoneIs(old.to, startState.doc.lineAt(old.to))) emptied(line, under, false, place, Boolean(place.blankAfter));
      } else {
        const lead = /^[ \t]*/.exec(line.text)[0].length;
        const match = ESCAPE_AT.exec(line.text.slice(lead));
        if (match) {
          result.changeList.push({ from: line.from + lead + (match[4]?.length || 0), insert: '\\' });
          result.joined.push(under);
        } else if (columnGet(line.text, lead) >= place.pad + 4) {
          // so many spaces would make it a block of code: the first is one that is a character
          const from = line.from + leadLengthUntil(line.text, place.pad);
          result.changeList.push({ from, to: from + 1, insert: '\u00a0' });
          result.joined.push(under);
        }
      }
    }
  }
  const isNothing = result.changeList.length === 0 && result.effectList.length === 0 && result.caret === null;
  return isNothing ? null : result;
}

// the marker of an item, nothing after it but the space it has
const MARKER_ONLY = /^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]$/;

// where what a block starts, or goes on, in its line ends: the last of the blocks and
// the texts joined to it (a paragraph of more lines to its end)
function rowEndGet(list, place) {
  let end = place.under === IN_LINE_TEXT ? place.underTo : place.lineTo;
  for (const one of list) if (one.openFrom > place.openFrom && joinedAboveIs(one) && one.from <= end) end = Math.max(end, one.under === IN_LINE_TEXT ? one.underTo : one.lineTo);
  return end;
}

// the text before a block made the text of an item: the block, and what goes on
// after it in its line, go to the text column of the item
//   to   where that ends
function itemTake(state, line, place, to, result) {
  const { doc } = state;
  let item = syntaxTree(state).resolveInner(line.to, -1);
  while (item && item.name !== 'ListItem') item = item.parent;
  if (!item || item.to > line.to || (item.to >= place.openFrom)) return;
  const data = listItemRead(item, { doc });
  if (!data) return;
  const delta = data.textCol - columnGet(doc.lineAt(place.openFrom).text, place.openFrom - doc.lineAt(place.openFrom).from);
  if (delta <= 0) return;
  const pad = ' '.repeat(delta);
  for (let number = doc.lineAt(place.openFrom).number; number <= doc.lineAt(to).number; number += 1) result.changeList.push({ from: doc.line(number).from, insert: pad });
}

// a transaction of the author's, with what keeps the rows around such blocks
export function inLineKept(transaction) {
  const { startState, state, changes } = transaction;
  const isCompose = transaction.isUserEvent('input.type.compose');
  const isMove = transaction.isUserEvent('move');
  const keep = inLineKeepGet(startState, state, changes, { meant: transaction.annotation(inLineMeant) || '', isMove });
  if (!keep) return transaction;
  if (isCompose) {
    if (keep.apart.length === 0 && keep.joined.length === 0) return transaction;
    return startState.update(transaction, { effects: inLineHoldAdd.of({ apart: keep.apart, joined: keep.joined }), filter: false });
  }
  return startState.update(transaction, { ...keepSpecGet(state, keep), sequential: true, filter: false });
}

function keepSpecGet(state, { changeList, effectList, caret }) {
  const changes = state.changes(changeList);
  return {
    changes,
    // an effect names a place in the text after all of it
    effects: effectList.map((effect) => effect.map(changes)),
    ...(caret === null ? {} : { selection: { anchor: changes.mapPos(caret, 1) } }),
  };
}

// ---- the line breaks held while a word is composed ----

export function inLineHoldEndSpecGet(state) {
  if (!inLineHoldIs(state)) return null;
  const alone = state.update({ effects: inLineHoldClear.of(null), filter: false }).state;
  const keep = inLineKeepGet(state, alone, state.changes([]));
  const rest = keep ? keepSpecGet(alone, keep) : {};
  return { ...rest, effects: [inLineHoldClear.of(null), ...(rest.effects || [])], userEvent: 'input.type', filter: false };
}

const inLinePlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.isAsked = false;
    // the end of a word may come with no update after it
    this.onEnd = () => setTimeout(() => { if (this.view && !this.view.composing && this.heldIs()) this.ask(); }, COMPOSE_END_MS);
    view.contentDOM.addEventListener('compositionend', this.onEnd);
  }

  heldIs() {
    const { state } = this.view;
    return inLineHoldIs(state) && !inLineHoldGet(state).isRoom;
  }

  update(update) {
    if (update.view.composing) return;
    const isWithin = (update.docChanged || update.selectionSet) && this.selectionGet(update.state) !== null;
    if (isWithin || this.heldIs()) this.ask();
  }

  ask() {
    if (this.isAsked) return;
    this.isAsked = true;
    // an update may not change the text: right after it
    queueMicrotask(() => {
      this.isAsked = false;
      const { view } = this;
      if (!view || view.composing) return;
      const spec = inLineHoldGet(view.state).isRoom ? null : inLineHoldEndSpecGet(view.state);
      if (spec) view.dispatch(spec);
      const selection = this.selectionGet(view.state);
      if (selection) view.dispatch({ selection, userEvent: 'select.canonical' });
    });
  }

  // the caret inside what a block takes the place of (its fence): at its edge
  selectionGet(state) {
    const { main, ranges } = state.selection;
    if (ranges.length > 1) return null;
    const within = (pos) => liveInLineListGet(state).find((place) => pos > place.from && pos < place.to);
    if (!within(main.anchor) && !within(main.head)) return null;
    return { anchor: inLinePosGet(state, main.anchor), head: inLinePosGet(state, main.head) };
  }

  destroy() {
    this.view.contentDOM.removeEventListener('compositionend', this.onEnd);
    this.view = null;
  }
});

export const inLineExtension = [inLineHoldField, inLineJoinField, inLinePlugin];
