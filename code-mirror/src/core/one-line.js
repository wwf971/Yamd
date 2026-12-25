// A document of one line: what a field of a component is edited as (a cell
// of a table, the text of a text panel). Design: code-mirror/doc/mdx.md#a-field-of-one-line
//
// Its text never takes a line break: one typed or pasted is written as a
// space (liveOneLineExtension), or as the tag of a line break, <br />
// (liveOneLineBreakExtension: Enter writes one too), drawn as a line break
// inside the line (kind/kind-inline.js kindLineBreak). Whatever is done in
// it, it stays one line. The slash menu offers only what stands in a line
// (slashActionDefine({ isInLine })): a style, a formula in the line, a
// component of the inline layout.
//
// A host puts it in the extensions of its editor (LiveEditor config.extensionList).

import { EditorState, Facet, Prec, Transaction } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { LINE_BREAK_TAG } from '../kind/kind-inline.js';

export const liveOneLineFacet = Facet.define({ combine: (valueList) => valueList.some(Boolean) });

export function liveOneLineIs(state) {
  return state.facet(liveOneLineFacet);
}

// a line break inserted is written as what stands for it: a space is as long,
// so the selection stays where it was; a tag is longer, so a caret that
// stood after what was inserted stands after what is written
function oneLineFilterBuild(lineBreakText) {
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

const lineBreakInsert = (view) => {
  if (view.state.readOnly) return false;
  view.dispatch(view.state.replaceSelection(LINE_BREAK_TAG), { userEvent: 'input.type', scrollIntoView: true });
  return true;
};

export const liveOneLineExtension = [liveOneLineFacet.of(true), oneLineFilterBuild(' ')];

// line breaks kept as <br />: typed by Enter (and Shift + Enter), pasted ones
// written so. Its keys come after the editor's own (an open slash menu keeps
// Enter), before those of the host given after it
export const liveOneLineBreakExtension = [
  liveOneLineFacet.of(true),
  oneLineFilterBuild(LINE_BREAK_TAG),
  Prec.highest(keymap.of([{ key: 'Enter', run: lineBreakInsert, shift: lineBreakInsert }])),
];
