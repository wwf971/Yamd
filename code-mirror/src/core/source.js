// The source of a thing that is drawn as one unit (a table, a component, a
// formula, a picture), opened to be typed.
// Design: code-mirror/doc/kind.md#the-source-of-a-unit
//
// Such a thing never shows its source because the selection passes over
// it: it is opened by an act on the thing itself (its Source button, a
// press on a cell), and the state keeps which one is open:
//
//   liveSourceField   { from, to, height, nextTop } | null
//                     from, to   the text of the thing, following what is typed
//                     height     the height its lines had while it was drawn
//                     nextTop    where what follows it stood (from the top of
//                                the content), to check that it stays there
//
// The source is closed when the caret leaves it, when the editor loses the
// focus, and by Escape.
//
// Opening and closing a source moves nothing (the geometry lock,
// liveLockPlugin): the lines of the open source take exactly the room the
// drawn thing took. THIS MUST HOLD (code-mirror/doc/README.md#nothing-moves-when-an-edit-opens):
// a page that jumps when a thing is opened is the editor broken, however
// small the jump. The plugin checks it each time a source opens and says so
// in the console (console.error) when what follows has moved: a change that
// makes it speak is not done. Source that needs more room goes on downward over what
// follows, above it, and is covered again when the source is closed; source
// that needs less leaves the room as it was. What is typed may change the
// thing, and the thing drawn again takes the room of its new content: that
// is the document changing, not the editing.

import { StateEffect, StateField } from '@codemirror/state';
import { keymap, ViewPlugin } from '@codemirror/view';
import { liveFocusSet } from './doc-prop.js';

export const liveSourceOpen = StateEffect.define();
export const liveSourceClose = StateEffect.define();

export const liveSourceField = StateField.define({
  create: () => null,
  update(value, transaction) {
    let valueNext = value;
    for (const effect of transaction.effects) {
      if (effect.is(liveSourceOpen)) valueNext = effect.value;
      else if (effect.is(liveSourceClose)) valueNext = null;
      else if (effect.is(liveFocusSet) && effect.value !== true) valueNext = null;
    }
    if (!valueNext) return null;
    if (valueNext === value && transaction.docChanged) {
      // what is typed at either end of the source belongs to it
      valueNext = { ...valueNext, from: transaction.changes.mapPos(valueNext.from, -1), to: transaction.changes.mapPos(valueNext.to, 1) };
    }
    const { head } = transaction.state.selection.main;
    if (head < valueNext.from || head > valueNext.to) return null;
    return valueNext;
  },
});

export function liveSourceGet(state) {
  return state.field(liveSourceField, false) || null;
}

// whether a thing is the one whose source is open, or holds it (an element
// stays open while the source of something among its children is typed)
export function liveSourceIs(state, from, to) {
  const source = liveSourceGet(state);
  if (!source) return false;
  return from === source.from || (from < source.from && to >= source.to);
}

// the source of the thing drawn in an element opened, the caret put at anchor
//   el         the element of its widget
//   from, to   the text of the thing
export function liveSourceOpenAt(view, el, { from, to, anchor }) {
  if (view.state.readOnly) return false;
  // what the thing took of the page: the line it stands in, or its own box
  // when it stands in place of whole lines
  const lineEl = el.closest('.cm-line');
  const box = lineEl && lineEl.parentElement === view.contentDOM ? lineEl : el;
  const { height } = box.getBoundingClientRect();
  // what follows the thing, and where it stands: it stays there
  const nextEl = box.parentElement === view.contentDOM ? box.nextElementSibling : null;
  const nextTop = nextEl ? nextEl.getBoundingClientRect().top - view.contentDOM.getBoundingClientRect().top : null;
  view.dispatch({
    selection: { anchor: Math.max(from, Math.min(anchor ?? from, to)) },
    effects: liveSourceOpen.of({ from, to, height, nextTop }),
    scrollIntoView: false,
  });
  view.focus();
  return true;
}

// Escape closes an open source: the caret goes to its end, and the thing is drawn
const liveSourceKeymap = keymap.of([
  {
    key: 'Escape',
    run(view) {
      const source = liveSourceGet(view.state);
      if (!source) return false;
      view.dispatch({ selection: { anchor: source.to }, effects: liveSourceClose.of(null) });
      return true;
    },
  },
  { key: 'ArrowDown', run: (view) => sourceLineMove(view, 1) },
  { key: 'ArrowUp', run: (view) => sourceLineMove(view, -1) },
]);

// ---- the geometry lock ----

// the line elements on screen, by the position their line starts at
function lineElMapGet(view) {
  const elByFrom = new Map();
  for (const el of view.contentDOM.children) {
    if (!el.classList.contains('cm-line')) continue;
    try {
      elByFrom.set(view.posAtDOM(el), el);
    } catch (error) {
      // an element the editor is about to take away
    }
  }
  return elByFrom;
}

const lockStyleClear = (el) => {
  el.classList.remove('lv-lock-line', 'lv-lock-over');
  el.style.removeProperty('--lv-lock-height');
  for (const name of ['height', 'transform', 'paddingTop', 'paddingBottom', 'borderBottomWidth', 'borderBottomStyle', 'borderBottomColor', 'boxSizing']) el.style[name] = '';
  delete el.lvLock;
};

// The lines of the open source are kept to the room the drawn thing took,
// by styles written onto the line elements after every layout:
//
//   source shorter    the last line gets a transparent border below it, as
//                     tall as what is missing
//   source taller     the lines beyond the room take no room: the line the
//                     room ends in is cut to what is left of it, the lines
//                     after it get the height 0, each moved down to where
//                     it stands. they are painted above what follows, on
//                     the ground of the page (--lv-bg).
//
// Every line element keeps the height it takes in the flow as the height of
// its box, so the editor measures what is there; a press and the arrow keys
// find a line that takes no room by where it is painted.
export const liveLockPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.elSet = new Set();
    // the starts of the lines that take less room than they show
    this.cutFromSet = new Set();
    this.measure = { key: this, read: () => this.read(), write: (measured) => this.write(measured) };
    this.check = { key: 'lv-lock-check', read: () => this.followCheck() };
    view.requestMeasure(this.measure);
  }

  update(update) {
    const isSourceChanged = update.startState.field(liveSourceField, false) !== update.state.field(liveSourceField, false);
    // what is typed may change the thing, and its room with it: the check of a
    // source holds from its opening until the first change of the text
    if (isSourceChanged) {
      this.isTyped = false;
      this.isChecked = false;
    } else if (update.docChanged) {
      this.isTyped = true;
    }
    // a move of the caret may draw the lines of an open source anew (a mark shown), and with them their styles
    const isOpenTouched = this.elSet.size > 0 && update.selectionSet;
    if (isSourceChanged || isOpenTouched || update.docChanged || update.geometryChanged || update.viewportChanged) {
      this.view.requestMeasure(this.measure);
    }
  }

  destroy() {
    for (const el of this.elSet) lockStyleClear(el);
  }

  // the lines of the open source with the height each would have by itself
  read() {
    const { view } = this;
    const source = liveSourceGet(view.state);
    if (!source) return null;
    const { doc } = view.state;
    const numberLast = doc.lineAt(Math.min(source.to, doc.length)).number;
    const lineList = [];
    const elByFrom = lineElMapGet(view);
    for (let number = doc.lineAt(source.from).number; number <= numberLast; number += 1) {
      const { from } = doc.line(number);
      const el = elByFrom.get(from);
      // a source that is not on screen whole is left as it lies
      if (!el) return null;
      const lock = el.lvLock;
      const isCut = el.style.height !== '';
      const padTop = lock && el.style.paddingTop !== '' ? lock.padTop : parseFloat(getComputedStyle(el).paddingTop) || 0;
      const padBottom = lock && el.style.paddingBottom !== '' ? lock.padBottom : parseFloat(getComputedStyle(el).paddingBottom) || 0;
      let height;
      if (isCut) {
        // a cut line says its own height only roughly (whole pixels): the
        // height taken before it was cut is kept while it still fits
        const rough = el.scrollHeight + (el.style.paddingTop !== '' ? padTop + padBottom : 0);
        height = lock && Math.abs(rough - lock.height) <= 1.5 ? lock.height : rough;
      } else {
        height = el.getBoundingClientRect().height - (el.style.borderBottomWidth !== '' && lock ? lock.border : 0);
      }
      lineList.push({ el, from, height, padTop, padBottom });
    }
    return { lineList, height: source.height };
  }

  // once the lock stands (its styles written and nothing more to write),
  // what follows the source must stand where it stood before it was opened
  followCheck() {
    const source = liveSourceGet(this.view.state);
    if (this.isChecked || this.isTyped || !source || source.nextTop === null || source.nextTop === undefined) return;
    const elList = [...this.elSet];
    if (elList.length === 0) return;
    const lineLast = elList.reduce((last, el) => (el.compareDocumentPosition(last) & Node.DOCUMENT_POSITION_FOLLOWING ? last : el));
    const nextEl = lineLast.nextElementSibling;
    if (!nextEl) return;
    this.isChecked = true;
    const nextTop = nextEl.getBoundingClientRect().top - this.view.contentDOM.getBoundingClientRect().top;
    if (Math.abs(nextTop - source.nextTop) > 1.5) {
      console.error(`[live-editor] opening the source at ${source.from}-${source.to} moved what follows it by ${(nextTop - source.nextTop).toFixed(1)}px: `
        + 'the source must take the room the thing took (core/source.js, the geometry lock; doc/README.md#nothing-moves-when-an-edit-opens)');
    }
  }

  write(measured) {
    const elSetNext = new Set();
    const cutFromSet = new Set();
    let isChanged = false;
    const styleSet = (el, name, value) => {
      if (el.style[name] === value) return;
      el.style[name] = value;
      isChanged = true;
    };
    if (measured) {
      const room = measured.height;
      const total = measured.lineList.reduce((sum, item) => sum + item.height, 0);
      let top = 0;
      measured.lineList.forEach((item, index) => {
        const { el, height, padTop, padBottom } = item;
        elSetNext.add(el);
        el.classList.add('lv-lock-line');
        const isLast = index === measured.lineList.length - 1;
        // the height the line takes in the flow
        // a difference under a pixel is none: nothing is cut or filled for it
        const heightFlow = total > room + 1 ? Math.max(0, Math.min(height, room - top)) : height;
        // a border is as wide as whole pixels of the screen: it is asked for so,
        // and what it is read back as is what was asked for
        const ratio = window.devicePixelRatio || 1;
        const border = isLast && total < room - 1 ? Math.round((room - total) * ratio) / ratio : 0;
        const isCut = heightFlow < height - 0.5;
        // a line cut below its own padding gives the padding up, and its text is moved down by it
        const isPadDropped = isCut && heightFlow < padTop + padBottom;
        const shift = isCut ? Math.max(0, top - room) + (isPadDropped ? padTop : 0) : 0;
        if (isCut) cutFromSet.add(item.from);
        el.lvLock = { padTop, padBottom, border, height };
        // the ground a line is painted on is as tall as the line itself,
        // also where its box is cut; the last line of a source that goes
        // over what follows says so (its edge is drawn)
        const heightText = `${height.toFixed(2)}px`;
        if (el.style.getPropertyValue('--lv-lock-height') !== heightText) el.style.setProperty('--lv-lock-height', heightText);
        el.classList.toggle('lv-lock-over', isLast && total > room + 1);
        styleSet(el, 'boxSizing', isCut ? 'border-box' : '');
        styleSet(el, 'height', isCut ? `${heightFlow.toFixed(2)}px` : '');
        styleSet(el, 'paddingTop', isPadDropped ? '0px' : '');
        styleSet(el, 'paddingBottom', isPadDropped ? '0px' : '');
        styleSet(el, 'transform', shift > 0.5 ? `translateY(${shift.toFixed(2)}px)` : '');
        styleSet(el, 'borderBottomWidth', border > 0 ? `${border}px` : '');
        styleSet(el, 'borderBottomStyle', border > 0 ? 'solid' : '');
        styleSet(el, 'borderBottomColor', border > 0 ? 'transparent' : '');
        top += height;
      });
    }
    for (const el of this.elSet) {
      if (elSetNext.has(el)) continue;
      lockStyleClear(el);
      isChanged = true;
    }
    this.elSet = elSetNext;
    this.cutFromSet = cutFromSet;
    // the editor measures the lines again as they are now; once nothing more
    // is written, the lock is checked
    if (isChanged) this.view.requestMeasure();
    else if (measured && !this.isChecked && !this.isTyped) this.view.requestMeasure(this.check);
  }

  // whether the line of a position is one that takes less room than it shows
  lineCutIs(pos) {
    return this.cutFromSet.has(this.view.state.doc.lineAt(pos).from);
  }
}, {
  eventHandlers: {
    // a press on a line painted over what follows: the editor would find
    // the line lying under it, so the place of the press is asked of the
    // browser, which knows what is painted where
    mousedown(event, view) {
      if (event.button !== 0 || !(event.target instanceof Element)) return false;
      const el = event.target.closest('.lv-lock-line');
      if (!el || el.parentElement !== view.contentDOM || el.style.height === '') return false;
      const doc = view.dom.ownerDocument;
      let node;
      let offset;
      if (doc.caretPositionFromPoint) {
        const found = doc.caretPositionFromPoint(event.clientX, event.clientY);
        if (found) ({ offsetNode: node, offset } = found);
      } else if (doc.caretRangeFromPoint) {
        const found = doc.caretRangeFromPoint(event.clientX, event.clientY);
        if (found) ({ startContainer: node, startOffset: offset } = found);
      }
      if (!node || !el.contains(node)) return false;
      const pos = view.posAtDOM(node, offset);
      const anchor = event.shiftKey ? view.state.selection.main.anchor : pos;
      event.preventDefault();
      view.dispatch({ selection: { anchor, head: pos }, userEvent: 'select.pointer' });
      view.focus();
      return true;
    },
  },
});

// Up and Down among the lines of an open source that take less room than
// they show: by lines of the text, since where such a line is painted is not
// where the editor has it. Elsewhere the keys are the editor's own.
function sourceLineMove(view, direction) {
  const source = liveSourceGet(view.state);
  const lock = view.plugin(liveLockPlugin);
  const range = view.state.selection.main;
  if (!source || !lock || !range.empty) return false;
  const { doc } = view.state;
  const line = doc.lineAt(range.head);
  const number = line.number + direction;
  if (number < 1 || number > doc.lines) return false;
  const lineNext = doc.line(number);
  if (lineNext.from > source.to || lineNext.to < source.from) return false;
  if (!lock.lineCutIs(line.from) && !lock.lineCutIs(lineNext.from)) return false;
  view.dispatch({ selection: { anchor: Math.min(lineNext.to, lineNext.from + (range.head - line.from)) }, scrollIntoView: true, userEvent: 'select' });
  return true;
}

export const liveSourceExtension = [liveSourceField, liveSourceKeymap, liveLockPlugin];
