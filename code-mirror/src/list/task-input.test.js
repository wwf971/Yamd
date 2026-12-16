import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild, nodeNameListGet } from '../test-util.js';
import { taskTypedChangeGet } from './task-input.js';

// "]" typed at the end of a text (where "|" stands), the new text and caret
function typed(textWithCaret) {
  const pos = textWithCaret.indexOf('|');
  const text = textWithCaret.replace('|', '');
  const state = testStateBuild(text);
  const result = taskTypedChangeGet(state, pos);
  if (!result) return null;
  const next = state.update(result).state;
  const doc = next.doc.toString();
  const caret = next.selection.main.head;
  return `${doc.slice(0, caret)}|${doc.slice(caret)}`;
}

test('"[]" at the start of an item makes it a task', () => {
  assert.equal(typed('- [|'), '- [ ] |');
  assert.equal(typed('- [ |'), '- [ ] |');
  assert.equal(typed('- [x|'), '- [x] |');
  assert.equal(typed('1. [|text'), '1. [ ] |text');
  assert.equal(typed('  - [| text'), '  - [ ] |text');
});

test('"[]" at the start of a line of no list makes a task item', () => {
  assert.equal(typed('[|'), '- [ ] |');
  assert.equal(typed('para\n[|'), 'para\n- [ ] |');
  assert.equal(typed('> [|'), '> - [ ] |');
});

test('"[]" anywhere else is text', () => {
  assert.equal(typed('an array [|'), null);
  assert.equal(typed('`[|'), null);
  assert.equal(typed('- item [|'), null);
  assert.equal(typed('```\n[|\n```'), null);
});

test('a box with no text yet is a task already', () => {
  assert.deepEqual(nodeNameListGet(testStateBuild('- [ ]')).slice(-2), ['Task', 'TaskMarker']);
  assert.deepEqual(nodeNameListGet(testStateBuild('- [ ] ')).slice(-2), ['Task', 'TaskMarker']);
});
