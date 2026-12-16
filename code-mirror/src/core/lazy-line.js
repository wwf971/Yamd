// A line typed under a quote or a list item stays apart from it.
// Design: code-mirror/doc/kind.md#a-line-typed-under-a-quote-or-an-item
//
// Markdown reads a line of text right under the paragraph of a quote or of a
// list item as more of that paragraph (a lazy line), even with no ">" and
// at no indentation:
//
//   > a quote              > a quote
//   typed here      →      typed here       one paragraph: the line is in the quote
//
// On the page the author typed on an empty line under the quote, at its left
// edge, apart from it: the line jumping into the quote is not what was meant.
// So text typed on an empty line right under such a paragraph, where it is
// not the quote's (no ">") nor the item's (left of its text column), gets a
// blank line before it, and stands apart:
//
//   > a quote
//                          the blank line written before it
//   typed here
//
// What may start a block of its own is let be: a line that starts with ">",
// a list marker or a digit, "#", a fence, "<", "|" (it continues the quote,
// makes the next item, or interrupts the paragraph anyway).
//
// Enter on the empty last line of a quote ("> ") leaves the quote the same
// way: a blank line, then the caret on a line of its own (quoteLeaveEnter).

import { syntaxTree } from '@codemirror/language';
import { EditorState, Transaction } from '@codemirror/state';
import { listItemRead } from '../kind/kind-list.js';

// a first character that starts a block of its own
const BLOCK_START = /^[>#`~<|*+-]|^\d/;

// the quote or the item whose paragraph the line above ends, when the
// position would be read as a lazy line of it: the node, or null
function lazyContainerAt(state, line, pos) {
  if (line.number === 1) return null;
  const lineAbove = state.doc.line(line.number - 1);
  if (lineAbove.text.trim() === '') return null;
  let isParagraph = false;
  for (let node = syntaxTree(state).resolveInner(lineAbove.to, -1); node; node = node.parent) {
    if (node.name === 'Paragraph') isParagraph = true;
    if (node.name !== 'Blockquote' && node.name !== 'ListItem') continue;
    // the empty line is in it already (more of it after): not a line under it
    if (!isParagraph || node.to > lineAbove.to) return null;
    if (node.name === 'ListItem') {
      const data = listItemRead(node, { doc: state.doc });
      // at the item's text column it is the item's, written so
      if (!data || pos - line.from >= data.textCol) return null;
    }
    return node;
  }
  return null;
}

const lazyLineFilter = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || !(transaction.isUserEvent('input.type') || transaction.isUserEvent('input.paste'))) return transaction;
  if (transaction.isUserEvent('input.type.compose')) return transaction;
  let change;
  let count = 0;
  transaction.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    count += 1;
    change = { from: fromA, to: toA, text: inserted.toString() };
  });
  if (count !== 1 || change.from !== change.to || change.text === '' || /^\s/.test(change.text) || BLOCK_START.test(change.text)) return transaction;
  const state = transaction.startState;
  const line = state.doc.lineAt(change.from);
  if (line.text.trim() !== '') return transaction;
  if (!lazyContainerAt(state, line, change.from)) return transaction;
  return [{
    changes: [{ from: line.from, insert: '\n' }, { from: change.from, insert: change.text }],
    selection: { anchor: change.from + 1 + change.text.length },
    userEvent: transaction.annotation(Transaction.userEvent),
    scrollIntoView: true,
    filter: false,
  }];
});

// Enter on the last line of a quote with nothing but its mark: the quote ends
// there; a blank line, then the caret on a line of its own
export function quoteLeaveEnter(view) {
  const { state } = view;
  const range = state.selection.main;
  if (!range.empty || state.readOnly || state.selection.ranges.length > 1) return false;
  const line = state.doc.lineAt(range.head);
  const match = /^([ \t]*)>[ \t]?$/.exec(line.text);
  if (!match || line.number === 1) return false;
  const lineNext = line.number < state.doc.lines ? state.doc.line(line.number + 1) : null;
  // more of the quote after it, or not the end of a quote: the editor's own Enter
  if (lineNext && /^[ \t]*>/.test(lineNext.text)) return false;
  if (!/^[ \t]*>/.test(state.doc.line(line.number - 1).text)) return false;
  const pad = match[1];
  if (lineNext && lineNext.text.trim() === '') {
    view.dispatch({ changes: { from: line.from, to: line.to, insert: '' }, selection: { anchor: lineNext.from - (line.to - line.from) }, userEvent: 'input', scrollIntoView: true });
    return true;
  }
  view.dispatch({ changes: { from: line.from, to: line.to, insert: `\n${pad}` }, selection: { anchor: line.from + 1 + pad.length }, userEvent: 'input', scrollIntoView: true });
  return true;
}

export const lazyLineExtension = [lazyLineFilter];
