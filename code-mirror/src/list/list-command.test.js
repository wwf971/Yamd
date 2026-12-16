import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../test-util.js';
import { blockInsertGet, listLevelChangeGet } from './list-command.js';

// the text after the item holding `needle` goes a level in (1) or out (-1)
function levelMove(text, needle, direction, format = 'md') {
  const state = testStateBuild(text, { format });
  const result = listLevelChangeGet(state, text.indexOf(needle), direction);
  if (!result || result.isNone) return result;
  return state.update({ changes: result.changes, filter: false }).state.doc.toString();
}

test('an item goes a level in with everything it holds', () => {
  const text = '- fruit\n  - apple\n  - pear\n    ```text\n    a block\n    ```\n  - plum\n';
  assert.equal(levelMove(text, 'pear', 1), '- fruit\n  - apple\n    - pear\n      ```text\n      a block\n      ```\n  - plum\n');
});

test('and a level out again', () => {
  const text = '- fruit\n  - apple\n    - pear\n      ```text\n      a block\n      ```\n  - plum\n';
  assert.equal(levelMove(text, 'pear', -1), '- fruit\n  - apple\n  - pear\n    ```text\n    a block\n    ```\n  - plum\n');
});

test('the first item of a list, and an item at the top, do not move', () => {
  assert.deepEqual(levelMove('- a\n- b\n', 'a', 1), { isNone: true });
  assert.deepEqual(levelMove('- a\n- b\n', 'b', -1), { isNone: true });
  assert.equal(levelMove('a paragraph\n', 'para', 1), undefined);
});

test('a numbered list is counted again, and a list an item starts begins at 1', () => {
  assert.equal(levelMove('1. first\n2. second\n3. third\n4. fourth\n', 'second', 1), '1. first\n   1. second\n2. third\n3. fourth\n');
});

test('an item is written like the list it joins', () => {
  assert.equal(levelMove('1. a\n   - b\n2. c\n', 'b', -1), '1. a\n2. b\n3. c\n');
});

test('a marker that gets wider moves the lines under it', () => {
  const text = `${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${n}. item`).join('\n')}\n   - nine\n     under nine\n9. ten\n`;
  const moved = levelMove(text, 'nine', -1);
  assert.match(moved, /\n9\. nine\n {3}under nine\n10\. ten\n$/);
});

test('a component of an item moves with it', () => {
  const text = '- a\n- b\n  <Callout>\n  body\n  </Callout>\n';
  assert.equal(levelMove(text, 'b', 1, 'mdx'), '- a\n  - b\n    <Callout>\n    body\n    </Callout>\n');
});

// a block put in place of the slash text "/x" of a text
function blockPut(text, source, format = 'mdx') {
  const state = testStateBuild(text, { format });
  const from = text.indexOf('/x');
  const result = blockInsertGet(state, from, from + 2, source);
  const stateNext = state.update({ ...result, filter: false }).state;
  return { text: stateNext.doc.toString(), caret: stateNext.selection.main.head };
}

test('a block in a list item is written at the text column, with no blank line', () => {
  const result = blockPut('- some text /x\n  - nested\n', '<Callout>\nbody\n</Callout>');
  assert.equal(result.text, '- some text\n  <Callout>\n  body\n  </Callout>\n  \n  - nested\n');
});

test('a block right after a marker stands where the text of the item would', () => {
  const result = blockPut('1. /x\n', '<Counter />');
  assert.equal(result.text.startsWith('1. <Counter />\n'), true);
});

test('elsewhere a block gets a blank line before and after, the text around it kept', () => {
  const result = blockPut('before /x after\n', '<Counter />');
  assert.equal(result.text, 'before\n\n<Counter />\n\nafter\n');
  assert.equal(result.text.slice(result.caret), 'after\n');
});

test('the caret goes to a line of its own after the block', () => {
  const result = blockPut('see /x\n\nnext\n', '<Counter />');
  assert.equal(result.text, 'see\n\n<Counter />\n\nnext\n');
  assert.equal(result.caret, 'see\n\n<Counter />\n'.length);
});
