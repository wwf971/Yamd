// The rules of words composed by an input method (code-mirror/doc/behavior/compose.md):
// where the line for one is made. What the browser does with it: test/ui/compose.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureSyntaxTree } from '@codemirror/language';
import { unitComposedSpecGet, unitRoomSpecGet } from '../../src/core/unit-compose.js';
import { unitInsertSpecGet } from '../../src/core/unit.js';
import { testStateBuild } from '../../src/test-util.js';

const stateOf = (text) => {
  const state = testStateBuild(text);
  ensureSyntaxTree(state, state.doc.length, 1000);
  return state;
};
const TEXT_LIST = ['- a\n- ```js\n  x\n  ```\n- b\n', 'a\n\n```js view=label\nx\n```\n\nb\n', 'a\n\n---\n\nb\n'];

test('compose-1: the line made for a word is the one a letter typed there would stand on', () => {
  for (const text of TEXT_LIST) {
    const state = stateOf(text);
    let count = 0;
    for (let pos = 0; pos <= text.length; pos += 1) {
      const room = unitRoomSpecGet(state, pos);
      const typed = unitInsertSpecGet(state, pos, '接');
      assert.equal(room === null, typed === null, `${JSON.stringify(text)} at ${pos}`);
      if (!room) continue;
      count += 1;
      const roomState = state.update({ ...room, filter: false }).state;
      const { head } = roomState.selection.main;
      const word = roomState.update({ changes: { from: head, insert: '接' }, selection: { anchor: head + 1 }, filter: false }).state;
      const expected = state.update({ ...typed, filter: false }).state;
      assert.equal(word.doc.toString(), expected.doc.toString());
      assert.equal(word.selection.main.head, expected.selection.main.head);
    }
    assert.equal(count, 2, 'before it and after it');
  }
});

test('compose-3: whatever the browser made of a word, it is put where it would have been typed', () => {
  const text = '- a\n- ```js\n  x\n  ```\n- b\n';
  const begun = stateOf(text);
  const pos = text.indexOf('```js');
  // the browser wrote it before the marker of the item
  const broken = stateOf('- a\n接- ```js\n  x\n  ```\n- b\n');
  const spec = unitComposedSpecGet(broken, begun, pos, '接');
  const { state } = broken.update({ ...spec, filter: false });
  assert.equal(state.doc.toString(), '- a\n- 接\n  ```js\n  x\n  ```\n- b\n');
  assert.equal(state.selection.main.head, '- a\n- 接'.length);
  // right already: nothing to do
  assert.equal(unitComposedSpecGet(state, begun, pos, '接'), null);
});
