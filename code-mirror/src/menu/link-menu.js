// The right-click menu of a link: go where it leads, also while the document is edited
// (a plain press there puts the caret into its words); its address copied, changed; the
// link taken away. A link drawn as a thing of its own (a widget of a host's kind) has
// its own entries (menuGet: context-menu.js). Design: code-mirror/doc/context-menu.md

import { liveEventEmit } from '../core/config.js';
import { docPropGet } from '../core/doc-prop.js';
import { textCopy } from '../comp/CopyButton.js';
import { linkAt, linkEditAsk, linkRemove } from '../style/style-command.js';
import { contextMenuFacet } from './context-menu.js';

export const MENU_ICON = Object.freeze({
  open: 'M14 5h5v5M19 5l-8 8M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4',
  copy: 'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1ZM16 5V4a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1',
  edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4',
  unlink: 'm18.8 12.3 1.7-1.7a5 5 0 0 0-7-7l-1.7 1.6M5.2 11.8l-1.7 1.7a5 5 0 0 0 7 7l1.7-1.6M8 2v3M2 8h3M16 22v-3M22 16h-3',
});

const ADDRESS_LENGTH = 60;
const addressShort = (href) => (href.length > ADDRESS_LENGTH ? `${href.slice(0, ADDRESS_LENGTH)}…` : href);

export function linkMenuGet(state, pos, { target } = {}) {
  // (a press beside the words of a link that ends its line is not on it)
  if (target && !target.closest('.lv-link')) return null;
  const run = linkAt(state, pos);
  if (!run) return null;
  const { href, linkKind } = run.link;
  const caretIn = (view) => view.dispatch({ selection: { anchor: Math.min(Math.max(pos, run.contentFrom), run.contentTo) }, userEvent: 'select' });
  const entryList = [
    {
      name: 'linkOpen', label: 'Go to this link', description: addressShort(href), icon: MENU_ICON.open,
      run(view) {
        const answer = liveEventEmit(view.state, 'linkOpen', { href, linkKind, isNewTab: true });
        if (answer === undefined && /^(https?:|mailto:)/i.test(href)) window.open(href, '_blank', 'noopener');
      },
    },
    { name: 'linkCopy', label: 'Copy its address', icon: MENU_ICON.copy, run: () => { void textCopy(href); } },
  ];
  if (!state.readOnly) {
    entryList.push(
      { name: 'linkEdit', label: 'Change its address…', icon: MENU_ICON.edit, run(view) { caretIn(view); view.focus(); linkEditAsk(view); } },
      { name: 'linkRemove', label: 'Remove the link', description: 'Its words stay', icon: MENU_ICON.unlink, run(view) { caretIn(view); linkRemove(view); view.focus(); } },
    );
  }
  return { from: run.from, to: run.to, isPart: true, entryList: docPropGet(state).mode === 'source' ? [] : entryList };
}

export const linkMenuExtension = contextMenuFacet.of(linkMenuGet);
