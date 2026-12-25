// A fenced block pasted (a code block copied with its label, or from anywhere)
// where there is text on the line: a fence is one only on a line of its own, so its
// lines are put there, and the text before it and after it keep theirs. Shown as a
// label or an icon it then stands in the line it was pasted into (core/in-line.js).
// Design: code-mirror/doc/kind.md#a-block-in-the-line
//
// Copied out of a line it brings the line breaks around it, and the indentation of
// the item it stood in: taken off, and written as its new place needs them.

import { EditorState, Transaction } from '@codemirror/state';
import { leadColumnGet, leadCut } from '../kind/column.js';
import { inLinePutGet, textContentIs } from '../drag/text-place.js';
import { inLineMeant } from './in-line.js';
import { drawnIs } from './lazy-line.js';

// the block a text is, its indentation taken off, or null where it is more, or none
export function fenceTextRead(text) {
  const lineList = String(text ?? '').replace(/\r\n?/g, '\n').replace(/^[ \t]*\n+|\n+[ \t]*$/g, '').split('\n');
  const open = /^[ \t]*(`{3,}|~{3,})([^\n]*)$/.exec(lineList[0]);
  if (!open || lineList.length < 2 || (open[1][0] === '`' && open[2].includes('`'))) return null;
  const isClosing = (line) => {
    const close = /^[ \t]*(`{3,}|~{3,})[ \t]*$/.exec(line);
    return Boolean(close) && close[1][0] === open[1][0] && close[1].length >= open[1].length;
  };
  if (lineList.findIndex((line, index) => index > 0 && isClosing(line)) !== lineList.length - 1) return null;
  // (the first line may have lost the indentation the others have)
  const column = Math.max(leadColumnGet(lineList[0]), leadColumnGet(lineList[lineList.length - 1]));
  return lineList.map((line) => leadCut(line, column)).join('\n');
}

export const fencePasteExtension = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || !(transaction.isUserEvent('input.paste') || transaction.isUserEvent('input.drop'))) return transaction;
  const state = transaction.startState;
  if (!drawnIs(state)) return transaction;
  let change;
  let count = 0;
  transaction.changes.iterChanges((from, to, fromB, toB, inserted) => {
    count += 1;
    change = { from, to, text: inserted.toString() };
  });
  const text = count === 1 ? fenceTextRead(change.text) : null;
  if (!text || textContentIs(state, change.from) || textContentIs(state, change.to)) return transaction;
  const put = inLinePutGet(state, change.from, text, { to: change.to });
  return [{
    changes: { from: put.from, to: put.to, insert: put.insert },
    selection: { anchor: put.from + put.caret },
    userEvent: transaction.annotation(Transaction.userEvent),
    // its lines are where they go: not put on lines of their own once more (core/unit.js)
    annotations: inLineMeant.of('put'),
    scrollIntoView: true,
    filter: false,
  }];
});
