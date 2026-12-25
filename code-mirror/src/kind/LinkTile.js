import { createElement as h } from 'react';
import { CompactIcon, COMPACT_MARK } from '../comp/CompactView.js';

// A link alone in a box (a cell of a grid: core/text-place.js boxAloneIs), where the text is read: a tile that
// fills the box, as a file's icon does. Its mark, the words of the link (what its author called it there), the
// site it leads to under them. A press goes there. Design: code-mirror/doc/kind.md#a-link-alone-in-a-box
//
//   data     { href, words }
//   onEvent  ('linkOpen', { isNewTab })
//
// Written without JSX, so that the kind using it loads in node.

// the site of an address, in a few letters: react.dev; '' for one that names none
export function linkSiteOf(href) {
  try {
    return new URL(String(href)).hostname.replace(/^www\./, '');
  } catch (error) {
    return '';
  }
}

export function LinkTile({ data, onEvent }) {
  const { href, words } = data;
  const site = linkSiteOf(href);
  const name = words || site || href;
  return h(CompactIcon, {
    mark: COMPACT_MARK.link(), name, sub: site, hint: `${name}: press to go there`, className: 'lv-link-tile', src: href,
    onPress: (event) => onEvent('linkOpen', { isNewTab: event.metaKey || event.ctrlKey }),
  });
}
