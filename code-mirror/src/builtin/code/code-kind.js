// The kind of the code block: a fenced block of code (or an indented one),
// drawn as the document's own lines, so it is typed where it stands.
// Design: ./code.md
//
// Its fences are its frame: never shown, never typed, never deleted on their
// own. The language is shown and set on a label at the top right of the
// block, which also takes the block away whole. A block is made whole too:
// typing "```" at the start of a line makes a closed block at once, its
// language field open, so a fence is never left open to swallow the lines
// after it.

import { syntaxTree } from '@codemirror/language';
import { EditorView, keymap } from '@codemirror/view';
import { Prec, StateEffect, StateField } from '@codemirror/state';
import { kindDefine, part, KIND_LAYER_BLOCK, REVEAL_CARET } from '../../core/kind.js';
import { liveConfigGet } from '../../core/config.js';
import { docPropGet } from '../../core/doc-prop.js';
import { fenceLinePartListGet, fenceRead } from '../../kind/kind-util.js';
import { insertNewlineAndIndent } from '@codemirror/commands';
import { blockInsertGet } from '../../list/list-command.js';
import { listContentEnterGet, listItemNextGet } from '../../list/list-content.js';
import { listItemRead } from '../../kind/kind-list.js';
import { CodeLabel } from './CodeLabel.js';

// ---- the field of the language ----

const codeLangEditOpen = StateEffect.define();
const codeLangEditClose = StateEffect.define();

// the block whose language field is open: { from } (where its opening fence is), or null
export const codeLangEditField = StateField.define({
  create: () => null,
  update(value, transaction) {
    let valueNext = value;
    for (const effect of transaction.effects) {
      if (effect.is(codeLangEditOpen)) valueNext = effect.value;
      else if (effect.is(codeLangEditClose)) valueNext = null;
    }
    if (valueNext && valueNext === value && transaction.docChanged) valueNext = { from: transaction.changes.mapPos(value.from, 1) };
    return valueNext;
  },
});

// ---- the block read ----

// the ranges of a closed block that are its frame: the whole line of the
// opening fence (a list marker before it included) with the line break before
// it and the indentation of the first line of code after it, and the closing
// fence with the line break after it. so no change joins a fence to a line of
// text, takes the marker of the item the block is the text of, or moves a line
// of code out of its item
function codeFrameGet(fence, doc) {
  const lineOpen = doc.lineAt(fence.openFrom);
  const isFenceLeading = doc.sliceString(lineOpen.from, fence.openFrom).trim() === '';
  const openFrom = lineOpen.from > 0 ? lineOpen.from - 1 : lineOpen.from;
  const lineFirst = doc.lineAt(fence.contentFrom);
  const openTo = fence.contentFrom + Math.min(fence.indent, /^[ \t]*/.exec(lineFirst.text)[0].length);
  const closeTo = fence.closeTo < doc.length && doc.sliceString(fence.closeTo, fence.closeTo + 1) === '\n' ? fence.closeTo + 1 : fence.closeTo;
  return { partList: [[openFrom, openTo], [fence.contentTo, closeTo]], isFenceLeading };
}

// a block drawn as code lines with its fences hidden: a closed one, with lines
const fenceFramedIs = (fence) => fence && fence.isClosed && fence.hasContent;

export const kindCode = kindDefine({
  name: 'code',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['FencedCode', 'CodeBlock'],
  // only what is not framed shows its fences by the caret: an empty or an
  // unclosed block of a document written elsewhere
  reveal: REVEAL_CARET,
  read(node, context) {
    if (node.name === 'CodeBlock') return { isFenced: false };
    const fence = fenceRead(node.node, context);
    return fence ? { isFenced: true, fence } : undefined;
  },
  frame(thing, context) {
    const { fence } = thing.data;
    if (!thing.data.isFenced || !fenceFramedIs(fence)) return undefined;
    const { partList } = codeFrameGet(fence, context.doc);
    return { partList, contentFrom: partList[0][1], contentTo: fence.contentTo, isEmptyKept: true };
  },
  draw(thing, context) {
    const { isFenced, fence } = thing.data;
    if (!isFenced) return { partList: [part.line(thing.from, thing.to, { class: 'lv-code-line lv-code-indented' })], isChildSkipped: true };
    if (!fenceFramedIs(fence)) return { partList: fenceLinePartListGet(fence, thing.from, thing.to, true), isChildSkipped: true };
    // the opening fence goes with its line break, so the first line of code
    // stands where the fence stood (beside the bullet, when the block is the
    // text of a list item); the closing one the same way
    const edit = context.state.field(codeLangEditField, false);
    // the first line of code is drawn on the line of the opening fence; a block
    // of one line is that line alone, first and last
    const { doc } = context;
    const lastFrom = doc.lineAt(fence.contentTo).number === doc.lineAt(fence.contentFrom).number ? thing.from : fence.contentTo;
    // the block is a unit (core/unit.js): the end of its closing fence is the
    // place after it, where the caret stands beside the block and what is
    // typed goes under it, in its item
    const { isFenceLeading } = codeFrameGet(fence, doc);
    return {
      partList: [
        part.line(thing.from, thing.to, { class: 'lv-code-line' }),
        part.line(thing.from, thing.from, { class: 'lv-code-first' }),
        part.line(lastFrom, lastFrom, { class: 'lv-code-last' }),
        part.hide(fence.openFrom, fence.contentFrom, { caret: 'after' }),
        part.hide(fence.contentTo, fence.closeTo, { isEndStop: true }),
        part.unit(isFenceLeading ? doc.lineAt(fence.openFrom).from : fence.openFrom, fence.closeTo, { type: 'code' }),
        part.widget(fence.openFrom, fence.openFrom, codeLabelWidgetGet(fence, {
          isReadOnly: context.modeDef.isReadOnly,
          isEditing: Boolean(edit) && edit.from === fence.openFrom && !context.modeDef.isReadOnly,
        }), { side: -1 }),
      ],
      isChildSkipped: true,
    };
  },
});

function codeLabelWidgetGet(fence, config) {
  return {
    type: 'codeLabel',
    key: JSON.stringify([fence.lang, config]),
    className: 'lv-code-label-holder',
    Comp: CodeLabel,
    props: { data: { lang: fence.lang }, config },
    eventHandle: codeLabelEventHandle,
    textFallback: fence.lang,
  };
}

// the fenced block at a position of a state: { node, fence }, or undefined
function codeBlockAt(state, pos) {
  const context = contextOfState(state);
  for (let node = syntaxTree(state).resolveInner(pos, 1); node; node = node.parent) {
    if (node.name !== 'FencedCode') continue;
    const fence = fenceRead(node, context);
    return fence ? { node, fence } : undefined;
  }
  return undefined;
}

// the fenced block that ends at or holds a position, looked for before it
function codeBlockBefore(state, pos) {
  const context = contextOfState(state);
  for (let node = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (node.name !== 'FencedCode') continue;
    const fence = fenceRead(node, context);
    return fence ? { node, fence } : undefined;
  }
  return undefined;
}

function contextOfState(state) {
  const { doc } = state;
  return { state, doc, config: liveConfigGet(state), textGet: (from, to) => doc.sliceString(from, to) };
}

// the change that takes a block away whole: its lines, or, written after a
// list marker, the block and not the marker
export function codeBlockRemoveChangeGet(state, fence) {
  const { doc } = state;
  const { isFenceLeading } = codeFrameGet(fence, doc);
  if (!isFenceLeading) return { from: fence.openFrom, to: fence.closeTo };
  const from = doc.lineAt(fence.openFrom).from;
  const to = fence.closeTo;
  if (to < doc.length) return { from, to: to + 1 };
  return { from: Math.max(0, from - 1), to };
}

function codeLabelEventHandle(eventType, eventData, { view, el }) {
  const { state } = view;
  const found = codeBlockAt(state, view.posAtDOM(el));
  if (!found) return { code: -1, message: 'the code block is no longer in the text' };
  const { fence } = found;
  if (eventType === 'langEditOpen') {
    if (state.readOnly) return { code: -1, message: 'the document is read only' };
    view.dispatch({ effects: codeLangEditOpen.of({ from: fence.openFrom }) });
    return { code: 0 };
  }
  const close = codeLangEditClose.of(null);
  // the caret where the code starts
  const anchor = fence.contentFrom + Math.min(fence.indent, /^[ \t]*/.exec(state.doc.lineAt(fence.contentFrom).text)[0].length);
  if (eventType === 'langEditEnd') {
    view.dispatch({ effects: close, selection: { anchor } });
  } else if (eventType === 'langSet') {
    const lang = String(eventData?.lang ?? '').trim().replace(/[\s`~]+/g, '-');
    const changes = lang === fence.lang ? [] : [{ from: fence.openTo, to: fence.infoTo, insert: lang }];
    const changeSet = state.changes(changes);
    view.dispatch({ changes: changeSet, effects: close, selection: { anchor: changeSet.mapPos(anchor) }, userEvent: 'input.code', filter: false });
  } else if (eventType === 'remove') {
    if (state.readOnly) return { code: -1, message: 'the document is read only' };
    const change = codeBlockRemoveChangeGet(state, fence);
    view.dispatch({ changes: change, effects: close, selection: { anchor: change.from }, userEvent: 'delete.code', filter: false });
  } else {
    return { code: -1, message: `the label of a code block takes no "${eventType}"` };
  }
  view.focus();
  return { code: 0 };
}

// ---- keys ----

// the framed block whose lines hold a position, with the line and where its
// code starts on it (after the indentation of a list item)
function codeLineAt(state, pos) {
  const found = codeBlockAt(state, pos);
  if (!found || !fenceFramedIs(found.fence)) return undefined;
  const { fence } = found;
  if (pos < fence.contentFrom || pos > fence.contentTo) return undefined;
  const line = state.doc.lineAt(pos);
  const textFrom = line.from + Math.min(fence.indent, /^[ \t]*/.exec(line.text)[0].length);
  return { fence, line, textFrom };
}

// Backspace at the start of a line of code: joined to the line above; on the
// first line nothing goes, unless the block is empty: then the block goes whole
function codeBackspace(view) {
  const { state } = view;
  const range = state.selection.main;
  if (!range.empty || state.readOnly) return false;
  const found = codeLineAt(state, range.head);
  if (!found || range.head !== found.textFrom) return false;
  const { fence, line } = found;
  if (line.from === fence.contentFrom) {
    if (fence.raw !== '') return true;
    const change = codeBlockRemoveChangeGet(state, fence);
    view.dispatch({ changes: change, selection: { anchor: change.from }, userEvent: 'delete.backward', filter: false, scrollIntoView: true });
    return true;
  }
  view.dispatch({ changes: { from: line.from - 1, to: found.textFrom }, selection: { anchor: line.from - 1 }, userEvent: 'delete.backward', filter: false });
  return true;
}

// Delete at the end of a line of code: the next line joined to it; at the
// end of the last line nothing goes
function codeDelete(view) {
  const { state } = view;
  const range = state.selection.main;
  if (!range.empty || state.readOnly) return false;
  const found = codeLineAt(state, range.head);
  if (!found || range.head !== found.line.to) return false;
  const { fence, line } = found;
  if (line.to >= fence.contentTo) return true;
  const lineNext = state.doc.line(line.number + 1);
  const textFrom = lineNext.from + Math.min(fence.indent, /^[ \t]*/.exec(lineNext.text)[0].length);
  view.dispatch({ changes: { from: line.to, to: textFrom }, userEvent: 'delete.forward', filter: false });
  return true;
}

// Enter at the end of the last line of code: the caret leaves the block. a
// block that ends its list item: the next item; else a line right under the
// block (the empty line already there, or a new one), in an item at its text
// column. elsewhere in the code Enter is a line of code; Shift + Enter is one
// everywhere, the last line too
function codeEnter(view) {
  const { state } = view;
  const range = state.selection.main;
  if (!range.empty || state.readOnly || state.selection.ranges.length > 1) return false;
  // after the block (the end of its closing fence): the same as at the end of its last line
  const before = codeBlockBefore(state, range.head);
  let fence = before && fenceFramedIs(before.fence) && before.fence.closeTo === range.head ? before.fence : null;
  if (!fence) {
    const found = codeLineAt(state, range.head);
    if (!found || range.head !== found.line.to || found.line.to !== found.fence.contentTo) return false;
    fence = found.fence;
  }
  const result = codeLeaveGet(state, fence);
  view.dispatch({ ...result, userEvent: 'input', scrollIntoView: true, filter: false });
  return true;
}

export function codeLeaveGet(state, fence) {
  const { doc } = state;
  const lineClose = doc.lineAt(fence.closeTo);
  let item;
  for (let node = syntaxTree(state).resolveInner(fence.openFrom, 1); node; node = node.parent) {
    if (node.name === 'ListItem') {
      item = node;
      break;
    }
  }
  if (item && doc.sliceString(lineClose.to, item.to).trim() === '') return listItemNextGet(state, item, lineClose.to);
  const lineNext = lineClose.number < doc.lines ? doc.line(lineClose.number + 1) : undefined;
  // the line under the block, in an item at its text column
  const itemData = item ? listItemRead(item, { doc }) : undefined;
  const pad = itemData ? ' '.repeat(itemData.textCol) : '';
  // an empty line under it with nothing after it, or another empty line: the
  // caret goes there. else a line of its own, so what is typed next keeps a
  // blank line between it and what follows
  const lineAfterNext = lineNext && lineNext.number < doc.lines ? doc.line(lineNext.number + 1) : undefined;
  if (lineNext && lineNext.text.trim() === '' && (!lineAfterNext || lineAfterNext.text.trim() === '')) {
    return { selection: { anchor: lineNext.from + Math.min(lineNext.text.length, pad.length) } };
  }
  const insert = `\n${pad}`;
  return { changes: { from: lineClose.to, insert }, selection: { anchor: lineClose.to + insert.length } };
}

// a line of code, at any line of the block (Shift + Enter)
function codeLineBreak(view) {
  const { state } = view;
  const range = state.selection.main;
  if (!range.empty || state.readOnly) return false;
  if (!codeLineAt(state, range.head)) return false;
  const result = listContentEnterGet(state, range.head);
  if (result) view.dispatch({ ...result, userEvent: 'input', scrollIntoView: true, filter: false });
  else insertNewlineAndIndent(view);
  return true;
}

// "```" (or "~~~") typed at the start of the text of a line, nothing after
// it: a closed block at once, the caret on its empty line, its language field
// open. what is typed next is its language; Enter goes into the code
const FENCE_TYPED = /^(\s*(?:>\s?)*\s*(?:(?:[-+*]|\d{1,9}[.)])[ \t]+)?)(`{2}|~{2})$/;

export function codeTypedChangeGet(state, pos, text) {
  const line = state.doc.lineAt(pos);
  if (line.text.slice(pos - line.from).trim() !== '') return null;
  const match = FENCE_TYPED.exec(line.text.slice(0, pos - line.from));
  if (!match || match[2][0] !== text) return null;
  for (let node = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (['FencedCode', 'CodeBlock', 'InlineCode', 'CodeText', 'HTMLBlock', 'CommentBlock', 'BlockMath', 'MdxEsm', 'MdxFlowExpression'].includes(node.name)) return null;
  }
  const fenceFrom = line.from + match[1].length;
  const fence = text.repeat(3);
  return blockInsertGet(state, fenceFrom, line.to, `${fence}\n\n${fence}`, fence.length + 1);
}

const codeInputHandler = EditorView.inputHandler.of((view, from, to, text) => {
  const { state } = view;
  if (state.readOnly || from !== to || (text !== '`' && text !== '~')) return false;
  if (docPropGet(state).mode === 'source') return false;
  const result = codeTypedChangeGet(state, from, text);
  if (!result) return false;
  // where the new block's opening fence will stand, for its language field
  const stateNext = state.update({ ...result, filter: false }).state;
  const found = codeBlockAt(stateNext, stateNext.selection.main.head);
  view.dispatch({
    ...result,
    effects: found ? codeLangEditOpen.of({ from: found.fence.openFrom }) : [],
    userEvent: 'input.type',
    scrollIntoView: true,
    filter: false,
  });
  return true;
});

export const codeExtension = [
  codeLangEditField,
  codeInputHandler,
  // before the keys of the caret and of the lists
  Prec.highest(keymap.of([
    { key: 'Backspace', run: codeBackspace },
    { key: 'Delete', run: codeDelete },
    { key: 'Enter', run: codeEnter, shift: codeLineBreak },
  ])),
];
