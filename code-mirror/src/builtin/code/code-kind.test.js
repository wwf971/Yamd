import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../../test-util.js';
import { codeBlockRemoveChangeGet, codeLeaveGet } from './code-kind.js';
import { fenceRead } from '../../kind/kind-util.js';
import { ensureSyntaxTree } from '@codemirror/language';

function changed(text, change) {
  const state = testStateBuild(text);
  return state.update({ changes: change, userEvent: 'delete' }).state.doc.toString();
}
const at = (text, needle, offset = 0) => text.indexOf(needle) + offset;

const TEXT = 'para\n\n```js\nconst a = 1;\nb();\n```\n\nafter\n';

test('the fences of a code block are not typed in or deleted on their own', () => {
  assert.equal(changed(TEXT, { from: at(TEXT, '```js'), to: at(TEXT, '```js', 1) }), TEXT);
  assert.equal(changed(TEXT, { from: at(TEXT, 'js'), to: at(TEXT, 'js', 2) }), TEXT);
  assert.equal(changed(TEXT, { from: at(TEXT, '```\n\nafter'), to: at(TEXT, '```\n\nafter', 3) }), TEXT);
  // the line breaks around them: no line joins a fence
  assert.equal(changed(TEXT, { from: at(TEXT, '```js') - 1, to: at(TEXT, '```js') }), TEXT);
  assert.equal(changed(TEXT, { from: at(TEXT, '\n\nafter'), to: at(TEXT, '\n\nafter', 1) }), TEXT);
});

test('a change across a fence keeps the block whole; one over the whole block takes it', () => {
  // from the paragraph into the code: what is selected goes, the fence stays
  assert.equal(changed(TEXT, { from: 2, to: at(TEXT, 'a = 1') }), 'pa\n```js\na = 1;\nb();\n```\n\nafter\n');
  // from the code to after it
  assert.equal(changed(TEXT, { from: at(TEXT, 'b();'), to: at(TEXT, 'after', 2) }), 'para\n\n```js\nconst a = 1;\n\n```\nter\n');
  assert.equal(changed(TEXT, { from: 0, to: TEXT.length }), '');
  // all of its code deleted: the block stays, empty
  assert.equal(changed(TEXT, { from: at(TEXT, 'const'), to: at(TEXT, 'b();', 4) }), 'para\n\n```js\n\n```\n\nafter\n');
});

test('a block that is the text of an item keeps its marker', () => {
  const text = '1. a\n2. ```js\n   x\n   ```\n';
  assert.equal(changed(text, { from: 3, to: at(text, 'x', 1) }), '1. \n2. ```js\n   \n   ```\n');
});

test('a block taken away whole: its lines; after a marker, the block alone', () => {
  const blockOf = (text) => {
    const state = testStateBuild(text);
    let fence;
    ensureSyntaxTree(state, state.doc.length, 1000).iterate({ enter(node) { if (node.name === 'FencedCode' && !fence) fence = fenceRead(node.node, { doc: state.doc }); } });
    return state.update({ changes: codeBlockRemoveChangeGet(state, fence), filter: false }).state.doc.toString();
  };
  assert.equal(blockOf(TEXT), 'para\n\n\nafter\n');
  assert.equal(blockOf('- ```js\n  x\n  ```\n- b\n'), '- \n- b\n');
});

// Enter at the end of the last line of the block: the caret leaves it; "§"
// where the caret goes
function left(text) {
  const state = testStateBuild(text);
  let fence;
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({ enter(node) { if (node.name === 'FencedCode' && !fence) fence = fenceRead(node.node, { doc: state.doc }); } });
  const next = state.update({ ...codeLeaveGet(state, fence), filter: false }).state;
  const doc = next.doc.toString();
  const caret = next.selection.main.head;
  return `${doc.slice(0, caret)}§${doc.slice(caret)}`;
}

test('Enter at the end of the last line: out of the block', () => {
  // a line of its own under it, the blank line before what follows kept
  assert.equal(left(TEXT), 'para\n\n```js\nconst a = 1;\nb();\n```\n§\n\nafter\n');
  // nothing after it but an empty line: the caret goes there
  assert.equal(left('```js\nx\n```\n'), '```js\nx\n```\n§');
  // in an item, under the block at the text column of the item
  assert.equal(left('- a\n  ```js\n  x\n  ```\n  more\n'), '- a\n  ```js\n  x\n  ```\n  §\n  more\n');
});

test('Enter at the end of the last line of a block that ends its item: the next item', () => {
  assert.equal(left('- a\n  ```js\n  x\n  ```\n- b\n'), '- a\n  ```js\n  x\n  ```\n- §\n- b\n');
  assert.equal(left('1. a\n   ```js\n   x\n   ```\n2. b\n'), '1. a\n   ```js\n   x\n   ```\n2. §\n3. b\n');
  assert.equal(left('- a\n  - b\n    ```js\n    x\n    ```\n'), '- a\n  - b\n    ```js\n    x\n    ```\n  - §\n');
});
