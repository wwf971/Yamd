// A key-value table as rows of two cells: read from what stands between its
// tags, changed, written back whole and right. Design: ./key-value.md
//
//   <KeyValue><dt>Status</dt><dd>in **progress**</dd><dt>Owner</dt><dd>Tim</dd></KeyValue>
//
//   row    { key, value }   each one line of Markdown
//
// The names of a list of terms in HTML (dt: a term, dd: what is said of
// it), so a renderer that knows no KeyValue still shows a key and its value.
// Each change answers a new list; the one given is left as it is.

import { lineElementListRead, lineElementWrite, lineTextWordsGet } from '../../comp/line-element.js';

export const KEY_VALUE = 'KeyValue';
// the two cells of a row, in their order
export const CELL_KEY = 'key';
export const CELL_VALUE = 'value';

export const rowNew = (key = '', value = '') => ({ key, value });

const oneLine = (text) => String(text ?? '').replace(/\s*\r?\n\s*/g, ' ').trim();

// the rows between the tags. a key with no value has an empty one; more
// values of one key (as HTML has them) are rows with no key of their own;
// words between the cells are left to the value before them. at least one row
export function rowListRead(source) {
  const rowList = [];
  let isOpen = false;
  for (const part of lineElementListRead(source)) {
    if (part.type === 'element' && part.name === 'dt') {
      rowList.push(rowNew(oneLine(part.inner)));
      isOpen = true;
    } else if (part.type === 'element' && part.name === 'dd') {
      if (isOpen) rowList[rowList.length - 1].value = oneLine(part.inner);
      else rowList.push(rowNew('', oneLine(part.inner)));
      isOpen = false;
    } else {
      const text = oneLine(part.type === 'element' ? part.source : part.text);
      if (text === '') continue;
      if (rowList.length === 0) rowList.push(rowNew());
      const row = rowList[rowList.length - 1];
      row.value = row.value ? `${row.value} ${text}` : text;
      isOpen = false;
    }
  }
  return rowList.length > 0 ? rowList : [rowNew()];
}

export function rowListWrite(rowList) {
  return rowList.map((row) => `${lineElementWrite('dt', {}, { inner: row.key })}${lineElementWrite('dd', {}, { inner: row.value })}`).join('');
}

// ---- changes ----

export const cellSet = (rowList, index, cell, text) => rowList.map((row, at) => (at === index ? { ...row, [cell]: text } : row));

export const rowInsert = (rowList, index, ...rowNewList) => [...rowList.slice(0, index), ...rowNewList, ...rowList.slice(index)];

// a table keeps one row: the last one taken away leaves an empty one
export function rowRemove(rowList, index) {
  const list = rowList.filter((row, at) => at !== index);
  return list.length > 0 ? list : [rowNew()];
}

// a row moved to a place among the rows, said as they stand before the move
export function rowMove(rowList, index, indexTo) {
  const row = rowList[index];
  const list = rowList.filter((one, at) => at !== index);
  return rowInsert(list, indexTo > index ? indexTo - 1 : indexTo, row);
}

export const rowEmptyIs = (row) => !row || (row.key.trim() === '' && row.value.trim() === '');

// the rows left empty taken out, but for one being typed in
export function rowEmptyTake(rowList, indexKept = -1) {
  const list = rowList.filter((row, index) => index === indexKept || !rowEmptyIs(row));
  return list.length > 0 ? list : [rowNew()];
}

// lines pasted as rows: "key<tab>value" (cells copied from a spreadsheet),
// or "key: value" on every line. null when they are not rows
export function rowListOfText(text) {
  const lineList = String(text ?? '').split(/\r?\n/).filter((line) => line.trim() !== '');
  if (lineList.length < 2) return null;
  const splitBy = (read) => {
    const rowList = lineList.map(read);
    return rowList.every(Boolean) ? rowList : null;
  };
  return splitBy((line) => {
    const cellList = line.split('\t');
    return cellList.length > 1 ? rowNew(cellList[0].trim(), cellList.slice(1).join(' ').trim()) : null;
  }) || splitBy((line) => {
    const match = /^\s*(?:[-*+]\s+)?([^:：]{1,60})[:：](?:\s+|(?=[^\x00-\x7f])|$)(.*)$/.exec(line);
    return match ? rowNew(match[1].trim(), match[2].trim()) : null;
  });
}

// the words of a row, beside the pointer while it is dragged
export const rowWordsGet = (row) => [lineTextWordsGet(row.key), lineTextWordsGet(row.value)].filter(Boolean).join(': ') || 'An empty row';
