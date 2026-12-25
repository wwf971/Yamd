// A picture on its way: what a host shows the moment a file is pasted or
// dropped, while it uploads it and before it knows what to write. Nothing is
// written to the text: a placeholder is drawn at a position, mapped through
// every change, until the host writes the picture's text there (or gives up).
// Design: picture.md#a-picture-on-its-way
//
//   pictureUploadBegin(view, { previewUrl?, width?, height?, name? }) -> id
//       at the caret (a selection is replaced, as typing would): a box as large as
//       the picture will be (the preview's own size, no wider than its line, or
//       width x height; else a small box), a spinning circle over it
//   fileUploadBegin(view, { name, type?, size?, display? }) -> id
//       a file of any kind on its way: its label (display 'label', the default) or its
//       icon ('icon'), drawn as the file will be (comp/compact-view.js), a spinning
//       circle in place of its mark
//   pictureUploadEnd(view, id, text)          text written where it stands, the box gone
//   pictureUploadFail(view, id, message)      the box says why a moment, then goes
//                                             (fileUploadEnd, fileUploadFail: the same)
//   pictureUploadListGet(state) -> [Upload]   what is on its way: { id, pos, previewUrl,
//                                             width, height, name, message }
//   pictureHandoverGet(src) -> { previewUrl } | null
//       the preview a picture of that address takes over from the box it replaces: it draws the
//       preview at once and keeps it until its own image is loaded and decoded (PictureWidget.js),
//       so nothing jumps, nothing goes blank, between the box and the picture. pictureHandoverDone(src)
//       when it is drawn from its own image

import { StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, WidgetType } from '@codemirror/view';
import { VIEW_ICON, fileKindOf, fileSizeText } from '../../comp/compact-view.js';
import { lineLeadGet } from './picture-edit.js';

const uploadAdd = StateEffect.define();
const uploadDrop = StateEffect.define();
const uploadFailSet = StateEffect.define();

// how long a box that failed says why
const FAIL_SHOWN_MS = 4000;

let uploadCount = 0;

// the previews handed over by boxes that ended: address written -> { previewUrl, timeMs }. a few
// at most, and each for a while (the host may take its preview back after that)
const handoverBySrc = new Map();
const HANDOVER_KEEP_MS = 60000;

// the address a text of a picture names: ![alt](src "title")
export const pictureSrcOf = (text) => /!\[[^\]]*\]\(\s*<?([^)\s>]+)/.exec(String(text ?? ''))?.[1] ?? '';

export function pictureHandoverGet(src) {
  const held = handoverBySrc.get(String(src ?? ''));
  if (!held) return null;
  if (Date.now() - held.timeMs > HANDOVER_KEEP_MS) {
    handoverBySrc.delete(String(src));
    return null;
  }
  return held;
}

// a picture about to be written of that address takes this preview over
export function pictureHandoverSet(src, previewUrl) { if (src && previewUrl) handoverBySrc.set(String(src), { previewUrl, timeMs: Date.now() }); }

export function pictureHandoverDone(src) { handoverBySrc.delete(String(src ?? '')); }

// a picture that leads its line (alone, or right after a list marker) stands
// with its top on the first row, beside the bullet; one in a line of text
// stands in it
export function pictureLeadsLine(doc, pos) {
  const line = doc.lineAt(pos);
  return pos - line.from <= lineLeadGet(line.text).lead.length;
}

class UploadWidget extends WidgetType {
  constructor(upload, isLeading) {
    super();
    this.upload = upload;
    this.isLeading = isLeading;
  }

  eq(other) {
    return other.upload.id === this.upload.id && other.upload.message === this.upload.message && other.isLeading === this.isLeading;
  }

  // a file: drawn as its label or its icon will be (CompactView.js), a spinning circle for its mark
  fileDomBuild() {
    const { name, type, size, display, message } = this.upload;
    const make = (tag, className, text) => {
      const node = document.createElement(tag);
      node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const el = make('span', `lv-file-upload${message ? ' is-failed' : ''}`);
    el.setAttribute('aria-busy', message ? 'false' : 'true');
    el.title = message || `${name || 'A file'} is being uploaded`;
    const spin = make('span', 'lv-file-upload-spin');
    if (display === VIEW_ICON) {
      const tile = make('span', 'lv-compact-icon');
      const face = make('span', 'lv-compact-icon-face');
      face.appendChild(spin);
      tile.append(face, make('span', 'lv-compact-icon-name', name || 'File'), make('span', 'lv-compact-icon-sub', message || fileSizeText(size) || fileKindOf({ name, type }).label));
      el.appendChild(tile);
    } else {
      const label = make('span', 'lv-compact-label');
      const mark = make('span', 'lv-compact-mark');
      mark.appendChild(spin);
      label.append(mark, make('span', 'lv-compact-name', name || 'File'));
      if (message) label.appendChild(make('span', 'lv-compact-sub', message));
      el.appendChild(label);
    }
    return el;
  }

  toDOM() {
    if (this.upload.kind === 'file') return this.fileDomBuild();
    const { previewUrl, width, height, name, message } = this.upload;
    const el = document.createElement('span');
    el.className = `lv-picture lv-picture-upload${this.isLeading ? ' is-leading' : ''}${message ? ' is-failed' : ''}`;
    el.setAttribute('aria-busy', message ? 'false' : 'true');
    el.title = message || `${name || 'A picture'} is being uploaded`;
    const frame = document.createElement('span');
    frame.className = 'lv-picture-frame';
    if (previewUrl) {
      const image = document.createElement('img');
      image.src = previewUrl;
      image.alt = '';
      image.draggable = false;
      if (width) image.width = width;
      if (height) image.height = height;
      frame.appendChild(image);
    } else {
      frame.classList.add('is-empty');
      frame.style.width = `${width || 240}px`;
      frame.style.height = `${height || 160}px`;
    }
    const mark = document.createElement('span');
    mark.className = message ? 'lv-picture-upload-message' : 'lv-picture-spinner';
    if (message) mark.textContent = message;
    frame.appendChild(mark);
    el.appendChild(frame);
    return el;
  }

  // the caret steps over it as over a picture; a press on it is the editor's
  ignoreEvent() {
    return false;
  }
}

export const pictureUploadField = StateField.define({
  create: () => [],
  update(list, transaction) {
    // drawn before its position: what is typed at the caret right after it goes after it
    let next = list;
    if (transaction.docChanged) {
      // the text of one that ends stands before the boxes given after it at the same place
      const endedId = transaction.effects.find((effect) => effect.is(uploadDrop))?.value;
      const endedIndex = endedId === undefined ? -1 : list.findIndex((upload) => upload.id === endedId);
      const endedPos = list[endedIndex]?.pos;
      next = list.map((upload, index) => ({ ...upload, pos: transaction.changes.mapPos(upload.pos, endedIndex >= 0 && index > endedIndex && upload.pos === endedPos ? 1 : -1) }));
    }
    for (const effect of transaction.effects) {
      if (effect.is(uploadAdd)) next = [...next, effect.value];
      else if (effect.is(uploadDrop)) next = next.filter((upload) => upload.id !== effect.value);
      else if (effect.is(uploadFailSet)) next = next.map((upload) => (upload.id === effect.value.id ? { ...upload, message: effect.value.message } : upload));
    }
    return next;
  },
  provide: (field) => EditorView.decorations.compute([field], (state) => Decoration.set(
    state.field(field).map((upload) => Decoration.widget({ widget: new UploadWidget(upload, pictureLeadsLine(state.doc, upload.pos)), side: -1 }).range(upload.pos)),
    true,
  )),
});

export function pictureUploadListGet(state) {
  return state.field(pictureUploadField, false) || [];
}

// the spec of a transaction that begins an upload: exported for tests
export function pictureUploadBeginSpecGet(state, id, { previewUrl = '', width = null, height = null, name = '' } = {}) {
  const range = state.selection.main;
  const upload = { id, pos: range.from, previewUrl: String(previewUrl || ''), width: Number(width) || null, height: Number(height) || null, name: String(name || ''), message: '' };
  return {
    ...(range.empty ? {} : { changes: { from: range.from, to: range.to } }),
    selection: { anchor: range.from },
    effects: uploadAdd.of(upload),
    userEvent: 'input.paste',
    scrollIntoView: true,
  };
}

// the spec of a transaction that begins the upload of a file of any kind: exported for tests
export function fileUploadBeginSpecGet(state, id, { name = '', type = '', size = null, display = 'label' } = {}) {
  const spec = pictureUploadBeginSpecGet(state, id, { name });
  const upload = spec.effects.value;
  return { ...spec, effects: uploadAdd.of({ ...upload, kind: 'file', type: String(type || ''), size: Number.isFinite(Number(size)) && size !== null ? Number(size) : null, display: display === VIEW_ICON ? VIEW_ICON : 'label' }) };
}

// the spec of a transaction that ends an upload with its text: exported for tests
//   isSpaced   followed by a space, unless one stands there: what is typed next stands apart
export function pictureUploadEndSpecGet(state, id, text, { isSpaced = false } = {}) {
  const upload = pictureUploadListGet(state).find((one) => one.id === id);
  if (!upload) return null;
  const isSpaceThere = /^[ \t]$/.test(state.doc.sliceString(upload.pos, Math.min(state.doc.length, upload.pos + 1)));
  const insert = `${String(text ?? '')}${isSpaced && !isSpaceThere ? ' ' : ''}`;
  const range = state.selection.main;
  // the caret right after the box stays right after the picture
  const isCaretAfter = state.selection.ranges.length === 1 && range.empty && range.head === upload.pos;
  return {
    changes: { from: upload.pos, insert },
    ...(isCaretAfter ? { selection: { anchor: upload.pos + insert.length } } : {}),
    effects: uploadDrop.of(id),
    userEvent: 'input.paste',
  };
}

export function pictureUploadBegin(view, options = {}) {
  uploadCount += 1;
  const id = `upload-${uploadCount}`;
  view.dispatch(pictureUploadBeginSpecGet(view.state, id, options));
  return id;
}

export function fileUploadBegin(view, options = {}) {
  uploadCount += 1;
  const id = `upload-${uploadCount}`;
  view.dispatch(fileUploadBeginSpecGet(view.state, id, options));
  return id;
}

export function pictureUploadEnd(view, id, text, options) {
  const spec = pictureUploadEndSpecGet(view.state, id, text, options);
  if (!spec) return false;
  // the picture written takes over the preview the box showed (pictureHandoverGet)
  const upload = pictureUploadListGet(view.state).find((one) => one.id === id);
  const src = pictureSrcOf(text);
  pictureHandoverSet(src, upload?.previewUrl);
  view.dispatch(spec);
  return true;
}

export function pictureUploadFail(view, id, message = 'It could not be uploaded') {
  if (!pictureUploadListGet(view.state).some((one) => one.id === id)) return false;
  view.dispatch({ effects: uploadFailSet.of({ id, message: String(message || 'It could not be uploaded') }) });
  setTimeout(() => {
    // the editor may be gone meanwhile
    if (!view.dom.isConnected) return;
    if (pictureUploadListGet(view.state).some((one) => one.id === id)) view.dispatch({ effects: uploadDrop.of(id) });
  }, FAIL_SHOWN_MS);
  return true;
}

// for tests: the effects
export const pictureUploadEffect = Object.freeze({ add: uploadAdd, drop: uploadDrop, failSet: uploadFailSet });

// a file on its way ends and fails as a picture does: by its id
export const fileUploadEnd = pictureUploadEnd;
export const fileUploadFail = pictureUploadFail;
