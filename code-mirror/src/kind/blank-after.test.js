import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../test-util.js';
import { liveBlockField } from '../core/draw.js';

// the hidden ranges of the block layer, as the text they hide
const hiddenList = (text) => {
  const state = testStateBuild(text);
  return state.field(liveBlockField).seamList.map((seam) => text.slice(seam.from, seam.to));
};

test('the blank line ending a quote or a list after its text is no line on the page', () => {
  assert.ok(hiddenList('> a quote\n\nafter\n').includes('\n'));
  assert.ok(hiddenList('- an item\n\nafter\n').includes('\n'));
  assert.ok(hiddenList('- [ ] a task\n\nafter\n').includes('\n'));
});

test('it is shown before another of its kind, at the end of the text, and after a block of other text', () => {
  assert.ok(!hiddenList('> one\n\n> two\n').includes('\n'));
  assert.ok(!hiddenList('- a\n\n1. b\n').includes('\n'));
  // the empty last line, where the caret stands at the end of the text
  assert.ok(!hiddenList('> a quote\n').includes('\n'));
  assert.ok(!hiddenList('para\n\nafter\n').includes('\n'));
});
