// What the block kinds share: where a block stands, its lines, the lines of
// a fenced block read as text.

import { syntaxTree } from '@codemirror/language';
import { blankHoldGet } from '../core/blank-hold.js';
import { inLineNodeOfStateIs, inLinePlaceGet } from '../core/in-line.js';
import { part } from '../core/kind.js';
import { liveSourceOpenAt } from '../core/source.js';

export const CLASS_SYNTAX = 'lv-syntax';

// the style that tells an element where in lists and quotes it stands
// (core/draw.js placeEmptyGet); LiveEditor.css turns it into its left edge:
//   --lv-li-indent   the room of the items it is in: a step for an item of a
//                    bullet list (--lv-li-step), the room of its number for one
//                    of an ordered list (digits × --lv-li-digit + --lv-li-num-pad)
//   --lv-li-own      the room of the marker of the item a line is the first of
// own: the item's own marker, for its lines: { digitCount } (0: a bullet)
export function placeStyleGet(place, own) {
  const isOwnNum = Boolean(own && own.digitCount > 0);
  const depth = (place?.liDepth || 0) + (own ? 1 : 0);
  const num = (place?.liNum || 0) + (isOwnNum ? 1 : 0);
  const digit = (place?.liDigit || 0) + (isOwnNum ? own.digitCount : 0);
  const indent = depth === 0 ? '0px' : `calc(${depth - num} * var(--lv-li-step) + ${num} * var(--lv-li-num-pad) + ${digit} * var(--lv-li-digit))`;
  let style = `--lv-li-depth:${depth};--lv-li-indent:${indent};--lv-quote-depth:${place?.quoteDepth || 0}`;
  if (own) style += `;--lv-li-own:${isOwnNum ? `calc(var(--lv-li-num-pad) + ${own.digitCount} * var(--lv-li-digit))` : 'var(--lv-li-step)'}`;
  return style;
}

// whether a thing in a line stands right against a word: the classes that keep
// the two apart where it shows an edge (LiveEditor.css). a tag beside it is no word
export function besideWordClassGet({ doc }, from, to) {
  const isAfter = from > 0 && /[^\s>]/.test(doc.sliceString(from - 1, from));
  const isBefore = /[^\s<]/.test(doc.sliceString(to, Math.min(doc.length, to + 1)));
  return `${isAfter ? ' is-after-word' : ''}${isBefore ? ' is-before-word' : ''}`;
}

// Lines of a quote: its marks stand before everything on them, so an empty
// line of a quote is its marks alone ("> a", ">", "> b").
const QUOTE_LEAD = /^(?:[ \t]*>)*/;
export const quoteDepthGet = (text) => QUOTE_LEAD.exec(text)[0].replace(/[^>]/g, '').length;
// how long the marks of so many quotes are at the start of a line (0: not all there)
export const quoteLeadLengthGet = (text, depth) => {
  let length = 0;
  for (let round = 0; round < depth; round += 1) {
    const match = /^[ \t]*>/.exec(text.slice(length));
    if (!match) return 0;
    length += match[0].length;
  }
  return length;
};
// a line without the marks of the quotes it stands in
export const quoteStrip = (text) => text.replace(/^(?:[ \t]*>)+ ?/, '');
// an empty line, also one of a quote
export const blankLineIs = (text) => /^[ \t>]*$/.test(text);
// a row of a quote with nothing on it
export const quoteRowEmptyIs = (text) => blankLineIs(text) && text.trim() !== '';
// where a list (or an item) ends: the parser counts the empty rows of a quote
// right after a list in it as more of the list
export function listToGet(doc, from, to) {
  let line = doc.lineAt(to);
  if (!quoteRowEmptyIs(line.text)) return to;
  while (line.from > from && blankLineIs(line.text)) line = doc.line(line.number - 1);
  return Math.max(from, line.to);
}

// The blank line that ends a quote or a list, drawn as nothing. Markdown
// reads a line of text right under a quote or a list as more of it, so a
// blank line has to stand between them and what follows (core/lazy-line.js
// writes one); on the page it is no line of its own: what follows stands
// right under the quote or the list, apart from it by its own look.
// A hidden range from the end of the block's last line over the blank line:
// the caret at its start stays at the end of the block (typed text is the
// block's), Delete there joins what follows to it. Only after text
// (a paragraph needs it; a heading looks no other), or a last line with nothing on it yet (an
// item, a row of a quote): the page is the same before and after its first
// letter. left shown:
//   - when the block ends with something else (a code block, a table, a
//     component: their own edges, the caret after them, stay as they are)
//   - when no line follows it (the caret stands on it at the end of the text)
//   - before a block of the same kind (two quotes stay two on the page)
// The list may stand in a quote: the blank line is one of that quote (">")
//   isSameKindNext(line) -> whether the line after the blank one starts a block of that kind
//   emptyIs(text) -> whether a last line is one of the block with nothing on it yet
//   quoteDepth    how many quotes the block stands in
export function blankAfterPartGet(state, to, isSameKindNext, { emptyIs = null, quoteDepth = 0 } = {}) {
  const { doc } = state;
  const lineLast = doc.lineAt(to);
  // spaces typed at its end are its own
  if (doc.sliceString(to, lineLast.to).trim() !== '' || lineLast.number + 1 >= doc.lines) return null;
  let isParagraph = Boolean(emptyIs?.(lineLast.text));
  for (let node = syntaxTree(state).resolveInner(to, -1); node; node = node.parent) {
    // a paragraph, the text of a task (read as one), a heading: text all
    if (node.name === 'Paragraph' || node.name === 'Task' || node.name.startsWith('ATXHeading')) isParagraph = true;
    // as is a block drawn in the line
    if (node.name === 'FencedCode' && inLineNodeOfStateIs(state, node)) isParagraph = true;
    if (['Blockquote', 'ListItem', 'BulletList', 'OrderedList', 'Document'].includes(node.name)) break;
  }
  if (!isParagraph) return null;
  const lineBlank = doc.line(lineLast.number + 1);
  // an empty row of a quote inside the block, or starting here, is that quote's
  if (!blankLineIs(lineBlank.text) || quoteDepthGet(lineBlank.text) > quoteDepth) return null;
  if (isSameKindNext(doc.line(lineBlank.number + 1))) return null;
  // shown still while a word is composed above it (core/blank-hold.js)
  if (blankHoldGet(state).shown.includes(lineLast.to)) return null;
  return part.hide(lineLast.to, lineBlank.to, { isBlankLine: true });
}

// an item with nothing in it: its marker, a box at most, or what starts
// another block in it that has nothing in it either ("- -", "- 1.", "- >");
// three dashes or stars are a rule
const ITEM_EMPTY = /^\s*(?:[-+*]|\d{1,9}[.)])(?:\s+(?:[-+*]|\d{1,9}[.)]|>))*(?:\s+\[[ xX]\])?\s*$/;
const RULE_LINE = /^\s*(?:(?:-\s*){3,}|(?:\*\s*){3,})$/;
// a line that starts an item with something in it. a marker alone is one being
// typed: what stands above it looks as it did until its first letter
export const itemStartIs = (text) => /^\s*(?:[-+*]|\d{1,9}[.)])(?:\s|$)/.test(quoteStrip(text)) && !itemEmptyIs(text);
export const itemEmptyIs = (text) => ITEM_EMPTY.test(quoteStrip(text)) && !RULE_LINE.test(quoteStrip(text));

// a line of only dashes or only equal signs: a rule, or one on its way to it
export const dashLineIs = (text) => /^[ \t]*(?:-+|=+)[ \t]*$/.test(quoteStrip(text));

// the blank line right before a block, after the last line of a paragraph:
// needed in the text where the block would otherwise be read with the
// paragraph (dashes underlining it as a heading), no line on the page. a
// hidden range from the end of that line over the blank line, or null
//   isAnyAbove   after whatever stands above, an empty line too (a rule: the
//                blank line right before it is never a line on the page, so
//                Enter at the end of the text above it shows one new line)
export function blankBeforePartGet(state, from, { isAnyAbove = false } = {}) {
  const { doc } = state;
  const line = doc.lineAt(from);
  if (line.number < 3) return null;
  const lineBlank = doc.line(line.number - 1);
  const lineText = doc.line(line.number - 2);
  // in a quote, an empty line of that quote
  const isQuoteBlank = blankLineIs(lineBlank.text) && quoteDepthGet(lineBlank.text) === quoteDepthGet(line.text);
  if (lineBlank.text.trim() !== '' && !isQuoteBlank) return null;
  const blankOption = { isBlankLine: true, isBeforeDash: true };
  if (isAnyAbove) return part.hide(lineText.to, lineBlank.to, blankOption);
  // the nearest line with text above: the end of a paragraph. empty lines
  // between it and the blank line are lines the author made since (Enter at
  // the end of the paragraph): the blank line is hidden all the same, so
  // Enter shows the one line it makes
  let lineAbove = lineText;
  while (blankLineIs(lineAbove.text) && lineAbove.number > 1) lineAbove = doc.line(lineAbove.number - 1);
  if (blankLineIs(lineAbove.text)) return null;
  for (let node = syntaxTree(state).resolveInner(lineAbove.to, -1); node; node = node.parent) {
    if (node.name === 'Paragraph') return node.to === lineAbove.to ? part.hide(lineText.to, lineBlank.to, blankOption) : null;
    if (node.name === 'Document') break;
  }
  return null;
}

// a widget in place of a block:
//   on lines of its own      in place of those lines, moved right as deep as
//                            the block stands in lists
//   after something on its   in the line, taking a row of its own: the block of a
//   first line               list item written right after the marker stands
//                            beside the bullet; one after text, under the text
// answers { part, offset }: offset is how far the start of the block is
// from the start of what the widget stands in place of
export function blockPartBuild(context, from, to, widget) {
  const { doc } = context;
  const lineFrom = doc.lineAt(from);
  const lineTo = doc.lineAt(to);
  const isLineStart = doc.sliceString(lineFrom.from, from).trim() === '';
  const toEnd = doc.sliceString(to, lineTo.to).trim() === '' ? lineTo.to : to;
  if (isLineStart) {
    return {
      part: part.block(lineFrom.from, toEnd, {
        ...widget,
        className: `${widget.className || ''} lv-block`,
        style: placeStyleGet(context.place),
      }),
      offset: from - lineFrom.from,
    };
  }
  return {
    part: part.widget(from, toEnd, { ...widget, isRow: true, className: `${widget.className || ''} lv-block lv-block-row` }),
    offset: 0,
  };
}

// the parts of a block drawn in the line of what it stands against
// (core/in-line.js): its widget, and the empty lines that keep it apart. null
// where it has a row of its own (in a quote)
export function inLinePartListBuild(context, from, to, widget) {
  const place = inLinePlaceGet(context, from, to);
  if (!place) return null;
  const partList = [part.widget(place.from, place.to, {
    ...widget,
    className: `${widget.className || ''} lv-comp-inline${besideWordClassGet(context, place.from, place.to)}`,
    attributes: { ...widget.attributes, 'data-unit-inline': '' },
    isUnitInline: true,
    inLine: place,
  })];
  for (const blank of [place.blankBefore, place.blankAfter]) if (blank) partList.push(part.hide(blank[0], blank[1], { isBlankLine: true, isBeforeDash: true }));
  return partList;
}

// the source of the unit drawn in an element opened (core/source.js). its
// node is found again in the text as it is now: the first node of one of the
// names from where the element stands to the end of that line
//   anchorGet({ from, to, node }) -> where the caret goes; default: its start
export function unitSourceOpen(view, el, nodeNameList, anchorGet, { isLineAfterTaken = false } = {}) {
  const { state } = view;
  const pos = view.posAtDOM(el);
  let found;
  syntaxTree(state).iterate({
    from: pos,
    to: state.doc.lineAt(pos).to,
    enter(node) {
      if (found) return false;
      if (!nodeNameList.includes(node.name) || node.from < pos) return undefined;
      found = { from: node.from, to: node.to, node: node.node };
      return false;
    },
  });
  if (!found) return false;
  // a thing that owns the blank line under it (a table) drew it: its source
  // takes it too, so that the room it took holds all of its lines
  let { to } = found;
  if (isLineAfterTaken) {
    const lineLast = state.doc.lineAt(to);
    const lineAfter = lineLast.number < state.doc.lines ? state.doc.line(lineLast.number + 1) : undefined;
    if (lineAfter && lineAfter.text.trim() === '') to = lineAfter.to;
  }
  return liveSourceOpenAt(view, el, { from: found.from, to, anchor: anchorGet ? anchorGet(found) : found.from });
}

// the lines [from, to] touch, without the lines of the ranges left out
// (the lists inside a list item draw their own lines): [{ from, to, text, number }]
export function lineListGet(doc, from, to, excludeList = []) {
  const result = [];
  const excludeLineList = excludeList.map((range) => ({ from: doc.lineAt(range.from).from, to: doc.lineAt(range.to).to }));
  for (let pos = from; pos <= to;) {
    const line = doc.lineAt(pos);
    if (!excludeLineList.some((range) => line.from >= range.from && line.to <= range.to)) result.push(line);
    pos = line.to + 1;
  }
  return result;
}

// The info of a fence: what stands after its opening marks, on their line.
// Its first word is the language (a word with no "="); after it, options, a
// name and a value each, or a name alone:
//
//   ```py view=icon title="a.py" lineNumbers=5
//
//   { lang: 'py', optionByName: { view: 'icon', title: 'a.py', lineNumbers: '5' } }
//
// A value is the text as written, its quotes taken off; a name alone has the
// value true. The options are kept in their order, so writing them back
// (fenceInfoWrite) changes only what was changed.
export function fenceInfoRead(info) {
  const text = String(info ?? '').trim();
  const tokenList = [];
  const pattern = /([^\s=]+)=(?:"([^"]*)"|'([^']*)'|(\S*))|(\S+)/g;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    if (match[1] !== undefined) tokenList.push({ name: match[1], value: match[2] ?? match[3] ?? match[4] ?? '' });
    else tokenList.push({ word: match[5] });
  }
  const lang = tokenList.length > 0 && tokenList[0].word !== undefined ? tokenList[0].word : '';
  const optionByName = {};
  tokenList.forEach((token, index) => {
    if (token.name !== undefined) optionByName[token.name] = token.value;
    else if (index > 0 || lang === '') optionByName[token.word] = true;
  });
  return { lang, optionByName };
}

// the info of a fence written: an option of the value undefined, null or
// false is left out, one of the value true is its name alone. Without a language
// the first word would be read as one: a name alone standing first is written
// name=true
export function fenceInfoWrite({ lang = '', optionByName = {} }) {
  const partList = lang ? [String(lang)] : [];
  for (const [name, value] of Object.entries(optionByName)) {
    if (value === undefined || value === null || value === false) continue;
    if (value === true) partList.push(partList.length === 0 ? `${name}=true` : name);
    else if (/^[^\s"'=]+$/.test(String(value))) partList.push(`${name}=${value}`);
    // a value holding double quotes stands in single ones; one holding both loses the double ones
    else if (String(value).includes('"') && !String(value).includes("'")) partList.push(`${name}='${value}'`);
    else partList.push(`${name}="${String(value).replace(/"/g, "'")}"`);
  }
  return partList.join(' ');
}

// the longest line of a text that would end a fenced block it is the code of: a run of the marks
// of the fence alone on its line (Markdown ends the block at the first such run as long as its
// opening fence, or longer). 0: none. A fence longer than this holds the text whole
export function fenceCloseRunGet(text, mark = '`') {
  const pattern = mark === '~' ? /^[ \t]*(~+)[ \t]*$/ : /^[ \t]*(`+)[ \t]*$/;
  let run = 0;
  for (const line of String(text ?? '').split('\n')) {
    const found = pattern.exec(line);
    if (found && found[1].length > run) run = found[1].length;
  }
  return run;
}

// a change of a range made the smallest: what the old and the new text share
// at their start and their end is left as it is
export function changeShrink(state, change) {
  const old = state.doc.sliceString(change.from, change.to);
  const insert = String(change.insert ?? '');
  let start = 0;
  while (start < old.length && start < insert.length && old[start] === insert[start]) start += 1;
  let end = 0;
  while (end < old.length - start && end < insert.length - start && old[old.length - 1 - end] === insert[insert.length - 1 - end]) end += 1;
  return { from: change.from + start, to: change.to - end, insert: insert.slice(start, insert.length - end) };
}

// a fenced code block read: its fences, its language, and its lines as the
// text they are, the indentation of the block taken off
//   { openFrom, openTo, infoTo, lang, optionByName, closeFrom, closeTo, isClosed,
//     contentFrom, contentTo, indent, raw }
// openTo: the end of its opening marks; infoTo: the end of their line (its
// info stands between the two: fenceInfoRead). contentFrom / contentTo: the
// lines between the fences (contentTo < contentFrom when there is none)
export function fenceRead(node, context) {
  const { doc } = context;
  const markList = node.getChildren('CodeMark');
  if (markList.length === 0) return undefined;
  const open = markList[0];
  const lineOpen = doc.lineAt(open.from);
  const lineLast = doc.lineAt(node.to);
  const close = markList.length > 1 && doc.lineAt(markList[markList.length - 1].from).number > lineOpen.number
    ? markList[markList.length - 1]
    : undefined;
  const info = fenceInfoRead(doc.sliceString(open.to, lineOpen.to));
  const indent = open.from - lineOpen.from;
  const lineContentLast = close ? doc.lineAt(close.from).number - 1 : lineLast.number;
  const lineTextList = [];
  for (let number = lineOpen.number + 1; number <= lineContentLast; number += 1) {
    const { text } = doc.line(number);
    let cut = 0;
    while (cut < indent && cut < text.length && (text[cut] === ' ' || text[cut] === '\t')) cut += 1;
    lineTextList.push(text.slice(cut));
  }
  const hasContent = lineContentLast > lineOpen.number;
  return {
    openFrom: open.from,
    openTo: open.to,
    infoTo: lineOpen.to,
    lang: info.lang,
    optionByName: info.optionByName,
    closeFrom: close?.from,
    closeTo: close?.to,
    isClosed: Boolean(close),
    contentFrom: hasContent ? doc.line(lineOpen.number + 1).from : lineOpen.to,
    contentTo: hasContent ? doc.line(lineContentLast).to : lineOpen.to - 1,
    hasContent,
    indent,
    raw: lineTextList.join('\n'),
  };
}

// the parts of a fenced block shown as code lines:
//   isFenceShown   the fences as written (dimmed); else hidden, the language
//                  as a small label on the first line
export function fenceLinePartListGet(fence, from, to, isFenceShown) {
  const partList = [
    part.line(from, to, { class: 'lv-code-line' }),
    part.line(from, from, { class: 'lv-code-first' }),
    part.line(to, to, { class: 'lv-code-last' }),
  ];
  if (isFenceShown) {
    partList.push(part.mark(fence.openFrom, fence.infoTo, { class: CLASS_SYNTAX }));
    if (fence.isClosed) partList.push(part.mark(fence.closeFrom, fence.closeTo, { class: CLASS_SYNTAX }));
    return partList;
  }
  partList.push(part.hide(fence.openFrom, fence.infoTo));
  if (fence.lang) partList.push(part.widget(fence.infoTo, fence.infoTo, langLabelWidgetGet(fence.lang)));
  if (fence.isClosed) partList.push(part.hide(fence.closeFrom, fence.closeTo));
  return partList;
}

export function langLabelWidgetGet(lang) {
  return {
    type: 'codeLang',
    key: lang,
    className: 'lv-code-lang',
    isEventOwn: false,
    domBuild(el) {
      el.textContent = lang;
    },
  };
}
