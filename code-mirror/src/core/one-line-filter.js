// What keeps a document one line: a line break that comes into it is written as something else. By itself, so that a
// field of plain words (comp/words-view.js) has it without the kinds of a document (one-line.js: a document's own).
import { EditorState, Transaction } from '@codemirror/state';

// a line break inserted is written as what stands for it: a space is as long,
// so the selection stays where it was; a tag is longer, so a caret that
// stood after what was inserted stands after what is written
export function oneLineFilterBuild(lineBreakText) {
  return EditorState.transactionFilter.of((transaction) => {
    if (!transaction.docChanged) return transaction;
    let isBroken = false;
    transaction.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
      if (inserted.lines > 1) isBroken = true;
    });
    if (!isBroken) return transaction;
    const changeList = [];
    let caretTo;
    transaction.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
      changeList.push({ from: fromA, to: toA, insert: inserted.toString().replace(/\r?\n/g, lineBreakText) });
      if (transaction.selection?.main.empty && transaction.selection.main.head === toB) caretTo = toA;
    });
    const spec = {
      changes: changeList,
      effects: transaction.effects,
      userEvent: transaction.annotation(Transaction.userEvent),
      scrollIntoView: transaction.scrollIntoView,
      filter: false,
    };
    if (lineBreakText.length === 1) spec.selection = transaction.selection;
    else if (caretTo !== undefined) spec.selection = { anchor: transaction.startState.changes(changeList).mapPos(caretTo, 1) };
    return [spec];
  });
}
