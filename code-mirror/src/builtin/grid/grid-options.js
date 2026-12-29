// What a grid is, without how it is drawn (GridComp.jsx): its edit mode, its
// properties, a new one (/grid), and what becomes of its things when they are
// dragged. Kept apart from React so that it loads in node. Design: ./grid.md

import { lineTextWordsGet } from '../../comp/line-element.js';
import { pieceOfText } from '../../drag/piece.js';
import { slashActionDefine, slashEffect } from '../../slash/slash-grammar.js';
import { jsxTagWrite } from '../../syntax/jsx-scan.js';
import { GRID, cellFreeGet, cellMove, cellPut, cellSet, gridNew, gridRead, gridSizeRead, gridWrite } from './grid-model.js';

export { GRID };

// the edit of its cells, in place
export const GRID_EDIT_CELLS = 'cells';
export const GRID_RATIO_DEFAULT = 1.1;

export const GRID_CELL_WIDTH_DEFAULT = 120;
export const GRID_GAP_PX = 6;
export const GRID_WIDTH_FULL = 'full';

// what it is on the page now
function gridBoxGet(el) {
  const grid = el.querySelector('.lv-grid')?.getBoundingClientRect();
  const cell = el.querySelector('.lv-grid-cell')?.getBoundingClientRect();
  if (!grid || !cell) return null;
  return { width: Math.round(grid.width), height: Math.round(grid.height), cellWidth: Math.round(cell.width), ratio: Math.round((cell.height / cell.width) * 100) / 100 };
}
// the widest each of its columns gets. a fixed width is said to the columns, not to the grid: they
// give way where the row is narrower, while a width of the grid itself would widen the page
export function gridColumnsGet({ width, cellWidth }, colCount) {
  if (width === GRID_WIDTH_FULL) return `repeat(${colCount}, minmax(0, 1fr))`;
  const px = typeof width === 'number' ? (width - GRID_GAP_PX * (colCount - 1)) / colCount : cellWidth > 0 ? cellWidth : GRID_CELL_WIDTH_DEFAULT;
  return `repeat(${colCount}, minmax(0, ${Math.max(1, Math.round(px * 100) / 100)}px))`;
}

const shownOf = (name) => (el) => gridBoxGet(el)?.[name];
// beside a framed thing in its line the editor keeps a few px for the caret: nothing to remark
const CARET_ROOM_PX = 8;
const GROUP_GRID = 'The grid';
const GROUP_CELL = 'Each cell';

// its size, as a whole or by its cells: what is said of the whole wins, and its cells share it.
// its widths are those of a table: Fit, Full, Fixed (builtin/table)
export const gridPropDefineList = Object.freeze([
  {
    name: 'width', type: 'number', group: GROUP_GRID, label: 'Width', min: 40, max: 4000, step: 10, unit: 'px',
    wordList: [
      { value: undefined, label: 'Fit', description: 'As wide as its cells, and no wider than the text it stands in.' },
      { value: GRID_WIDTH_FULL, label: 'Full', description: 'As wide as the text it stands in: its columns share it.' },
    ],
    description: 'how wide the whole grid is', shownGet: shownOf('width'),
    noteGet: (value, el) => { const box = gridBoxGet(el); return box && box.width < value - CARET_ROOM_PX ? `Drawn ${box.width} px wide here: its row is no wider.` : ''; },
  },
  {
    name: 'height', type: 'number', group: GROUP_GRID, label: 'Height', min: 24, max: 4000, step: 10, unit: 'px',
    wordList: [{ value: undefined, label: 'Fit', description: 'As high as its cells.' }],
    description: 'how high the whole grid is', shownGet: shownOf('height'),
    noteGet: (value, el) => { const box = gridBoxGet(el); return box && box.height > value + 1 ? `Drawn ${box.height} px high here: what is in its cells needs that.` : ''; },
  },
  {
    name: 'cellWidth', type: 'number', group: GROUP_CELL, label: 'Width', default: GRID_CELL_WIDTH_DEFAULT, min: 24, max: 2000, step: 5, unit: 'px',
    description: 'how wide a cell is; less where the row has no room for that many', shownGet: shownOf('cellWidth'),
    whyDisabledGet: ({ width }) => (width === undefined ? '' : `The grid is ${width === GRID_WIDTH_FULL ? 'as wide as its row' : 'of a fixed width'}: its columns share it.`),
  },
  {
    name: 'ratio', type: 'number', group: GROUP_CELL, label: 'Height to width', default: GRID_RATIO_DEFAULT, min: 0.1, max: 10, step: 0.05,
    description: 'for a width of 1: 1 is a square, 1.1 a little taller than wide', shownGet: shownOf('ratio'),
    whyDisabledGet: ({ height }) => (height === undefined ? '' : 'The grid is of a fixed height: its rows share it.'),
  },
]);

// its things, dragged (drag/hold.js) and given (files): the key of a thing is
// the number of its cell, a place { index, isReplaced? }: the cell it goes into,
// or the next empty one after it where that one holds something (isReplaced: in its place)
export const gridHold = Object.freeze({
  take(data, index) {
    const grid = gridRead(data);
    const text = grid.cellList[index] ?? '';
    if (text.trim() === '') return undefined;
    // (a few words: a document in a cell says all its text)
    return { piece: { ...pieceOfText(text), name: lineTextWordsGet(text).slice(0, 80) || 'A thing' }, change: gridWrite(cellSet(grid, index, '')) };
  },
  put(data, place, piece) {
    if (piece.why) return { why: `${piece.why}: a cell holds what is written in a line.` };
    const grid = gridRead(data);
    return { change: gridWrite(cellPut(grid, place.isReplaced ? place.index : cellFreeGet(grid, place.index), piece.text)) };
  },
  move(data, index, place) {
    return { change: gridWrite(cellMove(gridRead(data), index, place.index)) };
  },
});

export const gridOptions = Object.freeze({
  label: 'Grid',
  description: 'cells near square in rows and columns: a picture fits its cell, or a line of text',
  layout: 'inline',
  // written in a line, it reads as a block of its own
  isBlockLike: true,
  // as wide as its cells, in the line; Full takes the row
  isWideGet: (props) => props.width === GRID_WIDTH_FULL,
  propDefineList: gridPropDefineList,
  // no source mode: it stays a grid whatever is typed
  editModeList: [{ name: GRID_EDIT_CELLS, label: 'Cells', description: 'fill the cells, in place' }],
  hold: gridHold,
  isNewEdited: true,
});

export function gridTextBuild({ colCount, rowCount }) {
  const { children, props } = gridWrite(gridNew(colCount, rowCount));
  return `${jsxTagWrite(GRID, props, { isSelf: false })}${children}</${GRID}>`;
}

// a new grid: three columns, two rows; then the sizes offered beside it
const SIZE_NEW = Object.freeze({ colCount: 3, rowCount: 2 });
const SIZE_LIST = [SIZE_NEW, { colCount: 3, rowCount: 3 }, { colCount: 4, rowCount: 3 }, { colCount: 5, rowCount: 6 }, { colCount: 2, rowCount: 1 }];
const sizeItem = ({ colCount, rowCount }, detail = '') => ({
  id: `${colCount}x${rowCount}`,
  label: `${colCount} × ${rowCount}`,
  detail: detail || `${colCount} column${colCount === 1 ? '' : 's'}, ${rowCount} row${rowCount === 1 ? '' : 's'}`,
});
const gridEffect = (size) => slashEffect.replace(gridTextBuild(size), { compEdited: GRID });

// /grid: three columns, two rows; /grid 5x6: five columns, six rows
export const gridSlashAction = slashActionDefine({
  name: 'grid',
  aliasList: ['gallery'],
  label: 'Grid',
  description: 'cells for pictures and words; its size after the name: 5x6',
  isInLine: true,
  isBlockLike: true,
  // an element of JSX: in an .mdx document, where the config has it
  isOffered: (context) => context.format === 'mdx' && Boolean(context.config?.compByName?.[GRID]),
  run: () => gridEffect(SIZE_NEW),
  param: {
    placeholder: 'columns × rows: 5x6',
    emptyText: 'Type the number of columns and of rows: 5x6',
    itemListGet(param) {
      const typed = gridSizeRead(param);
      if (typed) return [sizeItem(typed, 'as typed')];
      return String(param ?? '').trim() === '' ? SIZE_LIST.map((size) => sizeItem(size)) : [];
    },
    itemChoose: (item) => gridEffect(gridSizeRead(item.id) || SIZE_NEW),
  },
});
