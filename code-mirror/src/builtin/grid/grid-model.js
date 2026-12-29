// A grid as cells in rows and columns: read from its tag and what stands
// between its tags, changed, written back whole and right. Design: ./grid.md
//
//   <Grid columns={5} rows={6}><li>![a field](asset:curl)</li><li></li><li>words</li></Grid>
//
//   grid   { colCount, rowCount, cellList }   cellList: the text of each cell, one line of Markdown
//          ('': empty), row by row, as many as there are cells
//
// The items of a list in HTML, so a renderer that knows no Grid still shows
// what is in it. The empty cells at the end are not written. More things than
// cells (written by hand) make more rows: nothing is left out.
// Each change answers a new grid; the one given is left as it is.

import { lineElementListRead, lineElementWrite } from '../../comp/line-element.js';
import { pictureSourceRead } from '../picture/picture-alt.js';

export const GRID = 'Grid';
export const GRID_COL_DEFAULT = 3;
export const GRID_COL_MAX = 12;
export const GRID_ROW_MAX = 60;

const oneLine = (text) => String(text ?? '').replace(/\s*\r?\n\s*/g, ' ').trim();

const countRead = (value, max) => {
  const count = Math.round(Number(value));
  return Number.isFinite(count) && count > 0 ? Math.min(max, count) : null;
};

const gridMake = (colCount, rowCount, cellList) => {
  const count = colCount * rowCount;
  return { colCount, rowCount, cellList: Array.from({ length: count }, (none, index) => cellList[index] ?? '') };
};

export const gridNew = (colCount, rowCount) => gridMake(colCount, rowCount, []);

export function gridRead({ props, children }) {
  const cellList = [];
  for (const part of lineElementListRead(children)) {
    if (part.type === 'element' && part.name === 'li') cellList.push(oneLine(part.inner));
    else {
      const text = oneLine(part.type === 'element' ? part.source : part.text);
      if (text !== '') cellList.push(text);
    }
  }
  const colCount = countRead(props?.columns, GRID_COL_MAX) ?? GRID_COL_DEFAULT;
  const rowCount = Math.max(countRead(props?.rows, GRID_ROW_MAX) ?? 1, Math.ceil(cellList.length / colCount));
  return gridMake(colCount, rowCount, cellList);
}

const lastFilledGet = (cellList) => cellList.findLastIndex((text) => text.trim() !== '');

// what becomes of the data of the component: { children, props }
export function gridWrite({ colCount, rowCount, cellList }) {
  return {
    children: cellList.slice(0, lastFilledGet(cellList) + 1).map((text) => lineElementWrite('li', {}, { inner: text })).join(''),
    props: { columns: colCount, rows: rowCount },
  };
}

// ---- what a cell holds ----

// a cell that is one picture and nothing else, drawn to fit it: { src, alt, … }, or null
export function cellPictureGet(text) {
  const picture = text ? pictureSourceRead(text) : null;
  return picture && !pictureNoneIs(picture) ? picture : null;
}

// THE PICTURES ON THEIR WAY that stand in cells already (config.pictureWaitList: { …, text, nth }: the text of the
// place, and which of the places of that text it is, from the start): Map of the cell each stands in, alone
export function cellPictureWaitGet(cellList, waitList) {
  const byIndex = new Map();
  for (const wait of waitList || []) {
    let count = 0;
    for (const [index, text] of cellList.entries()) {
      count += text.split(wait.text).length - 1;
      if (count <= wait.nth) continue;
      if (text.trim() === wait.text) byIndex.set(index, wait);
      break;
    }
  }
  return byIndex;
}

// a picture with no image and no name is a place for one, as an empty cell is. One with a name has its cell: it is
// on its way (file-take/picture-arrive.js), or never came, and says which it was
const pictureNoneIs = (picture) => picture.src === '' && picture.alt.trim() === '';
export const cellEmptyIs = (text) => {
  if (String(text ?? '').trim() === '') return true;
  const picture = pictureSourceRead(text);
  return Boolean(picture) && pictureNoneIs(picture);
};

// ---- changes ----

export const cellSet = (grid, index, text) => ({ ...grid, cellList: grid.cellList.map((one, at) => (at === index ? text : one)) });

// the first empty cell from one on, or the first one of a row after the last
// (a number past the end). takenSet: cells something is on its way into
export function cellFreeGet(grid, index, takenSet = null) {
  const isFree = (at) => !takenSet?.has(at) && (at >= grid.cellList.length || cellEmptyIs(grid.cellList[at]));
  let at = Math.max(0, index);
  while (!isFree(at)) at += 1;
  return at;
}

// a thing put into a cell, with the rows that takes
export function cellPut(grid, index, text) {
  const rowCount = Math.max(grid.rowCount, Math.floor(index / grid.colCount) + 1);
  return cellSet(gridMake(grid.colCount, rowCount, grid.cellList), index, text);
}

// a thing put elsewhere: what stands there takes its place
export function cellMove(grid, index, indexTo) {
  const cellList = [...grid.cellList];
  [cellList[index], cellList[indexTo]] = [cellList[indexTo], cellList[index]];
  return { ...grid, cellList };
}

// how few columns and rows hold what there is
export function colCountMinGet({ colCount, cellList }) {
  return Math.max(1, ...cellList.map((text, index) => (cellEmptyIs(text) ? 1 : (index % colCount) + 1)));
}
export function rowCountMinGet({ colCount, cellList }) {
  return Math.max(1, ...cellList.map((text, index) => (cellEmptyIs(text) ? 1 : Math.floor(index / colCount) + 1)));
}

// more or fewer columns: every thing stays in its row and its column
export function colCountSet(grid, countAsked) {
  const colCount = Math.min(GRID_COL_MAX, Math.max(colCountMinGet(grid), countAsked));
  const cellList = [];
  for (let row = 0; row < grid.rowCount; row += 1) for (let col = 0; col < colCount; col += 1) cellList.push(col < grid.colCount ? grid.cellList[row * grid.colCount + col] : '');
  return gridMake(colCount, grid.rowCount, cellList);
}
export function rowCountSet(grid, countAsked) {
  return gridMake(grid.colCount, Math.min(GRID_ROW_MAX, Math.max(rowCountMinGet(grid), countAsked)), grid.cellList);
}

// the columns and rows of a grid made for a number of things given at once (pictures pasted
// together): one row up to four; more, near a square, a little wider than high, six columns at most
export function gridSizeOfCount(count) {
  const total = Math.max(1, Math.round(Number(count)) || 1);
  const colCount = total <= 4 ? total : Math.min(6, Math.max(3, Math.ceil(Math.sqrt(total))));
  return { colCount, rowCount: Math.min(GRID_ROW_MAX, Math.ceil(total / colCount)) };
}

// "5x6", "5 6", "5 × 6": columns, then rows
export function gridSizeRead(text) {
  const match = /^\s*(\d{1,2})\s*(?:[x×*, ]\s*(\d{1,2}))?\s*$/i.exec(String(text ?? ''));
  if (!match) return null;
  const colCount = Number(match[1]);
  const rowCount = match[2] === undefined ? colCount : Number(match[2]);
  return colCount >= 1 && colCount <= GRID_COL_MAX && rowCount >= 1 && rowCount <= GRID_ROW_MAX ? { colCount, rowCount } : null;
}
