// A table as rows of cells: read from its text, changed, written back whole
// and right. Every change of a table the editor makes goes through here, so a
// table is always written as a table, whatever is typed in a cell.
// Design: ./table.md
//
//   model   { alignList, rowList }
//             alignList   per column: '' (none written) | 'left' | 'center' | 'right'
//             rowList     [[text]]: the header first, then the rows of the body;
//                         text is the Markdown of a cell, its pipes as typed ("a | b")
//
// Written as GFM writes a table: a row per line, its cells between pipes,
// the line of the alignments under the header. A pipe in a cell is written
// escaped (\|), a line break as a space: a cell is one line of text.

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

// the model of a table's text (its lines may be indented, as in a list item)
export function tableModelRead(raw) {
  const lineList = String(raw ?? '').split('\n').filter((line) => line.trim() !== '');
  const header = lineList.length > 0 ? rowSplit(lineList[0]) : [''];
  const alignList = lineList.length > 1 ? rowSplit(lineList[1]).map(alignRead) : header.map(() => '');
  const width = Math.max(1, alignList.length);
  const fit = (cellList) => Array.from({ length: width }, (unused, index) => cellList[index] ?? '');
  return {
    alignList: fit(alignList),
    rowList: [fit(header), ...lineList.slice(2).map((line) => fit(rowSplit(line)))],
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

// a row of empty cells put at an index (0: a new header, the old one a row of the body)
export function tableRowInsert(model, index) {
  const rowList = rowListCopy(model);
  rowList.splice(Math.max(0, Math.min(index, rowList.length)), 0, model.alignList.map(() => ''));
  return { ...model, rowList };
}

// a table keeps its header: the only row is never taken away
export const tableRowRemoveProblem = (model) => (model.rowList.length <= 1 ? 'A table keeps one row at least: its header.' : '');

export function tableRowRemove(model, index) {
  if (tableRowRemoveProblem(model) || index < 0 || index >= model.rowList.length) return model;
  const rowList = rowListCopy(model);
  rowList.splice(index, 1);
  return { ...model, rowList };
}

export function tableColInsert(model, index) {
  const at = Math.max(0, Math.min(index, model.alignList.length));
  const alignList = [...model.alignList];
  alignList.splice(at, 0, '');
  const rowList = rowListCopy(model);
  for (const cellList of rowList) cellList.splice(at, 0, '');
  return { alignList, rowList };
}

export const tableColRemoveProblem = (model) => (model.alignList.length <= 1 ? 'A table keeps one column at least.' : '');

export function tableColRemove(model, index) {
  if (tableColRemoveProblem(model) || index < 0 || index >= model.alignList.length) return model;
  const alignList = [...model.alignList];
  alignList.splice(index, 1);
  const rowList = rowListCopy(model);
  for (const cellList of rowList) cellList.splice(index, 1);
  return { alignList, rowList };
}

export function tableAlignSet(model, col, align) {
  if (col < 0 || col >= model.alignList.length) return model;
  const alignList = [...model.alignList];
  alignList[col] = ALIGN_MARK[align] ? align : '';
  return { ...model, alignList };
}

// a new table: a header of named columns, then rows of empty cells
export function tableNew(colCount = 2, rowCount = 2) {
  const width = Math.max(1, Math.min(20, Math.round(colCount) || 2));
  const height = Math.max(0, Math.min(100, Math.round(rowCount) || 0));
  return {
    alignList: Array.from({ length: width }, () => ''),
    rowList: [Array.from({ length: width }, (unused, index) => `Column ${index + 1}`), ...Array.from({ length: height }, () => Array.from({ length: width }, () => ''))],
  };
}
