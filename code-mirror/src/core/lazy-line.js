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

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorState, Transaction } from '@codemirror/state';
import { listItemRead } from '../kind/kind-list.js';
import { columnGet } from '../kind/column.js';
import { liveConfigGet } from './config.js';
import { docPropGet } from './doc-prop.js';
import { liveInLineListGet } from './draw.js';
import { IN_LINE_TEXT } from './in-line.js';

// the rules hold where the document is drawn: in its source (the mode
// source) the text is written as it is meant, setext headings and lazy lines too
export function drawnIs(state) {
  const modeDef = liveConfigGet(state).modeByName?.[docPropGet(state).mode];
  return !modeDef || modeDef.isDrawn !== false;
}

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
      if (!data || columnGet(line.text, pos - line.from) >= data.textCol) return null;
    }
    return node;
  }
  return null;
}

const lazyLineFilter = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || !(transaction.isUserEvent('input.type') || transaction.isUserEvent('input.paste'))) return transaction;
  if (transaction.isUserEvent('input.type.compose') || !drawnIs(transaction.startState)) return transaction;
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

// A line of dashes (or equal signs) right under a paragraph is read by
// Markdown as the underline of a heading: the paragraph above becomes a
// heading, the dashes its underline. In the live editor the author never
// makes it so, however the line got there (typed on an empty line, a line
// "text---" cut in two by Enter, pasted, a line between deleted): a heading
// is made by its "#". So after each change of the author's, a heading
// underlined that was not one before gets a blank line before its underline:
// the paragraph stays a paragraph, and "---" is a rule. Whether a line is an
// underline is read from the text as parsed, so a "-" making the next item of
// a list is let be. Headings underlined in the text as it was given are kept.
function setextLineGet(state, node) {
  const mark = node.lastChild;
  return mark && mark.name === 'HeaderMark' ? state.doc.lineAt(mark.from) : null;
}

// the blank lines a change of the author's needs so: changes of the text it makes.
// (of the commands that pass the filters by too: core/blank-keep.js asks)
export function underlineGuardListGet(transaction) {
  if (!transaction.docChanged || !drawnIs(transaction.startState)) return [];
  if (!['input', 'delete', 'move'].some((event) => transaction.isUserEvent(event)) || transaction.isUserEvent('input.type.compose')) return [];
  const stateNext = transaction.state;
  const { doc } = stateNext;
  let from = doc.length;
  let to = 0;
  transaction.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    from = Math.min(from, fromB);
    to = Math.max(to, toB);
  });
  const lineFirst = doc.lineAt(from);
  const lineLast = doc.lineAt(to);
  const scanFrom = lineFirst.number > 1 ? doc.line(lineFirst.number - 1).from : 0;
  const scanTo = lineLast.number < doc.lines ? doc.line(lineLast.number + 1).to : doc.length;
  const tree = ensureSyntaxTree(stateNext, scanTo, 50) || syntaxTree(stateNext);
  const treeOld = syntaxTree(transaction.startState);
  const back = transaction.changes.invert(transaction.startState.doc);
  const insertList = [];
  tree.iterate({
    from: scanFrom,
    to: scanTo,
    enter(node) {
      if (!node.name.startsWith('SetextHeading')) return undefined;
      const lineMark = setextLineGet(stateNext, node.node);
      if (!lineMark || lineMark.number < 2) return false;
      // an underline already before the change: the text's own
      const lead = /^[ \t>]*/.exec(lineMark.text)[0];
      const posOld = back.mapPos(lineMark.from + lead.length, 1);
      for (let old = treeOld.resolveInner(posOld, 1); old; old = old.parent) {
        if (old.name.startsWith('SetextHeading')) return false;
      }
      // the marker of an item whose text was taken away, a block drawn in its line: the
      // block goes beside the marker (core/in-line-keep.js)
      if (liveInLineListGet(transaction.startState).some((place) => place.above === IN_LINE_TEXT && transaction.changes.mapPos(place.from, 1) === lineMark.to)) return false;
      // the blank line, inside the quotes the line stands in
      const quoteMark = lead.replace(/[^>]/g, '');
      insertList.push({ from: doc.line(lineMark.number - 1).to, insert: `\n${quoteMark}` });
      return false;
    },
  });
  return insertList;
}

const underlineGuardFilter = EditorState.transactionFilter.of((transaction) => {
  const insertList = underlineGuardListGet(transaction);
  if (insertList.length === 0) return transaction;
  return [
    {
      changes: transaction.changes,
      selection: transaction.selection,
      effects: transaction.effects,
      userEvent: transaction.annotation(Transaction.userEvent),
      scrollIntoView: transaction.scrollIntoView,
    },
    { changes: insertList, sequential: true, filter: false },
  ];
});

// Enter on the last line of a quote with nothing but its mark: the quote ends
// there; a blank line, then the caret on a line of its own
export function quoteLeaveEnter(view) {
  const { state } = view;
  const range = state.selection.main;
  if (!range.empty || state.readOnly || state.selection.ranges.length > 1 || !drawnIs(state)) return false;
  const line = state.doc.lineAt(range.head);
  const match = /^([ \t]*)>[ \t]?$/.exec(line.text);
  if (!match || line.number === 1) return false;
  const lineNext = line.number < state.doc.lines ? state.doc.line(line.number + 1) : null;
  // more of the quote after it, or not the end of a quote: the editor's own Enter
  if (lineNext && /^[ \t]*>/.test(lineNext.text)) return false;
  if (!/^[ \t]*>/.test(state.doc.line(line.number - 1).text)) return false;
  // the blank line is no line on the page: the caret stays on the row it is
  // on, and an empty line of the author's under it stays where it is
  const pad = match[1];
  view.dispatch({ changes: { from: line.from, to: line.to, insert: `\n${pad}` }, selection: { anchor: line.from + 1 + pad.length }, userEvent: 'input', scrollIntoView: true });
  return true;
}

export const lazyLineExtension = [lazyLineFilter, underlineGuardFilter];
