import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorSelection } from '@codemirror/state';
import { testStateBuild } from '../test-util.js';
import { liveUnitListGet } from './draw.js';
import { unitEnterBeforeGet, unitEnterGet, unitInsertSpecGet, unitRemoveChangeGet } from './unit.js';
import { compDefine } from '../comp/comp-define.js';
import { liveConfigBuild } from '../live-config.js';
import { caretCanonicalGet, rangeCanonicalGet, seamChainListBuild } from './caret.js';

// what is typed where "§" stands: the new text with "§" where the caret goes
function typed(textWithCaret, insert) {
  const pos = textWithCaret.indexOf('§');
  const state = testStateBuild(textWithCaret.replace('§', ''));
  const next = state.update({ changes: { from: pos, insert }, selection: { anchor: pos + insert.length }, userEvent: 'input.type' }).state;
  const doc = next.doc.toString();
  const caret = next.selection.main.head;
  return `${doc.slice(0, caret)}§${doc.slice(caret)}`;
}

const changed = (text, change) => testStateBuild(text).update({ changes: change, userEvent: 'delete' }).state.doc.toString();
const unitOf = (text) => {
  const state = testStateBuild(text);
  return { state, unit: liveUnitListGet(state)[0] };
};

test('a table owns the blank line under it: its unit ends there', () => {
  const text = '- t:\n  | a |\n  | - |\n  | 1 |\n\n- b\n';
  const { unit } = unitOf(text);
  assert.equal(unit.type, 'table');
  assert.equal(text.slice(unit.from, unit.to), '  | a |\n  | - |\n  | 1 |\n');
  // with no blank line under it, its last row
  const { unit: unitBare } = unitOf('| a |\n| - |\n| 1 |');
  assert.equal(unitBare.to, '| a |\n| - |\n| 1 |'.length);
});

test('text typed right after a table: right under it, never a row of it', () => {
  // after the blank line it owns: one line break
  assert.equal(typed('- t:\n  | a |\n  | - |\n  | 1 |\n§\n- b\n', 'x'), '- t:\n  | a |\n  | - |\n  | 1 |\n\n  x§\n- b\n');
  // no blank line under it: one written first
  assert.equal(typed('| a |\n| - |\n| 1 |§', 'x'), '| a |\n| - |\n| 1 |\n\nx§');
  assert.equal(typed('- t:\n  | a |\n  | - |\n  | 1 |§\n- b\n', 'x'), '- t:\n  | a |\n  | - |\n  | 1 |\n\n  x§\n- b\n');
});

test('text typed right before a unit: a line of its own above it', () => {
  assert.equal(typed('para\n\n§| a |\n| - |\n| 1 |\n', 'x'), 'para\n\nx§\n| a |\n| - |\n| 1 |\n');
});

test('the line breaks around a unit are never deleted alone', () => {
  const text = 'para\n| a |\n| - |\n| 1 |\n\nafter\n';
  const at = text.indexOf('| a |');
  assert.equal(changed(text, { from: at - 1, to: at }), text);
  const end = text.indexOf('\nafter');
  assert.equal(changed(text, { from: end, to: end + 1 }), text);
  // a change over all of it may take it
  assert.equal(changed(text, { from: at, to: end + 1 }), 'para\nafter\n');
});

test('a unit taken away whole: its lines, the blank line it owns with them', () => {
  const removed = (text) => {
    const { state, unit } = unitOf(text);
    return state.update({ changes: unitRemoveChangeGet(state, unit), filter: false }).state.doc.toString();
  };
  assert.equal(removed('1. t:\n   | a |\n   | - |\n   | 1 |\n\n2. b\n'), '1. t:\n2. b\n');
  assert.equal(removed('para\n\n| a |\n| - |\n| 1 |'), 'para\n');
});

test('a code block is a unit: the end of its closing fence is the place after it', () => {
  const text = '- a\n  ```js\n  x\n  ```\n- b\n';
  const { state, unit } = unitOf(text);
  assert.equal(unit.type, 'code');
  assert.equal(unit.isLines, true);
  assert.equal(text.slice(unit.from, unit.to), '  ```js\n  x\n  ```');
  // typed after it: under it, in its item (written at once, as the editor
  // does from what is typed: the frame of the block holds that place)
  const spec = unitInsertSpecGet(state, unit.to, 'y');
  const next = state.update({ ...spec, filter: false }).state;
  assert.equal(next.doc.toString(), '- a\n  ```js\n  x\n  ```\n  y\n- b\n');
  assert.equal(next.selection.main.head, next.doc.toString().indexOf('  y') + 3);
  // taken away whole after it
  assert.equal(state.update({ changes: unitRemoveChangeGet(state, unit), filter: false }).state.doc.toString(), '- a\n- b\n');
});

test('the end of a seam marked as an end stop: a place for the arrow keys only', () => {
  const chainList = seamChainListBuild([{ from: 5, to: 9, caret: 'before', isEndStop: true }]);
  assert.equal(caretCanonicalGet(chainList, 9), 5);
  assert.equal(caretCanonicalGet(chainList, 9, false, true), 9);
  assert.equal(caretCanonicalGet(chainList, 7, false, true), 5);
});

// Enter where "§" stands, right after or right before the unit there (mdx,
// with a callout)
const configCallout = liveConfigBuild({ compByName: { Callout: compDefine(() => null) } });
function entered(textWithCaret) {
  const pos = textWithCaret.indexOf('§');
  const state = testStateBuild(textWithCaret.replace('§', ''), { config: configCallout, format: 'mdx' });
  const unitList = liveUnitListGet(state);
  const unitBefore = unitList.find((unit) => unit.to === pos);
  const result = unitBefore ? unitEnterGet(state, unitBefore) : unitEnterBeforeGet(state, unitList.find((unit) => unit.from === pos));
  const next = state.update({ ...result, filter: false }).state;
  const doc = next.doc.toString();
  const caret = next.selection.main.head;
  return `${doc.slice(0, caret)}§${doc.slice(caret)}`;
}

test('Enter right after a component that ends its item: the next item', () => {
  assert.equal(entered('- <Callout type="info">\n  kids\n  </Callout>§\n- b\n'), '- <Callout type="info">\n  kids\n  </Callout>\n- §\n- b\n');
  assert.equal(entered('1. a\n   <Callout>\n   kids\n   </Callout>§\n2. b\n'), '1. a\n   <Callout>\n   kids\n   </Callout>\n2. §\n3. b\n');
  // more of its item after it: a line of its own under it, at the text column
  assert.equal(entered('- a\n  <Callout>\n  kids\n  </Callout>§\n  more\n'), '- a\n  <Callout>\n  kids\n  </Callout>\n  §\n  more\n');
});

test('Enter right before a component: a line above it; beside a bullet, an item above it', () => {
  assert.equal(entered('text\n\n§<Callout>\nkids\n</Callout>\n'), 'text\n\n\n§<Callout>\nkids\n</Callout>\n');
  assert.equal(entered('1. §<Callout>\n   kids\n   </Callout>\n'), '1. \n2. §<Callout>\n   kids\n   </Callout>\n');
});

test('"- " typed right above a unit makes it the text of a new item', () => {
  const state = testStateBuild('text\n\n-\n```js\nx\n```\n');
  const pos = state.doc.toString().indexOf('-\n') + 1;
  const next = state.update({ changes: { from: pos, insert: ' ' }, selection: { anchor: pos + 1 }, userEvent: 'input.type' }).state;
  assert.equal(next.doc.toString(), 'text\n\n- ```js\n  x\n  ```\n');
});

test('a selection that holds only hidden text is a caret at the kept position of that place', () => {
  // the code of a block ends at 5, its closing fence is hidden to 9
  const chainList = seamChainListBuild([{ from: 5, to: 9, caret: 'before', isEndStop: true }]);
  const read = (range) => { const kept = rangeCanonicalGet(chainList, range); return kept ? `${kept.anchor}-${kept.head}` : 'as it is'; };
  assert.equal(read(EditorSelection.range(5, 9)), '5-5');
  assert.equal(read(EditorSelection.range(9, 5)), '5-5');
  assert.equal(read(EditorSelection.range(6, 8)), '5-5');
  // a caret at either position of the place: the kept one
  assert.equal(read(EditorSelection.cursor(9)), '5-5');
  assert.equal(read(EditorSelection.cursor(5)), 'as it is');
  // a selection that shows something keeps what it shows: its end before the hidden text after it
  assert.equal(read(EditorSelection.range(2, 9)), '2-5');
  assert.equal(read(EditorSelection.range(2, 5)), 'as it is');
  // what leads a line (kept after it): a selection of it alone is a caret after it
  const leadList = seamChainListBuild([{ from: 0, to: 2, caret: 'after' }]);
  const lead = rangeCanonicalGet(leadList, EditorSelection.range(0, 2));
  assert.equal(`${lead.anchor}-${lead.head}`, '2-2');
});

test('a position a seam names is a stop of its chain for the arrow keys only', () => {
  const chainList = seamChainListBuild([{ from: 0, to: 2, caret: 'after' }, { from: 2, to: 6, caret: 'after', stopList: [0] }]);
  assert.equal(caretCanonicalGet(chainList, 0), 6);
  assert.equal(caretCanonicalGet(chainList, 0, false, true), 0);
  assert.equal(caretCanonicalGet(chainList, 2, false, true), 6);
});

test('a rule stays a rule on a row of its own', () => {
  const type = (textWithCaret, insert) => {
    const pos = textWithCaret.indexOf('§');
    const state = testStateBuild(textWithCaret.replace('§', ''));
    const spec = unitInsertSpecGet(state, pos, insert);
    const next = state.update({ ...spec, filter: false }).state;
    const doc = next.doc.toString();
    return `${doc.slice(0, next.selection.main.head)}§${doc.slice(next.selection.main.head)}`;
  };
  // after it: a line of its own; its own marks lengthen it
  assert.equal(type('a\n\n---§\n\nb\n', 'x'), 'a\n\n---\nx§\n\nb\n');
  assert.equal(type('a\n\n---§\n', '-'), 'a\n\n----§\n');
  // before it: apart by a blank line, never the underline of a heading
  assert.equal(type('a\n\n§---\n', 'x'), 'a\n\nx§\n\n---\n');
});

test('a unit taken away between two blank lines leaves one', () => {
  const { state, unit } = unitOf('a\n\n| x |\n| - |\n| 1 |\n\nb\n');
  assert.equal(state.update({ changes: unitRemoveChangeGet(state, unit), filter: false }).state.doc.toString(), 'a\n\nb\n');
});
