// An empty line taken away: by Backspace on the first line of the text, where
// there is nothing above to join it to, by Delete on any, also right above a
// block (a table, a code block), which takes no line into it; and from the
// right-click menu (menu/text-menu.js). Design: code-mirror/doc/context-menu.md

import { EVENT_BLANK_REMOVE } from '../core/blank-keep.js';
import { caretCanonicalGet, seamChainListBuild } from '../core/caret.js';
import { liveSeamListGet } from '../core/draw.js';
import { inLineTextIs } from '../core/in-line-edit.js';
import { drawnIs } from '../core/lazy-line.js';
import { blankLineIs } from '../kind/kind-util.js';

// a line taken out, with one line break: { changes, selection }, or null where it is all there is
export function lineRemoveGet(state, line) {
  if (state.doc.lines === 1) return null;
  const isLast = line.number === state.doc.lines;
  const from = isLast ? line.from - 1 : line.from;
  return { changes: { from, to: isLast ? line.to : line.to + 1 }, selection: { anchor: from } };
}

// a change made, then the caret where it is kept at the place it came to (after
// a bullet, not before it)
export function removeRun(view, spec, userEvent) {
  view.dispatch({ ...spec, userEvent, scrollIntoView: true, filter: false });
  const { head } = view.state.selection.main;
  const anchor = caretCanonicalGet(seamChainListBuild(liveSeamListGet(view)), head, false, true);
  if (anchor !== head) view.dispatch({ selection: { anchor }, userEvent: 'select.canonical' });
}

const blankLineRemove = (isForward) => (view) => {
  const { state } = view;
  const range = state.selection.main;
  if (state.readOnly || !range.empty || state.selection.ranges.length > 1 || !drawnIs(state)) return false;
  const line = state.doc.lineAt(range.head);
  if (line.text.trim() !== '' || (isForward ? line.number === state.doc.lines : line.number !== 1)) return false;
  // spaces beside a block drawn in the line are characters of that line
  if (inLineTextIs(state, line)) return false;
  const spec = lineRemoveGet(state, line);
  if (!spec) return false;
  removeRun(view, spec, EVENT_BLANK_REMOVE);
  return true;
};

export const firstLineRemove = blankLineRemove(false);

// before the keys of hidden text and of blocks, which keep what they hold.
// Backspace held down clears the first line and stops there: what stands under
// it is not taken by the same press, so only a press of its own takes the line
export const lineRemoveKeymap = [
  { any: (view, event) => event.key === 'Backspace' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && firstLineRemove(view) },
  { key: 'Delete', run: blankLineRemove(true) },
];

// whether a line is empty: of a quote, its marks alone
export const lineEmptyIs = (line) => blankLineIs(line.text);
