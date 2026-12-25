import test from 'node:test';
import assert from 'node:assert/strict';
import { cellSet, rowEmptyTake, rowInsert, rowListOfText, rowListRead, rowListWrite, rowMove, rowNew, rowRemove, rowWordsGet } from './key-value-model.js';

const SOURCE = '<dt>Status</dt><dd>in **progress**</dd><dt>Owner</dt><dd>Tim</dd>';

test('a key-value table read and written, in one line', () => {
  assert.deepEqual(rowListRead(SOURCE), [rowNew('Status', 'in **progress**'), rowNew('Owner', 'Tim')]);
  assert.equal(rowListWrite(rowListRead(SOURCE)), SOURCE);
  // nothing between its tags: one empty row
  assert.deepEqual(rowListRead(''), [rowNew()]);
  assert.equal(rowListWrite(rowListRead('')), '<dt></dt><dd></dd>');
});

test('written by hand, incompletely or on lines: read all the same', () => {
  assert.deepEqual(rowListRead('\n  <dt>a</dt>\n  <dt>b</dt><dd>1</dd><dd>2</dd>\n  loose\n'), [rowNew('a'), rowNew('b', '1'), rowNew('', '2 loose')]);
  assert.deepEqual(rowListRead('words'), [rowNew('', 'words')]);
});

test('whatever is typed in a cell stays in it', () => {
  const rowList = [rowNew('</dt>', '</dd><dd>'), rowNew('`', '<dt>'), rowNew('a *b', 'c* <UrlLink title="')];
  const again = rowListRead(rowListWrite(rowList));
  assert.equal(again.length, 3);
  assert.equal(again[2].key, 'a *b');
});

test('rows put, taken away, moved; the last one leaves an empty one', () => {
  const list = [rowNew('a'), rowNew('b'), rowNew('c')];
  const keyList = (rowList) => rowList.map((row) => row.key).join('');
  assert.equal(keyList(rowMove(list, 0, 3)), 'bca');
  assert.equal(keyList(rowMove(list, 2, 0)), 'cab');
  assert.equal(keyList(rowMove(list, 1, 1)), 'abc');
  assert.equal(keyList(rowMove(list, 1, 2)), 'abc');
  assert.equal(keyList(rowInsert(list, 1, rowNew('x'), rowNew('y'))), 'axybc');
  assert.deepEqual(rowRemove([rowNew('a')], 0), [rowNew()]);
  assert.equal(cellSet(list, 1, 'value', 'v')[1].value, 'v');
  assert.equal(keyList(list), 'abc');
  assert.deepEqual(rowEmptyTake([rowNew('a'), rowNew(), rowNew('', ' ')], 1), [rowNew('a'), rowNew()]);
  assert.deepEqual(rowEmptyTake([rowNew()]), [rowNew()]);
});

test('lines pasted are rows: cells of a spreadsheet, or "key: value" on every line', () => {
  assert.deepEqual(rowListOfText('Name\tTim\nCity\tTokyo\n'), [rowNew('Name', 'Tim'), rowNew('City', 'Tokyo')]);
  assert.deepEqual(rowListOfText('- Name: Tim\n- Site: https://x.org'), [rowNew('Name', 'Tim'), rowNew('Site', 'https://x.org')]);
  assert.deepEqual(rowListOfText('名前：太郎\n都市：東京'), [rowNew('名前', '太郎'), rowNew('都市', '東京')]);
  for (const text of ['one line: only', 'a line\nanother: x', 'https://a.org\nhttps://b.org']) assert.equal(rowListOfText(text), null, text);
  assert.equal(rowWordsGet(rowNew('**Site**', '[X](u)')), 'Site: X');
});
