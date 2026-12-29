// A picture given to a document, from the moment it is given until its address is written: what is done to the
// text by the editor itself. How its place is followed meanwhile: picture-place.js; what draws it:
// builtin/picture/PictureWidget.js, builtin/grid/GridComp.jsx. Design: code-mirror/doc/file-take.md#in-the-text-at-once
//
//   pictureGive(view, file)                    its place written at the caret, its preview shown in it -> id
//   pictureGiveInto(view, file, { picture | change })   shown in a picture that stands there (picture-edit.js
//                                              pictureFind: with no image, or one not found), or in the one a
//                                              change writes (a cell of a grid) -> id
//   pictureArrive(id, { src, alt })            its address written where its place is now -> whether it is in a text
//   pictureRefuse(id, message)                 why it was not taken, said in it a moment; then a picture made with
//                                              the file goes, one that stood there before stays as it was
//
// The editor it was given to may be gone by then (a cell typed in is an editor of its own, closed as it is left; a
// host shows another document and comes back): its place is then looked for in the editors that are there, and in
// those that come. One that is nowhere keeps its address as long as the page is open: a place undone may come back.

import { isolateHistory } from '@codemirror/commands';
import { Annotation, Transaction } from '@codemirror/state';
import { ViewPlugin } from '@codemirror/view';
import { liveConfigGet } from '../core/config.js';
import { docPropGet } from '../core/doc-prop.js';
import { pictureFormListGet } from '../builtin/file/file-form.js';
import { nameAltGet, srcWrite } from '../builtin/picture/picture-edit.js';
import { pictureAltRead } from '../builtin/picture/picture-alt.js';
import { pictureHandoverSet, spaceAfterGet, spaceBeforeGet } from '../builtin/picture/picture-pending.js';
import { WAIT_PLACE_ARRIVED, WAIT_PLACE_PICTURE, arrivedSet, fileWaitField, waitAdd, waitDrop, waitFail } from './file-wait.js';
import { pictureAddressSpecGet, picturePlaceAt, picturePlaceListIn, picturePlaceWrittenListGet } from './picture-place.js';

// how long one that was refused says why
export const FAIL_SHOWN_MS = 5000;
// how long the preview of a picture stays: the picture written takes it over until its own is there
const PREVIEW_KEEP_MS = 60000;
// how much of the text around a place says that it is the same one, in another editor
const AROUND_LENGTH = 200;
const LOST_COUNT_MAX = 50;

// on a change the editor made because a file arrived, or was refused: nothing the author typed
export const fileArriveAnnotation = Annotation.define();

let countLast = 0;
const idMake = () => { countLast += 1; return `picture-${countLast}`; };

// the editors that take files, and the pictures whose editor is gone: [{ wait, before, after, src?, alt?, message? }]
const viewSet = new Set();
let lostList = [];

// one whose address is written, or that is nowhere to write it into (from null)
const arrivedAdd = (one) => waitAdd.of({ place: WAIT_PLACE_ARRIVED, cutTo: null, placePos: null, outOrder: 0, ...one });
const arrivedListOf = (state) => (state.field(fileWaitField, false) || []).filter((one) => one.place === WAIT_PLACE_ARRIVED && (one.cutTo !== null || one.placePos !== null));

const waitListOf = (view) => (view.state.field(fileWaitField, false) || []).filter((wait) => wait.place === WAIT_PLACE_PICTURE);
const holderGet = (id) => {
  for (const view of viewSet) {
    const wait = waitListOf(view).find((one) => one.id === id);
    if (wait) return { view, wait };
  }
  return undefined;
};

// not a step of the author's: undone, it is the paste that is undone (picture-place.js)
const ownSpec = { filter: false, userEvent: 'input.paste' };
const ownAnnotationList = [Transaction.addToHistory.of(false), fileArriveAnnotation.of(true)];

function waitOf(file, option) {
  const alt = nameAltGet(file.name);
  return {
    id: idMake(), pos: null, place: WAIT_PLACE_PICTURE, name: file.name || '', type: file.type, message: '', isAsFile: false,
    previewUrl: String(file.type || '').startsWith('image/') ? URL.createObjectURL(file) : '', alt, altFirst: alt, isGiven: true, isSpaced: false, ...option,
  };
}

const placeTextOf = (wait) => `![${wait.alt}]()`;
export const picturePlaceTextGet = (file) => placeTextOf({ alt: nameAltGet(file.name) });

// the spec of a picture given at the caret, the caret right after it. isApart: given after another, from
// which it stands apart by a space. exported for tests
export function pictureGiveSpecGet(state, wait, { isApart = false } = {}) {
  const { from, to } = state.selection.main;
  const lead = isApart ? spaceBeforeGet(state, from) : '';
  const insert = `${lead}${placeTextOf(wait)}`;
  const tail = spaceAfterGet(state, to);
  return {
    changes: { from, to, insert: insert + tail },
    selection: { anchor: from + insert.length },
    effects: waitAdd.of({ ...wait, pos: from + lead.length, isSpaced: lead !== '', isSpacedAfter: tail !== '' }),
    annotations: isolateHistory.of('full'),
    userEvent: 'input.paste',
    scrollIntoView: true,
  };
}

export function pictureGive(view, file, option) {
  const wait = waitOf(file);
  view.dispatch(pictureGiveSpecGet(view.state, wait, option));
  return wait.id;
}

export function pictureGiveInto(view, file, { picture = null, change = null } = {}) {
  if (change) {
    const wait = waitOf(file);
    view.dispatch({ changes: change, effects: waitAdd.of({ ...wait, pos: change.from }), annotations: isolateHistory.of('full'), userEvent: 'input.paste', filter: false });
    return wait.id;
  }
  // the address of an image that is not found makes room for this one; not taken, it stands there again
  const srcBefore = picture.src ? view.state.doc.sliceString(picture.srcFrom, picture.srcTo) : '';
  const wait = waitOf(file, { pos: picture.from, alt: picture.alt, altFirst: null, isGiven: false, srcBefore });
  // one given to it before is not waited for any more (on its way still, or saying why it was refused)
  const beforeList = waitListOf(view).filter((one) => one.pos === picture.from);
  view.dispatch({ ...(srcBefore ? { ...ownSpec, changes: { from: picture.srcFrom, to: picture.srcTo } } : {}), effects: [...beforeList.map((one) => waitDrop.of(one.id)), waitAdd.of(wait)], annotations: ownAnnotationList });
  return wait.id;
}

// ---- its address written ----

function addressWrite(view, wait, { src, alt }) {
  const { state } = view;
  const place = picturePlaceAt(state.doc, wait.pos);
  const address = srcWrite(String(src));
  if (!place) {
    // out of the text now: kept, in case it comes back
    view.dispatch({ effects: [waitDrop.of(wait.id), arrivedAdd({ id: wait.id, alt: wait.alt, src: address, from: null, to: null, outOrder: wait.outOrder ?? 0 })], annotations: ownAnnotationList });
    return false;
  }
  // called as the host calls it, unless the author called it something else meanwhile
  const altHost = nameAltGet(alt);
  const isNamed = wait.isGiven ? place.altText !== wait.altFirst : place.alt.trim() !== '';
  const spec = pictureAddressSpecGet(place, address, altHost && altHost !== place.altText && !isNamed ? `${altHost}${place.altText.slice(place.alt.length)}` : null);
  pictureHandoverSet(String(src), wait.previewUrl, wait.id);
  view.dispatch({
    ...ownSpec,
    changes: spec.changes,
    effects: [waitDrop.of(wait.id), arrivedAdd({ id: wait.id, alt: spec.alt, src: address, from: place.from, to: place.from + spec.text.length })],
    // one put into a picture that stood there is a step of its own, undone by itself
    annotations: wait.isGiven ? ownAnnotationList : [fileArriveAnnotation.of(true)],
  });
  if (wait.isAsFile) asFileWrite(view, place.from, spec.text, String(src));
  return true;
}

// Display: File, chosen while it was on its way: done now, a step of the author's
function asFileWrite(view, from, text, src) {
  const picture = pictureAltRead(/^!\[([\s\S]*)\]\(/.exec(text)[1]);
  const form = pictureFormListGet({ src, alt: picture.alt }, { format: docPropGet(view.state).format, compByName: liveConfigGet(view.state).compByName })[0];
  if (form) view.dispatch({ changes: { from, to: from + text.length, insert: form.text }, annotations: fileArriveAnnotation.of(true), userEvent: 'input.picture', filter: false });
}

export function pictureArrive(id, { src, alt = '' }) {
  const holder = holderGet(id);
  const lost = holder ? undefined : lostList.find((one) => one.wait.id === id);
  previewEnd(holder?.wait ?? lost?.wait);
  if (holder) return addressWrite(holder.view, holder.wait, { src, alt });
  if (lost) {
    Object.assign(lost, { src, alt });
    adoptSoon();
  }
  return false;
}

export function pictureRefuse(id, message) {
  const holder = holderGet(id);
  const lost = holder ? undefined : lostList.find((one) => one.wait.id === id);
  previewEnd(holder?.wait ?? lost?.wait);
  if (lost) lost.message = message;
  if (!holder) return;
  holder.view.dispatch({ effects: waitFail.of({ id, message }) });
  setTimeout(() => refusedDrop(id), FAIL_SHOWN_MS);
}

// why it was refused has been said: the picture made with the file goes, with the space written before it or after it
function refusedDrop(id) {
  const holder = holderGet(id);
  if (!holder) return;
  const { view, wait } = holder;
  const place = picturePlaceAt(view.state.doc, wait.pos);
  let changes = null;
  const isSpaceAt = (at) => at >= 0 && view.state.doc.sliceString(at, at + 1) === ' ';
  if (place && wait.isGiven) changes = { from: wait.isSpaced && isSpaceAt(place.from - 1) ? place.from - 1 : place.from, to: wait.isSpacedAfter && isSpaceAt(place.to) ? place.to + 1 : place.to };
  else if (place && wait.srcBefore) changes = { from: place.to - 1, insert: wait.srcBefore };
  view.dispatch({ ...(changes ? { ...ownSpec, changes } : {}), effects: waitDrop.of(id), annotations: ownAnnotationList });
}

const previewEnd = (wait) => { if (wait?.previewUrl) setTimeout(() => URL.revokeObjectURL(wait.previewUrl), PREVIEW_KEEP_MS); };

// ---- its place in another editor ----

const aroundGet = (doc, place) => ({ before: doc.sliceString(Math.max(0, place.from - AROUND_LENGTH), place.from), after: doc.sliceString(place.to, Math.min(doc.length, place.to + AROUND_LENGTH)).trimEnd() });

// the places of an editor that nothing is on its way into, called so, with that text around them. isPart: the
// editor that is gone held a part of a text (a cell, a document in a document); else the text around is the same
function placeFreeListGet(view, { wait, before, after, isPart: isPartOf }) {
  const { doc } = view.state;
  const claimedSet = new Set(waitListOf(view).map((one) => one.pos));
  return picturePlaceListIn(doc, 0, doc.length).filter((place) => {
    if (place.alt !== wait.alt || claimedSet.has(place.from)) return false;
    const around = aroundGet(doc, place);
    if (!isPartOf) return before === around.before && after === around.after;
    const isPart = (part, whole, isEnd) => part === '' || (isEnd ? whole.endsWith(part) || part.endsWith(whole) : whole.startsWith(part) || part.startsWith(whole));
    return isPart(before, around.before, true) && isPart(after, around.after, false);
  });
}

// those whose editor is gone, taken up by the editor that has their place
let isAdoptSoon = false;
function adoptSoon() {
  if (isAdoptSoon || lostList.length === 0) return;
  isAdoptSoon = true;
  queueMicrotask(() => {
    isAdoptSoon = false;
    for (const lost of lostList) {
      const foundByView = [...viewSet].filter((view) => !view.state.readOnly).map((view) => ({ view, list: placeFreeListGet(view, lost) })).filter(({ list }) => list.length > 0);
      // one place, or the same one in editors that show one text beside each other: the first of them writes it
      const isOne = foundByView.length > 0 && foundByView.every(({ view, list }) => list.length === 1 && view.state.doc.eq(foundByView[0].view.state.doc));
      if (!isOne) continue;
      const foundList = [{ view: foundByView[0].view, place: foundByView[0].list[0] }];
      lostList = lostList.filter((one) => one !== lost);
      waitTakeUp(foundList[0].view, lost.wait, foundList[0].place);
      if (lost.src) pictureArrive(lost.wait.id, lost);
      else if (lost.message) pictureRefuse(lost.wait.id, lost.message);
    }
  });
}

const waitTakeUp = (view, wait, place) => view.dispatch({ effects: waitAdd.of({ ...wait, pos: place.from }) });

// a picture taken out of the text of one editor and put into that of another (dragged into the field of a cell, into
// a document that stands in this one): the place the other has just been given is its. (An editor that shows the
// same text beside it has the place too, but was not given it now)
const outListGet = (viewIn) => [...viewSet].flatMap((view) => (view === viewIn ? [] : waitListOf(view).filter((wait) => wait.pos === null).map((wait) => ({ view, wait }))));
function outTakeUp(viewIn, writtenList) {
  for (const { view, wait } of outListGet(viewIn)) {
    const claimedSet = new Set(waitListOf(viewIn).map((one) => one.pos));
    const place = writtenList.map((one) => picturePlaceAt(viewIn.state.doc, one.from)).find((one) => one?.alt === wait.alt && !claimedSet.has(one.from));
    if (!place) continue;
    view.dispatch({ effects: waitDrop.of(wait.id) });
    waitTakeUp(viewIn, wait, place);
  }
}

// what an undo left of a picture taken away, and a place that came back with no address (picture-place.js)
function arrivedMend(view) {
  const list = arrivedListOf(view.state);
  if (list.length === 0 || view.state.readOnly) return;
  const { doc } = view.state;
  const changeList = [];
  const setList = [];
  for (const one of list) {
    if (one.cutTo !== null) changeList.push({ from: one.from, to: one.cutTo });
    const place = one.placePos === null ? null : picturePlaceAt(doc, one.placePos);
    if (place) {
      const spec = pictureAddressSpecGet(place, one.src);
      changeList.push(...spec.changes);
      setList.push({ id: one.id, place, length: spec.text.length });
    } else setList.push({ id: one.id, place: null });
  }
  const changes = view.state.changes(changeList);
  view.dispatch({
    ...ownSpec,
    changes,
    effects: setList.map(({ id, place, length }) => {
      if (!place) return arrivedSet.of({ id, from: null, to: null });
      const from = changes.mapPos(place.from, 1);
      return arrivedSet.of({ id, from, to: from + length });
    }),
    annotations: ownAnnotationList,
  });
}

const pictureArrivePlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.isPending = false;
    this.isPart = false;
    viewSet.add(view);
    adoptSoon();
    // (once it stands in the page) whether it holds a part of the text of another
    queueMicrotask(() => { this.isPart = Boolean(view.dom.parentElement?.closest('.cm-editor, .lv-float-panel, .lv-line-field')); });
  }

  update(update) {
    if (!update.docChanged) return;
    adoptSoon();
    // (once the change is done in the editor it was taken out of, too)
    const writtenList = outListGet(this.view).length > 0 ? picturePlaceWrittenListGet(update.state.doc, update.changes) : [];
    if (writtenList.length > 0) queueMicrotask(() => { if (viewSet.has(this.view)) outTakeUp(this.view, writtenList); });
    if (this.isPending || arrivedListOf(update.state).length === 0) return;
    this.isPending = true;
    queueMicrotask(() => {
      this.isPending = false;
      if (viewSet.has(this.view)) arrivedMend(this.view);
    });
  }

  destroy() {
    const { state } = this.view;
    viewSet.delete(this.view);
    for (const wait of waitListOf(this.view)) {
      const place = picturePlaceAt(state.doc, wait.pos);
      if (place && !wait.message) lostList = [...lostList.slice(-LOST_COUNT_MAX), { wait, ...aroundGet(state.doc, place), isPart: this.isPart }];
    }
    adoptSoon();
  }
});

export const pictureArriveExtension = pictureArrivePlugin;
