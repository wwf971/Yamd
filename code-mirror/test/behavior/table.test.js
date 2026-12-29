// The rules of tables (code-mirror/doc/behavior/table.md): what the text
// becomes. What is drawn where: code-mirror/test/ui/table.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { ensureSyntaxTree } from '@codemirror/language';
import { testStateBuild } from '../../src/test-util.js';
import { liveConfigBuild } from '../../src/live-config.js';
import { liveConfigFacet } from '../../src/core/config.js';
import { docPropField } from '../../src/core/doc-prop.js';
import { liveLanguageBuild } from '../../src/core/extension.js';
import { liveBlockField, liveUnitListGet } from '../../src/core/draw.js';
import { liveOneLineExtension } from '../../src/core/one-line.js';
import { unitEnterBeforeGet, unitEnterGet, unitRemoveChangeGet } from '../../src/core/unit.js';
import { compDefine } from '../../src/comp/comp-define.js';
import { listUnitJoinGet } from '../../src/list/list-content.js';
import { dragSourceAt, dropPlaceListGet, dropSpecGet } from '../../src/list/block-drag.js';
import { slashExtension, slashViewGet } from '../../src/slash/slash-state.js';
import { stylePendingField } from '../../src/style/style-command.js';
import { mathSlashAction } from '../../src/builtin/math/math-form.js';
import { tableForm, tableSlashAction } from '../../src/builtin/table/table-form.js';
import {
  tableAlignSet, tableCellSet, tableColInsert, tableColRemove, tableColRemoveProblem, tableModelRead, tableModelWrite,
  tableRowInsert, tableRowRemove, tableRowRemoveProblem,
} from '../../src/builtin/table/table-model.js';

// the table as the page has it: a component written in its Markdown form
// (builtin/table/table-comp.js, without its React part)
const tableConfig = liveConfigBuild({
  compByName: { Table: compDefine(() => null, { layout: 'block', form: tableForm, editModeList: [{ name: 'cells' }, { name: 'grid' }] }) },
});
const stateOf = (text) => testStateBuild(text, { config: tableConfig, format: 'mdx' });
const tableOf = (state) => liveUnitListGet(state).find((unit) => unit.type === 'comp');

const TABLE = '| a | b |\n| --- | --- |\n| 1 | 2 |';

function caretMarked(state) {
  const doc = state.doc.toString();
  const head = state.selection.main.head;
  return `${doc.slice(0, head)}§${doc.slice(head)}`;
}

// a text typed by the author where "§" stands
function typed(textWithCaret, insert) {
  const pos = textWithCaret.indexOf('§');
  const state = stateOf(textWithCaret.replace('§', ''));
  return caretMarked(state.update({ changes: { from: pos, insert }, selection: { anchor: pos + insert.length }, userEvent: 'input.type' }).state);
}

// what the editor writes from a spec it makes (written at once, filter: false)
const applied = (state, spec) => caretMarked(state.update({ ...spec, filter: false }).state);

// the rows and columns of the table of a state, as the model reads them
const modelOf = (state) => {
  const table = tableOf(state);
  return table ? tableModelRead(state.doc.sliceString(table.from, table.to)) : null;
};

// the names of the blocks holding a position, outermost first
function blockPathAt(state, pos) {
  const nameList = [];
  for (let node = ensureSyntaxTree(state, state.doc.length, 1000).resolveInner(pos, 1); node; node = node.parent) nameList.unshift(node.name);
  return nameList;
}

test('table-1: a GFM table is drawn as one thing on a row of its own, its text hidden', () => {
  const text = `text\n\n${TABLE}\n\nafter\n`;
  const state = stateOf(text);
  const table = tableOf(state);
  assert.ok(table, 'a unit: the table component');
  // its rows and the empty line it owns (Markdown would read a line there as a row)
  assert.equal(text.slice(table.from, table.to), `${TABLE}\n`);
  // its text is covered by what is drawn
  const coverList = state.field(liveBlockField).coverList;
  assert.ok(coverList.some((cover) => cover.from <= table.from && cover.to >= table.from + TABLE.length), 'the pipes never shown');
});

test('table-5: text typed under a table goes on a line of its own, never into a row', () => {
  const after = typed(`text\n\n${TABLE}\n§\nafter\n`, 'x');
  assert.equal(after, `text\n\n${TABLE}\n\nx§\nafter\n`);
  const state = stateOf(after.replace('§', ''));
  assert.deepEqual(modelOf(state).rowList, [['a', 'b'], ['1', '2']], 'the table as it was');
  assert.ok(blockPathAt(state, after.indexOf('x')).includes('Paragraph'), 'the text a paragraph of its own');
  // no empty line under the table yet: one is written first
  assert.equal(typed(`${TABLE}§`, '4'), `${TABLE}\n\n4§`);
  // in a list item: at the item's text column
  assert.equal(typed('- t:\n  | a |\n  | - |\n  | 1 |§\n- b\n', 'x'), '- t:\n  | a |\n  | - |\n  | 1 |\n\n  x§\n- b\n');
});

test('table-6: text typed on the left of a table goes on a line of its own above it', () => {
  const after = typed(`text\n\n§${TABLE}\n`, 'x');
  assert.equal(after, `text\n\nx§\n${TABLE}\n`);
  assert.deepEqual(modelOf(stateOf(after.replace('§', ''))).rowList, [['a', 'b'], ['1', '2']]);
});

test('table-7: Enter on the right of a table that ends its item: a new empty item; else a line under it', () => {
  const entered = (textWithCaret) => {
    const pos = textWithCaret.indexOf('§');
    const state = stateOf(textWithCaret.replace('§', ''));
    const table = liveUnitListGet(state).find((unit) => unit.to === pos);
    return applied(state, unitEnterGet(state, table));
  };
  // a numbered item: the next number, the numbers after counted again
  assert.equal(entered('1. a\n2. t:\n   | a |\n   | - |\n   | 1 |§\n3. c\n'), '1. a\n2. t:\n   | a |\n   | - |\n   | 1 |\n3. §\n4. c\n');
  // a bullet item, the table owning the empty line under it
  assert.equal(entered('- t:\n  | a |\n  | - |\n  | 1 |\n§\n- b\n'), '- t:\n  | a |\n  | - |\n  | 1 |\n- §\n\n- b\n');
  // more of its item after it: a line of its own under it, at the text column
  assert.equal(entered('- t:\n  | a |\n  | - |\n  | 1 |\n§\n  more\n'), '- t:\n  | a |\n  | - |\n  | 1 |\n\n  §\n  more\n');
  // of no item: a line under it, apart from its rows
  assert.equal(entered(`${TABLE}\n§`), `${TABLE}\n\n§`);
});

test('table-8: Enter on the left of a table: a line above it; beside a bullet, an item above it', () => {
  const entered = (textWithCaret) => {
    const pos = textWithCaret.indexOf('§');
    const state = stateOf(textWithCaret.replace('§', ''));
    return applied(state, unitEnterBeforeGet(state, liveUnitListGet(state).find((unit) => unit.from === pos)));
  };
  assert.equal(entered(`text\n\n§${TABLE}\n`), `text\n\n\n§${TABLE}\n`);
  assert.equal(entered('- §| a |\n  | - |\n  | 1 |\n'), '- \n- §| a |\n  | - |\n  | 1 |\n');
});

test('table-9: "- " typed on the left of a table makes it the text of a new item', () => {
  // "-" typed there goes above it (table-6), the space after it joins them
  const after = typed(`text\n\n-§\n${TABLE}\n`, ' ');
  assert.equal(after.replace('§', ''), 'text\n\n- | a | b |\n  | --- | --- |\n  | 1 | 2 |\n');
  const state = stateOf(after.replace('§', ''));
  assert.ok(tableOf(state), 'still the table');
  assert.ok(blockPathAt(state, tableOf(state).from).includes('ListItem'), 'an element of the item');
});

test('table-10: Backspace on the right of a table takes it away whole, with the empty line it owns', () => {
  const removed = (text) => {
    const state = stateOf(text);
    return state.update({ changes: unitRemoveChangeGet(state, tableOf(state)), filter: false }).state.doc.toString();
  };
  assert.equal(removed(`text\n\n${TABLE}\n\nafter\n`), 'text\n\nafter\n');
  assert.equal(removed('1. t:\n   | a |\n   | - |\n   | 1 |\n\n2. b\n'), '1. t:\n2. b\n');
});

test('table-11: Backspace on the left of a table right under a list joins it to the item above', () => {
  const state = stateOf(`- a\n\n${TABLE}\n`);
  const table = tableOf(state);
  const after = applied(state, listUnitJoinGet(state, table.from, table.to));
  assert.equal(after.replace('§', ''), '- a\n  | a | b |\n  | --- | --- |\n  | 1 | 2 |\n');
  const next = stateOf(after.replace('§', ''));
  assert.equal(after.indexOf('§'), tableOf(next).from, 'the caret on its left');
  assert.deepEqual(modelOf(next).rowList, [['a', 'b'], ['1', '2']], 'the table as it was');
  assert.ok(blockPathAt(next, tableOf(next).from).includes('ListItem'), 'an element of the item');
});

test('table-13: a table selected whole and taken away leaves no two empty lines in a row', () => {
  const state = stateOf(`a\n\n${TABLE}\n\nb\n`);
  assert.equal(state.update({ changes: unitRemoveChangeGet(state, tableOf(state)), filter: false }).state.doc.toString(), 'a\n\nb\n');
});

test('table-14: the line breaks around a table are never deleted alone; taken whole it goes', () => {
  const text = `para\n${TABLE}\n\nafter\n`;
  const changed = (change) => stateOf(text).update({ changes: change, userEvent: 'delete' }).state.doc.toString();
  const at = text.indexOf('| a');
  assert.equal(changed({ from: at - 1, to: at }), text, 'the line break before it');
  const end = text.indexOf('\nafter');
  assert.equal(changed({ from: end, to: end + 1 }), text, 'the line break after it');
  assert.equal(changed({ from: at, to: end + 1 }), 'para\nafter\n', 'a change over all of it');
});

test('table-16: a pipe or a line break typed in a cell leaves the table as it was', () => {
  const model = tableModelRead(TABLE);
  const written = tableModelWrite(tableCellSet(model, 1, 0, 'x | y\nz'));
  assert.equal(written, '| a | b |\n| --- | --- |\n| x \\| y z | 2 |');
  const state = stateOf(`${written}\n`);
  assert.deepEqual(modelOf(state).rowList, [['a', 'b'], ['x | y z', '2']], 'two columns still, the pipe in its cell');
  // the field of a cell: a line break typed or pasted is a space
  const field = EditorState.create({ doc: 'p', extensions: [liveOneLineExtension] });
  assert.equal(field.update({ changes: { from: 1, insert: '\nq\nr' }, userEvent: 'input.paste' }).state.doc.toString(), 'p q r');
});

test('table-17: a table keeps its header and one column', () => {
  const one = tableModelRead('| a |\n| --- |');
  assert.notEqual(tableRowRemoveProblem(one), '', 'the header: said why it stays');
  assert.notEqual(tableColRemoveProblem(one), '', 'the last column: said why it stays');
  assert.deepEqual(tableRowRemove(one, 0), one);
  assert.deepEqual(tableColRemove(one, 0), one);
});

test('table-19: the tools of the grid: rows and columns put and taken away, the alignment of a column', () => {
  let model = tableModelRead(TABLE);
  model = tableRowInsert(model, 2);
  model = tableColInsert(model, 2);
  model = tableAlignSet(model, 1, 'center');
  assert.equal(tableModelWrite(model), '| a | b |  |\n| --- | :---: | --- |\n| 1 | 2 |  |\n|  |  |  |');
  assert.equal(tableModelWrite(tableColRemove(tableRowRemove(model, 2), 2)), '| a | b |\n| --- | :---: |\n| 1 | 2 |');
});

test('table-22: a cell of Markdown is drawn as the document draws it; plain text as it is', () => {
  const text = '| plain | **bold** | $x^2$ | <Badge text="new" /> |\n| --- | --- | --- | --- |\n';
  const state = stateOf(text);
  let node;
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({ enter(one) { if (one.name === 'Table' && !node) node = one.node; } });
  const read = tableForm.read(node, { textGet: (from, to) => state.doc.sliceString(from, to) });
  assert.deepEqual(read.parsed.rowList[0].map((cell) => cell.isPlain), [true, false, false, false]);
});

test('table-23: the slash menu in a cell offers only what stands in a line', () => {
  const Comp = () => null;
  const config = liveConfigBuild({
    slashActionList: [mathSlashAction],
    compByName: { MathInline: compDefine(Comp, { layout: 'inline' }) },
  });
  const nameListOffered = (extensionList) => {
    let state = EditorState.create({
      doc: 'x ',
      selection: { anchor: 2 },
      extensions: [liveConfigFacet.of(config), docPropField.init(() => ({ format: 'mdx', mode: 'edit' })), liveLanguageBuild(config, 'mdx'), stylePendingField, slashExtension, ...extensionList],
    });
    state = state.update({ changes: { from: 2, insert: '/' }, selection: { anchor: 3 }, userEvent: 'input.type' }).state;
    return slashViewGet(state).itemList.map((item) => item.id).sort();
  };
  assert.deepEqual(nameListOffered([liveOneLineExtension]), ['image', 'math'], 'in a cell: an image, the formula in the line');
  assert.deepEqual(nameListOffered([]), ['code', 'image', 'math', 'table'], 'in the document: all of them');
});

test('table-24: /table writes a table of two columns and two rows, its first cell opened; /table 3x4 of its size', () => {
  const effect = tableSlashAction.run({});
  assert.equal(effect.source, '| Column 1 | Column 2 |\n| --- | --- |\n|  |  |\n|  |  |');
  assert.equal(effect.isEditOpened, true);
  for (const param of ['3x4', '3 4', '3 × 4']) {
    const [item] = tableSlashAction.param.itemListGet(param, {});
    assert.equal(item.id, '3x4', param);
    const model = tableModelRead(tableSlashAction.param.itemChoose(item, param, {}).source);
    assert.equal(model.alignList.length, 3);
    assert.equal(model.rowList.length, 5, 'a header and four rows');
  }
});

test('table-26: a table dragged into a list is an item of it; between blocks it stays a block', () => {
  const moved = (text, aboveText, belowText, level) => {
    const state = stateOf(text);
    const source = dragSourceAt(state, text.indexOf('| a'));
    assert.equal(source.kind, 'block');
    const place = dropPlaceListGet(state, source).find((one) => (
      one.levelList.includes(level)
      && (one.aboveTo === null ? null : state.doc.lineAt(one.aboveTo).text) === aboveText
      && (one.belowFrom === null ? null : state.doc.lineAt(one.belowFrom).text) === belowText));
    assert.ok(place, `a place between ${aboveText} and ${belowText} at level ${level}`);
    return state.update({ ...dropSpecGet(state, source, place, level), filter: false }).state.doc.toString();
  };
  const text = `- a\n- b\n\n${TABLE}\n\nend\n`;
  assert.equal(moved(text, '- a', '- b', 1), '- a\n- | a | b |\n  | --- | --- |\n  | 1 | 2 |\n- b\n\nend\n');
  assert.equal(moved(text, 'end', null, 0), `- a\n- b\n\nend\n\n${TABLE}\n`);
});

const MARKER = '<!--renderComp=Table,width=full,cols=120 auto-->';

test('table-30: the widths of a table stand in a comment over it, one thing with it; none where nothing is set', () => {
  for (const [before, pad] of [['', ''], ['text\n\n', ''], ['- ', '  '], ['- item\n  ', '  ']]) {
    const lines = TABLE.split('\n').join(`\n${pad}`);
    const state = stateOf(`${before}${MARKER}\n${pad}${lines}\n\nafter\n`);
    const unit = tableOf(state);
    // from its first line on, where it leads that line
    assert.equal(unit.from, before === '- ' ? before.length : before.lastIndexOf('\n') + 1, `the comment is of the table: ${JSON.stringify(before)}`);
    const { data } = state.field(liveBlockField).thingList.find((thing) => thing.data?.compName === 'Table');
    assert.deepEqual(data.props, { width: 'full', cols: '120 auto' });
    assert.equal(data.raw.split('\n').map((line) => line.trim()).join('\n'), TABLE);
  }
  assert.equal(tableForm.write({ raw: TABLE, props: { cols: '120 auto', width: 'full' } }), `${MARKER}\n${TABLE}`);
  assert.equal(tableForm.write({ raw: TABLE, props: { width: undefined, cols: undefined } }), TABLE);
  // a comment that stands apart from a table, or names something else, is a comment
  for (const text of [`${MARKER}\n\n${TABLE}\n`, `<!--renderComp=Other-->\n${TABLE}\n`]) assert.equal(tableOf(stateOf(text)).from, text.indexOf('| a'));
});

test('table-30: a table with widths is taken away, joined to a list and dragged with its comment', () => {
  const text = `- a\n\n${MARKER}\n${TABLE}\n\nend\n`;
  const state = stateOf(text);
  const unit = tableOf(state);
  assert.equal(state.update({ changes: unitRemoveChangeGet(state, unit), filter: false }).state.doc.toString(), '- a\n\nend\n');
  assert.ok(applied(state, listUnitJoinGet(state, unit.from, unit.to)).replace('§', '').startsWith(`- a\n  ${MARKER}\n  | a | b |\n  | --- | --- |\n`));
  const source = dragSourceAt(state, text.indexOf('| a'));
  assert.equal(state.doc.sliceString(source.lineFrom, source.lineTo), `${MARKER}\n${TABLE}`);
  // text typed under it, on its left
  assert.equal(typed(`${MARKER}\n${TABLE}\n§`, 'x'), `${MARKER}\n${TABLE}\n\nx§`);
});

test('table-33: a table without a header is written with a comment over it that says so; /table makes one', () => {
  const text = '| 1 | 2 |\n| --- | --- |\n| 3 | 4 |';
  const written = tableForm.write({ raw: text, props: { header: 'none' } });
  assert.equal(written, `<!--renderComp=Table,header=none-->\n${text}`);
  assert.equal(tableForm.write({ raw: text, props: { header: 'none', cols: '80 auto', width: 'full' } }), `<!--renderComp=Table,width=full,cols=80 auto,header=none-->\n${text}`);
  assert.equal(tableForm.write({ raw: text, props: { header: undefined } }), text);
  const idList = tableSlashAction.param.itemListGet('3x4', {}).map((item) => item.id);
  assert.deepEqual(idList.slice(0, 2), ['3x4', '3x4 no header']);
  assert.ok(tableSlashAction.param.itemListGet('', {}).some((item) => item.id === '2x2 no header'));
  const [item] = tableSlashAction.param.itemListGet('3x1 no header', {});
  assert.equal(tableSlashAction.param.itemChoose(item, '', {}).source, '<!--renderComp=Table,header=none-->\n|  |  |  |\n| --- | --- | --- |');
  assert.equal(new Set(idList).size, idList.length, 'each size once');
});
