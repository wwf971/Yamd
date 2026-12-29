// A block drawn in the line: what stands on lines of its own in the text (a
// fenced block), drawn as small as a word (its label, its icon), and so in the
// line of the text it stands against.
// Design: code-mirror/doc/kind.md#a-block-in-the-line
//
//   see                        see [js · 1 line] for the rest
//   ```js view=label
//   x                          the lines right against each other, no empty line
//   ```                        between: one line on the page. the text is what
//   for the rest               Markdown asks for: a fence has lines of its own
//
//   a row of its own           an empty line between them, which is no line on the
//                              page: the block stands right under the text
//
// What it stands against, above it and under it:
//
//   text     a paragraph, the text of a task, a component of a line alone on its
//            line; the line of a marker with nothing after it ("- "); a line
//            being typed: spaces, a marker alone
//   unit     another such block: label beside label
//   marker   (above) it is written right after the marker of an item: its text
//   row      anything else: it starts (ends) a row
//
// In a quote it has a row of its own, as it is.

import { syntaxTree } from '@codemirror/language';
import { Annotation, StateEffect, StateField } from '@codemirror/state';
import { compWideIs } from '../comp/comp-define.js';
import { liveConfigFacet } from './config.js';
import { columnGet, leadLengthUntil } from '../kind/column.js';
import { jsxPropsRead, jsxTagScan } from '../syntax/jsx-scan.js';

export const IN_LINE_TEXT = 'text';
export const IN_LINE_UNIT = 'unit';
export const IN_LINE_MARKER = 'marker';
export const IN_LINE_ROW = 'row';

const blankIs = (text) => text.trim() === '';
// a marker being typed, its space not yet there: text still
const MARKER_ALONE = /^(?:[-+*]|\d{1,9}[.)]|#{1,6})$/;
// (the text of a line from the column its item's text starts at: what the marker of
// the item takes is none of it)
const markerAloneIs = (text, pad) => MARKER_ALONE.test(text.slice(leadLengthUntil(text.replace(/[^\t]/g, ' '), pad)));

// ---- line breaks held while a word is composed ----
//
// Around a word being composed the text must not change (core/blank-hold.js): a
// line break is held as one the line goes on over (joined), or as the end of a
// row (apart), and the text is put right once the word is there
// (core/in-line-keep.js). Each is named by its position.

//   isRoom   the line was made for a word that has not begun yet (core/unit-compose.js,
//            which takes it back when none comes)
const HOLD_NONE = Object.freeze({ joined: Object.freeze([]), apart: Object.freeze([]), isRoom: false });

const posListMap = (list, changes) => (list || []).map((pos) => changes.mapPos(pos, 1));
export const inLineHoldAdd = StateEffect.define({ map: (value, changes) => ({ ...value, joined: posListMap(value.joined, changes), apart: posListMap(value.apart, changes) }) });
export const inLineHoldClear = StateEffect.define();

export const inLineHoldField = StateField.define({
  create: () => HOLD_NONE,
  update(value, transaction) {
    let next = value;
    // (only what is composed goes on under it: any other change, undo too, is read as it is)
    if (next !== HOLD_NONE && transaction.docChanged) {
      next = transaction.isUserEvent('input.type.compose') ? { joined: posListMap(next.joined, transaction.changes), apart: posListMap(next.apart, transaction.changes), isRoom: false } : HOLD_NONE;
    }
    for (const effect of transaction.effects) {
      if (effect.is(inLineHoldAdd)) next = { joined: [...next.joined, ...(effect.value.joined || [])], apart: [...next.apart, ...(effect.value.apart || [])], isRoom: effect.value.isRoom === true };
      else if (effect.is(inLineHoldClear)) next = HOLD_NONE;
    }
    return next;
  },
});

export const inLineHoldGet = (state) => state.field(inLineHoldField, false) || HOLD_NONE;
export const inLineHoldIs = (state) => inLineHoldGet(state) !== HOLD_NONE;

// what a change does to the rows, where that is not read from it
// (core/in-line-keep.js): 'joined': the rows it puts against each other are to be
// one; 'apart': what it puts in has rows of its own; 'put': it stands where it goes
// already, also beside a unit (core/unit.js)
export const inLineMeant = Annotation.define();

// ---- read from the tree ----

// the kind of the config that draws a node, when it draws it in the line now
export function inLineNodeIs(node, context) {
  for (const kind of context.config.kindByNode.block?.[node.name] || []) {
    const data = kind.read ? kind.read(node, context) : {};
    if (data) return kind.isInLine?.(data, context) === true;
  }
  return false;
}

// the same, asked of a state
export function inLineNodeOfStateIs(state, node) {
  const { doc } = state;
  const config = state.facet(liveConfigFacet);
  return inLineNodeIs(node, { state, doc, config, textGet: (from, to) => doc.sliceString(from, to), compGet: (name) => config.compByName[name] });
}

const tagCompOf = (node, context) => {
  const tag = node ? jsxTagScan(context.textGet(node.from, node.to), 0) : null;
  const comp = tag && !tag.isIncomplete ? context.compGet(tag.name) : undefined;
  return comp && !comp.form ? { comp, props: jsxPropsRead(tag.propList) } : null;
};

// text of a line, or what is drawn in one: not a component that has a row of its own
function textNodeIs(node, context) {
  if (node.name === 'Task') return true;
  if (node.name !== 'Paragraph' && node.name !== 'JsxBlock') return false;
  const first = node.firstChild;
  const last = node.lastChild;
  if (node.name === 'JsxBlock') {
    const found = tagCompOf(first, context);
    return first?.name === 'JsxSelfTag' && Boolean(found) && found.comp.layout === 'inline' && !compWideIs(found.comp, found.props, context.state)
      && context.doc.lineAt(node.from).number === context.doc.lineAt(node.to).number;
  }
  if (first?.name === 'JsxOpenTag' && first.from === node.from && last?.name === 'JsxCloseTag' && last.to === node.to) {
    const found = tagCompOf(first, context);
    return !found || found.comp.layout === 'inline';
  }
  return true;
}

// the column the text of the item a node stands in starts at (0: in no item),
// or -1 in a quote
function textColumnOf(node, doc) {
  for (let up = node.parent; up; up = up.parent) {
    if (up.name === 'Blockquote') return -1;
    if (up.name !== 'ListItem') continue;
    for (let quote = up.parent; quote; quote = quote.parent) if (quote.name === 'Blockquote') return -1;
    return itemTextColumnOf(up, doc);
  }
  return 0;
}

function itemTextColumnOf(item, doc) {
  const mark = item?.getChild('ListMark');
  if (!mark) return 0;
  const line = doc.lineAt(mark.from);
  let textFrom = mark.to;
  while (textFrom < line.to && /[ \t]/.test(doc.sliceString(textFrom, textFrom + 1))) textFrom += 1;
  return textFrom === line.to ? columnGet(line.text, mark.to - line.from) + 1 : columnGet(line.text, textFrom - line.from);
}

// where a block drawn in the line stands, or null in a quote:
//   openFrom, closeTo   the block; lineFrom, lineTo: its lines
//   from, to            what its widget takes the place of: with the line breaks
//                       (and the indentation after them) it is joined over
//   above, under        what it stands against (above)
//   aboveFrom, underTo  where what it is joined with starts, ends
//   pad                 the column of the text it stands in
//   blankBefore, blankAfter   the empty line that keeps it apart, no line on the
//                       page: [from, to], or null
//   isUnderList         right under a list or a quote, which ends with an empty line
//                       of its own
export function inLinePlaceGet(context, openFrom, closeTo) {
  const { state, doc } = context;
  let node = syntaxTree(state).resolveInner(openFrom, 1);
  while (node.parent && (node.from !== openFrom || node.to < closeTo)) node = node.parent;
  const pad = textColumnOf(node, doc);
  if (pad < 0) return null;
  const hold = inLineHoldGet(state);
  const lineOpen = doc.lineAt(openFrom);
  const lineClose = doc.lineAt(closeTo);
  const place = {
    openFrom, closeTo, lineFrom: lineOpen.from, lineTo: lineClose.to, pad,
    from: openFrom, to: lineClose.to, above: IN_LINE_ROW, under: IN_LINE_ROW, aboveFrom: openFrom, underTo: lineClose.to, blankBefore: null, blankAfter: null, isUnderList: false,
  };
  // the characters of a line before the column of the text it stands in
  const padLength = (line) => leadLengthUntil(line.text, pad);

  const { prevSibling: prev, nextSibling: next } = node;
  if (!blankIs(doc.sliceString(lineOpen.from, openFrom))) place.above = IN_LINE_MARKER;
  else {
    place.from = lineOpen.from + Math.min(padLength(lineOpen), openFrom - lineOpen.from);
    place.isUnderList = /List$|^Blockquote$/.test(prev?.name || '');
    const line = lineOpen.number > 1 ? doc.line(lineOpen.number - 1) : null;
    const prevEndIs = Boolean(line && prev) && prev.to > line.from && prev.to <= line.to;
    let above = IN_LINE_ROW;
    if (!line || hold.apart.includes(line.to)) above = IN_LINE_ROW;
    else if (hold.joined.includes(line.to)) above = IN_LINE_TEXT;
    else if (blankIs(line.text)) {
      // (under a list, a line of spaces as deep as its text is one being written in its item)
      const isOfItem = /List$/.test(prev?.name || '') && columnGet(line.text) >= itemTextColumnOf(prev.lastChild, doc);
      if (line.text.length > padLength(line) && !isOfItem) above = IN_LINE_TEXT;
    } else if (prevEndIs && inLineNodeIs(prev, context)) above = IN_LINE_UNIT;
    else if (prevEndIs && (textNodeIs(prev, context) || prev.name === 'ListMark')) above = IN_LINE_TEXT;
    else if (markerAloneIs(line.text, pad)) above = IN_LINE_TEXT;
    if (above !== IN_LINE_ROW) {
      place.above = above;
      place.from = line.to;
      place.aboveFrom = prevEndIs && prev.name !== 'ListMark' ? prev.from : line.from + padLength(line);
    } else if (line && blankIs(line.text) && line.number > 1 && prev && !hold.apart.includes(line.to)
      && (textNodeIs(prev, context) || markerAloneIs(doc.line(line.number - 1).text, pad))) {
      place.blankBefore = [line.from - 1, line.to];
    }
  }

  const line = lineClose.number < doc.lines ? doc.line(lineClose.number + 1) : null;
  if (!line || hold.apart.includes(lineClose.to)) return place;
  const nextStartIs = Boolean(next) && next.from >= line.from && next.from <= line.to;
  let under = IN_LINE_ROW;
  if (hold.joined.includes(lineClose.to)) under = IN_LINE_TEXT;
  else if (blankIs(line.text)) {
    if (line.text.length > padLength(line)) under = IN_LINE_TEXT;
  } else if (nextStartIs && inLineNodeIs(next, context)) under = IN_LINE_UNIT;
  else if (nextStartIs && textNodeIs(next, context)) under = IN_LINE_TEXT;
  else if (markerAloneIs(line.text, pad)) under = IN_LINE_TEXT;
  place.under = under;
  if (under === IN_LINE_TEXT) {
    place.to = line.from + padLength(line);
    place.underTo = nextStartIs ? next.to : line.to;
  } else if (under === IN_LINE_ROW && blankIs(line.text) && line.number < doc.lines) {
    // (between two such blocks it is the one after the first)
    const isApart = next ? textNodeIs(next, context) || inLineNodeIs(next, context) || markerAloneIs(doc.line(line.number + 1).text, pad) : node.parent?.name === 'Document';
    if (isApart) place.blankAfter = [lineClose.to, line.to];
  }
  return place;
}
