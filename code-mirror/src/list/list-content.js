// What is written inside a list item stays inside it. Design:
// code-mirror/doc/list.md#writing-inside-an-item
//
// Markdown decides what belongs to an item by columns: a line is the item's
// when it stands at the item's text column, and an unfenced block (a table)
// takes the line right under it. The editor writes by those rules, so that
// what is typed in an item is read as the item's:
//
//   Enter at the start of the text of    an empty item above, written like it with its
//   an item                              space ("- ", never a bare "-", which is drawn as
//                                         no item), the numbers after counted again; the
//                                         caret stays before the text, in its own item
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
import { insertNewlineContinueMarkup } from '@codemirror/lang-markdown';
import { columnGet, leadColumnGet, leadCut, leadLengthGet as leadGet, leadWrite } from '../kind/column.js';
import { listItemRead } from '../kind/kind-list.js';
import { blankLineIs } from '../kind/kind-util.js';
import { inLineMeant } from '../core/in-line.js';
import { listItemNodeAt, listRenumberChangesGet } from './list-command.js';

const contextOf = (state) => ({ doc: state.doc });
// the whole tree, or what is parsed of it when the parser runs out of time
const treeGet = (state) => ensureSyntaxTree(state, state.doc.length, 200) || syntaxTree(state);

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

  // the start of the text of an item: an empty item above it
  const textStart = listTextStartEnterGet(state, pos);
  if (textStart) return textStart;

  // a line of code in an item: the new line at the text column
  const code = ancestorGet(state, pos, 'FencedCode');
  if (code) {
    const item = ancestorGet(state, code.from, 'ListItem', 1);
    if (!item || item.from >= code.from) return undefined;
    const data = listItemRead(item, contextOf(state));
    if (!data) return undefined;
    // the opening fence line is no line of the code
    if (doc.lineAt(code.from).number === line.number) return undefined;
    const indent = Math.max(data.textCol, columnGet(line.text, Math.min(leadGet(line.text), pos - line.from)));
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

// Enter at the start of the text of an item (its first line, text after the caret): an empty item
// above, written like it. The marker keeps its space ("- "): a marker with nothing after it is drawn
// as no item (kind-list.js). A task is left to the editor's own Enter (its box is its text).
export function listTextStartEnterGet(state, pos) {
  const { doc } = state;
  const line = doc.lineAt(pos);
  if (ancestorGet(state, pos, 'FencedCode')) return undefined;
  const item = listItemNodeAt(state, pos);
  if (!item || doc.lineAt(item.from).number !== line.number) return undefined;
  const data = listItemRead(item, contextOf(state));
  if (!data || data.isTask || pos !== data.contentFrom || pos === line.to) return undefined;
  return listItemNextGet(state, item, pos);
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
  // indented as the item is, with its tabs (the marks of a quote are no indentation)
  const lead = doc.sliceString(doc.lineAt(data.markFrom).from, data.markFrom);
  const indent = lead.trim() === '' ? lead : ' '.repeat(data.markCol);
  const number = /^(\d+)([.)])$/.exec(data.markText);
  const markNext = number ? `${Number(number[1]) + 1}${number[2]}` : data.markText;
  const insert = `\n${indent}${markNext} `;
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
  const col = isItemEmpty || !data ? columnGet(lineItem.text, mark.to - lineItem.from) + 1 : data.textCol;
  const base = columnGet(lineFirst.text, from - lineFirst.from);
  const changeList = [];
  if (isItemEmpty) changeList.push({ from: mark.to, to: from, insert: ' ' });
  // the empty lines between the item and the block go: the block comes right
  // after the item's text (an empty line there would be a line of the item on
  // the page, and make the list loose)
  else if (lineFirst.from - 1 > lineAbove.to) changeList.push({ from: lineAbove.to, to: lineFirst.from - 1 });
  const lineLastNumber = doc.lineAt(to).number;
  for (let number = lineFirst.number + (isItemEmpty ? 1 : 0); number <= lineLastNumber; number += 1) {
    const line = doc.line(number);
    if (line.text.trim() === '') {
      // an empty line inside the block (the empty line of a code block): at the
      // text column too, so what is typed on it is the item's
      if (number > lineFirst.number && number < lineLastNumber && line.text.length < col) changeList.push({ from: line.from, to: line.to, insert: ' '.repeat(col) });
      continue;
    }
    const rest = leadCut(line.text, base);
    // no tab in it: only what is cut is written anew
    const cut = line.text.length - rest.length;
    if (line.text.endsWith(rest)) changeList.push({ from: line.from, to: line.from + cut, insert: ' '.repeat(col) });
    else changeList.push({ from: line.from, to: line.from + leadGet(line.text), insert: ' '.repeat(col + leadGet(rest)) });
  }
  // the caret right before the block, where it is now: after the marker, or
  // at the start of its first line (a block of whole lines starts there)
  const changes = state.changes(changeList);
  return { changes, selection: { anchor: isItemEmpty ? changes.mapPos(from, 1) : changes.mapPos(lineFirst.from, -1) } };
}

// Shift + Enter in the text of an item: a new line of the same item, at its
// text column (the innermost item at the caret), what stands after the caret
// on it. On a line being written under an item (only its indentation yet),
// one more as deep. In code, in a quote inside the item, the commands of those
// decide: undefined
export function listLineBreakGet(state, pos) {
  const { doc } = state;
  const line = doc.lineAt(pos);
  if (ancestorGet(state, pos, 'FencedCode')) return undefined;
  let textCol;
  // where the text of the line starts: the spaces before the caret go back to it at most
  let textFrom = pos;
  if (blankLineIs(line.text) && line.text.length > 0) {
    textCol = columnGet(line.text);
  } else {
    const item = listItemNodeAt(state, pos);
    if (!item) return undefined;
    for (let node = treeGet(state).resolveInner(pos, -1); node && node !== item && node.name !== 'ListItem'; node = node.parent) {
      if (node.name === 'Blockquote') return undefined;
    }
    const data = listItemRead(item, contextOf(state));
    if (!data || pos < data.contentFrom && doc.lineAt(data.contentFrom).number === line.number) return undefined;
    textCol = data.textCol;
    textFrom = doc.lineAt(data.contentFrom).number === line.number ? data.contentFrom : line.from + leadGet(line.text);
  }
  // the spaces around the caret go: none left at the end of the line (two
  // would break it), the text moved to the new line starting at its column
  let from = pos;
  while (from > textFrom && /[ \t]/.test(doc.sliceString(from - 1, from))) from -= 1;
  let to = pos;
  while (to < line.to && /[ \t]/.test(doc.sliceString(to, to + 1))) to += 1;
  // in a quote, the new line is a line of the quote
  const lead = /^(?:[ \t]*>)*/.exec(line.text)[0];
  const insert = `\n${lead}${' '.repeat(Math.max(0, textCol - lead.length))}`;
  return { changes: { from, to, insert }, selection: { anchor: from + insert.length } };
}

export function listLineBreak(view) {
  const { state } = view;
  const range = state.selection.main;
  if (state.readOnly || !range.empty || state.selection.ranges.length > 1) return false;
  const result = listLineBreakGet(state, range.head);
  if (!result) return false;
  view.dispatch({ ...result, userEvent: 'input', scrollIntoView: true, filter: false });
  return true;
}

// the empty line the editor's Markdown Enter puts before a new item of a list
// whose items stand apart (empty lines between them, a "loose" list): { from,
// to } in the text after the transaction, or null. Its insert is a line break,
// the empty line (its quote marks, its spaces), a line break, then the marker
function looseItemBlankGet(transaction) {
  const blankList = [];
  // the numbers of an ordered list counted again are changes of their own
  transaction.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    const match = /^\n([ \t>]*)\n/.exec(inserted.toString());
    if (match && listItemNodeAt(transaction.startState, fromA)) blankList.push({ from: fromB + 1, to: fromB + 1 + match[1].length + 1 });
  });
  return blankList.length === 1 ? blankList[0] : null;
}

// the indentation of a new line written as the one it goes on from, where that
// has tabs: a change, or null when there is nothing to write
function leadTabGet(textAbove, line) {
  if (!/^[ ]*\t/.test(textAbove)) return null;
  const length = leadGet(line.text);
  const insert = leadWrite(columnGet(line.text, length), true);
  return length === 0 || line.text.slice(0, length) === insert ? null : { from: line.from, to: line.from + length, insert };
}

// Enter that goes on with the markup of the line (the next item, the next
// line of a quote; @codemirror/lang-markdown):
//   - in a list whose items stand apart, the new item stands right under the
//     item, as in any list: no empty line before it (the editor's Markdown
//     Enter keeps such a list loose with one, seen as a line too many)
//   - under an item indented with tabs the new line is too (the editor's
//     Markdown Enter writes spaces: a list of both, its columns hard to tell)
//   - the spaces right after the caret go, so the text moved to the new line
//     starts right after its markup (an item cut in the middle of its text:
//     "- into it", not "-  into it")
export function markupContinueEnter(view) {
  return insertNewlineContinueMarkup({
    state: view.state,
    dispatch(transaction) {
      let { state } = transaction;
      let changes = transaction.changes;
      let head = state.selection.main.head;
      const blank = looseItemBlankGet(transaction);
      if (blank) {
        const drop = state.changes(blank);
        changes = changes.compose(drop);
        head = drop.mapPos(head, 1);
        state = state.update({ changes: drop }).state;
      }
      const lineFrom = view.state.doc.lineAt(view.state.selection.main.head);
      const tab = leadTabGet(lineFrom.text, state.doc.lineAt(head));
      if (tab) {
        const write = state.changes(tab);
        changes = changes.compose(write);
        head = write.mapPos(head, 1);
        state = state.update({ changes: write, filter: false }).state;
      }
      const line = state.doc.lineAt(head);
      let to = head;
      while (to < line.to && /[ \t]/.test(state.doc.sliceString(to, to + 1))) to += 1;
      if (to !== head && state.doc.sliceString(head, line.to).trim() !== '') {
        const trim = state.changes({ from: head, to });
        changes = changes.compose(trim);
        head = trim.mapPos(head, -1);
      }
      if (changes === transaction.changes) {
        view.dispatch(transaction);
        return;
      }
      view.dispatch({ changes, selection: { anchor: head }, userEvent: 'input', scrollIntoView: true });
    },
  });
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

// the code block a position stands in the lines of
function codeHolding(state, pos) {
  const { doc } = state;
  const line = doc.lineAt(pos);
  const code = ancestorGet(state, pos, 'FencedCode', 1) || ancestorGet(state, pos, 'FencedCode', -1);
  return code && doc.lineAt(code.from).number < line.number && doc.lineAt(code.to).number > line.number ? code : undefined;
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
  // in the lines of a code block: the code as it was copied, its own indentation kept (Python)
  const isCode = Boolean(codeHolding(state, pos));
  const leadMin = Math.min(...restList.filter((lineText) => lineText.trim() !== '').map(leadColumnGet), Infinity);
  const cut = !isCode && Number.isFinite(leadMin) ? leadMin : 0;
  const pad = ' '.repeat(data.textCol);
  return [first, ...restList.map((lineText) => (lineText.trim() === '' ? '' : pad + leadCut(lineText, cut)))].join('\n');
}

const listPasteFilter = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || !(transaction.isUserEvent('input.paste') || transaction.isUserEvent('input.drop'))) return transaction;
  // its lines are where they go already (core/fence-paste.js)
  if (transaction.annotation(inLineMeant) === 'put') return transaction;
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

// text typed on a line of code in an item whose indentation falls short of
// the item's text column (an empty line written without it, by hand or by a
// renderer): the indentation is written first, so the line stays the item's
// and its code block stays whole (a line left of the column would end the
// item, and with it the block)
export function listCodeTypedSpecGet(state, pos, insert) {
  if (!insert || insert.includes('\n')) return null;
  const { doc } = state;
  const line = doc.lineAt(pos);
  const lead = leadGet(line.text);
  if (pos > line.from + lead) return null;
  const code = codeHolding(state, pos);
  if (!code) return null;
  const item = ancestorGet(state, code.from, 'ListItem', 1);
  if (!item || item.from >= code.from) return null;
  const data = listItemRead(item, contextOf(state));
  const leadColumn = columnGet(line.text, lead);
  if (!data || leadColumn >= data.textCol) return null;
  const pad = ' '.repeat(data.textCol - leadColumn);
  return { changes: { from: line.from + lead, insert: `${pad}${insert}` }, selection: { anchor: line.from + lead + pad.length + insert.length } };
}

const listCodeTypedFilter = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || !transaction.isUserEvent('input.type')) return transaction;
  const state = transaction.startState;
  let change = null;
  let count = 0;
  transaction.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    count += 1;
    if (fromA === toA) change = { pos: fromA, insert: inserted.toString() };
  });
  if (count !== 1 || !change) return transaction;
  const spec = listCodeTypedSpecGet(state, change.pos, change.insert);
  if (!spec) return transaction;
  return { ...spec, userEvent: 'input.type', scrollIntoView: true };
});

export const listContentExtension = [listPasteFilter, listCodeTypedFilter];
