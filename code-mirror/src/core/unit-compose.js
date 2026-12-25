// A word composed by an input method (Chinese, Japanese, Korean, an accent)
// with the caret at an edge of a unit. Design: code-mirror/doc/kind.md#editing-beside-a-unit
//
// A letter typed there is taken before the browser writes it, and put on a
// line of its own (core/unit.js). A word being composed is the browser's until
// it is done: it is written into the page where the browser sees fit (into the
// line after the unit, before the marker of its item, where it breaks the
// unit), and an element moved under it loses the word.
//
//   begun by a key       (229: the browser says an input method has it) the line
//                        is made first, where a letter typed there would go, and the
//                        word is composed in it as in any line
//   begun by no key      (dictation, handwriting) nothing can be made in time: the
//                        page is the browser's by then. the word done is put where a
//                        letter typed would have gone, whatever the browser made of it
//   given up             (Escape), or nothing came of the key: the text and the caret
//                        as they were
//
// The line and the word are one step of undo.

import { isolateHistory, undo, undoDepth } from '@codemirror/commands';
import { ViewPlugin } from '@codemirror/view';
import { inLineHoldAdd } from './in-line.js';
import { unitInsertSpecGet } from './unit.js';

const KEY_CODE_COMPOSE = 229;
// how long the editor takes to read the end of a composition from the page
const COMPOSE_READ_MS = 60;

// what makes the line a word will stand on: the change that typing a letter
// there makes, without the letter. null: the position is no edge of a unit
export function unitRoomSpecGet(state, pos) {
  const spec = unitInsertSpecGet(state, pos, 'x');
  if (!spec) return null;
  const { from, insert } = spec.changes;
  const index = spec.selection.anchor - from - 1;
  return {
    changes: { from, insert: insert.slice(0, index) + insert.slice(index + 1) },
    selection: { anchor: from + index },
    // beside a block drawn in the line the word is composed in that line: the
    // empty line made for it is held as one it goes on over (core/in-line.js)
    ...(spec.breakAt === undefined ? {} : { effects: inLineHoldAdd.of({ joined: [spec.breakAt > from + index ? spec.breakAt - 1 : spec.breakAt], isRoom: true }) }),
  };
}

// what makes of the text as it is now the text with a word typed at an edge of a
// unit: { changes, selection }. stateBegun, pos: as it was when the word was begun.
// null: no edge of a unit, or it is so already
export function unitComposedSpecGet(state, stateBegun, pos, word) {
  const spec = word ? unitInsertSpecGet(stateBegun, pos, word) : { changes: [], selection: { anchor: pos } };
  if (!spec) return null;
  const doc = stateBegun.changes(spec.changes).apply(stateBegun.doc);
  const { anchor } = spec.selection;
  if (doc.eq(state.doc)) return state.selection.main.head === anchor ? null : { selection: { anchor } };
  // the smallest change: what is drawn around it stays
  const [now, next] = [state.doc.toString(), doc.toString()];
  const lengthMin = Math.min(now.length, next.length);
  let start = 0;
  while (start < lengthMin && now[start] === next[start]) start += 1;
  let end = 0;
  while (end < lengthMin - start && now[now.length - 1 - end] === next[next.length - 1 - end]) end += 1;
  return { changes: { from: start, to: now.length - end, insert: next.slice(start, next.length - end) }, selection: { anchor } };
}

const unitComposePlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    // the line made and not written on yet: { doc, depth }
    this.room = null;
    // what a composition began with: { state, pos, isUnit (no line was made for it, at an edge) }
    this.begun = null;
    this.timer = 0;
    // heard before the editor and the browser do anything with them
    this.listenerList = [
      ['keydown', (event) => { if (event.keyCode === KEY_CODE_COMPOSE && !event.isComposing && this.isOwn(event)) this.roomMake(); }],
      // (one begun by no key right after another one ended, before that one was read: its own
      // start, the other one is there already)
      ['compositionstart', (event) => {
        if (!this.isOwn(event) || (this.begun && !this.isEnded)) return;
        clearTimeout(this.timer);
        this.isEnded = false;
        this.room = null;
        this.begun = this.begunGet(true);
      }],
      ['compositionend', (event) => {
        if (!this.isOwn(event)) return;
        this.check(event.data ?? '');
        this.isEnded = true;
      }],
      ['keyup', () => { if (this.room) this.check(); }],
      ['blur', () => { if (this.room) this.check(); }],
    ];
    for (const [name, listener] of this.listenerList) view.contentDOM.addEventListener(name, listener, true);
  }

  // another change of the text (another page saved) while a word is composed: the
  // text it began with is no longer the one to go by
  update(update) {
    if (!this.begun || !update.docChanged) return;
    if (update.transactions.some((transaction) => transaction.docChanged && !transaction.isUserEvent('input.type'))) this.begun = null;
  }

  // a document of its own inside this one has its own
  isOwn(event) {
    return event.target?.closest?.('.cm-content') === this.view.contentDOM && !this.view.state.readOnly;
  }

  begunGet(isUnit) {
    const { state } = this.view;
    const { main, ranges } = state.selection;
    if (ranges.length > 1 || !main.empty) return null;
    return { state, pos: main.head, isUnit: isUnit && unitRoomSpecGet(state, main.head) !== null };
  }

  roomMake() {
    const { view } = this;
    const begun = this.begunGet(false);
    const spec = begun && unitRoomSpecGet(begun.state, begun.pos);
    if (!spec) return;
    const depth = undoDepth(begun.state);
    view.dispatch({ ...spec, userEvent: 'input.type', annotations: isolateHistory.of('before'), scrollIntoView: true, filter: false });
    this.room = { doc: view.state.doc, depth };
    this.begun = begun;
    this.isEnded = false;
  }

  // word: what a composition ended with ('': given up); absent: a key began none
  check(word) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      const { view, room, begun } = this;
      if (view.compositionStarted) return;
      this.isEnded = false;
      this.room = null;
      this.begun = null;
      if (room && view.state.doc.eq(room.doc) && undoDepth(view.state) > room.depth) undo(view);
      if (!begun || (word === undefined && !room)) return;
      const spec = begun.isUnit || view.state.doc.eq(begun.state.doc) ? unitComposedSpecGet(view.state, begun.state, begun.pos, begun.isUnit ? word : '') : null;
      if (spec?.changes) view.dispatch({ ...spec, userEvent: 'input.type.compose', filter: false, scrollIntoView: true });
      else if (spec) view.dispatch({ ...spec, userEvent: 'select.canonical' });
    }, COMPOSE_READ_MS);
  }

  destroy() {
    clearTimeout(this.timer);
    for (const [name, listener] of this.listenerList) this.view.contentDOM.removeEventListener(name, listener, true);
  }
});

export const unitComposeExtension = [unitComposePlugin];
