// What the block kinds share: where a block stands, its lines, the lines of
// a fenced block read as text.

import { syntaxTree } from '@codemirror/language';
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

// The blank line that ends a quote or a list, drawn as nothing. Markdown
// reads a line of text right under a quote or a list as more of it, so a
// blank line has to stand between them and what follows (core/lazy-line.js
// writes one); on the page it is no line of its own: what follows stands
// right under the quote or the list, apart from it by its own look.
// A hidden range from the end of the block's last line over the blank line:
// the caret at its start stays at the end of the block (typed text is the
// block's), Delete there joins what follows to it. Only after a paragraph
// (where the blank line is needed); left shown:
//   - when the block ends with something else (a code block, a table, a
//     component: their own edges, the caret after them, stay as they are)
//   - when no line follows it (the caret stands on it at the end of the text)
//   - before a block of the same kind (two quotes stay two on the page)
//   isSameKindNext(line) -> whether the line after the blank one starts a block of that kind
export function blankAfterPartGet(state, to, isSameKindNext) {
  const { doc } = state;
  const lineLast = doc.lineAt(to);
  if (lineLast.to !== to || lineLast.number + 1 >= doc.lines) return null;
  let isParagraph = false;
  for (let node = syntaxTree(state).resolveInner(to, -1); node; node = node.parent) {
    // a paragraph, or the text of a task (read as one)
    if (node.name === 'Paragraph' || node.name === 'Task') isParagraph = true;
    if (['Blockquote', 'ListItem', 'BulletList', 'OrderedList', 'Document'].includes(node.name)) break;
  }
  if (!isParagraph) return null;
  const lineBlank = doc.line(lineLast.number + 1);
  if (lineBlank.text.trim() !== '') return null;
  if (isSameKindNext(doc.line(lineBlank.number + 1))) return null;
  return part.hide(lineLast.to, lineBlank.to);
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
// false is left out, one of the value true is its name alone
export function fenceInfoWrite({ lang = '', optionByName = {} }) {
  const partList = lang ? [String(lang)] : [];
  for (const [name, value] of Object.entries(optionByName)) {
    if (value === undefined || value === null || value === false) continue;
    if (value === true) partList.push(name);
    else if (/^[^\s"'=]+$/.test(String(value))) partList.push(`${name}=${value}`);
    else partList.push(`${name}="${String(value).replace(/"/g, "'")}"`);
  }
  return partList.join(' ');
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
