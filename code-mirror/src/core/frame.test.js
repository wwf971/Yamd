import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../test-util.js';

function changed(text, change, { anchor } = {}) {
  const state = testStateBuild(text, { anchor });
  const next = state.update({ changes: change, userEvent: 'delete' }).state;
  return next.doc.toString();
}
const at = (text, needle, offset = 0) => text.indexOf(needle) + offset;

test('the marks of a style are not deleted on their own', () => {
  const text = 'a **bold** b';
  assert.equal(changed(text, { from: at(text, '**'), to: at(text, '**', 2) }), text);
  // a selection from inside the bold text to after it keeps the closing marks
  assert.equal(changed(text, { from: at(text, 'ld'), to: text.length }), 'a **bo**');
  // taken whole, it goes
  assert.equal(changed(text, { from: at(text, '**'), to: at(text, '** b', 2) }), 'a  b');
});

test('the last letter of a style deleted takes its marks', () => {
  assert.equal(changed('a **b** c', { from: 4, to: 5 }), 'a  c');
  assert.equal(changed('a ***b*** c', { from: 5, to: 6 }), 'a  c');
  assert.equal(changed('a [x](u) c', { from: 3, to: 4 }), 'a  c');
  // replaced, it stays
  const state = testStateBuild('a **b** c');
  assert.equal(state.update({ changes: { from: 4, to: 5, insert: 'z' } }).state.doc.toString(), 'a **z** c');
});

test('the address of a link is not typed in place; its text is', () => {
  const text = 'see [the site](https://x.org) now';
  assert.equal(changed(text, { from: at(text, 'x.org'), to: at(text, 'x.org', 1) }), text);
  assert.equal(changed(text, { from: at(text, 'the '), to: at(text, 'the ', 4) }), 'see [site](https://x.org) now');
});

test('the box of a task is taken away whole, or not at all', () => {
  const text = '- [ ] task\n';
  assert.equal(changed(text, { from: 3, to: 4 }), text);
  assert.equal(changed(text, { from: 2, to: 6 }), '- task\n');
});

test('the # of a heading is kept, and an empty heading stays one', () => {
  const text = '# Title\n';
  assert.equal(changed(text, { from: 0, to: 1 }), text);
  assert.equal(changed(text, { from: 2, to: 7 }), '# \n');
  // a change coming into the line from before takes it: two lines joined
  assert.equal(changed('para\n# Title\n', { from: 2, to: 9 }), 'patle\n');
});

test('an escaped character deleted takes its backslash', () => {
  assert.equal(changed('a \\* b', { from: 3, to: 4 }), 'a  b');
});
