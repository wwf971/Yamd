// A task box made by typing "[]". Design: code-mirror/doc/list.md#a-task
//
// The moment "]" closes a "[" (or "[ ", "[x") at the start of the text of a
// line, the line is a task: "[ ] " is written after the bullet of its item,
// or "- [ ] " in place of the brackets on a line of no list. From then on it
// is a box (kind-inline.js: taskMarker): never two brackets again, taken
// away whole. A "[]" anywhere else is text, and so is "`[]`": the backquote
// before the bracket is not the start of a line's text.
//
// A space typed right after the box, which the box already has, is not
// typed twice.

import { syntaxTree } from '@codemirror/language';
import { Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { textPlaceGet } from '../core/text-place.js';
import { listRenumberChangesGet } from './list-command.js';

// where "[" stands at the start of a line's text: indentation and quote
// marks, an optional list marker, the bracket and what is in it so far
const TASK_TYPED = /^(\s*(?:>\s?)*\s*)((?:[-+*]|\d{1,9}[.)])[ \t]+)?\[([ xX]?)$/;

// where the text is not Markdown text: a "[" there is what it is
const NODE_CODE_SET = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'CodeText', 'HTMLBlock', 'CommentBlock', 'Comment',
  'MdxEsm', 'MdxFlowExpression', 'MdxExpression', 'JsxOpenTag', 'JsxSelfTag', 'BlockMath', 'InlineMath', 'Frontmatter']);

export function taskTypedChangeGet(state, pos) {
  // a line in a component holds no list (core/text-place.js)
  if (textPlaceGet(state)) return null;
  const line = state.doc.lineAt(pos);
  const match = TASK_TYPED.exec(line.text.slice(0, pos - line.from));
  if (!match) return null;
  for (let node = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (NODE_CODE_SET.has(node.name)) return null;
  }
  const [, lead, marker = '', inner] = match;
  const box = `[${inner === 'x' || inner === 'X' ? 'x' : ' '}] `;
  const bracketFrom = line.from + lead.length + marker.length;
  // the text after the caret keeps one space from the box
  let textFrom = pos;
  while (textFrom < line.to && state.doc.sliceString(textFrom, textFrom + 1) === ' ') textFrom += 1;
  const insert = marker ? box : `- ${box}`;
  return { changes: { from: bracketFrom, to: textFrom, insert }, selection: { anchor: bracketFrom + insert.length } };
}

const taskInputHandler = EditorView.inputHandler.of((view, from, to, text) => {
  const { state } = view;
  if (state.readOnly || from !== to) return false;
  if (text === ']') {
    const result = taskTypedChangeGet(state, from);
    if (!result) return false;
    view.dispatch({ ...result, userEvent: 'input.type', scrollIntoView: true });
    return true;
  }
  if (text === ' ') {
    // the space of the box is there already
    const line = state.doc.lineAt(from);
    const before = line.text.slice(0, from - line.from);
    if (!/^(\s*(?:>\s?)*\s*)(?:[-+*]|\d{1,9}[.)])[ \t]+\[[ xX]\] $/.test(before)) return false;
    for (let node = syntaxTree(state).resolveInner(from, -1); node; node = node.parent) {
      if (node.name === 'Task') return true;
    }
  }
  return false;
});

// Backspace right after a box: the box goes, whole, with the space after it
// (a box is one thing, like a letter). Before the keys of the list, which
// would take the box for the marker of the item and lift the item
export function taskBoxBackspaceChangeGet(state) {
  const range = state.selection.main;
  if (!range.empty || state.selection.ranges.length > 1 || state.readOnly) return null;
  const pos = range.head;
  for (let node = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (node.name === 'Task') {
      const marker = node.getChild('TaskMarker');
      if (!marker) return null;
      const spaceTo = state.doc.sliceString(marker.to, marker.to + 1) === ' ' ? marker.to + 1 : marker.to;
      if (pos !== spaceTo && pos !== marker.to) return null;
      return { changes: { from: marker.from, to: spaceTo }, selection: { anchor: marker.from } };
    }
    if (node.name === 'ListItem' || node.name === 'Document') break;
  }
  return null;
}

function taskBoxBackspace(view) {
  const spec = taskBoxBackspaceChangeGet(view.state);
  if (!spec) return false;
  view.dispatch({ ...spec, userEvent: 'delete.backward', filter: false, scrollIntoView: true });
  return true;
}

// Enter right before a box (after the bullet): an empty item above, the
// item with its box where it was, the caret still before the box, as Enter
// at the start of the text of any item
export function taskBoxEnterBeforeChangeGet(state) {
  const range = state.selection.main;
  if (!range.empty || state.selection.ranges.length > 1 || state.readOnly) return null;
  const pos = range.head;
  const line = state.doc.lineAt(pos);
  for (let node = syntaxTree(state).resolveInner(pos, 1); node; node = node.parent) {
    if (node.name === 'Task') {
      const marker = node.getChild('TaskMarker');
      if (!marker || pos !== marker.from || state.doc.lineAt(marker.from).number !== line.number) return null;
      const prefix = state.doc.sliceString(line.from, pos);
      if (!/^\s*(?:>\s?)*\s*(?:[-+*]|\d{1,9}[.)])\s+$/.test(prefix)) return null;
      const changes = state.changes({ from: line.from, insert: `${prefix}\n` });
      return { changes, selection: { anchor: changes.mapPos(pos, 1) } };
    }
    if (node.name === 'ListItem' || node.name === 'Document') break;
  }
  return null;
}

// Enter right after a box, text after it: the item cut there, the box alone
// in it ("- [ ]": a box may be followed by nothing), the text in the next
// item, a task of its own, the caret at its start
export function taskBoxEnterAfterChangeGet(state) {
  const range = state.selection.main;
  if (!range.empty || state.selection.ranges.length > 1 || state.readOnly) return null;
  const pos = range.head;
  const line = state.doc.lineAt(pos);
  for (let node = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (node.name === 'Task') {
      const marker = node.getChild('TaskMarker');
      if (!marker || state.doc.lineAt(marker.from).number !== line.number) return null;
      const spaceTo = state.doc.sliceString(marker.to, marker.to + 1) === ' ' ? marker.to + 1 : marker.to;
      if (pos !== spaceTo || state.doc.sliceString(pos, line.to).trim() === '') return null;
      const prefix = state.doc.sliceString(line.from, marker.from);
      if (!/^\s*(?:>\s?)*\s*(?:[-+*]|\d{1,9}[.)])\s+$/.test(prefix)) return null;
      const insert = `\n${prefix}[ ] `;
      const changes = state.changes({ from: marker.to, to: spaceTo, insert });
      return { changes, selection: { anchor: changes.mapPos(spaceTo, 1) } };
    }
    if (node.name === 'ListItem' || node.name === 'Document') break;
  }
  return null;
}

// a change of an item, then its list's numbers counted again
function itemSpecRun(view, spec) {
  if (!spec) return false;
  let { changes } = spec;
  let anchor = spec.selection.anchor;
  // the numbers of an ordered list counted again
  const state1 = view.state.update({ changes, filter: false }).state;
  const renumber = listRenumberChangesGet(state1, anchor);
  if (!renumber.empty) {
    changes = changes.compose(renumber);
    anchor = renumber.mapPos(anchor, 1);
  }
  view.dispatch({ changes, selection: { anchor }, userEvent: 'input', filter: false, scrollIntoView: true });
  return true;
}

export const taskInputExtension = [taskInputHandler, Prec.high(keymap.of([
  { key: 'Backspace', run: taskBoxBackspace },
  { key: 'Enter', run: (view) => itemSpecRun(view, taskBoxEnterBeforeChangeGet(view.state)) },
  { key: 'Enter', run: (view) => itemSpecRun(view, taskBoxEnterAfterChangeGet(view.state)) },
]))];
