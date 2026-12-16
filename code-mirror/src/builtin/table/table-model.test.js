import test from 'node:test';
import assert from 'node:assert/strict';
import {
  tableAlignSet, tableCellSet, tableColInsert, tableColRemove, tableModelRead, tableModelWrite, tableNew, tableRowInsert, tableRowRemove,
} from './table-model.js';

test('a table read and written: rows as wide as the header, its alignments kept', () => {
  const model = tableModelRead('| a | b |\n| :--- | ---: |\n| 1 | 2 | 3 |\n| x |');
  assert.deepEqual(model, { alignList: ['left', 'right'], rowList: [['a', 'b'], ['1', '2'], ['x', '']] });
  assert.equal(tableModelWrite(model), '| a | b |\n| :--- | ---: |\n| 1 | 2 |\n| x |  |');
  // written without pipes at its ends, or indented in an item
  assert.deepEqual(tableModelRead('a | b\n--|--\n   1 | 2').rowList, [['a', 'b'], ['1', '2']]);
});

test('a pipe typed in a cell stays in the cell', () => {
  const model = tableCellSet(tableModelRead('| a |\n| - |\n| 1 |'), 1, 0, 'x | y\nz');
  assert.equal(tableModelWrite(model), '| a |\n| --- |\n| x \\| y z |');
  assert.equal(tableModelRead(tableModelWrite(model)).rowList[1][0], 'x | y z');
});

test('rows and columns put and taken away; a table keeps a header and a column', () => {
  let model = tableNew(2, 1);
  assert.equal(tableModelWrite(model), '| Column 1 | Column 2 |\n| --- | --- |\n|  |  |');
  model = tableColInsert(tableRowInsert(model, 1), 1);
  assert.deepEqual(model.rowList, [['Column 1', '', 'Column 2'], ['', '', ''], ['', '', '']]);
  model = tableAlignSet(model, 1, 'center');
  assert.equal(model.alignList[1], 'center');
  model = tableColRemove(tableColRemove(tableColRemove(model, 0), 0), 0);
  assert.equal(model.alignList.length, 1);
  model = tableRowRemove(tableRowRemove(tableRowRemove(model, 0), 0), 0);
  assert.equal(model.rowList.length, 1);
});

test('the form of a table: whether each cell is plain text, by column, an empty cell keeping its place', async () => {
  const { testStateBuild } = await import('../../test-util.js');
  const { ensureSyntaxTree } = await import('@codemirror/language');
  const { tableForm } = await import('./table-form.js');
  const text = '| a | | c |\n| - | - | - |\n|  | **b** | x |\n';
  const state = testStateBuild(text);
  let node;
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({ enter(one) { if (one.name === 'Table' && !node) node = one.node; } });
  const read = tableForm.read(node, { textGet: (from, to) => state.doc.sliceString(from, to) });
  assert.equal(read.raw, text.trimEnd());
  assert.deepEqual(read.parsed.rowList[0], [{ isPlain: true }, null, { isPlain: true }]);
  assert.deepEqual(read.parsed.rowList[1], [null, { isPlain: false }, { isPlain: true }]);
  assert.equal(tableForm.isLineAfterTaken, true);
});
