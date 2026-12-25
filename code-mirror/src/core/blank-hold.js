// Empty lines held as they look while an input method composes
// (core/blank-keep.js): the text must not be changed under it, so what would
// keep the page still is drawn until the word is there, and written then.
//
//   hidden   lines shown by what is composed, hidden still
//   shown    lines hidden by it, shown still
//
// Each is said by the end of the line above it. A state alone, read by the
// kinds that draw (kind/kind-util.js).

import { StateEffect, StateField } from '@codemirror/state';

const HOLD_NONE = Object.freeze({ hidden: Object.freeze([]), shown: Object.freeze([]) });

export const blankHoldAdd = StateEffect.define();
export const blankHoldClear = StateEffect.define();

export const blankHoldField = StateField.define({
  create: () => HOLD_NONE,
  update(value, transaction) {
    let next = value;
    if (next !== HOLD_NONE && transaction.docChanged) {
      const map = (list) => list.map((pos) => transaction.changes.mapPos(pos, 1));
      next = { hidden: map(next.hidden), shown: map(next.shown) };
    }
    for (const effect of transaction.effects) {
      if (effect.is(blankHoldAdd)) next = { hidden: [...next.hidden, ...effect.value.hidden], shown: [...next.shown, ...effect.value.shown] };
      else if (effect.is(blankHoldClear)) next = HOLD_NONE;
    }
    return next;
  },
});

export const blankHoldGet = (state) => state.field(blankHoldField, false) || HOLD_NONE;
export const blankHoldIs = (state) => blankHoldGet(state) !== HOLD_NONE;
