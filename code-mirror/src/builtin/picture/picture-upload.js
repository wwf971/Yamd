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
//   pictureUploadEnd(view, id, text)          text written where it stands, the box gone
//   pictureUploadFail(view, id, message)      the box says why a moment, then goes
//   pictureUploadListGet(state) -> [Upload]   what is on its way: { id, pos, previewUrl,
//                                             width, height, name, message }

import { StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, WidgetType } from '@codemirror/view';
import { lineLeadGet } from './picture-edit.js';

const uploadAdd = StateEffect.define();
const uploadDrop = StateEffect.define();
const uploadFailSet = StateEffect.define();

// how long a box that failed says why
const FAIL_SHOWN_MS = 4000;

let uploadCount = 0;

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

  toDOM() {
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
    let next = transaction.docChanged ? list.map((upload) => ({ ...upload, pos: transaction.changes.mapPos(upload.pos, -1) })) : list;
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

// the spec of a transaction that ends an upload with its text: exported for tests
export function pictureUploadEndSpecGet(state, id, text) {
  const upload = pictureUploadListGet(state).find((one) => one.id === id);
  if (!upload) return null;
  const insert = String(text ?? '');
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

export function pictureUploadEnd(view, id, text) {
  const spec = pictureUploadEndSpecGet(view.state, id, text);
  if (!spec) return false;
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
