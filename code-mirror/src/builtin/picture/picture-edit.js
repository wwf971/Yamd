// What is done to a picture, as changes of the text: its display options
// set, it taken away, text typed beside a picture on a row of its own.
// Pure: a state in, a transaction spec out. Design: picture.md
//
//   pictureFind(state, pos) -> Picture | undefined     the picture at a position (in it, or at an end)
//   pictureAlignSpecGet(state, picture, align)          its alignment; left, center and right put
//                                                       it on a row of its own: a line break before
//                                                       it and after it, where text stands beside it
//   pictureSizeSpecGet(state, picture, width, height)   its size (null: as large as it is)
//   pictureRemoveSpecGet(state, picture)                its text taken away
//   pictureSourceSpecGet(state, picture, text)          its Markdown, typed in its Source field, put
//                                                       in its place
//   pictureSrcSpecGet(state, picture, src, name)        its image: another address in it ('': none, the picture
//                                                       stays as a place for one)
//   pictureEmptyAtCaret(state)                          the picture with no image the caret stands beside
//   pictureRowTypedSpecGet(state, pos, text)            text typed right before or after a picture on
//                                                       a row of its own goes to a line of its own
//
// Picture = { from, to, src ('': it has no image), srcFrom, srcTo, altText, altFrom, altTo, alt, align, width, height, isInLink }

import { syntaxTree } from '@codemirror/language';
import { pictureAltRead, pictureAltWrite, pictureIsRow } from './picture-alt.js';

// what leads a line: quote marks, indentation, a list marker; and what a line
// of its own after it starts with to stand in the same place (the marker as
// spaces: the text column of the item)
const LEAD_REGEX = /^((?:[ \t]*>[ \t]?)*)([ \t]*)((?:[-+*]|\d{1,9}[.)])[ \t]+)?/;

export function lineLeadGet(lineText) {
  const match = LEAD_REGEX.exec(lineText);
  const [lead, quote = '', indent = '', marker = ''] = match;
  return { lead, pad: `${quote}${indent}${' '.repeat(marker.length)}` };
}

// the picture an Image node of the tree is (a node: a SyntaxNode)
export function pictureRead(node, state) {
  const markList = node.getChildren('LinkMark');
  const url = node.getChild('URL');
  // "![alt]()": its brackets and its parentheses with nothing in them, a picture with no image
  if (markList.length < (url ? 2 : 4)) return undefined;
  const altFrom = markList[0].to;
  const altTo = markList[1].from;
  const altText = state.doc.sliceString(altFrom, altTo);
  let isInLink = false;
  for (let parent = node.parent; parent; parent = parent.parent) if (parent.name === 'Link') isInLink = true;
  return {
    from: node.from, to: node.to, src: url ? state.doc.sliceString(url.from, url.to) : '', altText, altFrom, altTo, isInLink,
    // what stands between its parentheses: the address, and a title
    srcFrom: markList[2]?.to ?? url.from, srcTo: markList[3]?.from ?? url.to,
    ...pictureAltRead(altText),
  };
}

// the picture at a position: one that holds it, or one it is an end of
export function pictureFind(state, pos) {
  let found;
  syntaxTree(state).iterate({
    from: Math.max(0, pos - 1),
    to: Math.min(state.doc.length, pos + 1),
    enter(node) {
      if (node.name !== 'Image' || node.from > pos || node.to < pos) return undefined;
      // the innermost one (a picture in the alt of a link of a picture: rare, but the nearest)
      found = node.node;
      return undefined;
    },
  });
  return found ? pictureRead(found, state) : undefined;
}

// every picture of a range of a state, in order
export function pictureListGet(state, from = 0, to = state.doc.length) {
  const list = [];
  syntaxTree(state).iterate({
    from,
    to,
    enter(node) {
      if (node.name !== 'Image') return undefined;
      const picture = pictureRead(node.node, state);
      if (picture) list.push(picture);
      return false;
    },
  });
  return list;
}

// what stands on the line of a picture before it (after what leads the line)
// and after it
function besideGet(state, picture) {
  const { doc } = state;
  const line = doc.lineAt(picture.from);
  const { lead, pad } = lineLeadGet(line.text);
  const textFrom = line.from + lead.length;
  return {
    line, pad, textFrom,
    before: picture.from >= textFrom ? doc.sliceString(textFrom, picture.from) : '',
    after: doc.sliceString(picture.to, line.to),
  };
}

const changeListSort = (changeList) => [...changeList].sort((a, b) => a.from - b.from);

// its alignment set: the words of its alt text, and, for a row of its own,
// a line break before it and after it where text stands beside it (in a list
// item at the item's text column: it stays the item's content); spaces alone
// after it are taken away, else they would stand on a row under it. a picture
// inside a link is given no line breaks: they would break the link
export function pictureAlignSpecGet(state, picture, align) {
  const { doc } = state;
  const altText = pictureAltWrite({ alt: picture.alt, align, width: picture.width, height: picture.height, view: picture.view });
  const changeList = [{ from: picture.altFrom, to: picture.altTo, insert: altText }];
  if (pictureIsRow(align) && !picture.isInLink) {
    const { line, pad, textFrom, before, after } = besideGet(state, picture);
    if (before.trim() !== '') {
      let cut = picture.from;
      while (cut > textFrom && /[ \t]/.test(doc.sliceString(cut - 1, cut))) cut -= 1;
      changeList.push({ from: cut, to: picture.from, insert: `\n${pad}` });
    }
    if (after.trim() !== '') {
      let cut = picture.to;
      while (cut < line.to && /[ \t]/.test(doc.sliceString(cut, cut + 1))) cut += 1;
      changeList.push({ from: picture.to, to: cut, insert: `\n${pad}` });
    } else if (after !== '') {
      // spaces left after it would stand on a row of their own under it: they go
      changeList.push({ from: picture.to, to: line.to, insert: '' });
    }
  }
  return { changes: changeListSort(changeList) };
}

// its size set: width, height in px, or null for as large as it is
export function pictureSizeSpecGet(state, picture, width, height = null) {
  const altText = pictureAltWrite({ alt: picture.alt, align: picture.align, width: width || null, height: width ? height : null, view: picture.view });
  return { changes: { from: picture.altFrom, to: picture.altTo, insert: altText } };
}

// its view set: full, label, icon (picture-alt.js); its size is kept for when it is full again
export function pictureViewSpecGet(state, picture, view) {
  const altText = pictureAltWrite({ alt: picture.alt, align: picture.align, width: picture.width, height: picture.height, view });
  return { changes: { from: picture.altFrom, to: picture.altTo, insert: altText } };
}

// its name set: what its alt text says of it. what would end the alt text or
// read as how it is displayed is written as a space
export function pictureNameSpecGet(state, picture, name) {
  const alt = nameAltGet(name);
  if (!alt || alt === picture.alt) return null;
  const altText = pictureAltWrite({ alt, align: picture.align, width: picture.width, height: picture.height, view: picture.view });
  return { changes: { from: picture.altFrom, to: picture.altTo, insert: altText } };
}

// a name as an alt text may hold it, an address as it may stand between the parentheses
export const nameAltGet = (name) => String(name ?? '').replace(/[[\]|\\\r\n]/g, ' ').replace(/\s+/g, ' ').trim();
export const srcWrite = (src) => (/[\s()<>]/.test(src) ? `<${src.replace(/[<>]/g, (char) => encodeURIComponent(char))}>` : src);

// its image: the address of another, or '' for none: the picture stays, as it is displayed,
// a place for one. name: what it is called when it was called nothing
export function pictureSrcSpecGet(state, picture, src, name = '') {
  const changeList = [{ from: picture.srcFrom, to: picture.srcTo, insert: srcWrite(String(src ?? '')) }];
  if (src && picture.alt.trim() === '' && nameAltGet(name)) {
    const { align, width, height, view } = picture;
    changeList.unshift({ from: picture.altFrom, to: picture.altTo, insert: pictureAltWrite({ alt: nameAltGet(name), align, width, height, view }) });
  }
  return { changes: changeList };
}

// the picture with no image the caret stands right beside, or that is selected whole
export function pictureEmptyAtCaret(state) {
  const { from, to, empty } = state.selection.main;
  return pictureListGet(state, Math.max(0, from - 1), Math.min(state.doc.length, to + 1))
    .find((picture) => picture.src === '' && (empty ? picture.from === from || picture.to === from : picture.from === from && picture.to === to));
}

// its Markdown typed in its Source field, put in its place (nothing when it is the same)
export function pictureSourceSpecGet(state, picture, text) {
  const insert = String(text ?? '');
  if (state.doc.sliceString(picture.from, picture.to) === insert) return null;
  return { changes: { from: picture.from, to: picture.to, insert } };
}

// its text taken away. alone on a line that is no list item, the line goes
// with it; between two spaces, one of them goes too
export function pictureRemoveSpecGet(state, picture) {
  const { doc } = state;
  const { line, before, after } = besideGet(state, picture);
  const isMarked = LEAD_REGEX.exec(line.text)[3] !== undefined;
  if (before.trim() === '' && after.trim() === '' && !isMarked && !/>/.test(line.text.slice(0, picture.from - line.from))) {
    if (line.to < doc.length) return { changes: { from: line.from, to: line.to + 1 }, selection: { anchor: line.from } };
    if (line.from > 0) return { changes: { from: line.from - 1, to: line.to }, selection: { anchor: line.from - 1 } };
    return { changes: { from: line.from, to: line.to }, selection: { anchor: line.from } };
  }
  const isSpaceBefore = picture.from > line.from && doc.sliceString(picture.from - 1, picture.from) === ' ';
  const isSpaceAfter = doc.sliceString(picture.to, picture.to + 1) === ' ';
  const to = isSpaceBefore && isSpaceAfter ? picture.to + 1 : picture.to;
  return { changes: { from: picture.from, to }, selection: { anchor: picture.from } };
}

// text typed right after a picture on a row of its own goes to a line of its
// own under it; typed right before it, to a line of its own above it. null:
// the position is no edge of such a picture, or the text is a line of its own
export function pictureRowTypedSpecGet(state, pos, text) {
  const picture = pictureFind(state, pos);
  if (!picture || !pictureIsRow(picture.align) || picture.isInLink) return null;
  const { pad } = lineLeadGet(state.doc.lineAt(picture.from).text);
  if (pos === picture.to && !text.startsWith('\n')) {
    const insert = `\n${pad}${text}`;
    return { changes: { from: pos, insert }, selection: { anchor: pos + insert.length } };
  }
  if (pos === picture.from && !/\n[ \t]*$/.test(text)) {
    const insert = `${text}\n${pad}`;
    return { changes: { from: pos, insert }, selection: { anchor: pos + text.length } };
  }
  return null;
}
