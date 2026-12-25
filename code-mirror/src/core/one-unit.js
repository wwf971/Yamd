// A document that is one thing: what a component holding an editor of its own
// shows when the text it keeps is a single unit (a table, a code block, a block
// of a component), and must stay that thing whatever is typed.
// Design: code-mirror/doc/one-unit.md
//
// Such a document has no place beside its thing: the caret is in the thing (the
// lines of a code block, a source opened) or it is not in this document at all.
//
//   what would make it more than its thing, or none    is not made (a letter typed
//                                                      beside it, the whole of it deleted)
//   the caret put beside its thing                     the holder is told the side
//                                                      (onLeave), and puts the caret of the
//                                                      document around it there
//   Down on its last row, Up on its first               the same: there is no row to go to here
//                                                      (as they leave any line of a text)
//
// The holder may say more of itself, for a feature that is about such a document (the
// switch it has in the bar of the thing: comp/comp-tool.js): any key of its own.
//
// What the editor writes itself (filter: false: a component writing its data, the
// text of the host) is never held back. A document that is not one thing to begin
// with (the host gave more) is left alone: it is typed as any document.
//
// A host puts it in the extensions of its editor (LiveEditor config.extensionList):
//   liveOneUnitExtension({ onLeave(side), … })

import { EditorState, Facet, Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { liveUnitListGet } from './draw.js';
import { compThingFindAt } from '../kind/kind-comp.js';

// what its holder says ({ onLeave?, … }), or null: a document as any other
export const liveOneUnitFacet = Facet.define({ combine: (valueList) => valueList.find(Boolean) ?? null });

// the one thing a document is: { from, to } of its text (the empty lines around it left
// out), or null when it is none or more than one
export function oneUnitRangeGet(state) {
  const text = state.doc.toString();
  const from = text.length - text.trimStart().length;
  const to = text.trimEnd().length;
  if (to <= from) return null;
  // a unit on rows of its own: a table, a block of a component, a code block
  if (liveUnitListGet(state).some((unit) => unit.from <= from && unit.to >= to)) return { from, to };
  // a component written in a line, alone in the document
  const found = compThingFindAt(state, from);
  return found && found.from === from && found.to === to ? { from, to } : null;
}

// the side of its thing a position stands on: 'before', 'after', or '' in it
export function oneUnitSideGet(range, pos) {
  if (pos <= range.from) return 'before';
  return pos >= range.to ? 'after' : '';
}

const oneUnitFilter = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || !transaction.startState.facet(liveOneUnitFacet)) return transaction;
  if (!oneUnitRangeGet(transaction.startState)) return transaction;
  // (the state the change would make: a document of one thing is short)
  return oneUnitRangeGet(transaction.state) ? transaction : [];
});

const oneUnitLeave = EditorView.updateListener.of((update) => {
  const holder = update.state.facet(liveOneUnitFacet);
  if (!holder?.onLeave || !(update.selectionSet || update.focusChanged || update.docChanged) || !update.view.hasFocus) return;
  if (!oneUnitSideOfState(update.state)) return;
  const { view } = update;
  // once this update is over: the holder moves the caret of another editor. Asked again then: a
  // key may reach a place beside the thing that is put back at once (End on the last line of a code
  // block reaches the place after its closing fence, drawn in that line, and the caret is then put at
  // the end of the code, core/caret.js): the caret never stood beside the thing for the person
  queueMicrotask(() => {
    if (!view.hasFocus) return;
    const side = oneUnitSideOfState(view.state);
    if (side) holder.onLeave(side);
  });
});

// the side of its thing the caret of a state stands on ('': in it, or the document is not one thing)
function oneUnitSideOfState(state) {
  const main = state.selection.main;
  if (!main.empty) return '';
  const range = oneUnitRangeGet(state);
  return range ? oneUnitSideGet(range, main.head) : '';
}

// Down with the caret on the last row of the document, Up on its first (a line of a code block, of
// a source opened): the holder is told the side. Whatever has a row to go to, or keys of its own (an
// open menu), comes first and keeps the key
function oneUnitRowLeave(view, isDown) {
  const { state } = view;
  const holder = state.facet(liveOneUnitFacet);
  const { main, ranges } = state.selection;
  if (!holder?.onLeave || !main.empty || ranges.length > 1 || !oneUnitRangeGet(state)) return false;
  const caret = view.coordsAtPos(main.head);
  const edge = view.coordsAtPos(isDown ? state.doc.length : 0);
  if (!caret || !edge || (isDown ? caret.bottom < edge.bottom - 4 : caret.top > edge.top + 4)) return false;
  holder.onLeave(isDown ? 'after' : 'before');
  return true;
}

const oneUnitKeymap = Prec.high(keymap.of([
  { key: 'ArrowDown', run: (view) => oneUnitRowLeave(view, true) },
  { key: 'ArrowUp', run: (view) => oneUnitRowLeave(view, false) },
]));

// the one thing of a text, by the text alone: { from, to } of what is written in it, the empty lines
// around it left out (null: nothing). For whoever asks while a document is being drawn, when what is
// drawn of it is not there yet
export function oneUnitTextRangeGet(doc) {
  const text = doc.toString();
  const from = text.length - text.trimStart().length;
  const to = text.trimEnd().length;
  return to > from ? { from, to } : null;
}

export const liveOneUnitExtension = (holder) => [liveOneUnitFacet.of(holder || {}), oneUnitFilter, oneUnitLeave, oneUnitKeymap];
