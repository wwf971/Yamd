// Components that hold things: things are dragged into them, out of them and
// inside them. The component says what that does to its data, by functions of
// its definition that know no page and no editor; the editor does the rest.
// Design: code-mirror/doc/drag.md#a-component-that-holds-things
//
//   compDefine(Folder, {
//     hold: {
//       take(data, key)           -> { piece, change }          a thing of it taken out
//       put(data, place, piece)   -> { change, key? } | { why }   a thing put into it at a place
//       move(data, key, place)    -> { change, key? } | { why }   a thing of it put elsewhere in it
//       placeAfter(place)         -> place     optional: the place right after a thing put at a place, where
//                                              the next of several given at once goes (files dropped together
//                                              keep their order). absent: the same place (a grid finds the
//                                              next empty cell itself)
//     },
//   })
//
//   data     { children, props, raw } as its source says them now
//   key      which of its things: the component's own word for it (a path, a number)
//   place    where in it: the component's own too (what its zone answered)
//   change   what becomes of its data: { children } | { props } | { raw }
//   why      it does not go there: words, said beside the pointer
//
// The component draws its things with hold.itemPress on a press (config.hold),
// and registers the element that takes things (useHoldZone).

import { useEffect, useRef } from 'react';
import { liveConfigGet } from '../core/config.js';
import { changeShrink } from '../kind/kind-util.js';
import { compChangeGet, compThingFind, compThingFindAt } from '../kind/kind-comp.js';
import { dropZoneAdd } from './drop-zone.js';

const EVENT_BY_CHANGE = { children: 'childrenChange', props: 'propsChange', raw: 'rawChange' };

const dataOf = (found) => ({ children: String(found.data.children ?? ''), props: found.data.props || {}, raw: String(found.data.raw ?? '') });

// a change of the data of a component as a change of the text
function textChangeOf(state, found, change) {
  const name = Object.keys(EVENT_BY_CHANGE).find((one) => change?.[one] !== undefined);
  const textChange = name ? compChangeGet(state, found, EVENT_BY_CHANGE[name], change) : undefined;
  return textChange ? changeShrink(state, textChange) : undefined;
}

// a component found in the text, when it holds things: { found, hold }
function holderOf(state, found) {
  const hold = found ? liveConfigGet(state).compByName[found.data.compName]?.hold : undefined;
  return hold ? { found, hold } : undefined;
}

const holderAt = (view, compEl) => holderOf(view.state, compThingFind(view, compEl));

// a component that throws holds nothing back: the thing stays where it is
function holdAsk(run) {
  try {
    return run();
  } catch (error) {
    console.warn('[live-editor] a component failed to say what becomes of what it holds', error);
    return undefined;
  }
}

// each answers { change (of the text), … } or { why }, or undefined
export function holdTakeGet(view, compEl, key) {
  const holder = holderAt(view, compEl);
  const taken = holder && holdAsk(() => holder.hold.take(dataOf(holder.found), key));
  if (!taken) return undefined;
  return { piece: taken.piece, change: textChangeOf(view.state, holder.found, taken.change), found: holder.found };
}

function holderPut(state, holder, place, piece) {
  const put = holder && holdAsk(() => holder.hold.put(dataOf(holder.found), place, piece));
  if (!put) return undefined;
  if (put.why) return { why: put.why };
  return { change: textChangeOf(state, holder.found, put.change), found: holder.found };
}

export const holdPutGet = (view, compEl, place, piece) => holderPut(view.state, holderAt(view, compEl), place, piece);
// the same for the component that stands at a position of the text (its element may be another by now)
export const holdPutAt = (state, pos, place, piece) => holderPut(state, holderOf(state, compThingFindAt(state, pos)), place, piece);
// the places of several things given at once to the component at a position, from the place of the
// first: one after another where the component says what comes after a place
export function holdPlaceListGet(state, pos, place, count) {
  const placeAfter = holderOf(state, compThingFindAt(state, pos))?.hold.placeAfter;
  const list = [place];
  while (list.length < count) list.push(placeAfter ? holdAsk(() => placeAfter(list[list.length - 1])) ?? place : place);
  return list;
}

export function holdMoveGet(view, compEl, key, place) {
  const holder = holderAt(view, compEl);
  const moved = holder && holdAsk(() => holder.hold.move(dataOf(holder.found), key, place));
  if (!moved) return undefined;
  if (moved.why) return { why: moved.why };
  return { change: textChangeOf(view.state, holder.found, moved.change), found: holder.found };
}

// what a component that holds things is given (config.hold)
//   itemPress(event, key)      on the pointerdown of a thing of it (or of its
//                              grip): pressed and moved, it is dragged; a press
//                              that does not move stays a press
//   zoneAdd(el, placeGet)      the element that takes things; answers what
//                              takes it back (useHoldZone does both)
//   filesPut(place, fileList, { isPasted })   files it was given itself (pasted into a thing
//                              of it, chosen by a button): taken as files dropped there are.
//                              -> whether the host takes files; filesTakenIs() asks that alone
//   folderPut(place, folder)   a folder of the computer it was given whole (chosen by a button):
//                              one thing at the place, as the host takes it (file-take.js: a folder
//                              given whole). folder: { name, itemList: [{ file, path }] }
//                              -> whether the host takes folders; folderTakenIs() asks that alone
//   undo(), redo()             of the document, for a thing of it that has the focus but no text
export function holdHostBuild(view, compEl, itemDragBegin, { filesPutInto, filesTakenIs, folderPutInto, folderTakenIs, undo, redo } = {}) {
  return Object.freeze({
    itemPress: (event, key) => itemDragBegin(view, compEl, key, event.nativeEvent || event),
    zoneAdd: (el, placeGet) => dropZoneAdd({ el, view, compEl, placeGet }),
    filesPut: (place, fileList, option) => Boolean(filesPutInto?.(view, compEl, place, fileList, option)),
    filesTakenIs: () => Boolean(filesTakenIs?.(view)),
    folderPut: (place, folder) => Boolean(folderPutInto?.(view, compEl, place, folder)),
    folderTakenIs: () => Boolean(folderTakenIs?.(view)),
    undo: () => Boolean(undo?.(view)),
    redo: () => Boolean(redo?.(view)),
  });
}

// the element of a ref registered as the one that takes things, as long as
// the component is drawn and edited
export function useHoldZone(config, ref, placeGet) {
  const { hold } = config;
  const placeGetRef = useRef(placeGet);
  placeGetRef.current = placeGet;
  const heldRef = useRef({ el: null, hold: null, remove: null });
  // after every drawing: the element may be another one (another view)
  useEffect(() => {
    const held = heldRef.current;
    const el = hold ? ref.current : null;
    if (held.el === el && held.hold === hold) return;
    held.remove?.();
    heldRef.current = { el, hold, remove: el ? hold.zoneAdd(el, (point) => placeGetRef.current(point)) : null };
  });
  useEffect(() => () => {
    heldRef.current.remove?.();
    heldRef.current = { el: null, hold: null, remove: null };
  }, []);
}
