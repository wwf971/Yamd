// How a picture is displayed, kept in its own Markdown: in its alt text,
// after "|", as Obsidian writes a width there. So a document stays plain
// text, and a renderer that knows none of it shows the picture as it is.
// Design: picture.md#display-options
//
//   ![a field](asset:curl)                 inline, as large as it is (no wider than its line)
//   ![a field|300](asset:curl)             300 px wide
//   ![a field|300x200](asset:curl)         300 px wide, 200 px high
//   ![a field|center|480](asset:curl)      on a row of its own, centered, 480 px wide
//
// The words after the first "|", in any order: an alignment (inline, left,
// center, right) and a size (a width, or WIDTHxHEIGHT). A word that is
// neither is part of the alt text, kept where it stands.

export const PICTURE_ALIGN_INLINE = 'inline';
export const PICTURE_ALIGN_LEFT = 'left';
export const PICTURE_ALIGN_CENTER = 'center';
export const PICTURE_ALIGN_RIGHT = 'right';
export const PICTURE_ALIGN_LIST = Object.freeze([PICTURE_ALIGN_INLINE, PICTURE_ALIGN_LEFT, PICTURE_ALIGN_CENTER, PICTURE_ALIGN_RIGHT]);

const SIZE_REGEX = /^(\d{1,5})(?:x(\d{1,5}))?$/;

// the alt text of a picture read -> { alt, align, width, height }
//   alt      what it says of itself, without the words of how it is displayed
//   align    inline (the default), left, center, right
//   width, height   in px, or null: as large as it is
export function pictureAltRead(altText) {
  const partList = String(altText ?? '').split('|');
  const altPartList = [partList[0]];
  let align = PICTURE_ALIGN_INLINE;
  let width = null;
  let height = null;
  let isAlignRead = false;
  let isSizeRead = false;
  for (const part of partList.slice(1)) {
    const word = part.trim().toLowerCase();
    const size = SIZE_REGEX.exec(word);
    if (!isAlignRead && PICTURE_ALIGN_LIST.includes(word)) {
      align = word;
      isAlignRead = true;
    } else if (!isSizeRead && size && Number(size[1]) > 0) {
      width = Number(size[1]);
      height = size[2] && Number(size[2]) > 0 ? Number(size[2]) : null;
      isSizeRead = true;
    } else {
      altPartList.push(part);
    }
  }
  return { alt: altPartList.join('|'), align, width, height };
}

// the alt text of a picture written: the words of how it is displayed after
// what it says of itself; inline and no size write nothing more
export function pictureAltWrite({ alt = '', align = PICTURE_ALIGN_INLINE, width = null, height = null } = {}) {
  const partList = [String(alt ?? '')];
  if (align && align !== PICTURE_ALIGN_INLINE && PICTURE_ALIGN_LIST.includes(align)) partList.push(align);
  if (width) partList.push(height ? `${Math.round(width)}x${Math.round(height)}` : String(Math.round(width)));
  return partList.join('|');
}

// whether a picture stands on a row of its own
export const pictureIsRow = (align) => align === PICTURE_ALIGN_LEFT || align === PICTURE_ALIGN_CENTER || align === PICTURE_ALIGN_RIGHT;
