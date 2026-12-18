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
import { EditorView } from '@codemirror/view';

// where "[" stands at the start of a line's text: indentation and quote
// marks, an optional list marker, the bracket and what is in it so far
const TASK_TYPED = /^(\s*(?:>\s?)*\s*)((?:[-+*]|\d{1,9}[.)])[ \t]+)?\[([ xX]?)$/;

// where the text is not Markdown text: a "[" there is what it is
const NODE_CODE_SET = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'CodeText', 'HTMLBlock', 'CommentBlock', 'Comment',
  'MdxEsm', 'MdxFlowExpression', 'MdxExpression', 'JsxOpenTag', 'JsxSelfTag', 'BlockMath', 'InlineMath', 'Frontmatter']);

export function taskTypedChangeGet(state, pos) {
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

export const taskInputExtension = [taskInputHandler];
