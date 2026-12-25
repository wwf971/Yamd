// A unit: what is drawn as one thing on a row of its own (a table, a block
// of a component, in place of its lines), or edited as one though drawn as
// lines (a code block: part.unit). The caret stands before it or after it,
// never in it (in the lines of a code block, it stands in its code); what is
// typed and deleted at its edges keeps it whole and keeps it what it is.
// Design: code-mirror/doc/kind.md#editing-beside-a-unit
//
//   a press beside it      on its right: the caret right after it; on its
//                          left: right before it
//   the caret at an edge   drawn beside it as tall as it (the caret of the
//                          browser has no place there: it would stand on the
//                          next line)
//   text typed after it    on a line of its own under it, at its indentation. a
//                          table takes the line right under it as a row, so a
//                          blank line ends it first: the table owns that blank
//                          line (kind table), and draws nothing for it, so the
//                          text stands right under the table
//   text typed before it   on a line of its own above it
//   a word composed there  by an input method: the same line made first, the
//                          word composed in it (core/unit-compose.js)
//   Enter after it         ending a list item: the next item under it; else a
//                          line of its own under it (a table: after a blank
//                          line; a code block: builtin/code, its own)
//   Enter before it        a line of its own above it (beside a bullet: a new
//                          item above, the list's own Enter)
//   Up, Down onto its row  the caret beside it, on the side it came from
//   Shift + Right, Left    from right before it, right after it: it is
//                          selected whole (shown framed); Backspace or Delete
//                          then takes it away with its lines
//   Backspace after it     it goes, whole
//   Backspace before it    right under a list: it goes into the item above
//                          (list/list-content.js), beside the bullet of an
//                          empty one; else the caret goes to the end of what
//                          stands above it. after a list marker: the list's
//                          own Backspace (the marker goes)
//   Backspace at the start of the line under it
//                          an empty line goes; else the caret goes after the unit
//   the line breaks around it    never deleted alone: no line joins a unit
//
// What the editor writes itself says filter: false and is not held back.

import { EditorState, Prec, Transaction } from '@codemirror/state';
import { EditorView, RectangleMarker, ViewPlugin, keymap, layer } from '@codemirror/view';
import { liveBlockField, liveInLineListGet, liveInlineUnitListGet, liveUnitListGet } from './draw.js';
import { hiddenLineIs, inLineBackspace, inLineBreak, inLineDelete, inLineEnter, inLineInsertSpecGet } from './in-line-edit.js';
import { widgetResizedEffect } from './widget.js';
import { edgeElGet } from './widget-edge.js';
import { inLineMeant, IN_LINE_MARKER } from './in-line.js';
import { listContentEnterGet, listUnitEnterBeforeGet, listUnitEnterGet, listUnitJoinGet } from '../list/list-content.js';
import { slashViewGet } from '../slash/slash-state.js';

const leadingText = (text) => /^[ \t]*/.exec(text)[0];
// the marker of an item, and the box of a task, with nothing after it
const MARKER_LEAD = /^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?$/;

// the indentation a line of its own beside a unit takes: where the text of
// its line starts (after the marker of an item, the item's text column)
function unitPadGet(doc, unit) {
  const line = doc.lineAt(unit.from);
  const lead = /^[ \t]*(?:(?:[-+*]|\d{1,9}[.)])[ \t]+)?/.exec(line.text)[0];
  return ' '.repeat(Math.min(lead.length, unit.from - line.from) || leadingText(line.text).length);
}

// whether a unit starts its line (else it follows a list marker on it)
const unitLeadsLine = (doc, unit) => doc.sliceString(doc.lineAt(unit.from).from, unit.from).trim() === '';

// the change that takes a unit away whole: its lines; after a marker, itself
export function unitRemoveChangeGet(state, unit) {
  const { doc } = state;
  if (!unitLeadsLine(doc, unit)) return { from: unit.from, to: unit.to };
  const lineFirst = doc.lineAt(unit.from);
  const from = lineFirst.from;
  if (unit.to >= doc.length) return { from: Math.max(0, from - 1), to: unit.to };
  // between two blank lines: one of them goes with it, so none is left double
  const lineAfter = doc.lineAt(unit.to + 1);
  const lineBefore = lineFirst.number > 1 ? doc.line(lineFirst.number - 1) : null;
  if (lineBefore && lineBefore.text.trim() === '' && lineAfter.text.trim() === '' && lineAfter.number < doc.lines) {
    return { from, to: lineAfter.to + 1 };
  }
  return { from, to: unit.to + 1 };
}

// ranges given flat ([from, to, from, to, …]) in order, those that meet or overlap joined
function rangesJoin(flat) {
  const pairList = [];
  for (let index = 0; index < flat.length; index += 2) pairList.push([flat[index], flat[index + 1]]);
  pairList.sort((a, b) => a[0] - b[0]);
  const result = [];
  for (const [from, to] of pairList) {
    if (result.length > 0 && from < result[result.length - 1]) result[result.length - 1] = Math.max(result[result.length - 1], to);
    else result.push(from, to);
  }
  return result;
}

// the line breaks around a unit: never deleted alone, so no line joins it
const unitLineBreakFilter = EditorState.changeFilter.of((transaction) => {
  if (!transaction.docChanged) return true;
  const { doc } = transaction.startState;
  // what deletes: an insertion takes no line break away (the filter below
  // puts it on a line of its own), and ranges held back beside it would join
  // the ranges of a frame ending there and take the insertion away
  const changeList = [];
  transaction.changes.iterChangedRanges((from, to) => { if (to > from) changeList.push({ from, to }); });
  const rangeList = [];
  for (const unit of liveUnitListGet(transaction.startState)) {
    if (!changeList.some((change) => change.from <= unit.to + 1 && change.to >= unit.from - 1)) continue;
    if (changeList.some((change) => change.from <= unit.from && change.to >= unit.to)) continue;
    if (unit.from > 0 && unitLeadsLine(doc, unit)) {
      const lineFrom = doc.lineAt(unit.from).from;
      if (lineFrom > 0) rangeList.push(lineFrom - 1, lineFrom);
    } else if (unit.from > 0) {
      // beside a marker: the line of the marker comes up to no text
      const line = doc.lineAt(unit.from);
      if (line.from > 0 && MARKER_LEAD.test(doc.sliceString(line.from, unit.from))) rangeList.push(line.from - 1, line.from);
    }
    if (unit.to < doc.length) rangeList.push(unit.to, unit.to + 1);
  }
  // of a block drawn in the line, those of its own lines: no line of text comes
  // up to its fences
  for (const place of liveInLineListGet(transaction.startState)) {
    if (!changeList.some((change) => change.from <= place.lineTo + 1 && change.to >= place.lineFrom - 1)) continue;
    if (changeList.some((change) => change.from <= place.openFrom && change.to >= place.closeTo)) continue;
    if (place.lineFrom > 0) rangeList.push(place.lineFrom - 1, place.above === IN_LINE_MARKER ? place.lineFrom : place.openFrom);
    if (place.lineTo < doc.length) rangeList.push(place.closeTo, place.lineTo + 1);
  }
  return rangeList.length > 0 ? rangesJoin(rangeList) : true;
});

// text typed at an end of a unit goes to a line of its own
//   isBefore   typed before the unit (else after it)
//   lead       what stands between the unit and the text: a line break, or two
function lineOfOwnSpec(pos, text, pad, isBefore, lead = '\n') {
  const insert = isBefore ? `${text}\n${pad}` : `${lead}${pad}${text}`;
  return { changes: { from: pos, insert }, selection: { anchor: pos + (isBefore ? text.length : insert.length) } };
}

// where text inserted at a position goes when the position is an end of a
// unit: { changes, selection }, or null when it is no end of a unit
export function unitInsertSpecGet(state, pos, text) {
  const { doc } = state;
  // a block drawn in the line has its own way (core/in-line-edit.js)
  const inLine = inLineInsertSpecGet(state, pos, text);
  if (inLine !== undefined) return inLine;
  const isLineStarted = text.startsWith('\n');
  const isLineEnded = /\n[ \t]*$/.test(text);
  for (const unit of liveUnitListGet(state)) {
    const pad = unitPadGet(doc, unit);
    // a rule: the marks of its own kind typed at its end lengthen it; text
    // typed before it is apart from it by a blank line (else the dashes would
    // underline the text as a heading), which the page does not show
    if (unit.type === 'rule') {
      const ruleChar = doc.lineAt(unit.from).text.trim()[0];
      if (pos === unit.to && text.split('').every((char) => char === ruleChar)) return { changes: { from: pos, insert: text }, selection: { anchor: pos + text.length } };
      if (pos === unit.from && !isLineEnded && unitLeadsLine(doc, unit)) {
        const insert = `${pad}${text}\n\n`;
        return { changes: { from: pos, insert }, selection: { anchor: pos + pad.length + text.length } };
      }
    }
    if (pos === unit.to && !isLineStarted) {
      // a table: the text after the blank line that ends it, writing one when it has none
      if (unit.isLineAfterTaken) {
        const isBlankOwned = doc.lineAt(unit.to).text.trim() === '' && doc.lineAt(unit.to).from > unit.from;
        return lineOfOwnSpec(pos, text, pad, false, isBlankOwned ? '\n' : '\n\n');
      }
      return lineOfOwnSpec(pos, text, pad, false);
    }
    if (pos === unit.from && !isLineEnded) {
      // before a unit of whole lines the new line keeps the indentation of the unit's
      if (unitLeadsLine(doc, unit) && unit.from === doc.lineAt(unit.from).from) {
        return { ...lineOfOwnSpec(pos, pad + text, '', true), selection: { anchor: pos + pad.length + text.length } };
      }
      return lineOfOwnSpec(pos, text, pad, true);
    }
  }
  return null;
}

// where a plain insertion at an end of a unit goes
const unitInsertFilter = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || transaction.annotation(inLineMeant) === 'put') return transaction;
  let change;
  let count = 0;
  transaction.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    count += 1;
    change = { from: fromA, to: toA, text: inserted.toString() };
  });
  if (count !== 1 || change.from !== change.to || change.text === '') return transaction;
  const spec = unitInsertSpecGet(transaction.startState, change.from, change.text);
  if (!spec) return transaction;
  return [{ ...spec, userEvent: transaction.annotation(Transaction.userEvent), scrollIntoView: true, filter: false }];
});

// "- " typed right above a unit (a "-" typed before it goes to a line of its
// own above it, then the space): the unit becomes the text of that new item,
// beside its bullet, as Backspace before it would make it (list/list-content.js).
// So a block is made an element of a list by typing a marker before it
const markerBeforeUnitFilter = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || !transaction.isUserEvent('input.type')) return transaction;
  let change;
  let count = 0;
  transaction.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    count += 1;
    change = { from: fromB, to: toB, text: inserted.toString() };
  });
  if (count !== 1 || !/^[ \t]$/.test(change.text)) return transaction;
  const state = transaction.state;
  const line = state.doc.lineAt(change.to);
  if (change.to !== line.to || !/^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]$/.test(line.text) || line.number >= state.doc.lines) return transaction;
  const lineNext = state.doc.line(line.number + 1);
  const unit = liveUnitListGet(state).find((one) => one.from === lineNext.from && one.type !== 'rule' && unitLeadsLine(state.doc, one));
  if (!unit) return transaction;
  const join = listUnitJoinGet(state, unit.from, unit.to);
  if (!join) return transaction;
  return [
    { changes: transaction.changes, selection: transaction.selection, userEvent: 'input.type' },
    { changes: join.changes, selection: join.selection, sequential: true, filter: false, scrollIntoView: true },
  ];
});

// text typed with the caret at an end of a unit is taken before the browser
// puts it into the page: beside an element that is not text a browser puts
// typed text where it sees fit (into the line after it, or with a line break
// of its own), and the editor would read it from there. it is written where
// the filter above puts it, at once: the end of a unit drawn as lines (after
// a code block) is inside the frame of the block, which would hold back what
// is typed there before a filter of transactions could move it
// a letter is taken already at its key: where a unit leaves the page no line
// for the browser's caret (a table that is all the document holds), the
// browser sends the key and no input
function unitTypedWrite(view, text) {
  if (!text || view.state.readOnly) return false;
  const range = view.state.selection.main;
  if (!range.empty || view.state.selection.ranges.length > 1) return false;
  const spec = unitInsertSpecGet(view.state, range.head, text);
  if (!spec) return false;
  view.dispatch({ ...spec, userEvent: 'input.type', scrollIntoView: true, filter: false });
  return true;
}

const unitInputHandler = EditorView.domEventHandlers({
  keydown(event, view) {
    // (229: an input method has the key, whatever letter it says: core/unit-compose.js)
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.keyCode === 229) return false;
    if (!unitTypedWrite(view, event.key)) return false;
    event.preventDefault();
    return true;
  },
  beforeinput(event, view) {
    if (event.inputType !== 'insertText') return false;
    if (!unitTypedWrite(view, event.data)) return false;
    event.preventDefault();
    return true;
  },
});

// Backspace right after a unit: the unit goes, whole. at the start of the line
// under a unit: an empty line goes, else the caret goes after the unit (the
// line is never joined to it)
function unitBackspace(view) {
  const { state } = view;
  const range = state.selection.main;
  if (!range.empty || state.readOnly || state.selection.ranges.length > 1) return false;
  const pos = range.head;
  const unitList = liveUnitListGet(state);
  const unitBefore = unitList.find((unit) => unit.to === pos);
  if (unitBefore) {
    // the caret where the line after it starts its text, when the unit's lines go
    const change = unitRemoveChangeGet(state, unitBefore);
    const lineAfter = change.to < state.doc.length && change.to === state.doc.lineAt(change.to).from ? state.doc.lineAt(change.to) : null;
    const anchor = change.from + (lineAfter && change.from === state.doc.lineAt(change.from).from ? leadingText(lineAfter.text).length : 0);
    view.dispatch({ changes: change, selection: { anchor }, userEvent: 'delete.backward', filter: false, scrollIntoView: true });
    return true;
  }
  const unitAfter = unitList.find((unit) => unit.from === pos);
  if (unitAfter) return unitBackspaceBefore(view, unitAfter);
  const line = state.doc.lineAt(pos);
  const unitAbove = line.from > 0 ? unitList.find((unit) => unit.to === line.from - 1) : undefined;
  if (!unitAbove || pos > line.from + leadingText(line.text).length) return false;
  if (line.text.trim() === '') {
    view.dispatch({ changes: { from: unitAbove.to, to: line.to }, selection: { anchor: unitAbove.to }, userEvent: 'delete.backward', filter: false });
  } else {
    view.dispatch({ selection: { anchor: unitAbove.to }, userEvent: 'select.canonical', scrollIntoView: true });
  }
  return true;
}

// Enter right after a unit: the next item when it ends its item; else a line
// of its own under it, at its indentation (the empty line under it when
// nothing follows that line but another empty one, or nothing)
export function unitEnterGet(state, unit) {
  const { doc } = state;
  if (unit.isLineAfterTaken) {
    const result = listContentEnterGet(state, unit.to);
    if (result) return result;
  }
  const next = listUnitEnterGet(state, unit.from, unit.to);
  if (next) return next;
  const pad = unitPadGet(doc, unit);
  const line = doc.lineAt(unit.to);
  const lineNext = line.number < doc.lines ? doc.line(line.number + 1) : undefined;
  const lineAfterNext = lineNext && lineNext.number < doc.lines ? doc.line(lineNext.number + 1) : undefined;
  if (lineNext && lineNext.text.trim() === '' && (!lineAfterNext || lineAfterNext.text.trim() === '')) {
    if (lineNext.text.length >= pad.length) return { selection: { anchor: lineNext.from + pad.length } };
    return { changes: { from: lineNext.from, to: lineNext.to, insert: pad }, selection: { anchor: lineNext.from + pad.length } };
  }
  const insert = `\n${pad}`;
  return { changes: { from: unit.to, insert }, selection: { anchor: unit.to + insert.length } };
}

// Enter right before a unit, the caret kept before it:
//   a unit starting its line     an empty line above it
//   beside a bullet              an empty item above it (list/list-content.js)
//   after text on its line       the text and the unit on lines of their own
export function unitEnterBeforeGet(state, unit) {
  const { doc } = state;
  const line = doc.lineAt(unit.from);
  if (unitLeadsLine(doc, unit)) {
    if (unit.from !== line.from) return null;
    // above the empty line that is no line on the page: it stays the one before the unit
    const lineAbove = line.number > 2 ? doc.line(line.number - 1) : null;
    const from = lineAbove && hiddenLineIs(state, lineAbove) ? lineAbove.from - 1 : unit.from;
    return { changes: { from, insert: '\n' }, selection: { anchor: unit.from + 1 } };
  }
  const item = listUnitEnterBeforeGet(state, unit.from);
  if (item) return item;
  let textTo = unit.from;
  while (textTo > line.from && /[ \t]/.test(doc.sliceString(textTo - 1, textTo))) textTo -= 1;
  const insert = `\n${unitPadGet(doc, unit)}`;
  return { changes: { from: textTo, to: unit.from, insert }, selection: { anchor: textTo + 1 } };
}

function unitEnter(view) {
  const { state } = view;
  const range = state.selection.main;
  if (!range.empty || state.readOnly || state.selection.ranges.length > 1) return false;
  const unitList = liveUnitListGet(state);
  // a code block: its own Enter (builtin/code)
  const unitBefore = unitList.find((unit) => unit.to === range.head && unit.type !== 'code');
  const result = unitBefore ? unitEnterGet(state, unitBefore) : null;
  const unitAfter = result ? null : unitList.find((unit) => unit.from === range.head);
  const resultBefore = unitAfter ? unitEnterBeforeGet(state, unitAfter) : null;
  if (!result && !resultBefore) return false;
  view.dispatch({ ...(result || resultBefore), userEvent: 'input', scrollIntoView: true, filter: false });
  return true;
}

// Backspace right before a unit: into the list item right above it; else the
// caret to the end of what stands above it (after a unit there, as it is
// drawn), the unit kept. after a list marker the list decides
function unitBackspaceBefore(view, unit) {
  const { state } = view;
  const { doc } = state;
  if (!unitLeadsLine(doc, unit)) return false;
  // a rule is no element of a list: it stays where it is
  const join = unit.type === 'rule' ? null : listUnitJoinGet(state, unit.from, unit.to);
  if (join) {
    view.dispatch({ ...join, userEvent: 'delete.backward', filter: false, scrollIntoView: true });
    return true;
  }
  let line = doc.lineAt(unit.from);
  if (line.number === 1) return true;
  line = doc.line(line.number - 1);
  while (line.number > 1 && line.text.trim() === '') line = doc.line(line.number - 1);
  const unitAbove = liveUnitListGet(state).find((one) => one.from <= line.to && line.to <= one.to);
  view.dispatch({ selection: { anchor: unitAbove ? unitAbove.to : line.to }, userEvent: 'select.canonical', scrollIntoView: true });
  return true;
}

// the unit the caret stands at an edge of: { unit, side: 'before' | 'after' }
// where the caret is drawn beside a unit: the head of the selection at an edge
// of one, also with a selection (one taking the unit in whole by Shift + an
// arrow: the caret stands on the side it went to): { unit, side } or null
export function unitHeadGet(state) {
  const { selection } = state;
  if (selection.ranges.length > 1) return null;
  const pos = selection.main.head;
  for (const unit of liveUnitListGet(state)) {
    if (pos === unit.to) return { unit, side: 'after' };
    if (pos === unit.from) return { unit, side: 'before' };
  }
  return null;
}

export function unitCaretGet(state) {
  const { selection } = state;
  if (selection.ranges.length > 1 || !selection.main.empty) return null;
  const pos = selection.main.head;
  for (const unit of liveUnitListGet(state)) {
    if (pos === unit.to) return { unit, side: 'after' };
    if (pos === unit.from) return { unit, side: 'before' };
  }
  return null;
}

// the element drawn for a unit: the outermost widget at its start (not the
// bullet before it, which stands at the start of its line)
function unitElementGet(view, unit) {
  for (const el of view.contentDOM.querySelectorAll('.lv-widget')) {
    if (el.classList.contains('lv-li-mark')) continue;
    let pos;
    try {
      pos = view.posAtDOM(el);
    } catch {
      continue;
    }
    if (pos === unit.from) return el;
  }
  return null;
}

// the box of what a widget draws: its children in the flow (not a bar
// floating over it), not the row it stands in
function widgetBoxGet(el) {
  const rowRect = el.getBoundingClientRect();
  let box = null;
  for (const child of el.children) {
    const rect = child.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    const { position } = getComputedStyle(child);
    if (position === 'absolute' || position === 'fixed') continue;
    box = box
      ? { left: Math.min(box.left, rect.left), right: Math.max(box.right, rect.right), top: Math.min(box.top, rect.top), bottom: Math.max(box.bottom, rect.bottom) }
      : { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
  }
  if (!box) return rowRect;
  return { left: Math.max(box.left, rowRect.left), right: Math.min(box.right, rowRect.right), top: box.top, bottom: box.bottom };
}

// the box of what a unit draws on the screen: of a widget, its content; of a
// unit drawn as lines, the ground of its lines (LiveEditor.css: from the edge
// of its place, --lv-edge, to --lv-pad-base from the right of a line)
export function unitBoxGet(view, unit) {
  if (!unit.isLines) {
    const el = unitElementGet(view, unit);
    return el ? widgetBoxGet(el) : null;
  }
  const lineFrom = view.state.doc.lineAt(unit.from).from;
  let box = null;
  for (const el of view.contentDOM.children) {
    if (!el.classList.contains('cm-line')) continue;
    let pos;
    try {
      pos = view.posAtDOM(el);
    } catch {
      continue;
    }
    if (pos < lineFrom || pos > unit.to) continue;
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const left = rect.left + (parseFloat(style.getPropertyValue('--lv-edge')) || 0);
    const right = rect.right - (parseFloat(style.getPropertyValue('--lv-pad-base')) || 0);
    box = box
      ? { left: Math.min(box.left, left), right: Math.max(box.right, right), top: Math.min(box.top, rect.top), bottom: Math.max(box.bottom, rect.bottom) }
      : { left, right, top: rect.top, bottom: rect.bottom };
  }
  return box;
}

// the unit a point of the screen stands beside, of those on screen:
// { unit, side: 'before' (on its left) | 'after' (on its right) }
function unitBesideGet(view, x, y) {
  const { from, to } = view.viewport;
  for (const unit of liveUnitListGet(view.state)) {
    if (unit.to < from || unit.from > to) continue;
    const box = unitBoxGet(view, unit);
    if (!box || y < box.top || y > box.bottom) continue;
    if (x > box.right) return { unit, side: 'after' };
    if (x < box.left) return { unit, side: 'before' };
  }
  return null;
}

// the elements that answer a press themselves
const PRESS_OWN_SELECTOR = '.lv-comp-bar, button, a[href], input, select, textarea, [role="button"], [role="radio"], [role="menuitem"]';

// a press beside a unit (the rest of its row, the room of its place in a
// list, or the room the editor keeps at its sides, --lv-side-room): the caret
// right after it, on its right; right before it, on its left. taken before
// the editor and the unit see the press
const unitPressPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.onPress = (event) => {
      if (event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
      // what a unit draws beside its box for itself (the bar of a component
      // at the end of its row) takes its own presses
      if (event.target instanceof Element && event.target.closest(PRESS_OWN_SELECTOR)) return;
      const beside = unitBesideGet(view, event.clientX, event.clientY);
      if (!beside) return;
      event.preventDefault();
      event.stopPropagation();
      view.focus();
      view.dispatch({ selection: { anchor: beside.side === 'after' ? beside.unit.to : beside.unit.from }, userEvent: 'select.canonical' });
    };
    view.contentDOM.addEventListener('mousedown', this.onPress, true);
  }

  destroy() {
    this.view.contentDOM.removeEventListener('mousedown', this.onPress, true);
  }
});

// where the caret stands left of a box: so far from its edge; beside a bullet
// (a number, which ends there), where there is less room, in the middle between
function caretBeforeLeft(view, pos, box, distance) {
  const left = box.left - distance;
  const { node } = view.domAtPos(pos);
  const lineEl = (node instanceof Element ? node : node.parentElement)?.closest('.cm-line');
  const markEl = lineEl?.querySelector(':scope > .lv-li-mark');
  if (!markEl || !view.contentDOM.contains(markEl)) return left;
  const rect = markEl.getBoundingClientRect();
  if (rect.right > box.left + 1 || rect.bottom <= box.top || rect.top >= box.bottom) return left;
  const markRight = rect.right - (parseFloat(getComputedStyle(markEl).paddingRight) || 0);
  return left - 2 < markRight ? (markRight + box.left) / 2 : left;
}

// the caret at an edge of a unit, drawn beside what it draws, as tall as it
const unitCaretLayer = layer({
  above: true,
  class: 'lv-unit-caret-layer',
  update: (update) => update.docChanged || update.selectionSet || update.focusChanged || update.viewportChanged,
  markers(view) {
    const at = unitHeadGet(view.state);
    if (!at || !view.hasFocus) return [];
    const box = unitBoxGet(view, at.unit);
    if (!box) return [];
    const scrollRect = view.scrollDOM.getBoundingClientRect();
    const baseLeft = scrollRect.left - view.scrollDOM.scrollLeft * view.scaleX;
    const baseTop = scrollRect.top - view.scrollDOM.scrollTop * view.scaleY;
    const left = at.side === 'after' ? box.right + 3 : caretBeforeLeft(view, at.unit.from, box, 4);
    return [new RectangleMarker('lv-unit-caret', left - baseLeft, box.top - baseTop, null, box.bottom - box.top)];
  },
});

// ---- a unit reached by the keys, and selected whole ----

// Up and Down onto the row of a unit drawn in place of its lines (a rule, a
// table, a component): the caret stops beside it, on the side the caret came
// from (left of its middle: before it; else after it), instead of passing over
// it. Up or Down again goes on to the row beyond.
function unitVerticalMove(view, isDown) {
  const { state } = view;
  const range = state.selection.main;
  // an open slash menu keeps its keys
  if (!range.empty || state.selection.ranges.length > 1 || slashViewGet(state)) return false;
  const block = view.lineBlockAt(range.head);
  const y = isDown ? block.bottom + 1 : block.top - 1;
  if (y < 0 || y > view.contentHeight) return false;
  const target = view.lineBlockAtHeight(y);
  if (target.from === block.from) return false;
  const unit = liveUnitListGet(state).find((one) => !one.isLines && one.from >= target.from && one.from <= target.to
    && state.doc.lineAt(one.from).from === one.from);
  if (!unit) return false;
  const box = unitBoxGet(view, unit);
  const coords = view.coordsAtPos(range.head, -1);
  const isBefore = !box || !coords || coords.left < (box.left + box.right) / 2;
  view.dispatch({ selection: { anchor: isBefore ? unit.from : unit.to }, scrollIntoView: true, userEvent: 'select.canonical' });
  return true;
}

// Shift + Right with the head right before a unit, Shift + Left right after
// it: the selection takes the unit in whole, never a part of it
function unitSelectStep(view, isForward) {
  const { state } = view;
  if (state.selection.ranges.length > 1) return false;
  const range = state.selection.main;
  const unit = liveUnitListGet(state).find((one) => (isForward ? one.from === range.head : one.to === range.head));
  if (!unit) return false;
  view.dispatch({ selection: { anchor: range.anchor, head: isForward ? unit.to : unit.from }, scrollIntoView: true, userEvent: 'select.canonical' });
  return true;
}

// the units a selection holds whole
function unitSelectedListGet(state) {
  const unitList = [...liveUnitListGet(state), ...liveInLineListGet(state)];
  return state.selection.ranges.flatMap((range) => (range.empty ? [] : unitList.filter((unit) => range.from <= unit.from && range.to >= unit.to)));
}

// Backspace or Delete with a selection that is one unit, whole: it goes with its lines
function unitSelectedRemove(view) {
  const { state } = view;
  const range = state.selection.main;
  if (state.readOnly || range.empty || state.selection.ranges.length > 1) return false;
  const unit = liveUnitListGet(state).find((one) => one.from === range.from && one.to === range.to);
  if (!unit) return false;
  const change = unitRemoveChangeGet(state, unit);
  view.dispatch({ changes: change, selection: { anchor: Math.min(change.from, state.doc.length - (change.to - change.from)) }, userEvent: 'delete.selection', filter: false, scrollIntoView: true });
  return true;
}

// a unit the selection holds whole, shown so: a frame over what it draws
const unitSelectedLayer = layer({
  above: true,
  class: 'lv-unit-selected-layer',
  update: (update) => update.docChanged || update.selectionSet || update.focusChanged || update.viewportChanged || update.geometryChanged,
  markers(view) {
    const unitList = unitSelectedListGet(view.state);
    if (unitList.length === 0) return [];
    const scrollRect = view.scrollDOM.getBoundingClientRect();
    const baseLeft = scrollRect.left - view.scrollDOM.scrollLeft * view.scaleX;
    const baseTop = scrollRect.top - view.scrollDOM.scrollTop * view.scaleY;
    const markerList = [];
    for (const unit of unitList) {
      const box = unitBoxGet(view, unit);
      if (!box) continue;
      markerList.push(new RectangleMarker('lv-unit-selected', box.left - 3 - baseLeft, box.top - 2 - baseTop, box.right - box.left + 6, box.bottom - box.top + 4));
    }
    return markerList;
  },
});

// the browser's own caret is not shown while the caret stands at a unit
const unitCaretClass = EditorView.editorAttributes.compute(['selection', liveBlockField], (state) => (unitHeadGet(state) ? { class: 'lv-caret-at-unit' } : {}));

// ---- a unit in a line (a picture, a component) ----
// It stands in its line, so what is typed beside it is typed in the line, and
// the caret steps over it as one (the widget in place of its text is atomic).
// What it shares with a unit of whole lines is the caret: beside it, the
// browser's caret is as tall as the text, so it is drawn as tall as the unit.
// A picture marks its element (data-unit-inline) and, inside it, the box of
// what it draws (data-unit-box). Of a component the edge it shows is taken
// (widget-edge.js); beside one that shows none, text itself, the browser's
// caret stands as beside a word.

// the unit in a line the caret stands at an edge of: { unit, side }
export function unitInlineCaretGet(view) {
  const { selection } = view.state;
  if (selection.ranges.length > 1 || !selection.main.empty) return null;
  const pos = selection.main.head;
  const unitList = liveInlineUnitListGet(view);
  const unitBefore = unitList.find((unit) => unit.to === pos);
  if (unitBefore) return { unit: unitBefore, side: 'after' };
  const unitAfter = unitList.find((unit) => unit.from === pos);
  return unitAfter ? { unit: unitAfter, side: 'before' } : null;
}

function unitInlineBoxGet(view, { unit, side }) {
  for (const el of view.contentDOM.querySelectorAll('[data-unit-inline], .lv-comp-inline')) {
    let pos;
    try {
      pos = view.posAtDOM(el);
    } catch {
      continue;
    }
    if (pos !== unit.from) continue;
    const boxEl = el.hasAttribute('data-unit-inline') ? el.querySelector('[data-unit-box]') : null;
    if (boxEl) return boxEl.getBoundingClientRect();
    const edgeEl = edgeElGet(el);
    if (!edgeEl) return null;
    // words of its own between that edge and the caret: no edge on this side
    const rect = edgeEl.getBoundingClientRect();
    const drawn = widgetBoxGet(el);
    return (side === 'after' ? drawn.right - rect.right : rect.left - drawn.left) <= 2 ? rect : null;
  }
  return null;
}

const unitInlineCaretLayer = layer({
  above: true,
  class: 'lv-unit-caret-layer',
  update: (update) => update.docChanged || update.selectionSet || update.focusChanged || update.viewportChanged || update.geometryChanged
    || update.transactions.some((transaction) => transaction.effects.some((effect) => effect.is(widgetResizedEffect))),
  markers(view) {
    // beside a unit of whole lines too (a picture right before a table): that one's caret
    if (!view.hasFocus || unitHeadGet(view.state)) return [];
    const at = unitInlineCaretGet(view);
    if (!at) return [];
    const box = unitInlineBoxGet(view, at);
    if (!box || box.height === 0) return [];
    const scrollRect = view.scrollDOM.getBoundingClientRect();
    const baseLeft = scrollRect.left - view.scrollDOM.scrollLeft * view.scaleX;
    const baseTop = scrollRect.top - view.scrollDOM.scrollTop * view.scaleY;
    const left = at.side === 'after' ? box.right + 3 : caretBeforeLeft(view, at.unit.from, box, 3);
    return [new RectangleMarker('lv-unit-caret', left - baseLeft, box.top - baseTop, null, box.bottom - box.top)];
  },
});

export const unitExtension = [
  unitLineBreakFilter,
  unitInsertFilter,
  markerBeforeUnitFilter,
  unitInputHandler,
  unitPressPlugin,
  unitCaretLayer,
  unitCaretClass,
  unitInlineCaretLayer,
  unitSelectedLayer,
  Prec.highest(keymap.of([
    { key: 'Backspace', run: (view) => inLineBackspace(view) || unitSelectedRemove(view) || unitBackspace(view) },
    { key: 'Delete', run: (view) => inLineDelete(view) || unitSelectedRemove(view) },
    { key: 'Enter', run: (view) => inLineEnter(view) || unitEnter(view), shift: inLineBreak },
    { key: 'ArrowUp', run: (view) => unitVerticalMove(view, false) },
    { key: 'ArrowDown', run: (view) => unitVerticalMove(view, true) },
    { key: 'Shift-ArrowRight', run: (view) => unitSelectStep(view, true) },
    { key: 'Shift-ArrowLeft', run: (view) => unitSelectStep(view, false) },
  ])),
];
