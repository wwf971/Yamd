// What is carried when a thing of a document is dragged: a piece. Whoever
// takes it (a component holding things, the text) knows only this, never
// where it came from. Design: code-mirror/doc/drag.md
//
//   piece   { text, name, icon?, childList?, why? }
//             text        it as it is written in a line: one line of Markdown
//             name        its words, beside the pointer while it is dragged
//             icon        the icon it was given where it was (comp/icon-set.js), for
//                         what shows its things with icons
//             childList   the pieces it holds (the items under a list item)
//             blockText   of a block drawn in the line: its lines, for a place in the text
//             why         it cannot be written in a line: what it is, in words
//                         ("A table takes lines of its own"); text is then ''

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { liveConfigGet } from '../core/config.js';
import { jsxTagScan } from '../syntax/jsx-scan.js';
import { lineTextWordsGet } from '../comp/line-element.js';
import { fenceInfoRead } from '../kind/kind-util.js';

const NAME_LENGTH_MAX = 60;

const nameCut = (text) => (text.length > NAME_LENGTH_MAX ? `${text.slice(0, NAME_LENGTH_MAX - 1).trimEnd()}…` : text);

export function pieceOfText(text) {
  const line = String(text ?? '').replace(/\s*\r?\n\s*/g, ' ').trim();
  return { text: line, name: nameCut(lineTextWordsGet(line)) || 'This' };
}

// what takes lines of its own is called, where it is refused
const BLOCK_WORD = {
  FencedCode: 'A code block', CodeBlock: 'A code block', Table: 'A table', Blockquote: 'A quote', HorizontalRule: 'A divider',
  BlockMath: 'A formula on a row', Frontmatter: 'The properties of the document', MdxEsm: 'An import', MdxFlowExpression: 'An expression', HTMLBlock: 'A block of HTML',
};

const pieceRefused = (word) => ({ text: '', name: word.replace(/^An? /, '').replace(/^\w/, (char) => char.toUpperCase()), why: `${word} takes lines of its own` });

// a block drawn in the line (a code block shown as a label: core/in-line.js): its
// text, on lines of its own, for the text it is put into; what holds things takes
// it no more than any block
//   blockText   its lines
export function pieceOfInLine(state, openFrom, text) {
  let node = (ensureSyntaxTree(state, state.doc.length, 200) || syntaxTree(state)).resolveInner(openFrom, 1);
  while (node.parent && node.name !== 'FencedCode') node = node.parent;
  const { optionByName, lang } = fenceInfoRead(/^[`~]*(.*)/.exec(text)[1]);
  return { ...pieceOfBlock(state, node), name: nameCut(String(optionByName.title || lang || 'Code block')), blockText: text };
}

// a block of the text as a piece: a paragraph, a heading, a component that
// stands in a line. anything else takes lines of its own
function pieceOfBlock(state, node) {
  const source = state.doc.sliceString(node.from, node.to).replace(/\n[ \t>]*/g, ' ').trim();
  if (node.name === 'Paragraph' || node.name === 'Task') return pieceOfText(source);
  if (/^ATXHeading/.test(node.name)) return pieceOfText(source.replace(/^#{1,6}\s+/, '').replace(/\s+#+$/, ''));
  if (/^SetextHeading/.test(node.name)) return pieceOfText(source.replace(/\s+(=+|-+)$/, ''));
  if (node.name === 'JsxBlock') {
    const tag = jsxTagScan(source, 0);
    const comp = tag && !tag.isIncomplete ? liveConfigGet(state).compByName[tag.name] : undefined;
    if (comp && comp.layout !== 'inline') return pieceRefused(`A ${(comp.label || tag.name).toLowerCase()}`);
    const close = node.nextSibling?.name === 'JsxCloseTag' ? node.nextSibling : null;
    return pieceOfText(state.doc.sliceString(node.from, close ? close.to : node.to));
  }
  if (node.name === 'FencedCode' && /^`{3,}\s*(?:mdx?|markdown)\s+(?:\S+\s+)*doc(?:\s|$)/i.test(state.doc.sliceString(node.from, state.doc.lineAt(node.from).to))) return pieceRefused('An MDX block');
  return pieceRefused(BLOCK_WORD[node.name] || 'This');
}

// a list item as a piece: its text, and what it holds under it. more blocks
// than one of its own are pieces under it too, so nothing is lost
function pieceOfItem(state, item) {
  let own = null;
  const childList = [];
  for (let node = item.firstChild; node; node = node.nextSibling) {
    if (node.name === 'ListMark' || node.name === 'JsxCloseTag') continue;
    if (node.name === 'BulletList' || node.name === 'OrderedList') {
      for (let child = node.firstChild; child; child = child.nextSibling) {
        if (child.name !== 'ListItem') continue;
        const piece = pieceOfItem(state, child);
        if (piece.why) return piece;
        childList.push(piece);
      }
      continue;
    }
    const piece = pieceOfBlock(state, node);
    if (piece.why) return piece;
    if (own) childList.push(piece);
    else own = piece;
  }
  return { ...(own || { text: '', name: 'An empty item' }), ...(childList.length > 0 ? { childList } : {}) };
}

// what a grip drags (list/block-drag.js dragSourceAt) as a piece
export function pieceOfDragSource(state, source) {
  const tree = ensureSyntaxTree(state, state.doc.length, 200) || syntaxTree(state);
  const line = state.doc.lineAt(source.item ? source.item.from : source.lineFrom);
  const start = source.item ? source.item.from : line.from + /^[ \t]*/.exec(line.text)[0].length;
  // the outermost block that stands whole in what is dragged: a quote, not its first paragraph
  let block = null;
  for (let node = tree.resolveInner(start, 1); node && node.parent; node = node.parent) {
    if (source.item) {
      if (node.name === 'ListItem') return pieceOfItem(state, node);
    } else if (node.from >= source.lineFrom && node.to <= Math.max(source.lineTo, line.to)) {
      block = node;
    }
  }
  if (!block) return pieceRefused('This');
  // a row of text with a block drawn in its line: more than its first paragraph
  for (let node = block.nextSibling; node && node.from < source.lineTo; node = node.nextSibling) {
    const piece = pieceOfBlock(state, node);
    if (piece.why) return piece;
  }
  return pieceOfBlock(state, block);
}
