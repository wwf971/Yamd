// A thing dragged, from the press to the drop: the pointer followed, where
// it would go asked and shown, the move written as one change of the text
// (one step of undo). Design: code-mirror/doc/drag.md
//
//   what is dragged    a thing in a line (a link, a file, a picture, any
//                      component of the inline layout), pressed and moved;
//                      a thing a component holds (a row of a folder);
//                      a list item or a block, by its grip (list/block-drag.js,
//                      which asks here for the components it is over)
//   where it goes      into a component that holds things (hold.js), or into
//                      the text, at the place the pointer shows

import { ViewPlugin } from '@codemirror/view';
import { liveConfigGet } from '../core/config.js';
import { docPropGet } from '../core/doc-prop.js';
import { liveInLineListGet, liveInlineUnitListGet, liveUnitListGet } from '../core/draw.js';
import { unitBoxGet } from '../core/unit.js';
import { compEditClose, compEditGet } from '../comp/comp-edit.js';
import { compThingFind } from '../kind/kind-comp.js';
import { pieceOfInLine, pieceOfText } from './piece.js';
import { changesJoin, inLinePutGet, inLineTakeGet, textContentIs, textPutGet, textTakeGet } from './text-place.js';
import { dragGhostShow, dropMarkShow, dropZoneAt } from './drop-zone.js';
import { holdMoveGet, holdPutGet, holdTakeGet } from './hold.js';

// a press that moves this far is a drag
const PRESS_MOVE_PX = 5;
const SCROLL_EDGE_PX = 40;
const SCROLL_STEP_PX = 9;

export function dragAllowedIs(view) {
  const { state } = view;
  if (state.readOnly) return false;
  const modeDef = liveConfigGet(state).modeByName?.[docPropGet(state).mode];
  return !modeDef || modeDef.isDrawn !== false;
}

export function scrollParentGet(el) {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) return node;
  }
  return document.scrollingElement || document.documentElement;
}

// the page scrolled while the pointer is near its edges
function edgeScroll(scroller, y) {
  const rect = scroller === document.scrollingElement || scroller === document.documentElement
    ? { top: 0, bottom: window.innerHeight }
    : scroller.getBoundingClientRect();
  if (y < rect.top + SCROLL_EDGE_PX) scroller.scrollTop -= SCROLL_STEP_PX;
  else if (y > rect.bottom - SCROLL_EDGE_PX) scroller.scrollTop += SCROLL_STEP_PX;
}

// ---- where it would go ----

// the component under the pointer that takes things, and where in it:
// { zone, place, mark } | { why } | null (no component there)
//   held       { compEl, key } of a thing a component holds, else null
//   rangeOwn   the range of the text what is dragged stands in: a component
//              inside it takes nothing (a folder dragged onto itself)
export function holdTargetGet(view, { x, y, piece, held = null, rangeOwn = null }) {
  const zone = dropZoneAt(x, y, view);
  if (!zone) return null;
  const isOwn = held?.compEl === zone.compEl;
  if (rangeOwn && !isOwn) {
    const found = compThingFind(view, zone.compEl);
    if (found && found.from >= rangeOwn.from && found.to <= rangeOwn.to) return null;
  }
  const read = zone.placeGet({ x, y, piece, key: isOwn ? held.key : null });
  if (!read) return { why: '' };
  if (read.why) return { why: read.why };
  // asked now, so that what is refused is said before the drop
  const answer = isOwn ? holdMoveGet(view, zone.compEl, held.key, read.place) : holdPutGet(view, zone.compEl, read.place, piece);
  if (!answer || answer.why) return { why: answer?.why || '' };
  return { zone, place: read.place, mark: read.mark, isOwn, compFrom: answer.found.from };
}

// the place of the text under the pointer: { pos, isLineNew, mark } | { why } | null
export function textTargetGet(view, { x, y, rangeOwn = null }) {
  const { state } = view;
  const rect = view.contentDOM.getBoundingClientRect();
  const { doc } = state;
  const bottom = view.lineBlockAt(doc.length).bottom + view.documentTop;
  if (x < rect.left - 24 || x > rect.right + 24 || y < rect.top - 12 || y > Math.max(rect.bottom, bottom) + 90) return null;
  const under = document.elementFromPoint(x, y);
  if (under && !view.dom.contains(under) && !under.contains(view.dom)) return null;
  const style = getComputedStyle(view.contentDOM);
  const left = rect.left + (parseFloat(style.paddingLeft) || 0);
  const width = rect.width - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
  if (y > bottom + 2 && doc.lineAt(doc.length).text.trim() !== '') {
    if (rangeOwn && rangeOwn.to >= doc.length && doc.sliceString(doc.lineAt(rangeOwn.from).from, rangeOwn.from).trim() === '') return null;
    return { pos: doc.length, isLineNew: true, mark: { type: 'line', left, top: bottom + 3, width } };
  }
  const pos = view.posAtCoords({ x, y }, false);
  if (pos === null || (rangeOwn && pos >= rangeOwn.from && pos <= rangeOwn.to)) return null;
  // beside a unit on lines of its own: on a line above it or under it
  const unit = liveUnitListGet(state).find((one) => pos >= one.from && pos <= one.to);
  if (unit) {
    const box = unitBoxGet(view, unit);
    if (!box) return null;
    const isBefore = y < (box.top + box.bottom) / 2;
    return { pos: isBefore ? unit.from : unit.to, isLineNew: false, mark: { type: 'line', left: box.left, top: isBefore ? box.top - 2 : box.bottom + 2, width: Math.max(60, box.right - box.left) } };
  }
  if (textContentIs(state, pos)) return { why: '' };
  const coords = view.coordsAtPos(pos, 1) || view.coordsAtPos(pos, -1);
  if (!coords) return null;
  return { pos, isLineNew: false, mark: { type: 'caret', left: coords.left - 1, top: coords.top, height: Math.max(14, coords.bottom - coords.top) } };
}

// ---- the move, written ----

// a thing put into a component: the spec of the one change it is
//   takeChange   { from, to, insert?, isItem? }: what takes it out of where it was
//   held         it is a thing a component holds
export function holdDropSpecGet(view, target, { piece, held = null, takeChange = null }) {
  const { state } = view;
  const { compEl } = target.zone;
  if (target.isOwn) {
    const moved = holdMoveGet(view, compEl, held.key, target.place)?.change;
    const changes = moved ? state.changes(moved) : null;
    return !changes || changes.empty ? null : { changes };
  }
  const take = held ? holdTakeGet(view, held.compEl, held.key)?.change : takeChange;
  const put = holdPutGet(view, compEl, target.place, piece)?.change;
  return take && put ? { changes: changesJoin(state, take, put) } : null;
}

function textDropSpecGet(view, target, { piece, held, takeChange }) {
  const { state } = view;
  const take = held ? holdTakeGet(view, held.compEl, held.key)?.change : takeChange;
  if (!take) return null;
  const text = piece.blockText ?? piece.text;
  const put = (piece.blockText ? inLinePutGet : textPutGet)(state, target.pos, text, { isLineNew: target.isLineNew });
  // put where the space or the line it leaves was: only the thing itself goes
  let takeFitted = take;
  if (put.from > take.from && put.from < take.to) {
    if (held) return null;
    takeFitted = { from: takeChange.ownFrom, to: takeChange.ownTo };
  }
  const changes = changesJoin(state, takeFitted, put);
  if (changes.empty) return null;
  // the caret right after it, wherever it stands now
  const at = changes.mapPos(put.from, -1);
  const doc = changes.apply(state.doc);
  // (of a block its last line: the others have the indentation of their place)
  const end = text.slice(text.lastIndexOf('\n') + 1);
  const start = doc.sliceString(at, Math.min(doc.length, at + put.insert.length + text.length)).indexOf(piece.blockText ? put.insert.trim() : text);
  const length = piece.blockText ? put.insert.trim().length : end.length;
  return { changes, ...(start < 0 ? {} : { selection: { anchor: at + start + length } }) };
}

// ---- the press, the pointer, the drop ----

// a press that may become a drag: onStart(event) when the pointer has moved
// far enough; a press let go before is a press, and nothing was done to it
export function pressDragBegin(event, onStart) {
  const { pointerId, clientX, clientY } = event;
  const end = () => {
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', end, true);
    window.removeEventListener('pointercancel', end, true);
  };
  const move = (moveEvent) => {
    if (moveEvent.pointerId !== pointerId) return;
    if (Math.hypot(moveEvent.clientX - clientX, moveEvent.clientY - clientY) < PRESS_MOVE_PX) return;
    end();
    onStart(moveEvent);
  };
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
}

let sessionNow = null;

// a thing being dragged, until it is dropped, or given up (Escape)
//   source   { piece, el (shown dimmed), rangeOwn, held, takeChange }
export function dragSessionStart(view, source, event) {
  if (sessionNow) return;
  // an edit open on a component is left: the text is what is changed now
  if (compEditGet(view.state)) view.dispatch({ effects: compEditClose.of(null) });
  const scroller = scrollParentGet(view.dom);
  const point = { x: event.clientX, y: event.clientY };
  const { doc } = view.state;
  let target = null;
  let frame = 0;

  const targetRead = () => {
    const ask = { ...point, piece: source.piece, held: source.held, rangeOwn: source.rangeOwn };
    target = holdTargetGet(view, ask) || textTargetGet(view, ask);
    dropMarkShow(target?.mark || null);
    dragGhostShow({ name: source.piece.name, why: target?.why, ...point });
  };
  // every frame: the page scrolls under a pointer that stays, a folder opens under it
  const follow = () => {
    // the text changed under the hand (another page saved, an upload ended): what is dragged is let go
    if (view.state.doc !== doc || !view.dom.isConnected) {
      end(false);
      return;
    }
    edgeScroll(scroller, point.y);
    targetRead();
    frame = requestAnimationFrame(follow);
  };
  const onMove = (moveEvent) => {
    point.x = moveEvent.clientX;
    point.y = moveEvent.clientY;
    moveEvent.preventDefault();
  };
  // the editor must not read the same movement as a selection
  const onMouseMove = (moveEvent) => {
    moveEvent.preventDefault();
    moveEvent.stopImmediatePropagation();
  };
  const onKey = (keyEvent) => {
    if (keyEvent.key !== 'Escape') return;
    keyEvent.preventDefault();
    keyEvent.stopImmediatePropagation();
    end(false);
  };
  const onUp = (upEvent) => {
    point.x = upEvent.clientX;
    point.y = upEvent.clientY;
    targetRead();
    end(true);
  };
  const onCancel = () => end(false);
  // the press that was dragged is no click on what it was pressed on
  const onClick = (clickEvent) => {
    clickEvent.preventDefault();
    clickEvent.stopImmediatePropagation();
  };
  const listenerList = [['pointermove', onMove], ['mousemove', onMouseMove], ['pointerup', onUp], ['pointercancel', onCancel], ['keydown', onKey], ['selectstart', onMouseMove], ['dragstart', onMouseMove]];

  function end(isDropped) {
    if (sessionNow !== end) return;
    sessionNow = null;
    cancelAnimationFrame(frame);
    for (const [name, listener] of listenerList) window.removeEventListener(name, listener, true);
    window.addEventListener('click', onClick, true);
    setTimeout(() => window.removeEventListener('click', onClick, true), 0);
    document.body.classList.remove('lv-dragging');
    source.el?.classList.remove('is-dragged');
    dropMarkShow(null);
    dragGhostShow(null);
    if (!isDropped || !target || target.why !== undefined || !view.dom.isConnected || view.state.doc !== doc) return;
    const spec = target.zone ? holdDropSpecGet(view, target, source) : textDropSpecGet(view, target, source);
    if (!spec) return;
    view.dispatch({ ...spec, userEvent: 'move.drop', filter: false });
    view.focus();
  }

  sessionNow = end;
  for (const [name, listener] of listenerList) window.addEventListener(name, listener, true);
  document.body.classList.add('lv-dragging');
  source.el?.classList.add('is-dragged');
  follow();
}

// a thing a component holds, pressed (config.hold.itemPress)
export function itemDragBegin(view, compEl, key, event) {
  if (event.button !== 0 || !dragAllowedIs(view)) return;
  const el = event.target instanceof Element ? event.target.closest('[data-hold-item]') : null;
  pressDragBegin(event, (moveEvent) => {
    const taken = holdTakeGet(view, compEl, key);
    if (!taken) return;
    dragSessionStart(view, { piece: taken.piece, el, held: { compEl, key }, rangeOwn: null }, moveEvent);
  });
}

// ---- a thing in a line of the text, pressed ----

// what of a thing in a line takes a press for itself: a field, a button, a
// thing it holds, and what it marks so (data-press-own). the name of the thing
// in its bar (data-drag-handle) always drags it
const PRESS_OWN = '[data-press-own], [data-hold-item], input, textarea, select, button, [contenteditable="true"], .lv-comp-bar';

// the thing in a line of this editor's text an element stands in:
// { el, from, to } or null
export function inlineUnitAt(view, target) {
  if (!(target instanceof Element)) return null;
  let el = null;
  // the outermost widget of this text: what a component draws may hold documents of its own
  for (let node = target; node && node !== view.contentDOM; node = node.parentElement) {
    if (node.classList.contains('lv-widget') && node.closest('.cm-content') === view.contentDOM) el = node;
  }
  if (!el) return null;
  const isHandle = Boolean(target.closest('[data-drag-handle]'));
  const own = target.closest(PRESS_OWN);
  if (!isHandle && ((own && el.contains(own)) || el.classList.contains('is-editing'))) return null;
  if (el.hasAttribute('data-unit-inline')) {
    const pos = view.posAtDOM(el);
    const unit = liveInlineUnitListGet(view).find((one) => one.from === pos);
    return unit ? { el, from: unit.from, to: unit.to } : null;
  }
  if (!el.classList.contains('lv-comp-inline')) return null;
  const found = compThingFind(view, el);
  // one that edits itself takes a press as its own (a formula)
  if (!found || found.data.comp.isEditOwn) return null;
  return { el, from: found.from, to: found.to };
}

const unitDragPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.onDown = (event) => {
      // a finger scrolls the page: what it drags, it drags by a grip
      if (event.button !== 0 || event.pointerType === 'touch' || !dragAllowedIs(view)) return;
      if (!inlineUnitAt(view, event.target)) return;
      const { target } = event;
      pressDragBegin(event, (moveEvent) => {
        // read again: the press itself may have changed what is drawn
        const unit = inlineUnitAt(view, target);
        if (!unit) return;
        const { state } = view;
        const place = liveInLineListGet(state).find((one) => one.from === unit.from);
        const { text, take } = place ? inLineTakeGet(state, place) : { text: state.doc.sliceString(unit.from, unit.to), take: textTakeGet(state, unit.from, unit.to) };
        dragSessionStart(view, {
          piece: place ? pieceOfInLine(state, place.openFrom, text) : pieceOfText(text),
          el: unit.el,
          rangeOwn: { from: unit.from, to: unit.to },
          takeChange: { ...take, ownFrom: unit.from, ownTo: unit.to },
          held: null,
        }, moveEvent);
      });
    };
    view.dom.addEventListener('pointerdown', this.onDown);
  }

  destroy() {
    this.view.dom.removeEventListener('pointerdown', this.onDown);
  }
});

export const unitDragExtension = [unitDragPlugin];
