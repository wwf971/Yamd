// The rules of empty lines (code-mirror/doc/behavior/blank-line.md): typing
// and deleting move no line but the one typed, whatever empty lines the text
// needs. What is drawn: code-mirror/test/ui/blank-line.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { testEditorStateBuild, testKeyPress, testStateBuild } from '../../src/test-util.js';
import { blankKept } from '../../src/core/blank-keep.js';
import { liveBlockField } from '../../src/core/draw.js';

// a text with the caret at §, typed and deleted in as the editor takes it (LiveEditor.jsx)
function stateOf(textWithCaret) {
  const pos = textWithCaret.indexOf('§');
  return testStateBuild(textWithCaret.replace('§', ''), { anchor: pos });
}
function keyPress(state, key) {
  const { head } = state.selection.main;
  const spec = key === '⌫'
    ? { changes: { from: head - 1, to: head }, selection: { anchor: head - 1 }, userEvent: 'delete.backward' }
    : { changes: { from: head, insert: key }, selection: { anchor: head + key.length }, userEvent: 'input.type' };
  return blankKept(state.update(spec)).state;
}
const markedOf = (state) => {
  const text = state.doc.toString();
  const { head } = state.selection.main;
  return `${text.slice(0, head)}§${text.slice(head)}`;
};
const typed = (textWithCaret, keyList) => markedOf([...keyList].reduce(keyPress, stateOf(textWithCaret)));

// the rows of the page: the text of each line that is one, the caret's marked
// (none is marked when the caret is on a line that is no line on the page)
function rowListGet(state) {
  const hiddenSet = new Set(state.field(liveBlockField).seamList.filter((seam) => seam.isBlankLine).map((seam) => state.doc.lineAt(seam.to).number));
  const lineCaret = state.doc.lineAt(state.selection.main.head).number;
  const rowList = [];
  for (let number = 1; number <= state.doc.lines; number += 1) {
    if (!hiddenSet.has(number)) rowList.push(number === lineCaret ? '§' : state.doc.line(number).text);
  }
  return rowList;
}

test('blank-line-1: typing into an empty bullet under a paragraph, deleting it: no empty line comes or goes', () => {
  assert.equal(typed('para\n§\n\n## Head\n', '-'), 'para\n\n-§\n\n\n## Head\n');
  assert.equal(typed('para\n§\n\n## Head\n', '- a'), 'para\n- a§\n\n\n## Head\n');
  // all of it deleted again: the text there was
  assert.equal(typed('para\n§\n\n## Head\n', '- a⌫⌫⌫'), 'para\n§\n\n## Head\n');
});

test('blank-line-2: an empty line of the author\'s stays on the page while a bullet or dashes are typed under it', () => {
  assert.equal(typed('para\n\n§', '- a'), 'para\n\n- a§');
  assert.equal(typed('para\n\n§', '- a⌫⌫⌫'), 'para\n\n§');
  assert.equal(typed('para\n\n§\n', '---'), 'para\n\n\n---§\n');
});

// where a person may be typing, and what: ⏎ Enter, ⇧ Shift + Enter, ⌫ Backspace
const KEY_BY_SIGN = { '⏎': 'Enter', '⇧': 'Shift-Enter', '⌫': 'Backspace' };
const BEFORE_LIST = ['', 'para\n', 'para\n\n', 'para\n\n\n', '# Head\n', '- item\n', '- item\n\n', '- item\n- ', '- \n', '1. one\n', '- a\n  - b\n', '- a\n  - ', '- [ ] task\n', '- [ ] ',
  '> quote\n', '> quote\n\n', '> ', '> quote\n> ', '> quote\n>\n> ', '> - item\n> ', '> - a\n>   - ', '> > q\n> > ', '```js\nx\n```\n', '| a |\n| - |\n| 1 |\n\n'];
const AFTER_LIST = ['', '\n', '\n\n\n', '\n## Head\n', '\n\n## Head\n', '\n\n\npara\n', '\n- item\n', '\n\n- item\n', '\n\n1. one\n', '\n\n> quote\n', '\n> more\n', '\n>\n> more\n', '\n\n```js\nx\n```\n'];
const KEY_LIST = ['- ab c⌫⌫⌫⌫⌫⌫', '* a', '+ a', '1. a⏎b⏎⏎', '1. a⏎⌫⌫- b', '- [ ] a⏎b', '- [ ] a⏎⌫⌫⌫', '-⌫', 'word', '## h', '-x', '-⏎',
  '- a⏎b⏎⏎c', '- a⏎⌫⌫⌫', '- a⏎b⌫⌫x', '- a⏎⏎⌫⌫⌫⌫x', '- a⇧b⏎c', '- a⇧⇧x', '- **a**⏎b', '> q⏎r⏎⏎x', '> q⏎⌫⌫', '> - a⏎b⏎⏎', 'word⏎- a⏎', 'word⏎⏎- a', 'a⏎⏎⏎⌫⌫⌫- x', 'a⇧b'];

// the rows over the caret's, its own, and those under it, as they look (the
// numbers of a list may be counted again)
function pageGet(state) {
  const rowList = rowListGet(state).map((text) => (text === '§' ? text : text.replace(/\d+/g, '1').replace(/^[ >]*$/, '')));
  const index = rowList.indexOf('§');
  return { above: rowList.slice(0, index), isCaretShown: index >= 0, below: rowList.slice(index + 1) };
}
const same = (listA, listB) => listA.length === listB.length && listA.every((item, index) => item === listB[index]);

// what is wrong after a key: the rows under the caret stay whatever is
// pressed; those over it too, but Enter may add one (the row left), and a
// deletion may go back into the last
function rowMoved(page, next, sign) {
  if (!next.isCaretShown) return 'the caret on a line that is no line on the page';
  if (!same(page.below, next.below)) return 'the rows under the caret';
  const more = next.above.length - page.above.length;
  if (same(page.above, next.above)) return null;
  if ((sign === '⏎' || sign === '⇧') && more === 1 && same(page.above, next.above.slice(0, -1))) return null;
  if (sign === '⌫' && more === -1 && same(page.above.slice(0, -1), next.above)) return null;
  return 'the rows over the caret';
}

// left out, each for a reason
function leftOutIs(before, after, keys) {
  // "- " typed right above a block makes the block that item's: its lines move in
  if (after.includes('```') && keys.includes('⏎')) return true;
  // a limit (doc/behavior/blank-line.md): leaving a quote that stands in an item
  if (/(?:[-+*]|\[ \]) $/.test(before) && keys.startsWith('> q')) return true;
  // Shift + Enter in the text of a quote leaves the quote: between two quotes
  // that makes an empty line of its own
  return before.includes('> >') && after.startsWith('\n>') && keys.includes('⇧');
}

test('blank-line-3: whatever is typed and deleted, between whatever lines, every other row stays where it was', () => {
  let count = 0;
  const problemList = [];
  for (const before of BEFORE_LIST) {
    for (const after of AFTER_LIST) {
      const start = testEditorStateBuild(`${before}${after}`, { anchor: before.length });
      // no one can put the caret on a hidden line to begin there
      if (!pageGet(start).isCaretShown) continue;
      for (const keys of KEY_LIST) {
        if (leftOutIs(before, after, keys)) continue;
        let state = start;
        let page = pageGet(state);
        let done = '';
        for (const sign of keys) {
          const next = testKeyPress(state, KEY_BY_SIGN[sign] || sign);
          const pageNext = pageGet(next);
          done += sign;
          count += 1;
          const problem = rowMoved(page, pageNext, sign);
          if (problem) {
            problemList.push(`${JSON.stringify(`${before}§${after}`)} ${done}: ${problem}: ${JSON.stringify(page)} -> ${JSON.stringify(pageNext)}`);
            break;
          }
          state = next;
          page = pageNext;
        }
      }
    }
  }
  assert.ok(count > 30000, `${count} keys pressed`);
  assert.deepEqual(problemList, [], `${problemList.length} sequences move a row`);
});
