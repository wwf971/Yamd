// What is written inside a list item stays inside it. Design:
// code-mirror/doc/list.md#writing-inside-an-item
//
// Markdown decides what belongs to an item by columns: a line is the item's
// when it stands at the item's text column, and an unfenced block (a table)
// takes the line right under it. The editor writes by those rules, so that
// what is typed in an item is read as the item's:
//
//   Enter in a code block of an item     the new line at the text column (or the
//                                         indentation of the line, when deeper)
//   Enter right after a table            the table ends: a new item when the table
//                                         ends its item, else a blank line, then the
//                                         line (a line right under a table is a row);
//                                         the table owns that blank line (core/unit.js)
//   text pasted into an item             its lines after the first at the text column,
//                                         their own indentation kept relative
//
// Backspace at the start of a line of an item joins it to the line above
// (core/caret.js), never pulls it out of the item. Backspace right before a
// block under a list takes the block into the item above it (listUnitJoinGet).

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState, Transaction } from '@codemirror/state';
import { listItemRead } from '../kind/kind-list.js';
import { listItemNodeAt, listRenumberChangesGet } from './list-command.js';

const contextOf = (state) => ({ doc: state.doc });
// the whole tree, or what is parsed of it when the parser runs out of time
const treeGet = (state) => ensureSyntaxTree(state, state.doc.length, 200) || syntaxTree(state);
const leadGet = (text) => /^[ \t]*/.exec(text)[0].length;

// the nodes holding a position, innermost first, as names: what it stands in
function ancestorGet(state, pos, name, side = -1) {
  for (let node = treeGet(state).resolveInner(pos, side); node; node = node.parent) {
    if (node.name === name) return node;
  }
  return undefined;
}

// the change Enter makes at a position, or undefined when the other commands
// decide: { changes, selection }
export function listContentEnterGet(state, pos) {
  const { doc } = state;
  const line = doc.lineAt(pos);

  // a line of code in an item: the new line at the text column
  const code = ancestorGet(state, pos, 'FencedCode');
  if (code) {
    const item = ancestorGet(state, code.from, 'ListItem', 1);
    if (!item || item.from >= code.from) return undefined;
    const data = listItemRead(item, contextOf(state));
    if (!data) return undefined;
    // the opening fence line is no line of the code
    if (doc.lineAt(code.from).number === line.number) return undefined;
    const indent = Math.max(data.textCol, Math.min(leadGet(line.text), pos - line.from));
    const insert = `\n${' '.repeat(indent)}`;
    return { changes: { from: pos, insert }, selection: { anchor: pos + insert.length } };
  }

  // right after a table (the blank line it owns included): it ends there
  const tableEnd = tableEndAt(state, pos);
  if (!tableEnd) return undefined;
  const { table, isBlankOwned } = tableEnd;
  const item = ancestorGet(state, table.from, 'ListItem', 1);
  if (!item) {
    // a blank line between, then the new line: the table owns the blank line
    const insert = isBlankOwned ? '\n' : '\n\n';
    return { changes: { from: pos, insert }, selection: { anchor: pos + insert.length } };
  }
  const data = listItemRead(item, contextOf(state));
  if (!data) return undefined;
  const isTableLast = doc.sliceString(table.to, item.to).trim() === '';
  if (!isTableLast) {
    const insert = `${isBlankOwned ? '\n' : '\n\n'}${' '.repeat(data.textCol)}`;
    return { changes: { from: pos, insert }, selection: { anchor: pos + insert.length } };
  }
  // the table ends its item: the next item, written like this one (a list
  // marker ends a table: no blank line is needed before it)
  return listItemNextGet(state, item, isBlankOwned ? doc.lineAt(table.to).to : pos);
}

// where a table ends at a position: the end of its last row, or of the blank
// line it owns after it. { table, isBlankOwned }, or undefined
function tableEndAt(state, pos) {
  const { doc } = state;
  const line = doc.lineAt(pos);
  if (pos !== line.to) return undefined;
  const tableOf = (linePos) => {
    const table = ancestorGet(state, linePos, 'Table');
    return table && doc.lineAt(table.to).number === doc.lineAt(linePos).number ? table : undefined;
  };
  const table = tableOf(pos);
  if (table) return { table, isBlankOwned: false };
  if (line.text.trim() !== '' || line.number === 1) return undefined;
  const tableAbove = tableOf(doc.line(line.number - 1).to);
  return tableAbove ? { table: tableAbove, isBlankOwned: true } : undefined;
}

// the next item after an item, put at a position (the end of what ends the
// item): its marker written like the item's, the numbers after it counted
// again. { changes, selection }
export function listItemNextGet(state, item, pos) {
  const { doc } = state;
  const data = listItemRead(item, contextOf(state));
  if (!data) return undefined;
  const markCol = data.markFrom - doc.lineAt(data.markFrom).from;
  const number = /^(\d+)([.)])$/.exec(data.markText);
  const markNext = number ? `${Number(number[1]) + 1}${number[2]}` : data.markText;
  const insert = `\n${' '.repeat(markCol)}${markNext} `;
  let changes = state.changes({ from: pos, insert });
  const anchor = pos + insert.length;
  const stateNext = state.update({ changes, filter: false }).state;
  const renumber = listRenumberChangesGet(stateNext, anchor);
  changes = changes.compose(renumber);
  return { changes, selection: { anchor: renumber.mapPos(anchor, 1) } };
}

// Enter right after a block on lines of its own (a unit: a component, a
// formula, a picture, core/unit.js) that ends its item: the next item, under
// the block. undefined when the block ends no item (more of the item after
// it, or no item)
//   from, to   the block (to: the end of its last line, or of the blank line a
//              table owns)
export function listUnitEnterGet(state, from, to) {
  const { doc } = state;
  const item = ancestorGet(state, from, 'ListItem', 1);
  if (!item || item.from >= from) return undefined;
  if (item.to > to && doc.sliceString(to, item.to).trim() !== '') return undefined;
  return listItemNextGet(state, item, doc.lineAt(Math.min(to, item.to)).to);
}

// Enter right before a block written beside the bullet of an item (the
// block is the item's text): an empty item above it, written like it, the
// numbers counted again; the caret kept before the block. undefined when the
// block is not the text of an item
export function listUnitEnterBeforeGet(state, from) {
  const { doc } = state;
  const item = ancestorGet(state, from, 'ListItem', 1);
  if (!item || item.from >= from) return undefined;
  const data = listItemRead(item, contextOf(state));
  if (!data || data.contentFrom !== from) return undefined;
  const line = doc.lineAt(item.from);
  const insert = `${doc.sliceString(line.from, data.markFrom)}${data.markText} \n`;
  // a numbered item: the new one takes its number, it the next
  const number = /^(\d+)([.)])$/.exec(data.markText);
  const changeList = [{ from: line.from, insert }];
  if (number) changeList.push({ from: data.markFrom, to: data.markTo, insert: `${Number(number[1]) + 1}${number[2]}` });
  let changes = state.changes(changeList);
  const anchor = changes.mapPos(from, 1);
  const stateNext = state.update({ changes, filter: false }).state;
  const renumber = listRenumberChangesGet(stateNext, anchor);
  changes = changes.compose(renumber);
  return { changes, selection: { anchor: renumber.mapPos(anchor, 1) } };
}

// a block on lines of its own (a unit: a table, a component, a code block)
// right under a list, taken into the item right above it (Backspace right
// before the block, core/unit.js): its lines at the item's text column, their
// own indentation kept beyond the block's; beside the bullet when the item has
// nothing yet. { changes, selection }, or undefined when no item stands right
// above it (or the block is in that item already)
//   from, to   the block: from the start of its text on its first line
export function listUnitJoinGet(state, from, to) {
  const { doc } = state;
  const lineFirst = doc.lineAt(from);
  if (doc.sliceString(lineFirst.from, from).trim() !== '') return undefined;
  let lineAbove = lineFirst.number > 1 ? doc.line(lineFirst.number - 1) : undefined;
  while (lineAbove && lineAbove.text.trim() === '' && lineAbove.number > 1) lineAbove = doc.line(lineAbove.number - 1);
  if (!lineAbove || lineAbove.text.trim() === '') return undefined;
  const item = ancestorGet(state, lineAbove.to, 'ListItem');
  const mark = item?.getChild('ListMark');
  if (!item || !mark || item.to > from) return undefined;
  const lineItem = doc.lineAt(item.from);
  const data = listItemRead(item, contextOf(state));
  // an item of a marker alone: the block becomes its text, beside the bullet
  const isItemEmpty = item.to <= lineItem.to && doc.sliceString(mark.to, lineItem.to).trim() === '';
  const col = isItemEmpty || !data ? mark.to + 1 - lineItem.from : data.textCol;
  const base = from - lineFirst.from;
  const changeList = [];
  if (isItemEmpty) changeList.push({ from: mark.to, to: from, insert: ' ' });
  for (let number = lineFirst.number + (isItemEmpty ? 1 : 0); number <= doc.lineAt(to).number; number += 1) {
    const line = doc.line(number);
    if (line.text.trim() === '') continue;
    changeList.push({ from: line.from, to: line.from + Math.min(leadGet(line.text), base), insert: ' '.repeat(col) });
  }
  // the caret right before the block, where it is now: after the marker, or
  // at the start of its first line (a block of whole lines starts there)
  const changes = state.changes(changeList);
  return { changes, selection: { anchor: isItemEmpty ? changes.mapPos(from, 1) : changes.mapPos(lineFirst.from, -1) } };
}

export function listContentEnter(view) {
  const { state } = view;
  const range = state.selection.main;
  if (state.readOnly || !range.empty || state.selection.ranges.length > 1) return false;
  const result = listContentEnterGet(state, range.head);
  if (!result) return false;
  view.dispatch({ ...result, userEvent: 'input', scrollIntoView: true, filter: false });
  return true;
}

// text pasted or dropped into an item: its lines after the first at the
// text column, their common indentation taken off first (a text copied from
// an item brings the item's indentation with it)
export function listPasteTextGet(state, pos, text) {
  if (!text.includes('\n')) return text;
  const item = listItemNodeAt(state, pos);
  if (!item) return text;
  const data = listItemRead(item, contextOf(state));
  if (!data) return text;
  const [first, ...restList] = text.split('\n');
  const leadMin = Math.min(...restList.filter((lineText) => lineText.trim() !== '').map(leadGet), Infinity);
  const cut = Number.isFinite(leadMin) ? leadMin : 0;
  const pad = ' '.repeat(data.textCol);
  return [first, ...restList.map((lineText) => (lineText.trim() === '' ? '' : pad + lineText.slice(cut)))].join('\n');
}

const listPasteFilter = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || !(transaction.isUserEvent('input.paste') || transaction.isUserEvent('input.drop'))) return transaction;
  const state = transaction.startState;
  const specList = [];
  let isChanged = false;
  transaction.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    const text = inserted.toString();
    const textNext = listPasteTextGet(state, fromA, text);
    if (textNext !== text) isChanged = true;
    specList.push({ from: fromA, to: toA, insert: textNext });
  });
  if (!isChanged) return transaction;
  const changes = state.changes(specList);
  return {
    changes,
    selection: EditorSelection.cursor(changes.mapPos(state.selection.main.head, 1)),
    userEvent: transaction.annotation(Transaction.userEvent),
    scrollIntoView: true,
  };
});

export const listContentExtension = [listPasteFilter];
