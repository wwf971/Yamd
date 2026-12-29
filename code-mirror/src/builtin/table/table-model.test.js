import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gapIndexGet, tableHeaderSet, tablePropsGet, tableAlignSet, tableCellSet, tableColInsert, tableColMove, tableColRemove, tableColWidthReset, tableColWidthSet, tableModelRead, tableModelWrite, tableNew,
  tableRowInsert, tableRowMove, tableRowRemove, tableTemplateGet, tableWidthPropsGet, tableWidthSet,
} from './table-model.js';

test('a table read and written: rows as wide as the header, its alignments kept', () => {
  const model = tableModelRead('| a | b |\n| :--- | ---: |\n| 1 | 2 | 3 |\n| x |');
  assert.deepEqual(model, { alignList: ['left', 'right'], rowList: [['a', 'b'], ['1', '2'], ['x', '']], widthList: [{ mode: 'auto', value: null }, { mode: 'auto', value: null }], width: 'fit', isHeader: true });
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

test('rows and columns moved: a gap between them, the header the first row, what is of a column goes with it', () => {
  const model = tableModelRead('| a | b | c |\n| :- | - | -: |\n| 1 | 2 | 3 |\n| 4 | 5 | 6 |', { cols: '100 auto 2fr' });
  assert.deepEqual([0, 1, 2, 3].map((gap) => gapIndexGet(3, 1, gap)), [0, -1, -1, 2]);
  const moved = tableColMove(model, 0, 3);
  assert.equal(tableModelWrite(moved), '| b | c | a |\n| --- | ---: | :--- |\n| 2 | 3 | 1 |\n| 5 | 6 | 4 |');
  assert.equal(tableWidthPropsGet(moved).cols, 'auto 2fr 100');
  assert.deepEqual(tableRowMove(model, 2, 1).rowList.map((row) => row[0]), ['a', '4', '1']);
  assert.deepEqual(tableRowMove(model, 2, 0).rowList.map((row) => row[0]), ['4', 'a', '1']);
  for (const gap of [1, 2]) assert.equal(tableRowMove(model, 1, gap), model);
  for (const [from, gap] of [[-1, 0], [5, 0], [0, 9]]) assert.equal(tableColMove(model, from, gap), model);
});

test('widths: read, written only where they say something, kept by the changes of the table', () => {
  const widthsOf = (cols, width) => tableModelRead('| a | b | c | d |\n| - | - | - | - |', { cols, width });
  const model = widthsOf('120 auto max240 2fr', 'full');
  assert.equal(tableTemplateGet(model.widthList), '120px auto fit-content(240px) minmax(3em, 2fr)');
  assert.deepEqual(tableWidthPropsGet(model), { width: 'full', cols: '120 auto max240 2fr' });
  assert.deepEqual(tableWidthPropsGet(widthsOf()), { width: undefined, cols: undefined });
  // written by hand: short, odd, out of bounds
  assert.deepEqual(tableWidthPropsGet(widthsOf('nonsense max2fr 5', '9')), { width: '120', cols: 'auto auto 36 auto' });
  assert.equal(tableWidthPropsGet(tableColInsert(model, 1)).cols, '120 auto auto max240 2fr');
  assert.equal(tableWidthPropsGet(tableColRemove(model, 0)).cols, 'auto max240 2fr');
  assert.deepEqual(tableWidthPropsGet(tableColWidthReset(model)), { width: 'full', cols: undefined });
  // a column that takes the room left needs a table that has some
  assert.deepEqual(tableWidthPropsGet(tableColWidthSet(widthsOf(), 1, { mode: 'fill' })), { width: 'full', cols: 'auto 1fr auto auto' });
  assert.equal(tableColWidthSet(widthsOf('', '500'), 1, { mode: 'fill' }).width, 500);
  assert.equal(tableWidthSet(model, 'fit').width, 'fit');
});

test('a table without a header: read and written with its first row where GFM has the header; switched, nothing written is lost', () => {
  const raw = '| a | b |\n| --- | --- |\n| 1 | 2 |';
  const none = tableModelRead(raw, { header: 'none' });
  assert.equal(none.isHeader, false);
  assert.deepEqual(none.rowList, [['a', 'b'], ['1', '2']]);
  assert.equal(tableModelWrite(none), raw);
  assert.deepEqual(tablePropsGet(none), { width: undefined, cols: undefined, header: 'none' });
  // said only where there is none; anything else is a header
  for (const props of [undefined, {}, { header: '' }, { header: 'row' }]) assert.equal(tablePropsGet(tableModelRead(raw, props)).header, undefined);
  // off and on again: the table it was
  const model = tableModelRead(raw);
  const off = tableHeaderSet(model, false);
  assert.deepEqual([off.isHeader, off.rowList], [false, model.rowList]);
  assert.deepEqual(tableHeaderSet(off, true), model);
  assert.equal(tableHeaderSet(model, true), model);
  // a header nobody wrote in goes with it: as /table writes it, or empty; one word written, or the only row: it stays
  const rowsWithout = (header, body = '\n| 1 | 2 |') => tableHeaderSet(tableModelRead(`${header}\n| --- | --- |${body}`), false).rowList;
  for (const header of ['| Column 1 | Column 2 |', '|  |  |', '| Column 1 |  |']) assert.deepEqual(rowsWithout(header), [['1', '2']], header);
  for (const header of ['| Column 1 | b |', '| Column 2 | Column 1 |']) assert.equal(rowsWithout(header).length, 2, header);
  assert.deepEqual(rowsWithout('| Column 1 | Column 2 |', ''), [['Column 1', 'Column 2']]);
  // its rows and columns change as any, and it stays without one
  const changed = tableColInsert(tableRowMove(tableRowInsert(none, 0), 0, 3), 1);
  assert.deepEqual([changed.isHeader, changed.rowList], [false, [['a', '', 'b'], ['1', '', '2'], ['', '', '']]]);
  assert.deepEqual(tableRowRemove(none, 0).rowList, [['1', '2']]);
  assert.deepEqual([tableNew(2, 0, { isHeader: false }).rowList, tableNew(1, 2, { isHeader: false }).rowList], [[['', '']], [[''], ['']]]);
});
