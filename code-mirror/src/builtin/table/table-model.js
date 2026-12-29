// A table as rows of cells: read from its text, changed, written back whole
// and right. Every change of a table the editor makes goes through here, so a
// table is always written as a table, whatever is typed in a cell.
// Design: ./table.md
//
//   model   { alignList, rowList, widthList, width, isHeader }
//             alignList   per column: '' (none written) | 'left' | 'center' | 'right'
//             rowList     [[text]]: the header first (where it has one), then the rows of the body;
//                         text is the Markdown of a cell, its pipes as typed ("a | b")
//             widthList   per column: { mode, value }, how wide it is drawn
//             width       how wide the table is: 'fit' | 'full' | a number of px
//             isHeader    whether its first row is a header; else it is a row like the others
//
// Written as GFM writes a table: a row per line, its cells between pipes,
// the line of the alignments under the header. A pipe in a cell is written
// escaped (\|), a line break as a space: a cell is one line of text. GFM has
// no place for widths, and no table without a header: they are props beside it
// (tablePropsGet), written in a comment over it (table-form.js), and only where
// they say something. A table without a header is written with its first row
// where GFM has the header: another renderer shows all of its text.

const ALIGN_MARK = { '': '---', left: ':---', center: ':---:', right: '---:' };

// the cells of one line, split at the pipes that are not escaped; the pipes
// at its ends are no cells
function rowSplit(line) {
  let text = line.trim();
  if (text.startsWith('|')) text = text.slice(1);
  if (text.endsWith('|') && !text.endsWith('\\|')) text = text.slice(0, -1);
  const cellList = [];
  let cell = '';
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '\\' && text[index + 1] === '|') {
      cell += '|';
      index += 1;
    } else if (char === '|') {
      cellList.push(cell.trim());
      cell = '';
    } else {
      cell += char;
    }
  }
  cellList.push(cell.trim());
  return cellList;
}

function alignRead(text) {
  const mark = text.trim();
  if (mark.startsWith(':') && mark.endsWith(':') && mark.length > 1) return 'center';
  if (mark.endsWith(':')) return 'right';
  if (mark.startsWith(':')) return 'left';
  return '';
}

// ---- widths ----

// how wide a column is. 'auto' is the default, and not written
export const COL_AUTO = 'auto';     // as wide as its text
export const COL_FIX = 'fix';       // value px, whatever its text
export const COL_MAX = 'max';       // as wide as its text, value px at most
export const COL_FILL = 'fill';     // the room left in the table, value shares of it
export const TABLE_FIT = 'fit';     // the table as wide as its columns need (the default)
export const TABLE_FULL = 'full';   // as wide as the text it stands in

export const COL_PX_MIN = 36;
export const COL_PX_MAX = 2000;
export const COL_SHARE_MAX = 12;
export const TABLE_PX_MIN = 120;
export const TABLE_PX_MAX = 4000;

const WIDTH_AUTO = Object.freeze({ mode: COL_AUTO, value: null });
const clampRound = (value, min, max) => Math.min(max, Math.max(min, Math.round(Number(value) || 0)));

function colWidthCheck({ mode, value } = {}) {
  if (mode === COL_FIX || mode === COL_MAX) return { mode, value: clampRound(value, COL_PX_MIN, COL_PX_MAX) };
  if (mode === COL_FILL) return { mode, value: clampRound(value ?? 1, 1, COL_SHARE_MAX) };
  return WIDTH_AUTO;
}

// "120", "max240", "2fr", "auto" (and anything else): the width of a column
function colWidthRead(text) {
  const match = /^(max)?(\d{1,5})(fr|px)?$/i.exec(String(text ?? '').trim());
  if (!match || (match[1] && match[3]?.toLowerCase() === 'fr')) return WIDTH_AUTO;
  const mode = match[1] ? COL_MAX : match[3]?.toLowerCase() === 'fr' ? COL_FILL : COL_FIX;
  return colWidthCheck({ mode, value: Number(match[2]) });
}

const colWidthWrite = ({ mode, value }) => (mode === COL_FIX ? String(value) : mode === COL_MAX ? `max${value}` : mode === COL_FILL ? `${value}fr` : COL_AUTO);

function tableWidthRead(text) {
  if (String(text ?? '').trim() === TABLE_FULL) return TABLE_FULL;
  return /^\d{1,5}(px)?$/.test(String(text ?? '').trim()) ? clampRound(parseInt(text, 10), TABLE_PX_MIN, TABLE_PX_MAX) : TABLE_FIT;
}

// the props that say the widths of a model: { width, cols }, each undefined where it says nothing
export function tableWidthPropsGet(model) {
  return {
    width: model.width === TABLE_FIT ? undefined : String(model.width),
    cols: model.widthList.every(({ mode }) => mode === COL_AUTO) ? undefined : model.widthList.map(colWidthWrite).join(' '),
  };
}

// the header is said only where there is none
export const HEADER_NONE = 'none';

// the props that say everything of a model its text has no place for: { width, cols, header }
export const tablePropsGet = (model) => ({ ...tableWidthPropsGet(model), header: model.isHeader ? undefined : HEADER_NONE });

// the columns of the grid a table is drawn as (CSS grid-template-columns)
export const tableTemplateGet = (widthList) => widthList.map(({ mode, value }) => (
  mode === COL_FIX ? `${value}px` : mode === COL_MAX ? `fit-content(${value}px)` : mode === COL_FILL ? `minmax(3em, ${value}fr)` : 'auto'
)).join(' ');

// the model of a table's text (its lines may be indented, as in a list item)
// and of the props that say its widths, and whether it has a header
export function tableModelRead(raw, props = {}) {
  const lineList = String(raw ?? '').split('\n').filter((line) => line.trim() !== '');
  const header = lineList.length > 0 ? rowSplit(lineList[0]) : [''];
  const alignList = lineList.length > 1 ? rowSplit(lineList[1]).map(alignRead) : header.map(() => '');
  const width = Math.max(1, alignList.length);
  const fit = (cellList) => Array.from({ length: width }, (unused, index) => cellList[index] ?? '');
  const colList = String(props?.cols ?? '').trim().split(/\s+/);
  return {
    alignList: fit(alignList),
    rowList: [fit(header), ...lineList.slice(2).map((line) => fit(rowSplit(line)))],
    widthList: Array.from({ length: width }, (unused, index) => colWidthRead(colList[index])),
    width: tableWidthRead(props?.width),
    isHeader: String(props?.header ?? '').trim().toLowerCase() !== HEADER_NONE,
  };
}

// the text of a cell as written: one line, its pipes escaped
const cellWrite = (text) => String(text ?? '').replace(/\s*\n\s*/g, ' ').replace(/\\?\|/g, '\\|').trim();

// the text of a model: a table, every row as wide as the header
export function tableModelWrite(model) {
  const rowWrite = (cellList) => `| ${cellList.map(cellWrite).join(' | ')} |`;
  const [header, ...body] = model.rowList;
  return [rowWrite(header), `| ${model.alignList.map((align) => ALIGN_MARK[align] || ALIGN_MARK['']).join(' | ')} |`, ...body.map(rowWrite)].join('\n');
}

// ---- changes: each answers a new model, the one given is left as it is ----

const rowListCopy = (model) => model.rowList.map((cellList) => [...cellList]);

export function tableCellSet(model, row, col, text) {
  const rowList = rowListCopy(model);
  if (!rowList[row] || col < 0 || col >= model.alignList.length) return model;
  rowList[row][col] = String(text ?? '').replace(/\s*\n\s*/g, ' ');
  return { ...model, rowList };
}

// a row of empty cells put at an index (0: a new first row: the header, where the table has one)
export function tableRowInsert(model, index) {
  const rowList = rowListCopy(model);
  rowList.splice(Math.max(0, Math.min(index, rowList.length)), 0, model.alignList.map(() => ''));
  return { ...model, rowList };
}

// a table keeps a row: the only one is never taken away
export const tableRowRemoveProblem = (model) => (model.rowList.length > 1 ? '' : model.isHeader ? 'A table keeps one row at least: its header.' : 'A table keeps one row at least.');

export function tableRowRemove(model, index) {
  if (tableRowRemoveProblem(model) || index < 0 || index >= model.rowList.length) return model;
  const rowList = rowListCopy(model);
  rowList.splice(index, 1);
  return { ...model, rowList };
}

// a header nobody wrote anything in: empty, or as a new table has it (tableNew)
const headerIsUnwritten = (cellList) => cellList.every((text, index) => text.trim() === '' || text.trim() === colNameGet(index));

// the table with a header, or without. Without: its first row is a row like the others, and nothing
// written is lost; a header nobody wrote anything in goes (unless it is all there is). With: its
// first row is the header
export function tableHeaderSet(model, isHeader) {
  if (Boolean(isHeader) === model.isHeader) return model;
  const isDropped = !isHeader && model.rowList.length > 1 && headerIsUnwritten(model.rowList[0]);
  return { ...model, isHeader: Boolean(isHeader), rowList: isDropped ? model.rowList.slice(1) : model.rowList };
}

export function tableColInsert(model, index) {
  const at = Math.max(0, Math.min(index, model.alignList.length));
  const alignList = [...model.alignList];
  alignList.splice(at, 0, '');
  const widthList = [...model.widthList];
  widthList.splice(at, 0, WIDTH_AUTO);
  const rowList = rowListCopy(model);
  for (const cellList of rowList) cellList.splice(at, 0, '');
  return { ...model, alignList, rowList, widthList };
}

export const tableColRemoveProblem = (model) => (model.alignList.length <= 1 ? 'A table keeps one column at least.' : '');

export function tableColRemove(model, index) {
  if (tableColRemoveProblem(model) || index < 0 || index >= model.alignList.length) return model;
  const alignList = [...model.alignList];
  alignList.splice(index, 1);
  const rowList = rowListCopy(model);
  for (const cellList of rowList) cellList.splice(index, 1);
  return { ...model, alignList, rowList, widthList: model.widthList.filter((unused, at) => at !== index) };
}

export function tableAlignSet(model, col, align) {
  if (col < 0 || col >= model.alignList.length) return model;
  const alignList = [...model.alignList];
  alignList[col] = ALIGN_MARK[align] ? align : '';
  return { ...model, alignList };
}

// where a thing stands after it was put at a gap (0: before the first, n: after
// the last), or -1 where that leaves everything as it is
export const gapIndexGet = (count, from, gap) => (from < 0 || from >= count || gap < 0 || gap > count || gap === from || gap === from + 1 ? -1 : gap > from ? gap - 1 : gap);

function listMove(list, from, to) {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

// a row put at a gap between the rows. Where the first row is the header, a row put
// before it is the header then, the old one a row of the body
export function tableRowMove(model, from, gap) {
  const to = gapIndexGet(model.rowList.length, from, gap);
  return to < 0 ? model : { ...model, rowList: listMove(model.rowList, from, to) };
}

// a column put at a gap between the columns, its alignment and its width with it
export function tableColMove(model, from, gap) {
  const to = gapIndexGet(model.alignList.length, from, gap);
  if (to < 0) return model;
  return { ...model, alignList: listMove(model.alignList, from, to), widthList: listMove(model.widthList, from, to), rowList: model.rowList.map((cellList) => listMove(cellList, from, to)) };
}

// how wide a column is drawn: { mode, value }. One that takes the room left
// needs a table that has some: a table as wide as its columns need becomes as
// wide as the text
export function tableColWidthSet(model, col, width) {
  if (col < 0 || col >= model.widthList.length) return model;
  const widthNew = colWidthCheck(width);
  return {
    ...model,
    widthList: model.widthList.map((one, index) => (index === col ? widthNew : one)),
    width: widthNew.mode === COL_FILL && model.width === TABLE_FIT ? TABLE_FULL : model.width,
  };
}

export const tableWidthSet = (model, width) => ({ ...model, width: typeof width === 'number' ? clampRound(width, TABLE_PX_MIN, TABLE_PX_MAX) : width === TABLE_FULL ? TABLE_FULL : TABLE_FIT });

export const tableColWidthReset = (model) => ({ ...model, widthList: model.widthList.map(() => WIDTH_AUTO) });

const colNameGet = (index) => `Column ${index + 1}`;

// a new table: a header of named columns (unless it has none), then rows of empty cells
export function tableNew(colCount = 2, rowCount = 2, { isHeader = true } = {}) {
  const width = Math.max(1, Math.min(20, Math.round(colCount) || 2));
  const height = Math.max(isHeader ? 0 : 1, Math.min(100, Math.round(rowCount) || 0));
  return {
    alignList: Array.from({ length: width }, () => ''),
    widthList: Array.from({ length: width }, () => WIDTH_AUTO),
    width: TABLE_FIT,
    isHeader,
    rowList: [...(isHeader ? [Array.from({ length: width }, (unused, index) => colNameGet(index))] : []), ...Array.from({ length: height }, () => Array.from({ length: width }, () => ''))],
  };
}
