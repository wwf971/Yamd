// Files given to a document: a picture pasted, a file dropped on the text or
// into a component that holds things, files a host hands over (a button of
// its own). The editor does what the author sees: a box or a label at the
// place at once, a spinning circle on it, then the picture or the file
// there, or why it was not taken. Where the bytes go is the host's alone.
// Design: code-mirror/doc/file-take.md
//
//   LiveEditor config.fileTake(file) -> Promise of one of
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
import { WAIT_PLACE_PICTURE, fileTakeField, fileTakeGet, fileTakeSet, fileWaitField, waitAdd, waitDrop, waitFail } from './file-wait.js';
import { pictureTitledGet } from './picture-title.js';
import { fileLinkTextBuild } from '../builtin/file/file-options.js';
import { fileUploadBegin, fileUploadEnd, fileUploadFail, pictureHandoverSet, pictureSrcOf, pictureUploadBegin, pictureUploadEnd, pictureUploadFail } from '../builtin/picture/picture-upload.js';
import { nameAltGet, pictureEmptyAtCaret, pictureFind, pictureSrcSpecGet, srcWrite } from '../builtin/picture/picture-edit.js';
import { pictureSourceRead } from '../builtin/picture/picture-alt.js';
import { GRID, gridTextBuild } from '../builtin/grid/grid-options.js';
import { cellEmptyIs, gridRead, gridSizeOfCount } from '../builtin/grid/grid-model.js';
import { compThingFind, compThingFindAt } from '../kind/kind-comp.js';
import { holdPlaceListGet, holdPutAt } from '../drag/hold.js';
import { dragAllowedIs, holdTargetGet, textTargetGet } from '../drag/drag-session.js';
import { dragGhostShow, dropMarkShow } from '../drag/drop-zone.js';
import { pieceOfText } from '../drag/piece.js';

// how long the preview of a picture stays: the picture written takes it over until its own is there
const PREVIEW_KEEP_MS = 60000;
// how long a file refused says why, inside a component
const FAIL_SHOWN_MS = 5000;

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

async function fileAsk(fileTake, file, format) {
  const text = fileTextGet(await fileTake(file), file, format);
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

// the text of the grid made for a number of files, and what is written with it: a space after
// it (unless one stands there), so that what is typed next stands apart. exported for tests
export function pictureGridSpecGet(state, count) {
  const { from, to } = state.selection.main;
  const text = gridTextBuild(gridSizeOfCount(count));
  const isSpaceThere = /^[ \t]$/.test(state.doc.sliceString(to, Math.min(state.doc.length, to + 1)));
  const insert = `${text}${isSpaceThere ? '' : ' '}`;
  return { text, changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: 'input.paste', scrollIntoView: true };
}

// ---- taking them ----

let waitCount = 0;

// files taken at the caret: a box each at once, then each in its place.
// isPasted: taken from the clipboard, where a picture has no name but the one it
// keeps in itself (picture-title.js)
export async function filesTake(view, fileList, { isPasted = false } = {}) {
  const fileTake = fileTakeGet(view.state);
  const { format } = docPropGet(view.state);
  if (!fileTake || view.state.readOnly) return false;
  // never before the bullet of an item (file-take-9)
  caretTextPlaceSet(view);
  if (pictureGridIs(view.state, fileList)) return filesGridTake(view, [...fileList], { isPasted });
  const waitList = [...fileList].map((file) => {
    if (!pictureIs(file)) return { file, id: fileUploadBegin(view, { name: file.name, type: file.type, size: file.size }), end: fileUploadEnd, fail: fileUploadFail };
    const previewUrl = URL.createObjectURL(file);
    return { file, previewUrl, id: pictureUploadBegin(view, { previewUrl, name: file.name }), end: pictureUploadEnd, fail: pictureUploadFail };
  });
  for (const { file, id, previewUrl, end, fail } of waitList) {
    try {
      const text = await fileAsk(fileTake, isPasted ? await pictureTitledGet(file) : file, format);
      // followed by a space, so that what is typed next stands apart from it
      if (view.dom.isConnected) end(view, id, text, { isSpaced: true });
    } catch (error) {
      if (view.dom.isConnected) fail(view, id, whyOf(error));
    }
    if (previewUrl) setTimeout(() => URL.revokeObjectURL(previewUrl), PREVIEW_KEEP_MS);
  }
  return true;
}

// several pictures given at once: a grid made for them at the caret, each on its way in a cell
// of it at once, then put there. A grid nothing was taken into goes again
async function filesGridTake(view, fileList, option) {
  const spec = pictureGridSpecGet(view.state, fileList.length);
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
    const to = isEmpty && view.state.doc.sliceString(found.to, found.to + 1) === ' ' ? found.to + 1 : found?.to;
    view.dispatch({ ...(isEmpty ? { changes: { from: found.from, to }, userEvent: 'delete', filter: false } : {}), effects: waitDrop.of(holderId) });
  }, FAIL_SHOWN_MS + 200);
  return true;
}

// an image put into a picture: shown in it at once, a spinning circle on it, then
// its address written. how the picture is displayed stays; its alt text too, or is
// the name of the file where it had none. -> whether it was taken
export async function pictureFill(view, pos, file, { isPasted = false } = {}) {
  const fileTake = fileTakeGet(view.state);
  if (!fileTake || view.state.readOnly || !file) return false;
  waitCount += 1;
  const id = `wait-${waitCount}`;
  const isPicture = pictureIs(file);
  const previewUrl = isPicture ? URL.createObjectURL(file) : '';
  view.dispatch({ effects: waitAdd.of({ id, pos, place: WAIT_PLACE_PICTURE, name: file.name || '', type: file.type, previewUrl, message: '' }) });
  let message = '';
  try {
    if (!isPicture) throw new Error(`${file.name ? `“${file.name}”` : 'This file'} is no image`);
    const fileNamed = isPasted ? await pictureTitledGet(file) : file;
    const given = pictureSourceRead(await fileAsk(fileTake, fileNamed, docPropGet(view.state).format));
    if (!given?.src) throw new Error('It was not taken as an image');
    if (!view.dom.isConnected) return false;
    const wait = view.state.field(fileWaitField).find((one) => one.id === id);
    const picture = wait ? pictureFind(view.state, wait.pos) : undefined;
    // the picture was taken away meanwhile: nowhere to say anything
    const isThere = Boolean(picture) && picture.from === wait.pos;
    if (isThere) pictureHandoverSet(given.src, previewUrl);
    view.dispatch({ ...(isThere ? { ...pictureSrcSpecGet(view.state, picture, given.src, given.alt), userEvent: 'input.paste', filter: false } : {}), effects: waitDrop.of(id) });
    return isThere;
  } catch (error) {
    message = whyOf(error);
  } finally {
    if (previewUrl) setTimeout(() => URL.revokeObjectURL(previewUrl), PREVIEW_KEEP_MS);
  }
  waitFailShow(view, id, message);
  return false;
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

// files dropped into a component that holds things: each a thing on its way
// at the place, then put there as a thing dragged there is. -> how many were put
async function filesHoldTake(view, target, fileList, { isPasted = false } = {}) {
  let putCount = 0;
  const fileTake = fileTakeGet(view.state);
  const { format } = docPropGet(view.state);
  const pos = target.compFrom;
  // one after another, in the order they were given
  const placeList = holdPlaceListGet(view.state, pos, target.place, fileList.length);
  const waitList = fileList.map((file, index) => {
    waitCount += 1;
    return { file, id: `wait-${waitCount}`, place: placeList[index], previewUrl: pictureIs(file) ? URL.createObjectURL(file) : '' };
  });
  view.dispatch({ effects: waitList.map(({ file, id, place, previewUrl }) => waitAdd.of({ id, pos, place, name: file.name || 'A file', type: file.type, previewUrl, message: '' })) });
  for (const { file, id, previewUrl } of waitList) {
    let message = '';
    try {
      const text = await fileAsk(fileTake, isPasted ? await pictureTitledGet(file) : file, format);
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

// whether a point is in a document of its own inside this one, typed in itself
function innerIs(view, event) {
  const inner = event.target instanceof Element ? event.target.closest('.cm-content[contenteditable="true"]') : null;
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
    if (target?.zone) {
      void filesHoldTake(view, target, fileList);
      return;
    }
    if (target && target.why === undefined) {
      const { length } = view.state.doc;
      if (target.isLineNew) view.dispatch({ changes: { from: length, insert: '\n\n' }, selection: { anchor: length + 2 }, userEvent: 'input.paste', filter: false });
      else view.dispatch({ selection: { anchor: target.pos } });
    }
    view.focus();
    void filesTake(view, fileList);
  }

  destroy() {
    for (const [name, listener] of this.listenerList) this.view.dom.removeEventListener(name, listener, true);
  }
});

export const fileTakeExtension = [
  fileTakeField,
  fileWaitField,
  liveDrawDependFacet.of((state) => state.field(fileWaitField, false)),
  // a picture with no image offers to choose one where files are taken
  liveDrawDependFacet.of((state) => Boolean(fileTakeGet(state))),
  filePasteHandler,
  fileDropPlugin,
];
