import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../test-util.js';
import { dragSourceAt, dropGapListGet, dropSpecGet } from './block-drag.js';

// the thing at a needle dropped at the place between two lines (the lines with
// text above and below it, as their text; null for an end), at a level
function moved(text, needle, aboveText, belowText, level) {
  const state = testStateBuild(text);
  const source = dragSourceAt(state, text.indexOf(needle));
  const gap = dropGapListGet(state, source).find((one) => (
    (one.aboveTo === null ? null : state.doc.lineAt(one.aboveTo).text) === aboveText
    && (one.belowFrom === null ? null : state.doc.lineAt(one.belowFrom).text) === belowText));
  assert.ok(gap, `a place between ${aboveText} and ${belowText}`);
  assert.ok(level >= gap.levelMin && level <= gap.levelMax, `level ${level} in ${gap.levelMin}..${gap.levelMax}`);
  const spec = dropSpecGet(state, source, gap, level);
  return spec ? state.update({ ...spec, filter: false }).state.doc.toString() : text;
}

test('an item moved within its list, its children with it', () => {
  const text = '- a\n- b\n  - b1\n- c\n';
  assert.equal(moved(text, 'b\n', '- c', null, 1), '- a\n- c\n- b\n  - b1\n');
  assert.equal(moved(text, 'c', '- a', '- b', 1), '- a\n- c\n- b\n  - b1\n');
});

test('an item moved deeper or out by the level of its place', () => {
  const text = '- a\n- b\n- c\n';
  // under the item above it: a child
  assert.equal(moved(text, 'b', '- a', '- c', 2), '- a\n  - b\n- c\n');
  // a child moved out of its item
  assert.equal(moved('- a\n  - b\n- c\n', 'b', '- c', null, 1), '- a\n- c\n- b\n');
});

test('an item takes the marker of the list it goes into, numbers counted again', () => {
  const text = '1. one\n2. two\n\n- x\n';
  assert.equal(moved(text, 'x', '1. one', '2. two', 1), '1. one\n2. x\n3. two\n');
  assert.equal(moved(text, 'one', '- x', null, 1), '1. two\n\n- x\n- one\n');
});

test('an item dropped between blocks is a list of its own', () => {
  assert.equal(moved('- a\n- b\n\npara\n\nend\n', 'b', 'para', 'end', 1), '- a\n\npara\n\n- b\n\nend\n');
});

test('a block dropped in a list is an item of it; between blocks it stays a block', () => {
  const text = '- a\n- b\n\n```js\nx\n```\n\nend\n';
  assert.equal(moved(text, 'x', '- a', '- b', 1), '- a\n- ```js\n  x\n  ```\n- b\n\nend\n');
  assert.equal(moved(text, 'x', 'end', null, 0), '- a\n- b\n\nend\n\n```js\nx\n```\n');
  // out of an item: a block of the top
  assert.equal(moved('para\n\n- a\n  ```js\n  x\n  ```\n', 'x', null, 'para', 0), '```js\nx\n```\n\npara\n\n- a\n');
});
