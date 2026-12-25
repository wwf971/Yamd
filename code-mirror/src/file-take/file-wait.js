// Files on their way into something that stands in the text (file-take.js): a
// component that holds things, a picture with no image. A state of the editor,
// read by the kinds that draw them.
//
// a component draws each at its place (config.waitList), as it draws what it
// holds: { id, place, name, type, previewUrl, message }. the place of one on
// its way into a picture is WAIT_PLACE_PICTURE (builtin/picture/picture-kind.js)
//
// And what the host does with a file (LiveEditor config.fileTake), or null:
// asked by what offers to choose one.

import { StateEffect, StateField } from '@codemirror/state';

export const waitAdd = StateEffect.define();
export const waitDrop = StateEffect.define();
export const waitFail = StateEffect.define();
export const WAIT_PLACE_PICTURE = 'picture';

export const fileTakeSet = StateEffect.define();

export const fileTakeField = StateField.define({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(fileTakeSet)) return typeof effect.value === 'function' ? effect.value : null;
    return value;
  },
});

export const fileTakeGet = (state) => state.field(fileTakeField, false) || null;

// [{ id, pos (where the component stands), place, name, type, previewUrl, message }]
export const fileWaitField = StateField.define({
  create: () => [],
  update(list, transaction) {
    let next = transaction.docChanged && list.length > 0 ? list.map((wait) => ({ ...wait, pos: transaction.changes.mapPos(wait.pos, 1) })) : list;
    for (const effect of transaction.effects) {
      if (effect.is(waitAdd)) next = [...next, effect.value];
      else if (effect.is(waitDrop)) next = next.filter((wait) => wait.id !== effect.value);
      else if (effect.is(waitFail)) next = next.map((wait) => (wait.id === effect.value.id ? { ...wait, message: effect.value.message } : wait));
    }
    return next;
  },
});

// what is on its way into the component that stands at a position (a wait with no place only keeps
// the position of a component through the changes: nothing is drawn for it)
export function fileWaitListGet(state, pos) {
  const list = state.field(fileWaitField, false) || [];
  return list.length === 0 ? list : list.filter((wait) => wait.pos === pos && wait.place !== null);
}
