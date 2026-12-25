// The rules of line breaks in a line (code-mirror/doc/behavior/line-break.md):
// what is read as one, what a field of one line writes. What is drawn where:
// code-mirror/test/ui/line-break.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { testStateBuild } from '../../src/test-util.js';
import { kindLineBreak } from '../../src/kind/kind-inline.js';
import { liveOneLineBreakExtension, liveOneLineExtension } from '../../src/core/one-line.js';

// the nodes of a text that the kind of line breaks reads as one
function lineBreakList(text, format) {
  const state = testStateBuild(text, { format });
  const context = { textGet: (from, to) => state.doc.sliceString(from, to) };
  const list = [];
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({
    enter(node) {
      if (kindLineBreak.nodeList.includes(node.name) && kindLineBreak.read(node, context)) list.push(state.doc.sliceString(node.from, node.to));
    },
  });
  return list;
}

test('line-break-1: <br />, <br> and <br/> in a line are line breaks, in Markdown and MDX', () => {
  assert.deepEqual(lineBreakList('a<br />b<br>c<br/>d\n', 'md'), ['<br />', '<br>', '<br/>']);
  assert.deepEqual(lineBreakList('a<br />b and <BR/>c\n', 'mdx'), ['<br />', '<BR/>']);
  // other tags are not
  assert.deepEqual(lineBreakList('a<b>b</b> <br class="x" />c\n', 'md'), []);
});

test('line-break-4: <br /> in code in a line is text', () => {
  assert.deepEqual(lineBreakList('`a<br />b` and ``<br>``\n', 'md'), []);
  assert.deepEqual(lineBreakList('`a<br />b`\n', 'mdx'), []);
});

// a field of one line, with a text typed or pasted: "§" where the caret ends
function fieldTyped(extension, text, insert) {
  const state = EditorState.create({ doc: text, selection: { anchor: text.length }, extensions: [extension] });
  // the editor keeps a line break as one character, \r\n too
  const insertLength = insert.replace(/\r\n/g, '\n').length;
  const next = state.update({ changes: { from: text.length, insert }, selection: { anchor: text.length + insertLength }, userEvent: 'input.paste' }).state;
  const doc = next.doc.toString();
  return `${doc.slice(0, next.selection.main.head)}§${doc.slice(next.selection.main.head)}`;
}

test('line-break-5: a field that keeps line breaks writes each as <br />, the caret after it', () => {
  assert.equal(fieldTyped(liveOneLineBreakExtension, 'first', '\nsecond\nthird'), 'first<br />second<br />third§');
  assert.equal(fieldTyped(liveOneLineBreakExtension, 'a', '\r\nb'), 'a<br />b§');
  assert.equal(fieldTyped(liveOneLineBreakExtension, 'a', ' b'), 'a b§');
});

test('line-break-6: a field that keeps no line breaks writes each as a space', () => {
  assert.equal(fieldTyped(liveOneLineExtension, 'first', '\nsecond'), 'first second§');
});
