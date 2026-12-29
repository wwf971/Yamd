// Files on their way into something that stands in the text (file-take.js): a
// component that holds things, a picture with no image. A state of the editor,
// read by the kinds that draw them.
//
// a component draws each at its place (config.waitList), as it draws what it
// holds: { id, place, name, type, previewUrl, message }. the place of one on
// its way into a picture is WAIT_PLACE_PICTURE (builtin/picture/picture-kind.js):
// such a one is found by the picture's own text (picture-place.js), and has more:
//   alt         what the picture is called now; altFirst: what it was called when it was given
//   isGiven     the picture was made with the file: refused, it goes again
//   isSpaced    a space was written before it (it was given after another), which goes with it;
//               isSpacedAfter: one after it (it was given right before a word)
//   isAsFile    it is to be a file, not a picture, once it is there (Display: File)
//   pos         null: the picture was taken out of the text (it may come back: undone, pasted)
//
// And what the host does with a file (LiveEditor config.fileTake), or null:
// asked by what offers to choose one.

import { StateEffect, StateField } from '@codemirror/state';
import { pictureListTrack, picturePlaceFind } from './picture-place.js';

export const waitAdd = StateEffect.define();
export const waitDrop = StateEffect.define();
export const waitFail = StateEffect.define();
// { id, isAsFile }
export const waitAsFile = StateEffect.define();
export const WAIT_PLACE_PICTURE = 'picture';
// a picture whose address was written: not on its way any more, kept for what undo does with it
// (picture-place.js: { id, alt, src, from, to, cutTo, placePos }). nothing draws it
export const WAIT_PLACE_ARRIVED = 'arrived';
// { id, from, to }: what an undo left of one was seen to
export const arrivedSet = StateEffect.define();

export const fileTakeSet = StateEffect.define();

export const fileTakeField = StateField.define({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(fileTakeSet)) return typeof effect.value === 'function' ? effect.value : null;
    return value;
  },
});

export const fileTakeGet = (state) => state.field(fileTakeField, false) || null;

// one that begins, with the place its picture stands at
function waitPlaced(wait, doc, list) {
  if (wait.place !== WAIT_PLACE_PICTURE) return wait;
  const place = picturePlaceFind(doc, wait, new Set(list.filter((one) => one.place === WAIT_PLACE_PICTURE).map((one) => one.pos)));
  return { ...wait, pos: place?.from ?? null };
}

// [{ id, pos (where the component stands), place, name, type, previewUrl, message }]
export const fileWaitField = StateField.define({
  create: () => [],
  update(list, transaction) {
    let next = list;
    if (transaction.docChanged && list.length > 0) {
      const listOf = (place) => list.filter((wait) => wait.place === place);
      // what the change gives to a new one is that one's
      const reservedSet = new Set(transaction.effects.filter((effect) => effect.is(waitAdd) && effect.value.place === WAIT_PLACE_PICTURE)
        .map((effect) => picturePlaceFind(transaction.newDoc, effect.value)?.from).filter((from) => from !== undefined));
      const { waitList, arrivedList } = pictureListTrack({ waitList: listOf(WAIT_PLACE_PICTURE), arrivedList: listOf(WAIT_PLACE_ARRIVED) }, transaction, reservedSet);
      const nextById = new Map([...waitList, ...arrivedList].map((one) => [one.id, one]));
      next = list.map((wait) => nextById.get(wait.id) ?? { ...wait, pos: transaction.changes.mapPos(wait.pos, 1) });
    }
    for (const effect of transaction.effects) {
      if (effect.is(waitAdd)) next = [...next, waitPlaced(effect.value, transaction.newDoc, next)];
      else if (effect.is(arrivedSet)) next = next.map((wait) => (wait.id === effect.value.id ? { ...wait, cutTo: null, placePos: null, from: effect.value.from, to: effect.value.to } : wait));
      else if (effect.is(waitAsFile)) next = next.map((wait) => (wait.id === effect.value.id ? { ...wait, isAsFile: effect.value.isAsFile } : wait));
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
  return list.length === 0 ? list : list.filter((wait) => wait.pos === pos && wait.place !== null && wait.place !== WAIT_PLACE_ARRIVED);
}

// the pictures on their way inside a component that stands from .. to (the cells of a grid): each with the text
// of its place, and which of the places of that very text it is, counted from the start of the component
export function pictureWaitListWithin(state, from, to) {
  const list = (state.field(fileWaitField, false) || []).filter((wait) => wait.place === WAIT_PLACE_PICTURE && wait.pos !== null && wait.pos > from && wait.pos < to);
  if (list.length === 0) return list;
  const source = state.doc.sliceString(from, to);
  return list.map((wait) => {
    const at = wait.pos - from;
    const text = source.slice(at, source.indexOf(']()', at) + 3);
    let nth = 0;
    for (let index = source.indexOf(text); index >= 0 && index < at; index = source.indexOf(text, index + text.length)) nth += 1;
    return { id: wait.id, name: wait.name, type: wait.type, previewUrl: wait.previewUrl, message: wait.message, isAsFile: wait.isAsFile === true, text, nth };
  });
}
