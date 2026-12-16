// A document of one line: what a field of a component is edited as (a cell
// of a table). Design: code-mirror/doc/mdx.md#a-field-of-one-line
//
// Its text never takes a line break: one typed or pasted is written as a
// space, so whatever is done in it, it stays one line. The slash menu offers
// only what stands in a line (slashActionDefine({ isInLine })): a style, a
// formula in the line, a component of the inline layout.
//
// A host puts it in the extensions of its editor (LiveEditor config.extensionList).

import { EditorState, Facet, Transaction } from '@codemirror/state';

export const liveOneLineFacet = Facet.define({ combine: (valueList) => valueList.some(Boolean) });

export function liveOneLineIs(state) {
  return state.facet(liveOneLineFacet);
}

// a line break inserted is a space: as long, so the selection stays where it was
const oneLineFilter = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged) return transaction;
  let isBroken = false;
  transaction.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    if (inserted.lines > 1) isBroken = true;
  });
  if (!isBroken) return transaction;
  const changeList = [];
  transaction.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    changeList.push({ from: fromA, to: toA, insert: inserted.toString().replace(/\n/g, ' ') });
  });
  return [{
    changes: changeList,
    selection: transaction.selection,
    effects: transaction.effects,
    userEvent: transaction.annotation(Transaction.userEvent),
    scrollIntoView: transaction.scrollIntoView,
    filter: false,
  }];
});

export const liveOneLineExtension = [liveOneLineFacet.of(true), oneLineFilter];
