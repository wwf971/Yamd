import { ViewPlugin } from '@codemirror/view';

// All of the code of a block selected (Ctrl + A, Cmd + A) where the document is only read. Such a
// document takes no keys: it never has the focus, and the browser would select the whole page. So
// the key is heard on the page, for the editors on it that are only read. Where the document is
// edited it is a key of the block like any other (code-kind.js codeSelectAll).
// Design: ./code.md#all-of-the-code
//
// The block it is about: the one the person pressed in last (where the selection of the page is);
// with the code of a label open in its panel, that code, pressed or not: the panel closes at a
// press anywhere else.
//
//   codeReadSelectBuild(rangeGet)   the extension of an editor
//     rangeGet(state, from, to) -> { from, to } | null    the code of the block that holds a range

const viewSet = new Set();
const PANEL_SELECTOR = '.lv-code-panel';
const TYPED_SELECTOR = 'input, textarea, select, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]';

const isMac = typeof navigator !== 'undefined' && /Mac|iP(hone|ad|od)/.test(navigator.platform || '');
export const selectAllKeyIs = (event, isMacKey = isMac) => (isMacKey ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey)
  && !event.shiftKey && !event.altKey && String(event.key).toLowerCase() === 'a';

const elementOf = (node) => (node?.nodeType === 1 ? node : node?.parentElement) ?? null;

function keyHandle(event) {
  if (event.defaultPrevented || !selectAllKeyIs(event)) return;
  // something is typed in: the key is its own
  if (event.target instanceof Element && event.target.closest(TYPED_SELECTOR)) return;
  const viewList = [...viewSet].filter(([view]) => view.state.readOnly && view.dom.isConnected);
  const viewOf = (content) => viewList.find(([view]) => view.contentDOM === content);
  const panel = [...document.querySelectorAll(PANEL_SELECTOR)].pop();
  const pressed = viewOf(elementOf(document.getSelection()?.anchorNode)?.closest('.cm-content'));
  const found = panel && !(pressed && panel.contains(pressed[0].dom)) ? viewOf(panel.querySelector('.cm-content')) : pressed;
  if (!found) return;
  const [view, rangeGet] = found;
  const { state } = view;
  const { from, to } = state.selection.main;
  // (the panel holds one block, from its first line on)
  const range = found === pressed ? rangeGet(state, from, to) : rangeGet(state, state.doc.line(Math.min(2, state.doc.lines)).from);
  if (!range) return;
  event.preventDefault();
  // as a press selects: written into the selection of the page though the editor has no focus
  view.dispatch({ selection: { anchor: range.from, head: range.to }, userEvent: 'select.pointer' });
}

export const codeReadSelectBuild = (rangeGet) => ViewPlugin.define((view) => {
  const entry = [view, rangeGet];
  if (viewSet.size === 0) document.addEventListener('keydown', keyHandle);
  viewSet.add(entry);
  return {
    destroy() {
      viewSet.delete(entry);
      if (viewSet.size === 0) document.removeEventListener('keydown', keyHandle);
    },
  };
});
