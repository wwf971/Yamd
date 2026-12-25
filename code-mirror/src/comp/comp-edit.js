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
// somewhere in the text, or anything outside of the component is pressed, on
// the page around the editor too: the author has gone on elsewhere.

import { StateEffect, StateField } from '@codemirror/state';
import { ViewPlugin } from '@codemirror/view';
import { FLOAT_PART_SELECTOR } from './float-part.js';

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
    // what a component writes before its own text is of it (the comment over a table)
    const isBefore = valueNext.isNew || transaction.isUserEvent('input.comp');
    return { ...valueNext, from: transaction.changes.mapPos(valueNext.from, isBefore ? -1 : 1) };
  },
});

export function compEditGet(state) {
  return state.field(compEditField, false) || null;
}

// a press outside of the component whose edit is open ends the edit: what is
// typed is given first, as it is when a field is left
const compEditLeavePlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.isListening = false;
    // some things take the pointer for themselves (the grip of a thing): no
    // mousedown comes of it, only the click at its end. The click of a press begun
    // before the edit opened (the press that opened it) says nothing
    this.isPressTold = true;
    this.handleByName = {
      pointerdown: () => { this.isPressTold = false; },
      mousedown: (event) => {
        this.isPressTold = true;
        this.press(event);
      },
      click: (event) => { if (!this.isPressTold) this.press(event); },
    };
    this.listen();
  }

  update() {
    this.listen();
  }

  // a new one, not in the text yet, has its own way to end
  listen() {
    const edit = compEditGet(this.view.state);
    const isOpen = Boolean(edit) && !edit.isNew;
    if (isOpen === this.isListening) return;
    this.isListening = isOpen;
    this.isPressTold = true;
    const { ownerDocument } = this.view.dom;
    for (const [name, handle] of Object.entries(this.handleByName)) {
      if (isOpen) ownerDocument.addEventListener(name, handle, true);
      else ownerDocument.removeEventListener(name, handle, true);
    }
  }

  press(event) {
    const { view } = this;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest(FLOAT_PART_SELECTOR)) return;
    const el = [...view.contentDOM.querySelectorAll('.lv-comp.is-editing')].find((one) => one.closest('.cm-content') === view.contentDOM);
    // the element around what it draws (the rest of its row) is none of it
    if (el && el !== target && el.contains(target)) return;
    const active = view.dom.ownerDocument.activeElement;
    if (active && active !== view.contentDOM && (el?.contains(active) || active.closest(FLOAT_PART_SELECTOR))) active.blur();
    if (compEditGet(view.state)) view.dispatch({ effects: compEditClose.of(null) });
  }

  destroy() {
    for (const [name, handle] of Object.entries(this.handleByName)) this.view.dom.ownerDocument.removeEventListener(name, handle, true);
  }
});

export const compEditExtension = [compEditField, compEditLeavePlugin];
