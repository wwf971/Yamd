// The rules of taking lines and blocks of text away from the right-click menu and
// by the keys (code-mirror/doc/behavior/context-menu.md, blank-line.md): what the
// text becomes. The menu itself: code-mirror/test/ui/context-menu.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { testEditorStateBuild, testStateBuild } from '../../src/test-util.js';
import { blankKept, EVENT_BLANK_REMOVE } from '../../src/core/blank-keep.js';
import { liveBlockField } from '../../src/core/draw.js';
import { lineRemoveGet } from '../../src/list/line-remove.js';
import { textMenuGet } from '../../src/menu/text-menu.js';

const menuOf = (textWithCaret) => {
  const pos = textWithCaret.indexOf('§');
  const state = testEditorStateBuild(textWithCaret.replace('§', ''), { anchor: 0 });
  return { state, menu: textMenuGet(state, pos) };
};
const labelList = (textWithCaret) => menuOf(textWithCaret).menu?.entryList.map((entry) => entry.label) ?? null;
// the text once an entry is chosen
const chosen = (textWithCaret, label) => {
  const { state, menu } = menuOf(textWithCaret);
  const view = {
    state,
    plugin: () => null,
    focus() {},
    dispatch(spec) { view.state = blankKept(view.state.update(spec)).state; },
  };
  menu.entryList.find((entry) => entry.label === label).run(view, menu);
  return view.state.doc.toString();
};

test('context-menu-11: what is offered for a line, a paragraph, a heading, a quote, a list element; nothing for a block with a bar of its own', () => {
  assert.deepEqual(labelList('§\n- a\n'), ['Paste', 'Delete this empty line']);
  assert.deepEqual(labelList('pa§ra\n'), ['Paste', 'Delete this paragraph']);
  assert.deepEqual(labelList('one\ntw§o\n'), ['Paste', 'Delete this line', 'Delete this paragraph']);
  assert.deepEqual(labelList('## He§ad\n'), ['Paste', 'Delete this heading']);
  assert.deepEqual(labelList('> a\n> §b\n'), ['Paste', 'Delete this quote']);
  assert.deepEqual(labelList('- a\n  - b§\n'), ['Paste', 'Delete this list element']);
  assert.deepEqual(labelList('- a\n§\n- b\n'), ['Paste', 'Delete this empty line']);
  assert.equal(labelList('```js\nx§\n```\n'), null);
  assert.deepEqual(labelList('§'), ['Paste']);
  // where nothing can be typed, in the source as it is written
  assert.equal(textMenuGet(testStateBuild('para\n', { mode: 'source' }), 1), null);
});

test('context-menu-11: the thing goes with its lines, and no empty line is left double', () => {
  assert.equal(chosen('§\n- a\n  - b\n', 'Delete this empty line'), '- a\n  - b\n');
  assert.equal(chosen('a\n\nb§\n\nc\n', 'Delete this paragraph'), 'a\n\nc\n');
  assert.equal(chosen('a\nb§\nc\n', 'Delete this line'), 'a\nc\n');
  assert.equal(chosen('a\nb§\nc\n', 'Delete this paragraph'), '');
  assert.equal(chosen('a\n\n# H§\n', 'Delete this heading'), 'a\n');
  assert.equal(chosen('a\n\n> q§\n> r\n\nb\n', 'Delete this quote'), 'a\n\nb\n');
  assert.equal(chosen('- a\n- b§\n  - c\n\n  para\n- d\n', 'Delete this list element'), '- a\n- d\n');
  assert.equal(chosen('1. a§\n2. b\n3. c\n', 'Delete this list element'), '1. b\n2. c\n');
  assert.equal(chosen('only§', 'Delete this paragraph'), '');
});

// the rows of the page: every line that is one
const rowListGet = (state) => {
  const hiddenSet = new Set(state.field(liveBlockField).seamList.filter((seam) => seam.isBlankLine).map((seam) => state.doc.lineAt(seam.to).number));
  return Array.from({ length: state.doc.lines }, (_, index) => ({ number: index + 1, text: state.doc.line(index + 1).text })).filter((row) => !hiddenSet.has(row.number));
};

test('blank-line-6: an empty line taken away takes its row and no other, between whatever lines', () => {
  const partList = ['para\n', '# Head\n', '- item\n', '- \n', '1. one\n2. two\n', '- a\n  - b\n', '- [ ] task\n', '> quote\n', '```js\nx\n```\n', '| a |\n| - |\n| 1 |\n', ''];
  let count = 0;
  for (const above of partList) {
    for (const below of partList) {
      for (const blank of ['\n', '\n\n', '\n\n\n']) {
        const state = testEditorStateBuild(above + blank + below, { anchor: 0 });
        const rowList = rowListGet(state);
        for (const row of rowList.filter((one) => one.text === '' && one.number < state.doc.lines)) {
          const next = blankKept(state.update({ ...lineRemoveGet(state, state.doc.line(row.number)), userEvent: EVENT_BLANK_REMOVE, filter: false })).state;
          const expected = rowList.filter((one) => one !== row).map((one) => one.text);
          assert.deepEqual(rowListGet(next).map((one) => one.text), expected, `${JSON.stringify(above + blank + below)}, line ${row.number}: ${JSON.stringify(next.doc.toString())}`);
          count += 1;
        }
      }
    }
  }
  assert.ok(count > 300, `${count} lines taken away`);
});
