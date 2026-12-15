import type { CompData } from '../../docStoreTypes';
import type { SegPasteBlockLinesResult } from '../../docStoreSegTrait';

export const COMP_NAME_TABLE = 'TableSeg';

export type TableColAlign = '' | 'left' | 'center' | 'right';

// Grid model of one markdown table. Grid row 0 is the header row, body rows
// follow, so indexRowGrid runs over header + body uniformly. Every row list
// carries exactly countCol cells. The model is derived state: data.text (the
// markdown table source) is the single persistent content, parsed on render
// and re-serialized after every cell or structure edit.
export type TableModel = {
  cellListHeader: string[];
  alignList: TableColAlign[];
  cellListByRowBody: string[][];
};

// Cell text round-trips through parse on every keystroke, so the parse must
// not destroy spaces the user is typing. The serializer pads every cell with
// exactly one space on each side; the parse strips at most one space from
// each side. A trailing space typed into a cell therefore survives.
const REGEX_TABLE_SEPARATOR_CELL = /^:?-+:?$/;

export function parseTableText(textRaw: string): TableModel {
  const lineList = String(textRaw || '')
    .split(/\r\n|\n|\r/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lineList.length === 0) {
    // An empty source (a table just created via '/table') renders as a
    // default empty skeleton; the first edit serializes it into real text.
    return {
      cellListHeader: ['', ''],
      alignList: ['', ''],
      cellListByRowBody: [['', '']],
    };
  }
  const cellListByLine = lineList.map((line) => splitTableLineCells(line));
  const isSeparatorLine = cellListByLine.length > 1
    && cellListByLine[1].length > 0
    && cellListByLine[1].every((cell) => REGEX_TABLE_SEPARATOR_CELL.test(cell.trim()));
  const cellListHeader = cellListByLine[0];
  const alignList = isSeparatorLine
    ? cellListByLine[1].map((cell) => parseAlignFromSeparatorCell(cell.trim()))
    : [];
  const cellListByRowBody = cellListByLine.slice(isSeparatorLine ? 2 : 1);

  const countCol = Math.max(
    1,
    cellListHeader.length,
    ...cellListByRowBody.map((cellList) => cellList.length),
  );
  return {
    cellListHeader: padCellList(cellListHeader, countCol),
    alignList: padAlignList(alignList, countCol),
    cellListByRowBody: cellListByRowBody.map((cellList) => padCellList(cellList, countCol)),
  };
}

export function createTableText(model: TableModel): string {
  const lineList = [
    createTableLine(model.cellListHeader),
    createTableLine(model.alignList.map((align) => createSeparatorCell(align))),
    ...model.cellListByRowBody.map((cellList) => createTableLine(cellList)),
  ];
  return lineList.join('\n');
}

export function getTableCountCol(model: TableModel) {
  return model.cellListHeader.length;
}

// Grid row count: header plus body rows.
export function getTableCountRowGrid(model: TableModel) {
  return 1 + model.cellListByRowBody.length;
}

export function getTableCellText(model: TableModel, indexRowGrid: number, indexCol: number) {
  const cellList = indexRowGrid === 0
    ? model.cellListHeader
    : model.cellListByRowBody[indexRowGrid - 1];
  return String(cellList?.[indexCol] ?? '');
}

export function getIsTableEmpty(model: TableModel) {
  const isHeaderEmpty = model.cellListHeader.every((cell) => cell.trim().length === 0);
  const isBodyEmpty = model.cellListByRowBody
    .every((cellList) => cellList.every((cell) => cell.trim().length === 0));
  return isHeaderEmpty && isBodyEmpty;
}

// ---------------------------------------------------------------------------
// Model edit operations. Each returns a new model; the caller serializes it
// with createTableText and patches data.text through the store.

export function createModelWithCellText(
  model: TableModel,
  indexRowGrid: number,
  indexCol: number,
  textCell: string,
): TableModel {
  const textCellSafe = String(textCell || '').replace(/\r\n|\n|\r/g, ' ');
  if (indexRowGrid === 0) {
    return {
      ...model,
      cellListHeader: model.cellListHeader
        .map((cell, index) => (index === indexCol ? textCellSafe : cell)),
    };
  }
  return {
    ...model,
    cellListByRowBody: model.cellListByRowBody.map((cellList, indexRowBody) => (
      indexRowBody === indexRowGrid - 1
        ? cellList.map((cell, index) => (index === indexCol ? textCellSafe : cell))
        : cellList
    )),
  };
}

// Insert an empty body row so it becomes body row indexRowBodyInsert
// (0 inserts before the first body row, body length appends).
export function createModelWithRowInserted(model: TableModel, indexRowBodyInsert: number): TableModel {
  const indexSafe = Math.min(model.cellListByRowBody.length, Math.max(0, indexRowBodyInsert));
  const rowNew = model.cellListHeader.map(() => '');
  return {
    ...model,
    cellListByRowBody: [
      ...model.cellListByRowBody.slice(0, indexSafe),
      rowNew,
      ...model.cellListByRowBody.slice(indexSafe),
    ],
  };
}

export function createModelWithRowDeleted(model: TableModel, indexRowBody: number): TableModel {
  if (model.cellListByRowBody.length <= 1) {
    return model;
  }
  return {
    ...model,
    cellListByRowBody: model.cellListByRowBody
      .filter((cellList, index) => index !== indexRowBody),
  };
}

export function createModelWithColInserted(model: TableModel, indexColInsert: number): TableModel {
  const indexSafe = Math.min(getTableCountCol(model), Math.max(0, indexColInsert));
  return {
    cellListHeader: insertAt(model.cellListHeader, indexSafe, ''),
    alignList: insertAt(model.alignList, indexSafe, '' as TableColAlign),
    cellListByRowBody: model.cellListByRowBody
      .map((cellList) => insertAt(cellList, indexSafe, '')),
  };
}

export function createModelWithColDeleted(model: TableModel, indexCol: number): TableModel {
  if (getTableCountCol(model) <= 1) {
    return model;
  }
  return {
    cellListHeader: model.cellListHeader.filter((cell, index) => index !== indexCol),
    alignList: model.alignList.filter((align, index) => index !== indexCol),
    cellListByRowBody: model.cellListByRowBody
      .map((cellList) => cellList.filter((cell, index) => index !== indexCol)),
  };
}

// Cycle the column alignment: default/left -> center -> right -> left.
export function createModelWithColAlignCycled(model: TableModel, indexCol: number): TableModel {
  const alignCurrent = model.alignList[indexCol] || '';
  const alignNext: TableColAlign = alignCurrent === '' || alignCurrent === 'left'
    ? 'center'
    : alignCurrent === 'center' ? 'right' : 'left';
  return {
    ...model,
    alignList: model.alignList.map((align, index) => (index === indexCol ? alignNext : align)),
  };
}

// ---------------------------------------------------------------------------
// Clipboard and paste integration.

// The segment is atomic for document-level selection: offset 0 is before the
// table, offset 1 after it. A covered range copies the whole markdown source.
export function createTableClipboardText(
  compData: CompData | null | undefined,
  offsetStartRaw?: number,
  offsetEndRaw?: number,
) {
  const text = String(compData?.data?.text || '');
  const offsetStart = Number.isFinite(Number(offsetStartRaw)) ? Number(offsetStartRaw) : 0;
  const offsetEnd = Number.isFinite(Number(offsetEndRaw)) ? Number(offsetEndRaw) : 1;
  const isCovered = Math.min(offsetStart, offsetEnd) <= 0 && Math.max(offsetStart, offsetEnd) >= 1;
  return isCovered ? text : '';
}

// parsePasteBlockLines trait: recognize a markdown table inside pasted text.
// A group starts at a line whose content begins with '|', its second line
// must be the separator line, and it extends over every following line that
// begins with '|'. The group text keeps the lines with indentation stripped.
export function parsePasteTableBlockLines(
  lineList: string[],
  indexStart: number,
): SegPasteBlockLinesResult | null {
  const lineFirst = String(lineList[indexStart] ?? '').trim();
  const lineSecond = String(lineList[indexStart + 1] ?? '').trim();
  if (!lineFirst.startsWith('|') || !lineSecond.startsWith('|')) {
    return null;
  }
  const cellListSeparator = splitTableLineCells(lineSecond);
  const isSeparatorLine = cellListSeparator.length > 0
    && cellListSeparator.every((cell) => REGEX_TABLE_SEPARATOR_CELL.test(cell.trim()));
  if (!isSeparatorLine) {
    return null;
  }
  const lineListTable = [lineFirst, lineSecond];
  let indexNext = indexStart + 2;
  while (indexNext < lineList.length && String(lineList[indexNext] ?? '').trim().startsWith('|')) {
    lineListTable.push(String(lineList[indexNext]).trim());
    indexNext += 1;
  }
  return {
    text: lineListTable.join('\n'),
    countLine: indexNext - indexStart,
  };
}

// ---------------------------------------------------------------------------
// Line-level helpers.

// Split one table line into cell texts. One leading and one trailing '|' are
// structural; '\|' is an escaped pipe inside a cell. At most one padding
// space is stripped from each side of a cell (see the round-trip note above).
function splitTableLineCells(lineRaw: string): string[] {
  let line = String(lineRaw || '').trim();
  if (line.startsWith('|')) line = line.slice(1);
  if (line.endsWith('|') && !line.endsWith('\\|')) line = line.slice(0, -1);
  const cellList: string[] = [];
  let cellCurrent = '';
  for (let index = 0; index < line.length; index += 1) {
    const charCurrent = line[index];
    if (charCurrent === '\\' && line[index + 1] === '|') {
      cellCurrent += '|';
      index += 1;
      continue;
    }
    if (charCurrent === '|') {
      cellList.push(stripCellPadding(cellCurrent));
      cellCurrent = '';
      continue;
    }
    cellCurrent += charCurrent;
  }
  cellList.push(stripCellPadding(cellCurrent));
  return cellList;
}

function stripCellPadding(cellRaw: string) {
  let cell = cellRaw;
  if (cell.startsWith(' ')) cell = cell.slice(1);
  if (cell.endsWith(' ')) cell = cell.slice(0, -1);
  return cell;
}

function createTableLine(cellList: string[]) {
  return `| ${cellList.map((cell) => escapeTableCellText(cell)).join(' | ')} |`;
}

function escapeTableCellText(cellRaw: string) {
  return String(cellRaw || '').replace(/\r\n|\n|\r/g, ' ').replace(/\|/g, '\\|');
}

function parseAlignFromSeparatorCell(cellSeparator: string): TableColAlign {
  const isColonLeft = cellSeparator.startsWith(':');
  const isColonRight = cellSeparator.endsWith(':');
  if (isColonLeft && isColonRight) return 'center';
  if (isColonRight) return 'right';
  if (isColonLeft) return 'left';
  return '';
}

function createSeparatorCell(align: TableColAlign) {
  if (align === 'center') return ':---:';
  if (align === 'right') return '---:';
  if (align === 'left') return ':---';
  return '---';
}

function padCellList(cellList: string[], countCol: number) {
  const cellListNext = [...cellList];
  while (cellListNext.length < countCol) cellListNext.push('');
  return cellListNext;
}

function padAlignList(alignList: TableColAlign[], countCol: number) {
  const alignListNext = [...alignList];
  while (alignListNext.length < countCol) alignListNext.push('');
  return alignListNext;
}

function insertAt(itemList, indexInsert, itemNew) {
  return [
    ...itemList.slice(0, indexInsert),
    itemNew,
    ...itemList.slice(indexInsert),
  ];
}
