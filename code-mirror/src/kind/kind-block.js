// The default kinds of whole lines: headings, quotes, rules, code blocks,
// tables, HTML and comments on lines of their own.
// How a kind is written: code-mirror/doc/kind.md

import { kindDefine, part, KIND_LAYER_BLOCK, KIND_LAYER_INLINE, REVEAL_LINE, REVEAL_SOURCE } from '../core/kind.js';
import { blankAfterPartGet, blankBeforePartGet, blockPartBuild, lineListGet, placeStyleGet, unitSourceOpen, CLASS_SYNTAX, dashLineIs, quoteDepthGet, quoteRowEmptyIs } from './kind-util.js';
import { commentCompRead } from '../syntax/comment-comp.js';

const HEADING_NODE_LIST = ['ATXHeading1', 'ATXHeading2', 'ATXHeading3', 'ATXHeading4', 'ATXHeading5', 'ATXHeading6', 'SetextHeading1', 'SetextHeading2'];

// # a heading: its size on its line, its marks never shown (showing them
// would move its text). the opening marks lead the line: the caret stands
// after them, Backspace there takes them away whole and the line is a
// paragraph again; its level is set in the style bar. a "#" with nothing
// after it, not even a space, is not drawn as a heading yet, so typing "#"
// followed by a word does not make the line jump
const kindHeading = kindDefine({
  name: 'heading',
  layer: KIND_LAYER_BLOCK,
  nodeList: HEADING_NODE_LIST,
  read(node, context) {
    const markList = node.node.getChildren('HeaderMark').map((mark) => ({ from: mark.from, to: mark.to }));
    const isSetext = node.name.startsWith('Setext');
    if (!isSetext && markList.length > 0 && markList[0].to === node.to && context.textGet(node.to, node.to + 1) !== ' ') return undefined;
    return { level: Number(node.name.slice(-1)), isSetext, markList, text: context.textGet(node.from, node.to) };
  },
  frame(thing, context) {
    if (thing.data.isSetext) return undefined;
    return { partList: headingMarkRangeListGet(thing, context), contentFrom: undefined, isEmptyKept: true, isLineLead: true };
  },
  draw(thing, context) {
    const { level, isSetext, markList } = thing.data;
    const partList = [part.line(thing.from, thing.to, { class: `lv-heading lv-h${level}` })];
    if (isSetext) {
      for (const mark of markList) partList.push(part.mark(mark.from, mark.to, { class: CLASS_SYNTAX }));
      return partList;
    }
    headingMarkRangeListGet(thing, context).forEach(([from, to], index) => {
      partList.push(index === 0 ? part.hide(from, to, { caret: 'after', isRemovable: true }) : part.hide(from, to));
    });
    return partList;
  },
});

// the marks of an ATX heading as hidden: the opening ones with the space
// after them, the closing ones with the space before them
function headingMarkRangeListGet(thing, context) {
  const { markList } = thing.data;
  return markList.map((mark, index) => {
    if (index === 0) return [mark.from, mark.to + (context.textGet(mark.to, mark.to + 1) === ' ' ? 1 : 0)];
    return [mark.from - (context.textGet(mark.from - 1, mark.from) === ' ' ? 1 : 0), mark.to];
  });
}

// > a quote: a bar beside its lines
const kindQuote = kindDefine({
  name: 'quote',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['Blockquote'],
  read: (node) => ({ nestedList: node.node.getChildren('Blockquote').map((child) => ({ from: child.from, to: child.to })) }),
  draw(thing, context) {
    const style = placeStyleGet({ ...thing.place, quoteDepth: thing.place.quoteDepth + 1 });
    const partList = lineListGet(context.doc, thing.from, thing.to, thing.data.nestedList)
      .map((line) => part.line(line.from, line.from, { class: 'lv-quote-line', attributes: { style } }));
    // the blank line that ends it is no line on the page (kind-util.js)
    const { quoteDepth } = thing.place;
    const blank = blankAfterPartGet(context.state, thing.to, (line) => quoteDepthGet(line.text) > quoteDepth, { emptyIs: quoteRowEmptyIs, quoteDepth });
    if (blank) partList.push(blank);
    return partList;
  },
});

// the > of a quoted line
const kindQuoteMark = kindDefine({
  name: 'quoteMark',
  layer: KIND_LAYER_INLINE,
  nodeList: ['QuoteMark'],
  // never shown: the caret stands after it, Backspace there is the list's
  // and quote's own command (the mark taken away)
  draw(thing, context) {
    const to = thing.to + (context.textGet(thing.to, thing.to + 1) === ' ' ? 1 : 0);
    return [part.hide(thing.from, to, { caret: 'after' })];
  },
});

// --- a rule across the page
// a rule (---): once it is one, a unit on a row of its own (core/unit.js),
// never its dashes: the caret stands before it or after it, what is typed
// there goes to a line of its own, it goes whole. dashes typed at its end
// still lengthen it
const kindRule = kindDefine({
  name: 'rule',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['HorizontalRule'],
  draw(thing, context) {
    const partList = [blockPartBuild(context, thing.from, thing.to, {
      type: 'rule',
      key: 'rule',
      className: 'lv-rule-block',
      isEventOwn: false,
      domBuild() {},
    }).part];
    // the blank line right before the rule is needed in the text after a
    // paragraph (else the dashes would underline it as a heading), and never
    // a line on the page: the rule stands right under what is above it, and
    // Enter at the end of the text above shows the one line it makes
    const blank = blankBeforePartGet(context.state, thing.from, { isAnyAbove: true });
    if (blank) partList.push(blank);
    return partList;
  },
});

// a line of dashes or equal signs on its way to a rule ("-", "--", "=="),
// right under a paragraph after the blank line written for it: that blank
// line is no line on the page either, so the line typed stays where it was
// typed (core/lazy-line.js). drawn as the text it is
const kindDashLine = kindDefine({
  name: 'dashLine',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['Paragraph'],
  read(node, context) {
    // its first line (what follows may go on in the same paragraph)
    return dashLineIs(context.doc.lineAt(node.from).text) ? {} : undefined;
  },
  draw(thing, context) {
    const blank = blankBeforePartGet(context.state, thing.from);
    return { partList: blank ? [blank] : [], isChildSkipped: false };
  },
});

// a table: drawn as a table; a press on a cell opens its source, the caret
// in that cell, in the room the table took
const kindTable = kindDefine({
  name: 'table',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['Table'],
  reveal: REVEAL_SOURCE,
  read: (node, context) => tableRead(node.node, context),
  draw(thing, context) {
    if (context.isRevealed) return { partList: [part.line(thing.from, thing.to, { class: 'lv-table-source' })], isChildSkipped: true };
    const { rowList, alignList, raw } = thing.data;
    // a table takes the line right under it as a row: what follows it is
    // apart from it by a blank line, which the table owns and draws nothing
    // for, so the text after it stands right under it (core/unit.js)
    const { doc } = context;
    const lineLast = doc.lineAt(thing.to);
    const lineAfter = lineLast.number < doc.lines ? doc.line(lineLast.number + 1) : undefined;
    const unitTo = lineAfter && lineAfter.text.trim() === '' ? lineAfter.to : thing.to;
    const built = blockPartBuild(context, thing.from, unitTo, {
      type: 'table',
      key: raw,
      className: 'lv-table',
      isLineAfterTaken: true,
      domBuild(el, view) {
        tableDomBuild(el, rowList, alignList);
        el.addEventListener('mousedown', (event) => {
          const cell = event.target instanceof Element ? event.target.closest('[data-offset]') : null;
          if (!cell || cell === el || view.state.readOnly) return;
          event.preventDefault();
          unitSourceOpen(view, el, ['Table'], (found) => found.from + Number(cell.getAttribute('data-offset')), { isLineAfterTaken: true });
        });
      },
    });
    return { partList: [built.part], isChildSkipped: true };
  },
});

// an HTML block: shown as code
const kindHtmlBlock = kindDefine({
  name: 'htmlBlock',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['HTMLBlock', 'ProcessingInstructionBlock'],
  draw: (thing) => [part.line(thing.from, thing.to, { class: 'lv-html-line' })],
});

// a comment on lines of its own: dimmed while the document is edited, not
// there where it is only read. the marker of a component is the business
// of the component kinds (kind-comp.js), asked before this one
const kindCommentBlock = kindDefine({
  name: 'commentBlock',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['CommentBlock'],
  read: (node, context) => ({ isMarker: Boolean(commentCompRead(context.textGet(node.from, node.to))) }),
  draw(thing, context) {
    if (!context.modeDef.isReadOnly) return [part.line(thing.from, thing.to, { class: 'lv-comment-line' })];
    return [blockPartBuild(context, thing.from, thing.to, hiddenWidgetGet()).part];
  },
});

// [label]: url, the definition of a link: dimmed, not there where the document is only read
const kindLinkReference = kindDefine({
  name: 'linkReference',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['LinkReference'],
  draw(thing, context) {
    if (!context.modeDef.isReadOnly) return [part.line(thing.from, thing.to, { class: 'lv-comment-line' })];
    return [blockPartBuild(context, thing.from, thing.to, hiddenWidgetGet()).part];
  },
});

// a widget that shows nothing: lines that are not part of what is read
export function hiddenWidgetGet() {
  return { type: 'hidden', key: '', className: 'lv-hidden', isEventOwn: false, heightEstimated: 0, domBuild() {} };
}

export const kindListBlock = [kindHeading, kindQuote, kindQuoteMark, kindRule, kindDashLine, kindTable, kindHtmlBlock, kindCommentBlock, kindLinkReference];

// ---- a table read ----

// { raw, alignList, rowList: [{ isHeader, cellList: [{ offset, tokenList }] }] }
// offset: where the cell starts, from the start of the table
function tableRead(table, context) {
  const rowList = [];
  let alignList = [];
  for (let child = table.firstChild; child; child = child.nextSibling) {
    if (child.name === 'TableDelimiter') {
      alignList = context.textGet(child.from, child.to).split('|').map((text) => text.trim()).filter((text) => text !== '')
        .map((text) => (text.startsWith(':') && text.endsWith(':') ? 'center' : text.endsWith(':') ? 'right' : text.startsWith(':') ? 'left' : ''));
      continue;
    }
    if (child.name !== 'TableHeader' && child.name !== 'TableRow') continue;
    const cellList = child.getChildren('TableCell').map((cell) => ({
      offset: cell.from - table.from,
      tokenList: inlineTokenListRead(cell, context),
    }));
    rowList.push({ isHeader: child.name === 'TableHeader', cellList });
  }
  return { raw: context.textGet(table.from, table.to), alignList, rowList };
}

const INLINE_TAG_BY_NODE = { Emphasis: 'em', StrongEmphasis: 'strong', Strikethrough: 's', InlineCode: 'code', Highlight: 'mark', Link: 'a' };

// the inline content of a node as tokens: { text } | { tag, href?, tokenList }.
// marks (**, `, the url of a link) are left out
export function inlineTokenListRead(node, context) {
  const tokenList = [];
  let pos = node.from;
  const textPush = (to) => {
    if (to > pos) tokenList.push({ text: context.textGet(pos, to) });
    pos = to;
  };
  for (let child = node.firstChild; child; child = child.nextSibling) {
    textPush(child.from);
    const tag = INLINE_TAG_BY_NODE[child.name];
    if (tag) {
      const token = { tag, tokenList: inlineTokenListRead(child, context) };
      if (tag === 'a') {
        const url = child.getChild('URL');
        token.href = url ? context.textGet(url.from, url.to) : '';
      }
      tokenList.push(token);
    } else if (child.name === 'Escape') {
      tokenList.push({ text: context.textGet(child.from + 1, child.to) });
    } else if (!/Mark$/.test(child.name) && child.name !== 'URL' && child.name !== 'LinkTitle') {
      tokenList.push({ text: context.textGet(child.from, child.to) });
    }
    pos = child.to;
  }
  textPush(node.to);
  return tokenList;
}

function inlineDomBuild(parent, tokenList) {
  for (const token of tokenList) {
    if (!token.tag) {
      parent.appendChild(document.createTextNode(token.text));
      continue;
    }
    const el = document.createElement(token.tag === 'a' ? 'span' : token.tag);
    if (token.tag === 'a') {
      el.className = 'lv-link';
      el.setAttribute('data-href', token.href);
    }
    inlineDomBuild(el, token.tokenList);
    parent.appendChild(el);
  }
}

function tableDomBuild(el, rowList, alignList) {
  const table = document.createElement('table');
  const head = document.createElement('thead');
  const body = document.createElement('tbody');
  for (const row of rowList) {
    const rowEl = document.createElement('tr');
    row.cellList.forEach((cell, index) => {
      const cellEl = document.createElement(row.isHeader ? 'th' : 'td');
      if (alignList[index]) cellEl.style.textAlign = alignList[index];
      cellEl.setAttribute('data-offset', String(cell.offset));
      inlineDomBuild(cellEl, cell.tokenList);
      rowEl.appendChild(cellEl);
    });
    (row.isHeader ? head : body).appendChild(rowEl);
  }
  table.appendChild(head);
  table.appendChild(body);
  el.appendChild(table);
}
