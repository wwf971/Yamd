// The rules of dividers (code-mirror/doc/behavior/divider.md): what the text
// becomes. What is drawn where: code-mirror/test/ui/divider.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureSyntaxTree } from '@codemirror/language';
import { testStateBuild } from '../../src/test-util.js';
import { liveBlockField, liveUnitListGet } from '../../src/core/draw.js';
import { unitInsertSpecGet, unitRemoveChangeGet } from '../../src/core/unit.js';
import { dragSourceAt, dropPlaceListGet } from '../../src/list/block-drag.js';

// what a change typed by the author makes of a text: "§" where it is made
// and where the caret ends
function typed(textWithCaret, insert, { userEvent = 'input.type', mode } = {}) {
  const pos = textWithCaret.indexOf('§');
  const state = testStateBuild(textWithCaret.replace('§', ''), { mode });
  const next = state.update({ changes: { from: pos, insert }, selection: { anchor: pos + insert.length }, userEvent }).state;
  return caretMarked(next);
}

function caretMarked(state) {
  const doc = state.doc.toString();
  const head = state.selection.main.head;
  return `${doc.slice(0, head)}§${doc.slice(head)}`;
}

// the names of the blocks of a text, from its syntax tree
function blockNameList(state) {
  const nameList = [];
  ensureSyntaxTree(state, state.doc.length, 1000).topNode.cursor().iterate((node) => {
    if (node.name === 'Document') return true;
    nameList.push(node.name);
    return false;
  });
  return nameList;
}

// the text the block layer hides
const hiddenListGet = (state) => state.field(liveBlockField).seamList.map((seam) => state.doc.sliceString(seam.from, seam.to));

const ruleOf = (state) => liveUnitListGet(state).find((unit) => unit.type === 'rule');

test('divider-1: a divider is drawn as one thing on a row of its own', () => {
  const state = testStateBuild('text\n\n---\n\nafter\n');
  const rule = ruleOf(state);
  assert.ok(rule, 'a unit of the kind rule');
  assert.equal(state.doc.sliceString(rule.from, rule.to), '---');
  for (const text of ['***', '___', '- - -']) assert.ok(ruleOf(testStateBuild(`a\n\n${text}\n`)), text);
});

test('divider-2: dashes right under text never make it a heading', () => {
  // typed on an empty line
  assert.equal(typed('text\n§\nnext\n', '-'), 'text\n\n-§\nnext\n');
  // a line "text---" cut in two by Enter
  const cut = typed('text§---\n', '\n', { userEvent: 'input' });
  assert.equal(cut.replace('§', ''), 'text\n\n---\n');
  assert.equal(cut.split('§')[1].startsWith('---'), true, 'the caret before the dashes');
  // pasted
  assert.equal(typed('text\n§', '---', { userEvent: 'input.paste' }).replace('§', ''), 'text\n\n---');
  // the empty line between deleted
  const state = testStateBuild('text\n\n---\n');
  const after = state.update({ changes: { from: 5, to: 6 }, userEvent: 'delete.backward' }).state;
  assert.equal(after.doc.toString(), 'text\n\n---\n');
  assert.deepEqual(blockNameList(after), ['Paragraph', 'HorizontalRule']);
  // under a list item a "-" is the next item
  assert.equal(typed('- item\n§', '-'), '- item\n-§');
});

test('divider-3: the empty line written before the dashes is no line on the page, also on the way', () => {
  for (const dashes of ['-', '--', '---']) {
    const state = testStateBuild(`text\n\n${dashes}\nnext\n`);
    assert.ok(hiddenListGet(state).includes('\n'), dashes);
  }
});

test('divider-4: Enter above a divider makes one line, the empty line before the divider stays hidden', () => {
  const state = testStateBuild('text\n\n---\n');
  const next = state.update({ changes: { from: 4, insert: '\n' }, selection: { anchor: 5 }, userEvent: 'input' }).state;
  assert.equal(next.doc.toString(), 'text\n\n\n---\n');
  // what is hidden: the empty line right before the divider (after the new one)
  const hidden = next.field(liveBlockField).seamList.find((seam) => next.doc.sliceString(seam.from, seam.to) === '\n');
  assert.ok(hidden && hidden.from === 5, 'the line break after the new line hidden');
});

test('divider-8: text typed on the right of a divider goes under it', () => {
  const state = testStateBuild('a\n\n---\n\nb\n');
  const rule = ruleOf(state);
  const spec = unitInsertSpecGet(state, rule.to, 'x');
  assert.equal(caretMarked(state.update({ ...spec, filter: false }).state), 'a\n\n---\nx§\n\nb\n');
});

test('divider-9: text typed on the left of a divider goes above it, apart by an empty line', () => {
  const state = testStateBuild('a\n\n---\n');
  const rule = ruleOf(state);
  const spec = unitInsertSpecGet(state, rule.from, 'x');
  const next = state.update({ ...spec, filter: false }).state;
  assert.equal(caretMarked(next), 'a\n\nx§\n\n---\n');
  assert.ok(ruleOf(next), 'still a divider');
});

test('divider-10: its own mark typed on its right makes it longer', () => {
  const state = testStateBuild('a\n\n---\n');
  const spec = unitInsertSpecGet(state, ruleOf(state).to, '-');
  const next = state.update({ ...spec, filter: false }).state;
  assert.equal(next.doc.toString(), 'a\n\n----\n');
  assert.ok(ruleOf(next));
});

test('divider-12: Backspace on its right takes it away whole, with its line', () => {
  const state = testStateBuild('a\n\n---\nb\n');
  assert.equal(state.update({ changes: unitRemoveChangeGet(state, ruleOf(state)), filter: false }).state.doc.toString(), 'a\n\nb\n');
});

test('divider-14: taken away when selected whole, it leaves no two empty lines in a row', () => {
  const state = testStateBuild('a\n\n---\n\nb\n');
  assert.equal(state.update({ changes: unitRemoveChangeGet(state, ruleOf(state)), filter: false }).state.doc.toString(), 'a\n\nb\n');
});

test('divider-15: "- " typed above a divider leaves it a divider', () => {
  const next = typed('a\n\n-§\n---\n', ' ');
  assert.equal(next, 'a\n\n- §\n---\n');
});

test('divider-16: a divider is dragged between blocks outside lists only', () => {
  const state = testStateBuild('- a\n- b\n\npara\n\n---\n');
  const source = dragSourceAt(state, state.doc.toString().indexOf('---'));
  assert.equal(source.isTopOnly, true);
  const placeList = dropPlaceListGet(state, source);
  assert.ok(placeList.length > 0);
  for (const place of placeList) {
    assert.deepEqual(place.levelList, [0]);
    assert.ok(!(place.chain.length > 0 && place.itemBelow), 'no place between two items');
  }
});

test('divider-17: in the source of the document, dashes are typed as they are', () => {
  assert.equal(typed('text\n§', '-', { mode: 'source' }), 'text\n-§');
});

test('divider-18: a heading underlined in the text as given stays a heading', () => {
  const state = testStateBuild('Title\n=====\n\ntext\n');
  const next = state.update({ changes: { from: state.doc.length, insert: 'x' }, userEvent: 'input.type' }).state;
  assert.equal(next.doc.toString(), 'Title\n=====\n\ntext\nx');
  assert.equal(blockNameList(next)[0], 'SetextHeading1');
});
