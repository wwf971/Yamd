// Files given to a document: a picture pasted, a file dropped on the text or
// into a component that holds things, files a host hands over (a button of
// its own). The editor does what the author sees: a box or a label at the
// place at once, a spinning circle on it, then the picture or the file
// there, or why it was not taken. Where the bytes go is the host's alone.
// Design: code-mirror/doc/file-take.md
//
//   LiveEditor config.fileTake(file, { el }) -> Promise of one of        (el: the element of the editor it was given to)
//     { src, name?, type?, size? }   the address the document names it by: the
//                                    editor writes a picture (![name](src)), or a
//                                    file (<FileLink … /> in MDX, [name](src) in
//                                    Markdown)
//     { text }                       what is written for it, as the host says it
//     refused (throw Error(why))     said where the file would stand, nothing written
//   absent: files are not taken, and a paste or a drop is the browser's
//
//   filesTake(view, fileList)        the files a host hands over, at the caret
//   pictureFill(view, pos, file)     an image put into the picture that stands at pos (one with no
//                                    image, or whose image is not found): what is pasted beside an
//                                    empty picture, dropped on it, or chosen by its button
//   filesPutInto(view, compEl, place, fileList)   files a component that holds things was given itself
//                                    (config.hold.filesPut: a cell of a grid)
//
// Several files are asked for one after another, in their order, each with its
// box from the start. What was given while the document changed goes where its
// box stands by then.
//
// Several files given at once to the text may be taken TOGETHER by the host, which is asked first where its
// config says so (fileManyTake):
//   liveConfigBuild({ fileManyTake(fileList, { isPasted, el }) }) -> Promise of one of
//     { text }             what is written for all of them at the caret: the host took them as one thing of its own
//     { isDropped: true }  nothing is written: they were given up
//     nothing              each is taken by itself (fileTake), as without it; so too when it throws
//   not asked for one file, nor for files given to a component that holds things, or to a picture
//
// A FOLDER OF THE COMPUTER GIVEN WHOLE (chosen by the button of a component that holds things, dropped on it or on
// the text) is one thing, taken by the host where its config says so (folderTake):
//   liveConfigBuild({ folderTake(folder, { el }) }) -> Promise of { text }: what is written for it, as the host says it
//     folder   { name, itemList: [{ file, path }] }   its name, and every file under it, each with the way to it
//              below the folder ("inside/a.txt": the folders on the way, then its name)
//     refused (throw Error(why)): said where it would stand, nothing written
//   absent: a folder is not taken (its button is not offered; dropped, it is what the browser hands over)
//   folderOfPicked(fileList), folderListOfDrop(transfer)   a folder as a picker or a drop hands it over, read
//              (folder-read.js)
//   folderPutInto(view, compEl, place, folder)   a folder a component that holds things was given itself
//   folderTakeAtCaret(view, folder)              a folder given to the text
//
// A PART OF THE PAGE THAT TAKES FILES ITSELF is left to it: what is dragged over, and dropped on, an element
// marked data-file-own (or anything in it) is none of the editor's: no mark of where it would go, nothing taken.
// The element hears the drop as any element does.
//
// Several pictures given at once (pasted, dropped on the text, handed over) go
// into a grid made for them, as the config says (pictureManyMode):
//   'grid'   (default) a new grid at the caret, as many cells as files, each in a cell;
//            where a grid can stand: an MDX document whose config has the grid, not a
//            field of one line (a cell, a thing of a folder)
//   'line'   one after another at the caret, as one picture is

import { EditorView, ViewPlugin } from '@codemirror/view';
import { docPropGet, DOC_FORMAT_MDX } from '../core/doc-prop.js';
import { liveConfigGet } from '../core/config.js';
import { liveOneLineIs } from '../core/one-line.js';
import { liveDrawDependFacet } from '../core/draw.js';
import { caretTextPlaceSet } from '../core/caret.js';
import { fileTakeField, fileTakeGet, fileTakeSet, fileWaitField, waitAdd, waitDrop, waitFail } from './file-wait.js';
import { FAIL_SHOWN_MS, pictureArrive, pictureArriveExtension, pictureGive, pictureGiveInto, picturePlaceTextGet, pictureRefuse } from './picture-arrive.js';
import { pictureTitledGet } from './picture-title.js';
import { fileLinkTextBuild } from '../builtin/file/file-options.js';
import { filePendingBegin, filePendingEnd, filePendingFail, pictureHandoverSet, pictureSrcOf, spaceAfterGet } from '../builtin/picture/picture-pending.js';
import { nameAltGet, pictureEmptyAtCaret, pictureFind, srcWrite } from '../builtin/picture/picture-edit.js';
import { pictureSourceRead } from '../builtin/picture/picture-alt.js';
import { GRID, gridTextBuild } from '../builtin/grid/grid-options.js';
import { cellEmptyIs, cellFreeGet, gridRead, gridSizeOfCount } from '../builtin/grid/grid-model.js';
import { compThingFind, compThingFindAt } from '../kind/kind-comp.js';
import { holdPlaceListGet, holdPutAt } from '../drag/hold.js';
import { dragAllowedIs, holdTargetGet, textTargetGet } from '../drag/drag-session.js';
import { dragGhostShow, dropMarkShow } from '../drag/drop-zone.js';
import { pieceOfText } from '../drag/piece.js';
import { folderListOfDrop, folderOfPicked } from './folder-read.js';

export { folderListOfDrop, folderOfPicked };

// how long the preview of a picture stays: the picture written takes it over until its own is there
const PREVIEW_KEEP_MS = 60000;

// what the host takes (file-wait.js: what draws asks it there)
export { fileTakeGet, fileTakeSet };

// ---- what is written ----

const pictureIs = (file) => String(file?.type || '').startsWith('image/');

// the text of a file taken: what the host says, or its picture or its file
// by the address the host gave it. exported for tests
export function fileTextGet(answer, file, format) {
  if (typeof answer?.text === 'string') return answer.text.trim();
  const src = String(answer?.src ?? '').trim();
  if (!src) return '';
  const name = String(answer.name ?? file?.name ?? '');
  const type = String(answer.type ?? file?.type ?? '');
  if (type.startsWith('image/')) return `![${nameAltGet(name)}](${srcWrite(src)})`;
  if (format === DOC_FORMAT_MDX) return fileLinkTextBuild({ title: name, src, type, size: answer.size ?? file?.size ?? null });
  return `[${nameAltGet(name) || src}](${srcWrite(src)})`;
}

// el: the element of the editor the file was given to. A host that keeps files per place (a document inside another,
// each with a keeper of its own) finds the place by it
async function fileAsk(fileTake, file, format, view = null) {
  const text = fileTextGet(await fileTake(file, { el: view?.dom ?? null }), file, format);
  if (!text) throw new Error('It was not taken');
  return text;
}

const whyOf = (error) => String(error?.message || error || 'It was not taken');

// ---- several pictures at once ----

export const PICTURE_MANY_GRID = 'grid';
export const PICTURE_MANY_LINE = 'line';

// whether files given at once go into a grid made for them: two pictures or more, where the
// config says so and a grid can stand. exported for tests
export function pictureGridIs(state, fileList) {
  const config = liveConfigGet(state);
  if ((config.pictureManyMode || PICTURE_MANY_GRID) !== PICTURE_MANY_GRID) return false;
  if ([...fileList].filter(pictureIs).length < 2) return false;
  return docPropGet(state).format === DOC_FORMAT_MDX && Boolean(config.compByName?.[GRID]) && !liveOneLineIs(state);
}

// the text of the grid made for a number of files, and what is written with it: the grid alone (a space
// more where a word stands right after it), the caret right after it. exported for tests
export function pictureGridSpecGet(state, count) {
  const { from, to } = state.selection.main;
  const text = gridTextBuild(gridSizeOfCount(count));
  return { text, changes: { from, to, insert: text + spaceAfterGet(state, to) }, selection: { anchor: from + text.length }, userEvent: 'input.paste', scrollIntoView: true };
}

// ---- several files taken together ----

export const FILE_MANY_EACH = 'each';
export const FILE_MANY_TEXT = 'text';
export const FILE_MANY_DROPPED = 'dropped';

// what a host answered when asked to take several files together -> { kind, text? }: what it wrote for all of
// them, that they were given up, or (anything else) that each is taken by itself. exported for tests
export function fileManyAnswerRead(answer) {
  if (answer && typeof answer.text === 'string' && answer.text.trim() !== '') return { kind: FILE_MANY_TEXT, text: answer.text.trim() };
  if (answer && answer.isDropped === true) return { kind: FILE_MANY_DROPPED };
  return { kind: FILE_MANY_EACH };
}

// whether the host is asked to take files together: two or more, where its config has the function
export const fileManyAskedIs = (state, fileList) => typeof liveConfigGet(state).fileManyTake === 'function' && [...fileList].length >= 2;

// ---- taking them ----

let waitCount = 0;

// the host asked for a picture that stands in the text already: its address written, or why not said in it.
// -> whether it was taken
async function pictureTake(view, id, fileTake, file, format) {
  try {
    const given = pictureSourceRead(await fileAsk(fileTake, file, format, view));
    if (!given?.src) throw new Error('It was not taken as an image');
    pictureArrive(id, given);
    return true;
  } catch (error) {
    pictureRefuse(id, whyOf(error));
    return false;
  }
}

// files taken at the caret: each there at once, then as the host has taken it.
// isPasted: taken from the clipboard, where a picture has no name but the one it
// keeps in itself (picture-title.js). isManyAsked: the host was asked to take them together, and did not
export async function filesTake(view, fileList, { isPasted = false, isManyAsked = false } = {}) {
  const fileTake = fileTakeGet(view.state);
  const { format } = docPropGet(view.state);
  if (!fileTake || view.state.readOnly) return false;
  // never before the bullet of an item (file-take-9)
  caretTextPlaceSet(view);
  if (!isManyAsked && fileManyAskedIs(view.state, fileList)) {
    // under the names they have (a picture pasted: the one it keeps in itself)
    const givenList = isPasted ? await Promise.all([...fileList].map((file) => pictureTitledGet(file))) : [...fileList];
    let read = { kind: FILE_MANY_EACH };
    try {
      read = fileManyAnswerRead(await liveConfigGet(view.state).fileManyTake(givenList, { isPasted, el: view.dom }));
    } catch {
      // a host that fails to take them together leaves each to be taken by itself
    }
    if (!view.dom.isConnected || read.kind === FILE_MANY_DROPPED) return true;
    if (read.kind === FILE_MANY_TEXT) {
      if (view.state.readOnly) return false;
      caretTextPlaceSet(view);
      const { from, to } = view.state.selection.main;
      view.dispatch({ changes: { from, to, insert: read.text + spaceAfterGet(view.state, to) }, selection: { anchor: from + read.text.length }, userEvent: 'input.paste', scrollIntoView: true });
      return true;
    }
    return filesTake(view, givenList, { isManyAsked: true });
  }
  if (pictureGridIs(view.state, fileList)) return filesGridTake(view, [...fileList], { isPasted });
  // under the names they have before anything is written: a picture pasted keeps its own in itself
  const namedList = isPasted ? await Promise.all([...fileList].map((file) => pictureTitledGet(file))) : [...fileList];
  if (!view.dom.isConnected || view.state.readOnly) return false;
  // each at the caret, one after another: a picture in the text at once (picture-arrive.js), another file as a
  // box of its label until it is written. nothing is written after them; one after another stands apart from it
  const waitList = namedList.map((file, index) => (pictureIs(file) ? { file, isPicture: true, id: pictureGive(view, file, { isApart: index > 0 }) } : { file, id: filePendingBegin(view, { name: file.name, type: file.type, size: file.size }) }));
  for (const [index, { file, isPicture, id }] of waitList.entries()) {
    if (isPicture) {
      await pictureTake(view, id, fileTake, file, format);
      continue;
    }
    try {
      const text = await fileAsk(fileTake, file, format, view);
      if (view.dom.isConnected) filePendingEnd(view, id, text, { isApart: index > 0, isInText: true, isBeforeGiven: Boolean(waitList[index + 1]?.isPicture) });
    } catch (error) {
      if (view.dom.isConnected) filePendingFail(view, id, whyOf(error));
    }
  }
  return true;
}

// several pictures given at once: a grid made for them at the caret, each on its way in a cell
// of it at once, then put there. A grid nothing was taken into goes again
async function filesGridTake(view, fileList, option) {
  const spec = pictureGridSpecGet(view.state, fileList.length);
  const isSpacedAfter = spec.changes.insert !== spec.text;
  view.dispatch(spec);
  // where it stands now: right before the caret (a rule of the editor may have put it on a line of its own)
  const { doc } = view.state;
  const head = view.state.selection.main.head;
  let from = head - spec.changes.insert.length;
  if (from < 0 || doc.sliceString(from, from + spec.text.length) !== spec.text) from = doc.toString().lastIndexOf(spec.text, head);
  if (from < 0 || !compThingFindAt(view.state, from)) return false;
  // its place kept through what is typed meanwhile
  waitCount += 1;
  const holderId = `wait-${waitCount}`;
  view.dispatch({ effects: waitAdd.of({ id: holderId, pos: from, place: null }) });
  const putCount = await filesHoldTake(view, { compFrom: from, place: { index: 0 } }, fileList, option);
  if (!view.dom.isConnected) return true;
  const holderPosGet = () => view.state.field(fileWaitField).find((one) => one.id === holderId)?.pos;
  if (putCount > 0) {
    view.dispatch({ effects: waitDrop.of(holderId) });
    return true;
  }
  // none was taken: once each has said why, the grid goes, unless something was put into it meanwhile
  setTimeout(() => {
    if (!view.dom.isConnected) return;
    const pos = holderPosGet();
    const found = pos === undefined ? undefined : compThingFindAt(view.state, pos);
    const isEmpty = found?.data?.compName === GRID && gridRead({ props: found.data.props, children: found.data.children ?? '' }).cellList.every(cellEmptyIs);
    view.dispatch({ ...(isEmpty ? { changes: { from: found.from, to: isSpacedAfter && view.state.doc.sliceString(found.to, found.to + 1) === ' ' ? found.to + 1 : found.to }, userEvent: 'delete', filter: false } : {}), effects: waitDrop.of(holderId) });
  }, FAIL_SHOWN_MS + 200);
  return true;
}

// an image put into a picture: shown in it at once, a spinning circle on it, then
// its address written. how the picture is displayed stays; its alt text too, or is
// the name of the file where it had none. -> whether it was taken
export async function pictureFill(view, pos, file, { isPasted = false } = {}) {
  const fileTake = fileTakeGet(view.state);
  const picture = pictureFind(view.state, pos);
  if (!fileTake || view.state.readOnly || !file || !picture) return false;
  const id = pictureGiveInto(view, file, { picture });
  if (!pictureIs(file)) {
    pictureRefuse(id, `${file.name ? `“${file.name}”` : 'This file'} is no image`);
    return false;
  }
  return pictureTake(view, id, fileTake, isPasted ? await pictureTitledGet(file) : file, docPropGet(view.state).format);
}

// why a file was not taken, said a moment where it would stand
function waitFailShow(view, id, message) {
  if (!view.dom.isConnected) return;
  view.dispatch({ effects: waitFail.of({ id, message }) });
  setTimeout(() => { if (view.dom.isConnected) view.dispatch({ effects: waitDrop.of(id) }); }, FAIL_SHOWN_MS);
}

// files a component was given itself, at a place of it
export function filesPutInto(view, compEl, place, fileList, option) {
  const found = compThingFind(view, compEl);
  if (!found || !fileTakeGet(view.state) || view.state.readOnly || fileList.length === 0) return false;
  void filesHoldTake(view, { compFrom: found.from, place }, fileList, option);
  return true;
}

// pictures given to cells of a grid stand in them at once, as one given to the text does (picture-arrive.js):
// -> [{ file, pictureId } | { file, place }], in their order: a file that is no picture has the cell kept for it.
// null: no grid, or into the place of what a cell holds (which stays until the new one is there)
function gridPicturesPut(view, pos, place, fileList) {
  if (place.isReplaced || !fileList.some(pictureIs) || compThingFindAt(view.state, pos)?.data?.compName !== GRID) return null;
  const takenSet = new Set((view.state.field(fileWaitField, false) || []).filter((wait) => wait.pos === pos && wait.place).map((wait) => wait.place.index));
  return fileList.map((file) => {
    const found = compThingFindAt(view.state, pos);
    const index = found ? cellFreeGet(gridRead({ props: found.data.props, children: found.data.children ?? '' }), place.index, takenSet) : place.index;
    takenSet.add(index);
    const put = found && pictureIs(file) ? holdPutAt(view.state, pos, { index }, pieceOfText(picturePlaceTextGet(file))) : undefined;
    return put?.change ? { file, pictureId: pictureGiveInto(view, file, { change: put.change }) } : { file, place: { index } };
  });
}

// files dropped into a component that holds things: each a thing on its way
// at the place, then put there as a thing dragged there is. -> how many were put
async function filesHoldTake(view, target, fileList, { isPasted = false } = {}) {
  let putCount = 0;
  const fileTake = fileTakeGet(view.state);
  const { format } = docPropGet(view.state);
  let pos = target.compFrom;
  if (isPasted) {
    // under the names they keep in themselves; the component is where it is once those are read
    waitCount += 1;
    const keepId = `wait-${waitCount}`;
    view.dispatch({ effects: waitAdd.of({ id: keepId, pos, place: null }) });
    fileList = await Promise.all(fileList.map((file) => pictureTitledGet(file)));
    if (!view.dom.isConnected) return putCount;
    pos = view.state.field(fileWaitField).find((one) => one.id === keepId)?.pos ?? pos;
    view.dispatch({ effects: waitDrop.of(keepId) });
  }
  // one after another, in the order they were given
  const placeList = holdPlaceListGet(view.state, pos, target.place, fileList.length);
  const placedList = gridPicturesPut(view, pos, target.place, fileList) ?? fileList.map((file, index) => ({ file, place: placeList[index] }));
  const waitList = placedList.map((one) => {
    if (one.pictureId) return one;
    waitCount += 1;
    return { ...one, id: `wait-${waitCount}`, previewUrl: pictureIs(one.file) ? URL.createObjectURL(one.file) : '' };
  });
  view.dispatch({ effects: waitList.filter((one) => !one.pictureId).map(({ file, id, place, previewUrl }) => waitAdd.of({ id, pos, place, name: file.name || 'A file', type: file.type, previewUrl, message: '' })) });
  for (const { file, id, previewUrl, pictureId } of waitList) {
    if (pictureId) {
      if (await pictureTake(view, pictureId, fileTake, file, format)) putCount += 1;
      continue;
    }
    let message = '';
    try {
      const text = await fileAsk(fileTake, file, format, view);
      if (!view.dom.isConnected) return putCount;
      if (previewUrl) pictureHandoverSet(pictureSrcOf(text), previewUrl);
      const wait = view.state.field(fileWaitField).find((one) => one.id === id);
      const put = wait ? holdPutAt(view.state, wait.pos, wait.place, pieceOfText(text)) : undefined;
      if (put?.change) {
        view.dispatch({ changes: put.change, effects: waitDrop.of(id), userEvent: 'input.paste', filter: false });
        putCount += 1;
      } else message = put?.why || 'There is no place for it any more';
    } catch (error) {
      message = whyOf(error);
    }
    if (message) waitFailShow(view, id, message);
    if (previewUrl) setTimeout(() => URL.revokeObjectURL(previewUrl), PREVIEW_KEEP_MS);
  }
  return putCount;
}

// ---- a folder given whole ----

// whether a folder given whole is taken: the host says how, and the document is typed in
export const folderTakenIs = (state) => typeof liveConfigGet(state).folderTake === 'function' && !state.readOnly;

async function folderAsk(view, folder) {
  const answer = await liveConfigGet(view.state).folderTake(folder, { el: view.dom });
  const text = typeof answer?.text === 'string' ? answer.text.trim() : '';
  if (!text) throw new Error('The folder was not taken');
  return text;
}

// a folder a component that holds things was given itself, at a place of it: one thing on its way there, then
// put there as a thing dragged there is. -> whether it is taken at all
export function folderPutInto(view, compEl, place, folder) {
  const found = compThingFind(view, compEl);
  if (!found || !folderTakenIs(view.state) || !folder) return false;
  void folderHoldTake(view, { compFrom: found.from, place }, folder);
  return true;
}

async function folderHoldTake(view, target, folder) {
  const pos = target.compFrom;
  const [place] = holdPlaceListGet(view.state, pos, target.place, 1);
  waitCount += 1;
  const id = `wait-${waitCount}`;
  view.dispatch({ effects: waitAdd.of({ id, pos, place, name: folder.name || 'A folder', type: '', previewUrl: '', message: '' }) });
  let message = '';
  try {
    const text = await folderAsk(view, folder);
    if (!view.dom.isConnected) return false;
    const wait = view.state.field(fileWaitField).find((one) => one.id === id);
    const put = wait ? holdPutAt(view.state, wait.pos, wait.place, pieceOfText(text)) : undefined;
    if (put?.change) {
      view.dispatch({ changes: put.change, effects: waitDrop.of(id), userEvent: 'input.paste', filter: false });
      return true;
    }
    message = put?.why || 'There is no place for it any more';
  } catch (error) {
    message = whyOf(error);
  }
  waitFailShow(view, id, message);
  return false;
}

// a folder given to the text: what the host writes for it, at the caret; refused, why is said there a moment
export async function folderTakeAtCaret(view, folder) {
  if (!folderTakenIs(view.state) || !folder) return false;
  caretTextPlaceSet(view);
  const id = filePendingBegin(view, { name: folder.name || 'A folder', type: '', size: null });
  try {
    const text = await folderAsk(view, folder);
    if (view.dom.isConnected) filePendingEnd(view, id, text, { isInText: true });
    return true;
  } catch (error) {
    if (view.dom.isConnected) filePendingFail(view, id, whyOf(error));
    return false;
  }
}

// ---- pasted, dropped ----

const filesOf = (transfer) => [...(transfer?.files || [])];
const filesCarriedIs = (transfer) => [...(transfer?.types || [])].includes('Files');
const takesIs = (view) => Boolean(fileTakeGet(view.state)) && dragAllowedIs(view);

// where files dropped at a point go: a component that takes them, or the text
function fileTargetGet(view, event, fileList) {
  const { format } = docPropGet(view.state);
  // before they are taken, what they will be: enough for a component to say whether it takes them
  const file = fileList[0] || { name: 'A file', type: '' };
  const ask = { x: event.clientX, y: event.clientY, piece: { ...pieceOfText(fileTextGet({ src: 'file' }, file, format)), name: file.name || 'A file' } };
  return holdTargetGet(view, ask) || textTargetGet(view, ask);
}

// whether a point is in a document of its own inside this one, typed in itself; or in a part of the page that
// takes files itself (data-file-own): either way the files are not this editor's
function innerIs(view, event) {
  if (!(event.target instanceof Element)) return false;
  const own = event.target.closest('[data-file-own]');
  if (own && view.dom.contains(own)) return true;
  const inner = event.target.closest('.cm-content[contenteditable="true"]');
  return Boolean(inner) && inner !== view.contentDOM;
}

// the picture with no image (or whose image is not found) under a point, as a place files are
// dropped into: { pictureEl, pos, mark }
function pictureHolderAt(view, event) {
  const holder = event.target instanceof Element ? event.target.closest('[data-picture-holder]') : null;
  const pictureEl = holder?.closest('.lv-picture');
  if (!pictureEl || pictureEl.closest('.cm-content') !== view.contentDOM) return null;
  const { left, top, width, height } = holder.getBoundingClientRect();
  return { pictureEl, pos: view.posAtDOM(pictureEl), mark: { type: 'box', left, top, width, height } };
}

// images given at once to one picture: the first fills it, the others go after it
function filesFill(view, pos, fileList, option) {
  const index = Math.max(0, fileList.findIndex(pictureIs));
  const restList = fileList.filter((file, at) => at !== index);
  void pictureFill(view, pos, fileList[index], option);
  if (restList.length === 0) return;
  const picture = pictureFind(view.state, pos);
  if (picture) view.dispatch({ selection: { anchor: picture.to } });
  void filesTake(view, restList, option);
}

const hintHide = () => {
  dropMarkShow(null);
  dragGhostShow(null);
};

const filePasteHandler = EditorView.domEventHandlers({
  paste(event, view) {
    const fileList = filesOf(event.clipboardData);
    if (fileList.length === 0 || !takesIs(view)) return false;
    // text copied with a picture of itself (a spreadsheet, a word processor) is text
    if ([...event.clipboardData.types].includes('text/plain') && event.clipboardData.getData('text/plain').trim() !== '') return false;
    event.preventDefault();
    // beside a picture with no image: into it
    const empty = fileList.some(pictureIs) ? pictureEmptyAtCaret(view.state) : undefined;
    if (empty) filesFill(view, empty.from, fileList, { isPasted: true });
    else void filesTake(view, fileList, { isPasted: true });
    return true;
  },
});

// files dragged over the editor and dropped. heard on the editor's element
// itself, before anything in it: what is dropped on a component is told to
// nobody by the editor's own events
const fileDropPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.listenerList = [
      ['dragover', (event) => this.over(event)],
      ['dragleave', (event) => {
        if (filesCarriedIs(event.dataTransfer) && !(event.relatedTarget instanceof Node && view.dom.contains(event.relatedTarget))) hintHide();
      }],
      ['drop', (event) => this.drop(event)],
    ];
    for (const [name, listener] of this.listenerList) view.dom.addEventListener(name, listener, true);
  }

  over(event) {
    const { view } = this;
    if (!filesCarriedIs(event.dataTransfer) || !takesIs(view) || innerIs(view, event)) return;
    event.preventDefault();
    event.stopPropagation();
    const target = pictureHolderAt(view, event) || fileTargetGet(view, event, []);
    event.dataTransfer.dropEffect = target && target.why === undefined ? 'copy' : 'none';
    dropMarkShow(target?.mark || null);
    dragGhostShow(target?.why ? { name: 'A file', why: target.why, x: event.clientX, y: event.clientY } : null);
  }

  drop(event) {
    const { view } = this;
    const fileList = filesOf(event.dataTransfer);
    if (fileList.length === 0 || !takesIs(view) || innerIs(view, event)) return;
    event.preventDefault();
    event.stopPropagation();
    const holder = pictureHolderAt(view, event);
    if (holder) {
      hintHide();
      view.focus();
      filesFill(view, holder.pos, fileList);
      return;
    }
    const target = fileTargetGet(view, event, fileList);
    hintHide();
    // folders among what was dropped, where the host takes a folder whole: each is one thing there, the files
    // that lay beside them after them (read now: the browser forgets what a drop carried once it is over)
    const dropped = folderTakenIs(view.state) ? folderListOfDrop(event.dataTransfer) : null;
    if (dropped) {
      void dropped.then(({ folderList, fileList: looseList }) => this.folderDrop(target, folderList, looseList), () => {});
      return;
    }
    this.fileDrop(target, fileList);
  }

  fileDrop(target, fileList) {
    const { view } = this;
    if (fileList.length === 0) return;
    if (target?.zone) {
      void filesHoldTake(view, target, fileList);
      return;
    }
    this.caretPut(target);
    view.focus();
    void filesTake(view, fileList);
  }

  caretPut(target) {
    const { view } = this;
    if (!target || target.why !== undefined) return;
    const { length } = view.state.doc;
    if (target.isLineNew) view.dispatch({ changes: { from: length, insert: '\n\n' }, selection: { anchor: length + 2 }, userEvent: 'input.paste', filter: false });
    else view.dispatch({ selection: { anchor: target.pos } });
  }

  async folderDrop(target, folderList, looseList) {
    const { view } = this;
    if (!view.dom.isConnected) return;
    if (target?.zone) {
      for (const folder of folderList) await folderHoldTake(view, target, folder);
      if (looseList.length > 0) void filesHoldTake(view, target, looseList);
      return;
    }
    this.caretPut(target);
    view.focus();
    for (const folder of folderList) await folderTakeAtCaret(view, folder);
    if (looseList.length > 0) void filesTake(view, looseList);
  }

  destroy() {
    for (const [name, listener] of this.listenerList) this.view.dom.removeEventListener(name, listener, true);
  }
});

export const fileTakeExtension = [
  fileTakeField,
  fileWaitField,
  pictureArriveExtension,
  liveDrawDependFacet.of((state) => state.field(fileWaitField, false)),
  // a picture with no image offers to choose one where files are taken
  liveDrawDependFacet.of((state) => Boolean(fileTakeGet(state))),
  filePasteHandler,
  fileDropPlugin,
];
