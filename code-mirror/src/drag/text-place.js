// The text as a place things are dragged out of and into: how a thing that
// stands in a line is taken out of its line, and put into another. Pure: each
// answers a change of the text, nothing is written.
// Design: code-mirror/doc/drag.md#the-text

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { unitInsertSpecGet, unitRemoveChangeGet } from '../core/unit.js';
import { IN_LINE_MARKER, IN_LINE_TEXT, IN_LINE_UNIT } from '../core/in-line.js';
import { inLineRemoveChangeGet } from '../core/in-line-edit.js';
import { leadColumnGet, leadCut } from '../kind/column.js';
import { listItemRead } from '../kind/kind-list.js';
import { itemAt, itemRemovalChangesGet } from '../list/block-drag.js';
import { listItemNodeAt, listRenumberChangesGet } from '../list/list-command.js';

const ITEM_LEAD = /^[ \t]*(?:[-+*]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?$/;

// what is content: nothing of a line is put into it
const CONTENT_NODE_SET = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'URL', 'Link', 'Image', 'JsxOpenTag', 'JsxSelfTag', 'JsxCloseTag', 'MdxExpression', 'MdxFlowExpression', 'MdxEsm', 'InlineMath', 'BlockMath', 'HTMLBlock', 'HTMLTag', 'Comment', 'CommentBlock', 'Frontmatter', 'Table']);

export function textContentIs(state, pos) {
  const tree = ensureSyntaxTree(state, state.doc.length, 100) || syntaxTree(state);
  for (let node = tree.resolveInner(pos, -1); node; node = node.parent) {
    if (CONTENT_NODE_SET.has(node.name) && node.from < pos && node.to > pos) return true;
  }
  return false;
}

// a thing of a line taken out of it: the change. alone on its line, the line
// goes with it; alone in a list item, the item does (as its grip would take
// it); else the space that stood beside it goes, so none is left double
//   isItem: an item went, the numbers of its list are to be counted again
export function textTakeGet(state, from, to) {
  const { doc } = state;
  const lineFirst = doc.lineAt(from);
  const lineLast = doc.lineAt(to);
  const before = doc.sliceString(lineFirst.from, from);
  const after = doc.sliceString(to, lineLast.to);
  if (after.trim() === '') {
    if (before.trim() === '') return { ...unitRemoveChangeGet(state, { from, to: lineLast.to }), isItem: false };
    if (ITEM_LEAD.test(before)) {
      const item = listItemNodeAt(state, from);
      const isAlone = item && doc.lineAt(item.from).number === lineFirst.number && doc.sliceString(lineLast.to, Math.max(lineLast.to, item.to)).trim() === '';
      if (isAlone) return lineLast.to < doc.length ? { from: lineFirst.from, to: lineLast.to + 1, isItem: true } : { from: Math.max(0, lineFirst.from - 1), to: lineLast.to, isItem: true };
    }
  }
  if (/[ \t]$/.test(before) && before.trim() !== '' && !ITEM_LEAD.test(before) && (after === '' || /^[ \t]/.test(after))) return { from: from - 1, to, isItem: false };
  if (/^[ \t]/.test(after) && (before.trim() === '' || ITEM_LEAD.test(before))) return { from, to: to + 1, isItem: false };
  return { from, to, isItem: false };
}

// a block drawn in the line of what it stands against (core/in-line.js) taken out
// of the text: { piece: its text, its indentation taken off, take }. what stood
// beside it is one line then, with no space left double; alone in an item, the
// item goes
export function inLineTakeGet(state, place) {
  const { doc } = state;
  const lineList = doc.sliceString(place.openFrom, place.closeTo).split('\n');
  const column = leadColumnGet(doc.lineAt(place.closeTo).text);
  const text = lineList.map((line, index) => (index === 0 ? line : leadCut(line, column))).join('\n');
  const isAlone = place.above !== IN_LINE_TEXT && place.above !== IN_LINE_UNIT && place.under !== IN_LINE_TEXT;
  if (isAlone && place.above === IN_LINE_MARKER) return { text, take: textTakeGet(state, place.openFrom, place.closeTo) };
  const change = inLineRemoveChangeGet(state, place);
  const isSpaceDouble = !isAlone && /[ \t]/.test(doc.sliceString(change.from - 1, change.from)) && /^[ \t\n]?$/.test(doc.sliceString(change.to, change.to + 1));
  return { text, take: { from: change.from - (isSpaceDouble ? 1 : 0), to: change.to, isItem: false } };
}

// a fenced block put into the line at a position: on lines of its own there, right
// against what stands before it and after it: { from, to, insert, caret }
//   to   the end of what it takes the place of (absent: nothing)
export function inLinePutGet(state, pos, text, { isLineNew = false, to = pos } = {}) {
  const { doc } = state;
  if (isLineNew) return textPutGet(state, pos, text, { isLineNew });
  const beside = to === pos ? unitInsertSpecGet(state, pos, text) : null;
  const pad = ' '.repeat(inLinePadGet(state, pos));
  const indented = text.split('\n').map((line, index) => (index === 0 || line === '' ? line : pad + line)).join('\n');
  if (beside?.changes) {
    const insert = beside.changes.insert.replace(text, () => indented);
    return { from: beside.changes.from, to: beside.changes.from, insert, caret: insert.length };
  }
  const line = doc.lineAt(pos);
  const before = doc.sliceString(line.from, pos);
  const isTextBefore = before.trim() !== '' && !ITEM_LEAD.test(before);
  const isTextAfter = doc.sliceString(to, doc.lineAt(to).to).trim() !== '';
  const insert = `${isTextBefore ? `\n${pad}` : ''}${indented}${isTextAfter ? `\n${pad}` : ''}`;
  return { from: pos, to, insert, caret: insert.length };
}

// the column of the text a position stands in: of its item, or 0
function inLinePadGet(state, pos) {
  const item = listItemNodeAt(state, pos);
  return item ? listItemRead(item, { doc: state.doc })?.textCol ?? 0 : 0;
}

// a letter of a script written without spaces between its words: what is put
// beside it needs none
const WIDE = /[\u3000-\u30ff\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/;
const spaceNeededIs = (char, isAfter) => char !== '' && !/\s/.test(char) && !WIDE.test(char) && !(isAfter ? /[),.;:!?\]}]/ : /[([{]/).test(char);

// a thing of a line put at a position: { from, to, insert, caret } (caret:
// where the caret stands in what is inserted, after the thing). beside a unit
// on lines of its own (a table) it goes on a line of its own
//   isLineNew   on a new line after the last one
export function textPutGet(state, pos, text, { isLineNew = false } = {}) {
  const { doc } = state;
  if (isLineNew) {
    const lead = doc.lineAt(doc.length).text.trim() === '' ? '' : '\n\n';
    return { from: doc.length, to: doc.length, insert: `${lead}${text}`, caret: lead.length + text.length };
  }
  const beside = unitInsertSpecGet(state, pos, text);
  if (beside?.changes) return { from: beside.changes.from, to: beside.changes.to ?? beside.changes.from, insert: beside.changes.insert, caret: beside.selection.anchor - beside.changes.from };
  const line = doc.lineAt(pos);
  const lead = spaceNeededIs(doc.sliceString(Math.max(line.from, pos - 1), pos), false) ? ' ' : '';
  const tail = spaceNeededIs(doc.sliceString(pos, Math.min(line.to, pos + 1)), true) ? ' ' : '';
  return { from: pos, to: pos, insert: `${lead}${text}${tail}`, caret: lead.length + text.length };
}

// a thing taken out of the text and put somewhere else in it, as one change:
// a ChangeSet. both are said as the text stands before it; the numbers of a
// list an item left are counted again
//   take   { from, to, insert? }, with isItem: the lines of an item of a list
//   put    { from, to, insert }, or null
export function changesJoin(state, take, put) {
  const item = take?.isItem ? itemAt(state, take.from + /^[ \t\n]*/.exec(state.doc.sliceString(take.from, take.to))[0].length) : null;
  const taken = item ? itemRemovalChangesGet(state, take, item) : take ? state.changes({ from: take.from, to: take.to, insert: take.insert || '' }) : state.changes([]);
  let changes = put ? taken.compose(state.changes({ from: put.from, to: put.to ?? put.from, insert: put.insert || '' }).map(taken)) : taken;
  if (item) {
    const next = state.update({ changes, filter: false }).state;
    const renumber = listRenumberChangesGet(next, Math.min(changes.mapPos(item.lineFrom, 1), next.doc.length));
    if (!renumber.empty) changes = changes.compose(renumber);
  }
  return changes;
}
