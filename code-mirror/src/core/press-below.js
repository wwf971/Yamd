// A press below the last line: the caret on the last line, at the place over the
// press, as if the line reached down to it. (CodeMirror would put it at the end of
// the text, wherever the press was.) Moved on with the button held, it selects from
// there. Design: code-mirror/doc/README.md#below-the-last-line
//
//   caretBelowPut(view, event) -> boolean    the same for a press a host was given,
//                                            in the empty room it has under the editor

import { EditorView } from '@codemirror/view';
import { caretCanonicalGet, seamChainListBuild } from './caret.js';
import { liveSeamListGet } from './draw.js';

const textBottomGet = (view) => view.documentTop + view.lineBlockAt(view.state.doc.length).bottom;

// the position on the last row at a place across the page
function lastRowPosGet(view, x) {
  const { length } = view.state.doc;
  const row = view.coordsAtPos(length, -1) || view.coordsAtPos(length, 1);
  const y = row ? (row.top + row.bottom) / 2 : textBottomGet(view) - 4;
  const pos = view.posAtCoords({ x, y }, false) ?? length;
  return caretCanonicalGet(seamChainListBuild(liveSeamListGet(view)), pos, false, true);
}

export function caretBelowPut(view, event) {
  if (event.button !== 0 || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || view.state.readOnly || event.clientY <= textBottomGet(view)) return false;
  event.preventDefault();
  const anchor = lastRowPosGet(view, event.clientX);
  view.focus();
  view.dispatch({ selection: { anchor }, userEvent: 'select.pointer' });
  const move = (next) => {
    if (!next.buttons) return end();
    const head = next.clientY > textBottomGet(view) ? lastRowPosGet(view, next.clientX) : view.posAtCoords({ x: next.clientX, y: next.clientY }, false);
    if (head !== view.state.selection.main.head) view.dispatch({ selection: { anchor, head }, userEvent: 'select.pointer' });
    return undefined;
  };
  const end = () => {
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', end);
  };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', end);
  return true;
}

export const pressBelowExtension = EditorView.domEventHandlers({ mousedown: (event, view) => caretBelowPut(view, event) });
