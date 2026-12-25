import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../test-util.js';
import { listContentEnterGet, listPasteTextGet, listUnitJoinGet } from './list-content.js';
import { liveUnitListGet } from '../core/draw.js';
import { codeTypedChangeGet } from '../builtin/code/code-kind.js';

// Enter where "§" stands: the new text with "§" where the caret goes, or null
function entered(textWithCaret) {
  const pos = textWithCaret.indexOf('§');
  const state = testStateBuild(textWithCaret.replace('§', ''));
  const result = listContentEnterGet(state, pos);
  if (!result) return null;
  const next = state.update({ ...result, filter: false }).state;
  const doc = next.doc.toString();
  const caret = next.selection.main.head;
  return `${doc.slice(0, caret)}§${doc.slice(caret)}`;
}

test('Enter in a code block of an item: the new line at the text column', () => {
  assert.equal(entered('1. a\n   ```js\n   one§\n   ```\n'), '1. a\n   ```js\n   one\n   §\n   ```\n');
  // a line indented deeper keeps its indentation
  assert.equal(entered('- a\n  ```js\n  if (x) {\n      y§\n  ```\n'), '- a\n  ```js\n  if (x) {\n      y\n      §\n  ```\n');
  // the block as the text of the item
  assert.equal(entered('- ```text\n  one§\n  ```\n'), '- ```text\n  one\n  §\n  ```\n');
  // a code block of no item is the other commands'
  assert.equal(entered('```js\none§\n```\n'), null);
});

test('Enter right after a table that ends its item: the next item, counted', () => {
  const text = '1. a\n2. t:\n   | a |\n   | - |\n   | 1 |§\n3. c\n';
  assert.equal(entered(text), '1. a\n2. t:\n   | a |\n   | - |\n   | 1 |\n3. §\n4. c\n');
  assert.equal(entered('- t:\n  | a |\n  | - |\n  | 1 |§\n'), '- t:\n  | a |\n  | - |\n  | 1 |\n- §\n');
  // the caret after the blank line the table owns: the same
  assert.equal(entered('- t:\n  | a |\n  | - |\n  | 1 |\n§'), '- t:\n  | a |\n  | - |\n  | 1 |\n- §\n');
  assert.equal(entered('1. t:\n   | a |\n   | - |\n   | 1 |\n§\n> q\n'), '1. t:\n   | a |\n   | - |\n   | 1 |\n2. §\n\n> q\n');
});

test('Enter right after a table with more of its item after it, or of no item: a blank line first', () => {
  assert.equal(entered('- t:\n  | a |\n  | - |\n  | 1 |§\n\n  after\n'), '- t:\n  | a |\n  | - |\n  | 1 |\n\n  §\n\n  after\n');
  assert.equal(entered('| a |\n| - |\n| 1 |§\n'), '| a |\n| - |\n| 1 |\n\n§\n');
  // in the middle of a row it is the table's own
  assert.equal(entered('| a |\n| - |\n| 1§ |\n'), null);
});

test('text pasted into an item: its lines at the text column, their own indentation kept', () => {
  const state = testStateBuild('1. item\n');
  assert.equal(listPasteTextGet(state, 7, 'one\ntwo\n  three'), 'one\n   two\n     three');
  // a text copied from an item brings its indentation: taken off first
  assert.equal(listPasteTextGet(state, 7, 'one\n   two\n     three'), 'one\n   two\n     three');
  assert.equal(listPasteTextGet(testStateBuild('plain\n'), 5, 'one\ntwo'), 'one\ntwo');
});

// a fence character typed where "|" stands
function fenceTyped(textWithCaret, char = '`') {
  const pos = textWithCaret.indexOf('|');
  const state = testStateBuild(textWithCaret.replace('|', ''));
  const result = codeTypedChangeGet(state, pos, char);
  if (!result) return null;
  const next = state.update({ ...result, filter: false }).state;
  const doc = next.doc.toString();
  const caret = next.selection.main.head;
  return `${doc.slice(0, caret)}|${doc.slice(caret)}`;
}

test('"```" typed at the start of the text of a line: a closed block at once', () => {
  assert.equal(fenceTyped('``|'), '```\n|\n```');
  assert.equal(fenceTyped('para\n``|\n'), 'para\n```\n|\n```\n');
  assert.equal(fenceTyped('1. a\n2. ``|\n3. c'), '1. a\n2. ```\n   |\n   ```\n3. c');
  assert.equal(fenceTyped('~~|', '~'), '~~~\n|\n~~~');
  // anywhere else it is text
  assert.equal(fenceTyped('a ``|'), null);
  assert.equal(fenceTyped('``|x'), null);
  assert.equal(fenceTyped('```js\n``|\n```'), null);
});

// Backspace right before the first block of a text: the text after, or null
function joined(text) {
  const state = testStateBuild(text);
  const unit = liveUnitListGet(state)[0];
  const result = listUnitJoinGet(state, unit.from, unit.to);
  if (!result) return null;
  const next = state.update({ ...result, filter: false }).state;
  const doc = next.doc.toString();
  const caret = next.selection.main.head;
  return `${doc.slice(0, caret)}§${doc.slice(caret)}`;
}

test('a block right under a list goes into the item above it', () => {
  // an item of a marker alone: the block beside its bullet
  assert.equal(joined('- \n| a |\n| - |\n| 1 |\n'), '- §| a |\n  | - |\n  | 1 |\n');
  // an item with text: right under it, at its text column, the empty line between gone
  assert.equal(joined('1. a\n\n| a |\n| - |\n| 1 |\n'), '1. a\n§   | a |\n   | - |\n   | 1 |\n');
  // a code block keeps the indentation of its lines beyond its own
  assert.equal(joined('- a\n```js\nif (x)\n  y\n```\n'), '- a\n§  ```js\n  if (x)\n    y\n  ```\n');
  // the deepest item right above
  assert.equal(joined('- a\n  - b\n| a |\n| - |\n'), '- a\n  - b\n§    | a |\n    | - |\n');
});

test('a block in the item above already, or under no list, is not moved', () => {
  assert.equal(joined('- a\n  | a |\n  | - |\n'), null);
  assert.equal(joined('text\n\n| a |\n| - |\n'), null);
});
