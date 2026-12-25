// The right-click menu of text: a line, a paragraph, a heading, a quote, a list
// element. What is pasted there, and the thing taken away. A block drawn as one
// (a table, a code block, a component) has that in its own bar, and is left
// the menu of the browser. Design: code-mirror/doc/context-menu.md

import { EVENT_BLANK_REMOVE } from '../core/blank-keep.js';
import { caretCanonicalGet, seamChainListBuild } from '../core/caret.js';
import { liveSeamListGet } from '../core/draw.js';
import { drawnIs } from '../core/lazy-line.js';
import { liveOneLineIs } from '../core/one-line.js';
import { dragSourceAt, sourceRemovalGet } from '../list/block-drag.js';
import { listRenumberChangesGet } from '../list/list-command.js';
import { lineEmptyIs, lineRemoveGet, removeRun } from '../list/line-remove.js';
import { contextMenuFacet, contextMenuShow } from './context-menu.js';

const ICON_PASTE = 'M9 4h6v3H9ZM9 5.5H6V20h12V5.5h-3M9 12h6M9 16h4';
const ICON_REMOVE = 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5';

// ---- paste ----

const pasteKeyText = () => (/Mac|iP/.test(globalThis.navigator?.platform || '') ? 'Cmd + V' : 'Ctrl + V');

// what the clipboard holds, pasted as its keys paste it: text, and files (a picture)
async function clipboardRead() {
  const data = new DataTransfer();
  if (!navigator.clipboard.read) {
    data.setData('text/plain', await navigator.clipboard.readText());
    return data;
  }
  for (const item of await navigator.clipboard.read()) {
    for (const type of item.types) {
      const blob = await item.getType(type);
      if (type.startsWith('image/')) data.items.add(new File([blob], `image.${type.slice(6).replace(/\+.*/, '')}`, { type }));
      else data.setData(type, await blob.text());
    }
  }
  return data;
}

function pasteEntryGet(pos) {
  const entry = { name: 'paste', label: 'Paste', description: '', icon: ICON_PASTE };
  const isPossible = Boolean(globalThis.navigator?.clipboard?.read || globalThis.navigator?.clipboard?.readText);
  return {
    ...entry,
    whyDisabled: isPossible ? '' : `This page may paste only by the keys: ${pasteKeyText()}`,
    async run(view, menu) {
      const { doc } = view.state;
      let data;
      try {
        data = await clipboardRead();
      } catch {
        // said where it was asked for
        if (view.state.doc === doc) contextMenuShow(view, { ...menu, entryList: [{ ...entry, whyDisabled: `The browser did not allow it. Press ${pasteKeyText()}` }] });
        return;
      }
      if (view.state.doc !== doc || !view.dom.isConnected) return;
      const anchor = caretCanonicalGet(seamChainListBuild(liveSeamListGet(view)), pos, false, true);
      view.focus();
      view.dispatch({ selection: { anchor }, userEvent: 'select.canonical' });
      view.contentDOM.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    },
  };
}

// ---- take away ----

const removeEntry = (name, label, specGet, description = '', userEvent = 'delete.block') => ({
  name,
  label,
  description,
  icon: ICON_REMOVE,
  isDanger: true,
  run(view) {
    const spec = specGet(view.state);
    if (!spec) return;
    removeRun(view, spec, userEvent);
    view.focus();
  },
});

// a thing with its lines, as it is taken out when it is dragged
function sourceRemoveGet(state, source) {
  let changes = sourceRemovalGet(state, source);
  const anchorGet = () => changes.mapPos(source.lineFrom, 1);
  if (source.item) {
    // the numbers after it counted again
    const next = state.update({ changes, filter: false }).state;
    const renumber = listRenumberChangesGet(next, Math.min(anchorGet(), next.doc.length));
    if (!renumber.empty) changes = changes.compose(renumber);
  }
  return { changes, selection: { anchor: anchorGet() } };
}

const BLOCK_WORD = [[/^\s*#{1,6}(?:\s|$)/, 'heading'], [/^\s*>/, 'quote']];

// what may be taken away at a position: { from, to, entryList } or null
function removeOfferGet(state, pos) {
  const { doc } = state;
  const line = doc.lineAt(pos);
  if (lineEmptyIs(line)) {
    return { from: line.from, to: line.to, entryList: doc.lines > 1 ? [removeEntry('removeLine', 'Delete this empty line', (now) => lineRemoveGet(now, line), '', EVENT_BLANK_REMOVE)] : [] };
  }
  const source = dragSourceAt(state, pos);
  if (!source || (source.kind === 'block' && !source.isText) || source.isAlone) return null;
  const { lineFrom, lineTo } = source;
  const lineCount = doc.lineAt(lineTo).number - doc.lineAt(lineFrom).number + 1;
  const remove = (now) => sourceRemoveGet(now, source);
  if (source.item) {
    return { from: lineFrom, to: lineTo, entryList: [removeEntry('removeItem', 'Delete this list element', remove, lineCount > 1 ? 'With what is under it' : '')] };
  }
  // its line holds a block (a code block shown as a label): one thing with it
  if (source.isInLine) return { from: lineFrom, to: lineTo, entryList: [removeEntry('removeBlock', 'Delete this paragraph', remove, 'With the block in its line')] };
  const word = BLOCK_WORD.find(([pattern]) => pattern.test(doc.lineAt(lineFrom).text))?.[1] || 'paragraph';
  const whole = removeEntry('removeBlock', `Delete this ${word}`, remove, lineCount > 1 ? `All ${lineCount} lines of it` : '');
  // a paragraph of several lines: the line pressed, or all of it
  if (word !== 'paragraph' || lineCount === 1) return { from: lineFrom, to: lineTo, entryList: [whole] };
  return { from: line.from, to: line.to, entryList: [removeEntry('removeLine', 'Delete this line', (now) => lineRemoveGet(now, line)), whole] };
}

export function textMenuGet(state, pos) {
  if (state.readOnly || !drawnIs(state) || liveOneLineIs(state)) return null;
  const offer = removeOfferGet(state, pos);
  return offer && { ...offer, entryList: [pasteEntryGet(pos), ...offer.entryList] };
}

export const textMenuExtension = contextMenuFacet.of(textMenuGet);
