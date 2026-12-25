// How a picture is displayed, kept in its own Markdown: in its alt text,
// after "|", as Obsidian writes a width there. So a document stays plain
// text, and a renderer that knows none of it shows the picture as it is.
// Design: picture.md#display-options
//
//   ![a field](asset:curl)                 inline, as large as it is (no wider than its line)
//   ![a field|300](asset:curl)             300 px wide
//   ![a field|300x200](asset:curl)         300 px wide, 200 px high
//   ![a field|center|480](asset:curl)      on a row of its own, centered, 480 px wide
//   ![a field|480]()                       no image in it yet: a place for one, 480 px wide
//   ![a field|label](asset:curl)           its label in the line; a press opens it
//   ![a field|icon](asset:curl)            its icon (a tile with the picture, small); a press opens it
//
// The words after the first "|", in any order: an alignment (inline, left,
// center, right), a size (a width, or WIDTHxHEIGHT), and a view (full, the
// default; label, icon: the compact views every thing shares,
// comp/compact-view.js). A word that is none of them is part of the alt text,
// kept where it stands.

import { VIEW_DEF, VIEW_ICON, VIEW_LABEL } from '../../comp/compact-view.js';

export const PICTURE_ALIGN_INLINE = 'inline';
export const PICTURE_ALIGN_LEFT = 'left';
export const PICTURE_ALIGN_CENTER = 'center';
export const PICTURE_ALIGN_RIGHT = 'right';
export const PICTURE_ALIGN_LIST = Object.freeze([PICTURE_ALIGN_INLINE, PICTURE_ALIGN_LEFT, PICTURE_ALIGN_CENTER, PICTURE_ALIGN_RIGHT]);

// the views of a picture: itself (the default, written by saying nothing), or a compact view
export const PICTURE_VIEW_FULL = 'full';
export const PICTURE_VIEW_LIST = Object.freeze([PICTURE_VIEW_FULL, VIEW_LABEL, VIEW_ICON]);
export const pictureViewList = Object.freeze([
  Object.freeze({ name: PICTURE_VIEW_FULL, label: 'Full', description: 'the picture itself, where it stands' }),
  VIEW_DEF.label,
  VIEW_DEF.icon,
]);

const SIZE_REGEX = /^(\d{1,5})(?:x(\d{1,5}))?$/;

// the alt text of a picture read -> { alt, align, width, height, view }
//   alt      what it says of itself, without the words of how it is displayed
//   align    inline (the default), left, center, right
//   width, height   in px, or null: as large as it is
//   view     full (the default), label, icon
export function pictureAltRead(altText) {
  const partList = String(altText ?? '').split('|');
  const altPartList = [partList[0]];
  let align = PICTURE_ALIGN_INLINE;
  let width = null;
  let height = null;
  let view = PICTURE_VIEW_FULL;
  let isAlignRead = false;
  let isSizeRead = false;
  let isViewRead = false;
  for (const part of partList.slice(1)) {
    const word = part.trim().toLowerCase();
    const size = SIZE_REGEX.exec(word);
    if (!isAlignRead && PICTURE_ALIGN_LIST.includes(word)) {
      align = word;
      isAlignRead = true;
    } else if (!isViewRead && PICTURE_VIEW_LIST.includes(word)) {
      view = word;
      isViewRead = true;
    } else if (!isSizeRead && size && Number(size[1]) > 0) {
      width = Number(size[1]);
      height = size[2] && Number(size[2]) > 0 ? Number(size[2]) : null;
      isSizeRead = true;
    } else {
      altPartList.push(part);
    }
  }
  return { alt: altPartList.join('|'), align, width, height, view };
}

// the alt text of a picture written: the words of how it is displayed after
// what it says of itself; inline, no size and its full view write nothing more
export function pictureAltWrite({ alt = '', align = PICTURE_ALIGN_INLINE, width = null, height = null, view = PICTURE_VIEW_FULL } = {}) {
  const partList = [String(alt ?? '')];
  if (align && align !== PICTURE_ALIGN_INLINE && PICTURE_ALIGN_LIST.includes(align)) partList.push(align);
  if (view && view !== PICTURE_VIEW_FULL && PICTURE_VIEW_LIST.includes(view)) partList.push(view);
  if (width) partList.push(height ? `${Math.round(width)}x${Math.round(height)}` : String(Math.round(width)));
  return partList.join('|');
}

// the Markdown of one picture, as it is typed in its Source field -> { src, alt, align, width,
// height, view } (src '': a picture with no image), or null while it is no picture (a bracket or a parenthesis missing): the picture
// is drawn from what is typed as it is typed, and stays as it was while the text is none
const SOURCE_REGEX = /^\s*!\[((?:[^\]\\]|\\.)*)\]\(\s*(?:(<[^>\n]*>|[^\s()]+)(?:\s+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?)?\s*\)\s*$/;
export function pictureSourceRead(text) {
  const match = SOURCE_REGEX.exec(String(text ?? ''));
  if (!match) return null;
  const src = (match[2] ?? '').replace(/^<(.*)>$/, '$1');
  return { src, ...pictureAltRead(match[1]) };
}

// whether a picture stands on a row of its own
export const pictureIsRow = (align) => align === PICTURE_ALIGN_LEFT || align === PICTURE_ALIGN_CENTER || align === PICTURE_ALIGN_RIGHT;
