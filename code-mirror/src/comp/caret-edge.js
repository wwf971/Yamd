// Whether the caret of a field can go no further the way an arrow key points,
// so that the key goes on to the next cell; and where it comes in there.

import { caretCanonicalGet, seamChainListBuild } from '../core/caret.js';
import { liveSeamListGet } from '../core/draw.js';

// the places of a text that are one on the screen (beside hidden marks) are one
const placeOf = (view, pos) => caretCanonicalGet(seamChainListBuild(liveSeamListGet(view)), pos);

// key   'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'. with text selected the
// first press is the selection's, to the left and to the right
export function caretEdgeIs(view, key) {
  const { state } = view;
  const { main } = state.selection;
  const { length } = state.doc;
  if (key === 'ArrowLeft') return main.empty && placeOf(view, main.head) === placeOf(view, 0);
  if (key === 'ArrowRight') return main.empty && placeOf(view, main.head) === placeOf(view, length);
  const isUp = key === 'ArrowUp';
  const caret = view.coordsAtPos(main.head);
  const edge = view.coordsAtPos(isUp ? 0 : length, isUp ? 1 : -1);
  if (!caret || !edge) return true;
  // on its first row (its last): a tall thing in the row makes no other of it
  return isUp ? caret.top < edge.bottom - 2 : caret.bottom > edge.top + 2;
}

export const caretXGet = (view) => view.coordsAtPos(view.state.selection.main.head)?.left ?? 0;

// the position for a caret that comes in: 'start' | 'end' | { x, isLastRow }
export function caretPlaceGet(view, at) {
  const { length } = view.state.doc;
  if (at === 'start') return placeOf(view, 0);
  if (at === 'end') return placeOf(view, length);
  const row = view.coordsAtPos(at.isLastRow ? length : 0, at.isLastRow ? -1 : 1);
  const pos = row ? view.posAtCoords({ x: at.x, y: (row.top + row.bottom) / 2 }, false) : null;
  return placeOf(view, pos ?? length);
}

// the same three of a plain input (the name of a folder)
const inputWidthGet = (el, text) => {
  const pen = document.createElement('canvas').getContext('2d');
  pen.font = getComputedStyle(el).font;
  return pen.measureText(text).width;
};
const inputLeftGet = (el) => {
  const { borderLeftWidth, paddingLeft } = getComputedStyle(el);
  return el.getBoundingClientRect().left + parseFloat(borderLeftWidth) + parseFloat(paddingLeft) - el.scrollLeft;
};

export function inputCaretEdgeIs(el, key) {
  if (key === 'ArrowLeft') return el.selectionEnd === 0;
  if (key === 'ArrowRight') return el.selectionStart === el.value.length;
  return true;
}

export const inputCaretXGet = (el) => inputLeftGet(el) + inputWidthGet(el, el.value.slice(0, el.selectionDirection === 'backward' ? el.selectionStart : el.selectionEnd));

export function inputCaretPlaceGet(el, at) {
  const { length } = el.value;
  if (at === 'start') return 0;
  if (at === 'end') return length;
  const left = inputLeftGet(el);
  // whole letters only: an emoji is two units of the text
  const placeList = [...el.value].reduce((list, letter) => [...list, list[list.length - 1] + letter.length], [0]);
  const distanceOf = (place) => Math.abs(left + inputWidthGet(el, el.value.slice(0, place)) - at.x);
  return placeList.reduce((best, place) => (distanceOf(place) < distanceOf(best) ? place : best), 0);
}

// the arrow keys as names, for a component of cells
export const ARROW_NAME_BY_KEY = Object.freeze({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' });

// where the caret comes in, gone on by a key: from the left at the start, from
// the right at the end, from above or below where it was
export const caretAtOf = (name, x) => ({ left: 'end', right: 'start', up: { x, isLastRow: true }, down: { x, isLastRow: false } })[name];
