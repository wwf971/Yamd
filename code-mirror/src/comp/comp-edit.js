// The component of a document whose own edit is open, if any: a formula
// with its field open, a table in one of its edit modes. One at a time, kept
// in the state of the editor so that what is drawn follows from the state alone.
// Design: code-mirror/doc/mdx.md#edit-modes
//
//   compEditField   { from, compName, mode, isNew, isBlock } | null
//                   from      where the component stands (a new one: where it
//                             will be written)
//                   mode      the name of the edit mode open (compDefine({ editModeList }))
//                   isNew     it is not in the text yet: drawn at from, written
//                             only when its edit ends with data
//
// It goes along with the text (what the component writes keeps it open), and
// closes when its component is taken away, and when the caret is put
// somewhere in the text: the author has gone on elsewhere.

import { StateEffect, StateField } from '@codemirror/state';

export const compEditOpen = StateEffect.define();
export const compEditClose = StateEffect.define();

export const compEditField = StateField.define({
  create: () => null,
  update(value, transaction) {
    let valueNext = value;
    for (const effect of transaction.effects) {
      if (effect.is(compEditOpen)) valueNext = effect.value;
      else if (effect.is(compEditClose)) valueNext = null;
    }
    // the caret put in the text by the author (a press, a key): the edit is left
    if (valueNext && valueNext === value && !valueNext.isNew && transaction.selection && transaction.isUserEvent('select')) return null;
    if (!valueNext || valueNext !== value || !transaction.docChanged) return valueNext;
    // a new one stays where it is to be written; one in the text follows it,
    // and closes when the text it stood on was deleted
    if (transaction.changes.touchesRange(valueNext.from, valueNext.from) && !valueNext.isNew) {
      let isDeleted = false;
      transaction.changes.iterChangedRanges((fromA, toA) => {
        if (fromA <= valueNext.from && toA > valueNext.from) isDeleted = true;
      });
      if (isDeleted) return null;
    }
    return { ...valueNext, from: transaction.changes.mapPos(valueNext.from, valueNext.isNew ? -1 : 1) };
  },
});

export function compEditGet(state) {
  return state.field(compEditField, false) || null;
}

export const compEditExtension = [compEditField];
