// A picture on its way: what a host shows the moment a file is pasted or
// dropped, while it takes it and before it knows what to write. Nothing is
// written to the text: a placeholder is drawn at a position, mapped through
// every change, until the host writes the picture's text there (or gives up).
// Design: picture.md#a-picture-on-its-way
//
//   picturePendingBegin(view, { previewUrl?, width?, height?, name? }) -> id
//       at the caret (a selection is replaced, as typing would): a box as large as
//       the picture will be (the preview's own size, no wider than its line, or
//       width x height; else a small box), a spinning circle over it
//   filePendingBegin(view, { name, type?, size?, display? }) -> id
//       a file of any kind on its way: its label (display 'label', the default) or its
//       icon ('icon'), drawn as the file will be (comp/compact-view.js), a spinning
//       circle in place of its mark
//   picturePendingEnd(view, id, text)          text written where it stands, the box gone
//   picturePendingFail(view, id, message)      the box says why a moment, then goes
//                                             (filePendingEnd, filePendingFail: the same)
//   picturePendingListGet(state) -> [Pending]   what is on its way: { id, pos, previewUrl,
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

const pendingAdd = StateEffect.define();
const pendingDrop = StateEffect.define();
const pendingFailSet = StateEffect.define();

// how long a box that failed says why
const FAIL_SHOWN_MS = 4000;

let pendingCount = 0;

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
// id: the picture on its way it was (file-take/picture-arrive.js): the one that is drawn stays the one it is
export function pictureHandoverSet(src, previewUrl, id = '') { if (src && previewUrl) handoverBySrc.set(String(src), { previewUrl, id, timeMs: Date.now() }); }

export function pictureHandoverDone(src) { handoverBySrc.delete(String(src ?? '')); }

// a picture that leads its line (alone, or right after a list marker) stands
// with its top on the first row, beside the bullet; one in a line of text
// stands in it
export function pictureLeadsLine(doc, pos) {
  const line = doc.lineAt(pos);
  return pos - line.from <= lineLeadGet(line.text).lead.length;
}

class PendingWidget extends WidgetType {
  constructor(pending, isLeading) {
    super();
    this.pending = pending;
    this.isLeading = isLeading;
  }

  eq(other) {
    return other.pending.id === this.pending.id && other.pending.message === this.pending.message && other.isLeading === this.isLeading;
  }

  // a file: drawn as its label or its icon will be (CompactView.js), a spinning circle for its mark
  fileDomBuild() {
    const { name, type, size, display, message } = this.pending;
    const make = (tag, className, text) => {
      const node = document.createElement(tag);
      node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const el = make('span', `lv-file-pending${message ? ' is-failed' : ''}`);
    el.setAttribute('aria-busy', message ? 'false' : 'true');
    el.title = message || `${name || 'A file'} is being added`;
    const spin = make('span', 'lv-file-pending-spin');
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
    if (this.pending.kind === 'file') return this.fileDomBuild();
    const { previewUrl, width, height, name, message } = this.pending;
    const el = document.createElement('span');
    el.className = `lv-picture lv-picture-pending${this.isLeading ? ' is-leading' : ''}${message ? ' is-failed' : ''}`;
    el.setAttribute('aria-busy', message ? 'false' : 'true');
    el.title = message || `${name || 'A picture'} is being added`;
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
    mark.className = message ? 'lv-picture-pending-message' : 'lv-picture-spinner';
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

export const picturePendingField = StateField.define({
  create: () => [],
  update(list, transaction) {
    // drawn before its position: what is typed at the caret right after it goes after it
    let next = list;
    if (transaction.docChanged) {
      // the text of one that ends stands before the boxes given after it at the same place
      const endedId = transaction.effects.find((effect) => effect.is(pendingDrop))?.value;
      const endedIndex = endedId === undefined ? -1 : list.findIndex((pending) => pending.id === endedId);
      const endedPos = list[endedIndex]?.pos;
      next = list.map((pending, index) => ({ ...pending, pos: transaction.changes.mapPos(pending.pos, endedIndex >= 0 && index > endedIndex && pending.pos === endedPos ? 1 : -1) }));
    }
    for (const effect of transaction.effects) {
      if (effect.is(pendingAdd)) next = [...next, effect.value];
      else if (effect.is(pendingDrop)) next = next.filter((pending) => pending.id !== effect.value);
      else if (effect.is(pendingFailSet)) next = next.map((pending) => (pending.id === effect.value.id ? { ...pending, message: effect.value.message } : pending));
    }
    return next;
  },
  provide: (field) => EditorView.decorations.compute([field], (state) => Decoration.set(
    state.field(field).map((pending) => Decoration.widget({ widget: new PendingWidget(pending, pictureLeadsLine(state.doc, pending.pos)), side: -1 }).range(pending.pos)),
    true,
  )),
});

export function picturePendingListGet(state) {
  return state.field(picturePendingField, false) || [];
}

// the spec of a transaction that begins one: exported for tests
export function picturePendingBeginSpecGet(state, id, { previewUrl = '', width = null, height = null, name = '' } = {}) {
  const range = state.selection.main;
  const pending = { id, pos: range.from, previewUrl: String(previewUrl || ''), width: Number(width) || null, height: Number(height) || null, name: String(name || ''), message: '' };
  return {
    ...(range.empty ? {} : { changes: { from: range.from, to: range.to } }),
    selection: { anchor: range.from },
    effects: pendingAdd.of(pending),
    userEvent: 'input.paste',
    scrollIntoView: true,
  };
}

// the spec of a transaction that begins a file of any kind: exported for tests
export function filePendingBeginSpecGet(state, id, { name = '', type = '', size = null, display = 'label' } = {}) {
  const spec = picturePendingBeginSpecGet(state, id, { name });
  const pending = spec.effects.value;
  return { ...spec, effects: pendingAdd.of({ ...pending, kind: 'file', type: String(type || ''), size: Number.isFinite(Number(size)) && size !== null ? Number(size) : null, display: display === VIEW_ICON ? VIEW_ICON : 'label' }) };
}

// the space that keeps a thing apart from what stands right before it: none at the start of a line, or after a space
export const spaceBeforeGet = (state, pos) => (/^\S$/.test(state.doc.sliceString(Math.max(0, pos - 1), pos)) ? ' ' : '');

// the space between a thing given and a word that stands right after its place: none where nothing follows it, so
// that nothing is written that nobody asked for
export const spaceAfterGet = (state, pos) => (/^[\p{L}\p{N}]/u.test(state.doc.sliceString(pos, Math.min(state.doc.length, pos + 2))) ? ' ' : '');

// the spec of a transaction that ends one with its text: exported for tests
//   isApart    it was given after another: a space between them
//   isBeforeGiven   the next one given stands right after it already (a picture does at once): a space between them
//   isInText   given to a text: a space between it and a word right after it, the caret before that space
export function picturePendingEndSpecGet(state, id, text, { isApart = false, isInText = false, isBeforeGiven = false } = {}) {
  const pending = picturePendingListGet(state).find((one) => one.id === id);
  if (!pending) return null;
  const insert = `${isApart ? spaceBeforeGet(state, pending.pos) : ''}${String(text ?? '')}`;
  const tail = isBeforeGiven && /^\S/.test(state.doc.sliceString(pending.pos, Math.min(state.doc.length, pending.pos + 1))) ? ' ' : isInText ? spaceAfterGet(state, pending.pos) : '';
  const range = state.selection.main;
  // the caret right after the box stays right after the picture
  const isCaretAfter = state.selection.ranges.length === 1 && range.empty && range.head === pending.pos;
  return {
    changes: { from: pending.pos, insert: insert + tail },
    ...(isCaretAfter ? { selection: { anchor: pending.pos + insert.length } } : {}),
    effects: pendingDrop.of(id),
    userEvent: 'input.paste',
  };
}

export function picturePendingBegin(view, options = {}) {
  pendingCount += 1;
  const id = `pending-${pendingCount}`;
  view.dispatch(picturePendingBeginSpecGet(view.state, id, options));
  return id;
}

export function filePendingBegin(view, options = {}) {
  pendingCount += 1;
  const id = `pending-${pendingCount}`;
  view.dispatch(filePendingBeginSpecGet(view.state, id, options));
  return id;
}

export function picturePendingEnd(view, id, text, options) {
  const spec = picturePendingEndSpecGet(view.state, id, text, options);
  if (!spec) return false;
  // the picture written takes over the preview the box showed (pictureHandoverGet)
  const pending = picturePendingListGet(view.state).find((one) => one.id === id);
  const src = pictureSrcOf(text);
  pictureHandoverSet(src, pending?.previewUrl);
  view.dispatch(spec);
  return true;
}

export function picturePendingFail(view, id, message = 'It could not be added') {
  if (!picturePendingListGet(view.state).some((one) => one.id === id)) return false;
  view.dispatch({ effects: pendingFailSet.of({ id, message: String(message || 'It could not be added') }) });
  setTimeout(() => {
    // the editor may be gone meanwhile
    if (!view.dom.isConnected) return;
    if (picturePendingListGet(view.state).some((one) => one.id === id)) view.dispatch({ effects: pendingDrop.of(id) });
  }, FAIL_SHOWN_MS);
  return true;
}

// for tests: the effects
export const picturePendingEffect = Object.freeze({ add: pendingAdd, drop: pendingDrop, failSet: pendingFailSet });

// a file on its way ends and fails as a picture does: by its id
export const filePendingEnd = picturePendingEnd;
export const filePendingFail = picturePendingFail;
