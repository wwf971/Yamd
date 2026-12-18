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
//   Enter after it         ending a list item: the next item under it; else a
//                          line of its own under it (a table: after a blank
//                          line; a code block: builtin/code, its own)
//   Enter before it        a line of its own above it (beside a bullet: a new
//                          item above, the list's own Enter)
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
import { liveBlockField, liveInlineUnitListGet, liveUnitListGet } from './draw.js';
import { listContentEnterGet, listUnitEnterBeforeGet, listUnitEnterGet, listUnitJoinGet } from '../list/list-content.js';

const leadingText = (text) => /^[ \t]*/.exec(text)[0];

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
  const from = doc.lineAt(unit.from).from;
  if (unit.to < doc.length) return { from, to: unit.to + 1 };
  return { from: Math.max(0, from - 1), to: unit.to };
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
    }
    if (unit.to < doc.length) rangeList.push(unit.to, unit.to + 1);
  }
  return rangeList.length > 0 ? rangeList : true;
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
  const isLineStarted = text.startsWith('\n');
  const isLineEnded = /\n[ \t]*$/.test(text);
  for (const unit of liveUnitListGet(state)) {
    const pad = unitPadGet(doc, unit);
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
  if (!transaction.docChanged) return transaction;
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
  const unit = liveUnitListGet(state).find((one) => one.from === lineNext.from && unitLeadsLine(state.doc, one));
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
const unitInputHandler = EditorView.domEventHandlers({
  beforeinput(event, view) {
    if (event.inputType !== 'insertText' || !event.data || view.state.readOnly) return false;
    const range = view.state.selection.main;
    if (!range.empty || view.state.selection.ranges.length > 1) return false;
    const spec = unitInsertSpecGet(view.state, range.head, event.data);
    if (!spec) return false;
    event.preventDefault();
    view.dispatch({ ...spec, userEvent: 'input.type', scrollIntoView: true, filter: false });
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
    return unit.from === line.from ? { changes: { from: unit.from, insert: '\n' }, selection: { anchor: unit.from + 1 } } : null;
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
  const join = listUnitJoinGet(state, unit.from, unit.to);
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

// a press beside a unit (the rest of its row, the room of its place in a
// list, or the room the editor keeps at its sides, --lv-side-room): the caret
// right after it, on its right; right before it, on its left. taken before
// the editor and the unit see the press
const unitPressPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.onPress = (event) => {
      if (event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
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

// the caret at an edge of a unit, drawn beside what it draws, as tall as it
const unitCaretLayer = layer({
  above: true,
  class: 'lv-unit-caret-layer',
  update: (update) => update.docChanged || update.selectionSet || update.focusChanged || update.viewportChanged,
  markers(view) {
    const at = unitCaretGet(view.state);
    if (!at || !view.hasFocus) return [];
    const box = unitBoxGet(view, at.unit);
    if (!box) return [];
    const scrollRect = view.scrollDOM.getBoundingClientRect();
    const baseLeft = scrollRect.left - view.scrollDOM.scrollLeft * view.scaleX;
    const baseTop = scrollRect.top - view.scrollDOM.scrollTop * view.scaleY;
    const left = at.side === 'after' ? box.right + 3 : box.left - 4;
    return [new RectangleMarker('lv-unit-caret', left - baseLeft, box.top - baseTop, null, box.bottom - box.top)];
  },
});

// the browser's own caret is not shown while the caret stands at a unit
const unitCaretClass = EditorView.editorAttributes.compute(['selection', liveBlockField], (state) => (unitCaretGet(state) ? { class: 'lv-caret-at-unit' } : {}));

// ---- a unit in a line (a picture) ----
// It stands in its line, so what is typed beside it is typed in the line, and
// the caret steps over it as one (the widget in place of its text is atomic).
// What it shares with a unit of whole lines is the caret: beside it, the
// browser's caret is as tall as the text, so it is drawn as tall as the unit.
// The unit marks its element (data-unit-inline) and, inside it, the box of
// what it draws (data-unit-box).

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

function unitInlineBoxGet(view, unit) {
  for (const el of view.contentDOM.querySelectorAll('[data-unit-inline]')) {
    let pos;
    try {
      pos = view.posAtDOM(el);
    } catch {
      continue;
    }
    if (pos !== unit.from) continue;
    return (el.querySelector('[data-unit-box]') || el).getBoundingClientRect();
  }
  return null;
}

const unitInlineCaretLayer = layer({
  above: true,
  class: 'lv-unit-caret-layer',
  update: (update) => update.docChanged || update.selectionSet || update.focusChanged || update.viewportChanged || update.geometryChanged,
  markers(view) {
    // beside a unit of whole lines too (a picture right before a table): that one's caret
    if (!view.hasFocus || unitCaretGet(view.state)) return [];
    const at = unitInlineCaretGet(view);
    if (!at) return [];
    const box = unitInlineBoxGet(view, at.unit);
    if (!box || box.height === 0) return [];
    const scrollRect = view.scrollDOM.getBoundingClientRect();
    const baseLeft = scrollRect.left - view.scrollDOM.scrollLeft * view.scaleX;
    const baseTop = scrollRect.top - view.scrollDOM.scrollTop * view.scaleY;
    const left = at.side === 'after' ? box.right + 2 : box.left - 3;
    return [new RectangleMarker('lv-unit-caret', left - baseLeft, box.top - baseTop, null, box.bottom - box.top)];
  },
});

const unitInlineCaretClass = EditorView.editorAttributes.of((view) => (unitInlineCaretGet(view) ? { class: 'lv-caret-at-unit' } : null));

export const unitExtension = [
  unitLineBreakFilter,
  unitInsertFilter,
  markerBeforeUnitFilter,
  unitInputHandler,
  unitPressPlugin,
  unitCaretLayer,
  unitCaretClass,
  unitInlineCaretLayer,
  unitInlineCaretClass,
  Prec.highest(keymap.of([{ key: 'Backspace', run: unitBackspace }, { key: 'Enter', run: unitEnter }])),
];
