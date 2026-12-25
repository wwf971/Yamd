// Typing and deleting beside a block drawn in the line (core/in-line.js). It is
// one thing of its line, as a picture is; in the text it has lines of its own,
// so what is typed beside it goes on the line above it or under it, and what
// joins two rows on the page takes the empty line between them.
// Design: code-mirror/doc/kind.md#a-block-in-the-line
//
//   text typed right before it   on the line above it: the end of the text there,
//                                or a new line
//   text typed right after it    on the line under it, the same way
//   Enter before it              it goes to a row of its own (in an item: to the
//                                next item, with what follows it)
//   Enter after it               what follows it goes to a row of its own; with
//                                nothing there, a row under it. ending an item:
//                                the next item
//   Shift + Enter                the same, never an item
//   Backspace after it, Delete before it      it goes, whole
//   Backspace at the start of its row         it joins the row above, where that is
//                                text or such a block; an empty row there goes
//   Delete at the end of the row above it, Backspace at the start of the row
//   under it, Delete at the end of its row    the same from the other side
//
// Pure, but for the keys: a change is answered, or null where the line takes
// the key as any line does.

import { syntaxTree } from '@codemirror/language';
import { columnGet, leadLengthUntil } from '../kind/column.js';
import { listItemRead } from '../kind/kind-list.js';
import { liveBlockField, liveInLineListGet } from './draw.js';
import { inLineMeant, IN_LINE_MARKER, IN_LINE_ROW, IN_LINE_TEXT, IN_LINE_UNIT } from './in-line.js';
import { listItemNextGet, listUnitEnterBeforeGet, listUnitEnterGet, listUnitJoinGet } from '../list/list-content.js';
import { listItemNodeAt } from '../list/list-command.js';

const blankIs = (text) => text.trim() === '';
// what stands before the text of a line: its indentation, the marker of an item, a box
const MARKER_LEAD = /^[ \t]*(?:(?:[-+*]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?)?/;
const isJoinedAbove = (place) => place.above === IN_LINE_TEXT || place.above === IN_LINE_UNIT;

// the block the caret stands at an edge of: { place, side: 'before' | 'after' }.
// between two of them: after the first
export function inLineEdgeGet(state, pos) {
  const list = liveInLineListGet(state);
  const after = list.find((place) => place.to === pos || (pos >= place.closeTo && pos < place.to));
  if (after) return { place: after, side: 'after' };
  const before = list.find((place) => place.from === pos || (pos > place.from && pos <= place.openFrom));
  return before ? { place: before, side: 'before' } : null;
}

// the block a widget drawn at a position stands for: its place, or undefined
export const inLineOfWidgetGet = (state, pos) => liveInLineListGet(state).find((place) => place.from === pos);

// a position never stands inside what a block takes the place of
export function inLinePosGet(state, pos) {
  const at = inLineEdgeGet(state, pos);
  if (!at) {
    const within = liveInLineListGet(state).find((place) => pos > place.from && pos < place.to);
    return within ? within.to : pos;
  }
  return at.side === 'after' ? at.place.to : at.place.from;
}

// whether a line of text put right above a block would go on the paragraph above it
function lazyIs(state, place) {
  if (place.lineFrom === 0 || blankIs(state.doc.lineAt(place.lineFrom - 1).text)) return false;
  for (let node = syntaxTree(state).resolveInner(place.lineFrom - 1, -1); node; node = node.parent) if (node.name === 'Paragraph') return true;
  return false;
}

// where text put at an edge goes: { changes, selection, breakAt }, or null where
// it goes into the line there as it is. undefined: no edge of such a block
//   breakAt   the line break between the text and the block, in the text it makes
export function inLineInsertSpecGet(state, pos, text) {
  const at = inLineEdgeGet(state, pos);
  if (!at) return undefined;
  const { place, side } = at;
  const pad = ' '.repeat(place.pad);
  const put = (from, insert, anchorLength, breakAt) => ({ changes: { from, insert }, selection: { anchor: from + anchorLength }, breakAt });
  if (side === 'after') {
    if (place.under === IN_LINE_TEXT) return pos === place.to ? null : put(place.to, text, text.length, place.lineTo);
    // (what would start a quote there is a character of the line)
    if (text.startsWith('>')) return put(place.lineTo, `\n${pad}\\${text}`, pad.length + 2 + text.length, place.lineTo);
    // text that starts a line of its own: apart from it
    const lead = text.startsWith('\n') ? '\n' : `\n${pad}`;
    return put(place.lineTo, `${lead}${text}`, lead.length + text.length, place.lineTo);
  }
  if (isJoinedAbove(place)) return pos === place.from ? null : put(place.from, text, text.length, place.from + text.length);
  // right under a paragraph of something else (the last item of a list) the text
  // would go on that paragraph: an empty line first
  if (place.above === IN_LINE_ROW && lazyIs(state, place)) return put(place.lineFrom, `\n${pad}${text}\n`, 1 + pad.length + text.length, place.lineFrom + 1 + pad.length + text.length);
  return put(place.from, `${text}\n${pad}`, text.length, place.from + text.length);
}

// the change that takes a block away, whole. what it was joined with is joined
// then; alone on its row, the row goes
export function inLineRemoveChangeGet(state, place) {
  const { doc } = state;
  const isTextUnder = place.under === IN_LINE_TEXT;
  // (what was under it stays on a line of its own under another such block)
  if (isJoinedAbove(place)) return { from: place.from, to: isTextUnder && place.above === IN_LINE_TEXT ? place.to : place.lineTo };
  if (isTextUnder || place.above === IN_LINE_MARKER) return { from: place.openFrom, to: isTextUnder ? place.to : place.lineTo };
  // its line, with the empty lines that kept it apart from what is above it and under it
  // (the one under it ends the list above it then)
  const to = place.blankAfter && !(place.isUnderList && place.lineFrom > 0 && !blankIs(doc.lineAt(place.lineFrom - 1).text)) ? place.blankAfter[1] : place.lineTo;
  if (place.under === IN_LINE_ROW && place.blankBefore) return { from: place.blankBefore[0], to };
  return to >= doc.length ? { from: Math.max(0, place.lineFrom - 1), to } : { from: place.lineFrom, to: to + 1 };
}

// ---- rows ----

// whether an empty line is no line on the page, whatever hides it
export const hiddenLineIs = (state, line) => (state.field(liveBlockField, false)?.seamList || []).some((seam) => seam.isBlankLine && seam.to === line.to && seam.from < line.from);

// whether a line of the text is drawn in the line of a block beside it: no row of its own
export const inLineTextIs = (state, line) => liveInLineListGet(state).some((place) => (place.above === IN_LINE_TEXT && place.from === line.to) || (place.under === IN_LINE_TEXT && place.lineTo + 1 === line.from));

// the row above a block that starts its row: { line, isBlank }, or null
function rowAboveGet(state, place) {
  const { doc } = state;
  let number = doc.lineAt(place.openFrom).number - 1;
  if (number >= 1 && hiddenLineIs(state, doc.line(number))) number -= 1;
  if (number < 1) return null;
  const line = doc.line(number);
  return { line, isBlank: blankIs(line.text) && !inLineTextIs(state, line) };
}

// the row under one that ends its row
function rowUnderGet(state, place) {
  const { doc } = state;
  const number = doc.lineAt(place.closeTo).number + (place.blankAfter ? 2 : 1);
  if (number > doc.lines) return null;
  const line = doc.line(number);
  return { line, isBlank: blankIs(line.text) && !inLineTextIs(state, line) };
}

// the row of a block joined to the one above it: { changes, selection, isJoined },
// null: there is nothing it joins there. an empty row above it goes
function joinAboveGet(state, place) {
  const above = rowAboveGet(state, place);
  if (!above) return null;
  const { line, isBlank } = above;
  if (isBlank) return { changes: { from: line.from, to: line.to + 1 }, selection: { anchor: place.from - (line.to + 1 - line.from) } };
  const blank = place.blankBefore || liveInLineListGet(state).find((one) => one.blankAfter && one.blankAfter[1] + 1 === place.lineFrom)?.blankAfter;
  if (!blank) return null;
  return { changes: { from: blank[0], to: blank[1] }, selection: { anchor: blank[0] }, isJoined: true };
}

// the row under a block joined to it, the same way
function joinUnderGet(state, place) {
  const under = rowUnderGet(state, place);
  if (!under) return null;
  const { line, isBlank } = under;
  // (the last row: the empty line hidden before it would be one then)
  if (isBlank) return { changes: { from: place.blankAfter && line.number === state.doc.lines ? place.lineTo : line.from - 1, to: line.to }, selection: { anchor: place.closeTo } };
  if (!place.blankAfter) return null;
  const from = place.lineTo;
  const length = place.blankAfter[1] - place.blankAfter[0];
  return { changes: { from, to: from + length }, selection: { anchor: line.from + leadLengthUntil(line.text, place.pad) - length }, isJoined: true };
}

// the caret where it is drawn, at the edge of what the block takes the place of now
const specOf = (state, { changes, selection, isJoined }, userEvent) => ({
  changes,
  selection: { anchor: inLinePosGet(state.update({ changes, filter: false, ...(isJoined ? { annotations: inLineMeant.of('joined') } : {}) }).state, selection.anchor) },
  userEvent,
  scrollIntoView: true,
  filter: false,
  ...(isJoined ? { annotations: inLineMeant.of('joined') } : {}),
});

// a block taken away, the caret where it stood: at the end of what is above it, or
// the start of what is under it
function inLineRemoveSpecGet(state, place, userEvent) {
  const { doc } = state;
  const change = inLineRemoveChangeGet(state, place);
  const next = doc.slice(0, change.from).append(doc.slice(change.to, doc.length));
  const lineNow = next.lineAt(change.from);
  const isRowGone = place.above === IN_LINE_ROW && place.under !== IN_LINE_TEXT;
  // (between another such block and text, after the line break left there)
  const isAfterUnit = place.above === IN_LINE_UNIT && place.under === IN_LINE_TEXT;
  const anchor = isAfterUnit ? place.to - (change.to - change.from) : isRowGone && change.from === lineNow.from ? change.from + MARKER_LEAD.exec(lineNow.text)[0].length : change.from;
  return specOf(state, { changes: change, selection: { anchor } }, userEvent);
}

// ---- the keys: a transaction spec, or null ----

export function inLineBackspaceGet(state) {
  const range = state.selection.main;
  if (state.readOnly || state.selection.ranges.length > 1) return null;
  const list = liveInLineListGet(state);
  if (list.length === 0) return null;
  const spec = (change, userEvent) => specOf(state, change, userEvent);
  const removeSpec = (place, userEvent) => inLineRemoveSpecGet(state, place, userEvent);
  if (!range.empty) {
    const place = list.find((one) => one.from === range.from && one.to === range.to);
    return place ? removeSpec(place, 'delete.selection') : null;
  }
  const pos = range.head;
  const at = inLineEdgeGet(state, pos);
  if (at?.side === 'after') return removeSpec(at.place, 'delete.backward');
  if (at) {
    const { place } = at;
    // the end of the text above it, the marker of its item: theirs
    if (place.above !== IN_LINE_ROW) return null;
    const join = joinAboveGet(state, place);
    if (join) return spec(join, 'delete.backward');
    const above = rowAboveGet(state, place);
    if (!above) return { selection: { anchor: pos }, userEvent: 'select.canonical' };
    // right under a list: into its last item
    const item = listUnitJoinGet(state, place.openFrom, place.closeTo);
    if (item) return spec({ ...item, isJoined: true }, 'delete.backward');
    return { selection: { anchor: above.line.to }, userEvent: 'select.canonical', scrollIntoView: true };
  }
  // the start of the row under one
  const line = state.doc.lineAt(pos);
  for (const place of list) {
    if (place.under !== IN_LINE_ROW || pos > line.from + leadLengthUntil(line.text, place.pad)) continue;
    const under = rowUnderGet(state, place);
    if (!under || under.line.from !== line.from) continue;
    const join = joinUnderGet(state, place);
    if (join) return spec(join, 'delete.backward');
    return null;
  }
  return null;
}

export function inLineDeleteGet(state) {
  const range = state.selection.main;
  if (state.readOnly || state.selection.ranges.length > 1) return null;
  const list = liveInLineListGet(state);
  if (list.length === 0) return null;
  if (!range.empty) return inLineBackspaceGet(state);
  const spec = (change, userEvent) => specOf(state, change, userEvent);
  const pos = range.head;
  const before = list.find((place) => pos >= place.from && pos <= place.openFrom);
  if (before) {
    return inLineRemoveSpecGet(state, before, 'delete.forward');
  }
  const after = list.find((place) => pos >= place.closeTo && pos <= place.to);
  if (after) {
    if (after.under !== IN_LINE_ROW) return null;
    const join = joinUnderGet(state, after);
    // nothing of the next line may come up to the end of the fence
    return join ? spec({ ...join, selection: { anchor: after.closeTo } }, 'delete.forward') : { selection: { anchor: pos }, userEvent: 'select.canonical' };
  }
  const line = state.doc.lineAt(pos);
  if (pos !== line.to) return null;
  for (const place of list) {
    if (place.above !== IN_LINE_ROW) continue;
    const above = rowAboveGet(state, place);
    if (!above || above.line.from !== line.from) continue;
    const join = joinAboveGet(state, place);
    // (an empty row gone, the caret stands where the next one starts)
    return join ? spec(join.isJoined ? { ...join, selection: { anchor: pos } } : join, 'delete.forward') : { selection: { anchor: pos }, userEvent: 'select.canonical' };
  }
  return null;
}

// the item a block stands in cut in two, what stands from a place of it on the
// next item: { changes, selection }, or null in no item
//   from, to   the line break and the indentation between the two
//   isBlock    the block stands there: after the box of a task it keeps its line
function itemCutGet(state, from, to, isBlock) {
  const item = listItemNodeAt(state, to) || listItemNodeAt(state, from);
  const data = item && item.from < to ? listItemRead(item, { doc: state.doc }) : undefined;
  const next = data ? listItemNextGet(state, item, from) : undefined;
  if (!next) return null;
  let { changes } = next;
  let { anchor } = next.selection;
  let stateNow = state.update({ changes, filter: false }).state;
  const add = (list) => {
    const more = stateNow.changes(list);
    changes = changes.compose(more);
    anchor = more.mapPos(anchor, 1);
    stateNow = stateNow.update({ changes: more, filter: false }).state;
  };
  // the box first, then what goes: the marker and its space stand right before it
  const isLineKept = data.isTask && isBlock;
  const cut = { from: anchor, to: changes.mapPos(to, 1) };
  if (data.isTask) add({ from: anchor, insert: '[ ] ' });
  if (!isLineKept) add({ from: anchor, to: anchor + cut.to - cut.from });
  // a wider number ("10." after "9."): the lines under it go along
  const lineMark = stateNow.doc.lineAt(anchor);
  const textCol = columnGet(lineMark.text, (data.isTask ? anchor - 4 : anchor) - lineMark.from);
  const lineLast = stateNow.doc.lineAt(Math.min(stateNow.doc.length, changes.mapPos(item.to, -1)));
  if (textCol > data.textCol && lineLast.number > lineMark.number) {
    const pad = ' '.repeat(textCol - data.textCol);
    add(Array.from({ length: lineLast.number - lineMark.number }, (unused, index) => ({ from: stateNow.doc.line(lineMark.number + 1 + index).from, insert: pad })));
  }
  return { changes, selection: { anchor } };
}

// whether a block stands on the row its item starts with: Enter there cuts the
// item, as anywhere in the first line of one. on a later row it is a row of the item
function rowOfItemFirstIs(state, place) {
  if (place.pad === 0) return false;
  const list = liveInLineListGet(state);
  // the first of the row: past the others before it, and the text between them
  const beforeGet = (one) => list.find((other) => (one.above === IN_LINE_UNIT && other.lineTo === one.from)
    || (one.above === IN_LINE_TEXT && other.under === IN_LINE_TEXT && other.lineTo + 1 === state.doc.lineAt(one.from).from));
  let first = place;
  for (let before = beforeGet(first); before; before = beforeGet(first)) first = before;
  if (first.above === IN_LINE_MARKER) return true;
  const item = first.above === IN_LINE_TEXT ? listItemNodeAt(state, first.openFrom) : null;
  return Boolean(item) && state.doc.lineAt(item.from).number === state.doc.lineAt(first.from).number;
}

//   isItemNew   false: a row of the same item (Shift + Enter)
export function inLineEnterGet(state, { isItemNew = true } = {}) {
  const range = state.selection.main;
  const list = liveInLineListGet(state);
  if (list.length === 0 || !range.empty || state.readOnly || state.selection.ranges.length > 1) return null;
  const { doc } = state;
  const result = ({ changes = [], selection }) => specOf(state, { changes, selection }, 'input');
  const at = inLineEdgeGet(state, range.head);
  if (!at) {
    // in the text after one, on the first row of an item: the item cut there
    const line = doc.lineAt(range.head);
    const before = isItemNew ? list.find((place) => place.under === IN_LINE_TEXT && place.lineTo + 1 === line.from) : undefined;
    if (!before || range.head < before.to || !rowOfItemFirstIs(state, before)) return null;
    const cut = itemCutGet(state, range.head, range.head + /^[ \t]*/.exec(doc.sliceString(range.head, line.to))[0].length, false);
    return cut ? result(cut) : null;
  }
  const { place, side } = at;
  const pad = ' '.repeat(place.pad);
  const isInItem = isItemNew && rowOfItemFirstIs(state, place);
  if (side === 'before') {
    if (place.above === IN_LINE_MARKER) {
      // (an item has no empty first row: Shift + Enter makes an item above it too)
      const above = listUnitEnterBeforeGet(state, place.openFrom);
      return above ? result(above) : null;
    }
    if (isJoinedAbove(place)) {
      // (nor does Shift + Enter after a marker with nothing after it: an item above it)
      const isItemEmpty = place.above === IN_LINE_TEXT && place.pad > 0 && blankIs(doc.lineAt(place.from).text.slice(leadLengthUntil(doc.lineAt(place.from).text.replace(/[^\t]/g, ' '), place.pad)));
      const cut = isInItem || (isItemEmpty && rowOfItemFirstIs(state, place)) ? itemCutGet(state, place.from, place.openFrom, true) : null;
      if (cut) return result(cut);
      return result({ changes: { from: place.from, insert: '\n' }, selection: { anchor: place.openFrom + 1 } });
    }
    // (above the empty line hidden before it, which stays the one before it)
    const lineAbove = place.lineFrom > 0 ? doc.lineAt(place.lineFrom - 1) : null;
    const isHidden = lineAbove && lineAbove.from > 0 && hiddenLineIs(state, lineAbove);
    return result({ changes: { from: isHidden ? lineAbove.from - 1 : place.lineFrom, insert: '\n' }, selection: { anchor: place.from + 1 } });
  }
  if (place.under === IN_LINE_TEXT) {
    const cut = isInItem ? itemCutGet(state, place.lineTo, place.to, false) : null;
    if (cut) return result(cut);
    return result({ changes: { from: place.lineTo, insert: '\n' }, selection: { anchor: place.to + 1 } });
  }
  if (place.under === IN_LINE_UNIT) {
    const next = list.find((one) => one.from === place.lineTo);
    const cut = isInItem && next ? itemCutGet(state, place.lineTo, next.openFrom, true) : null;
    if (cut) return result(cut);
    return result({ changes: { from: place.lineTo, insert: '\n' }, selection: { anchor: (next ? next.openFrom : place.lineTo) + 1 } });
  }
  // ending its item: the next one (with a box after a task)
  const item = isItemNew && listUnitEnterGet(state, place.openFrom, place.closeTo) ? itemCutGet(state, place.lineTo, place.lineTo, false) : null;
  if (item) return result(item);
  // the empty row under it when nothing follows that one, else a new row
  const under = rowUnderGet(state, place);
  if (under?.isBlank && (under.line.number === doc.lines || blankIs(doc.line(under.line.number + 1).text))) {
    const { line } = under;
    if (line.text.length >= pad.length) return result({ selection: { anchor: line.from + pad.length } });
    return result({ changes: { from: line.from, to: line.to, insert: pad }, selection: { anchor: line.from + pad.length } });
  }
  const insertAt = place.blankAfter ? place.blankAfter[1] : place.lineTo;
  return result({ changes: { from: insertAt, insert: `\n${pad}` }, selection: { anchor: insertAt + 1 + pad.length } });
}

const run = (get) => (view) => {
  const result = get(view.state);
  if (!result) return false;
  view.dispatch(result);
  return true;
};
export const inLineBackspace = run(inLineBackspaceGet);
export const inLineDelete = run(inLineDeleteGet);
export const inLineEnter = run((state) => inLineEnterGet(state));
export const inLineBreak = run((state) => inLineEnterGet(state, { isItemNew: false }));
