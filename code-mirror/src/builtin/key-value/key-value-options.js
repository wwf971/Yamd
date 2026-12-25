// What a key-value table is, without how it is drawn (KeyValueComp.jsx): its
// edit mode, the source of a new one, and what becomes of its rows when they
// are dragged. Kept apart from React so that it loads in node.
// Design: ./key-value.md

import { CELL_KEY, CELL_VALUE, KEY_VALUE, rowInsert, rowListRead, rowListWrite, rowMove, rowNew, rowRemove, rowWordsGet } from './key-value-model.js';

export { CELL_KEY, CELL_VALUE, KEY_VALUE };

// the edit of its cells, in place
export const KEY_VALUE_EDIT_CELLS = 'cells';

// its rows, dragged (drag/hold.js): the key of a row is its number, a place
// the number of the row it goes before
export const keyValueHold = Object.freeze({
  take(data, index) {
    const rowList = rowListRead(data.children);
    const row = rowList[index];
    if (!row) return undefined;
    // in a line of text, or in a folder: "key: value"
    const text = [row.key, row.value].filter((one) => one.trim() !== '').join(': ');
    return { piece: { text, name: rowWordsGet(row), row }, change: { children: rowListWrite(rowRemove(rowList, index)) } };
  },
  put(data, place, piece) {
    if (piece.why) return { why: `${piece.why}: a row holds what is written in a line.` };
    const rowList = rowListRead(data.children);
    // a row of another table stays one; anything else is the value of a new row, its key left to be typed
    const list = piece.row ? [piece.row] : [rowNew('', piece.text)];
    return { change: { children: rowListWrite(rowInsert(rowList, place.index, ...list)) } };
  },
  // several given at once: one row after another
  placeAfter: (place) => ({ ...place, index: place.index + 1 }),
  move(data, index, place) {
    return { change: { children: rowListWrite(rowMove(rowListRead(data.children), index, place.index)) } };
  },
});

export const keyValueOptions = Object.freeze({
  label: 'Key-value',
  description: 'rows of a key and its value, in one line of the source',
  layout: 'inline',
  // written in a line, it reads as a block of its own
  isBlockLike: true,
  // no source mode: it stays a table of two columns whatever is typed
  editModeList: [{ name: KEY_VALUE_EDIT_CELLS, label: 'Cells', description: 'type in the keys and the values, in place' }],
  hold: keyValueHold,
  slashName: 'key-value',
  slashAliasList: ['kv', 'keyvalue', 'fields'],
  isNewEdited: true,
  sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: `<${KEY_VALUE}>${rowListWrite([rowNew()])}</${KEY_VALUE}>` } : undefined),
});
