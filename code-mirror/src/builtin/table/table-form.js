// The table as a component written in its Markdown form (a GFM table), and
// the slash action that puts one at the caret. Kept apart from the component
// itself, so the form is read and tested without React. Design: ./table.md
//
//   | Kind | Layer |          the component Table: its data is the text of the
//   | --- | :---: |           table (raw), and what is read of each cell to draw
//   | **bold** | $a^2$ |      it (parsed): whether a cell is plain text, or holds
//                             Markdown (styles, a formula, an inline component)
//
// Its widths, and that it has no header, stand in a marker comment right over it, only
// where they are set:
//
//   <!--renderComp=Table,width=full,cols=120 auto max240 2fr,header=none-->
//   | Kind | Layer | … |

import { slashActionDefine, slashEffect, slashItemMatchList } from '../../slash/slash-grammar.js';
import { commentCompRead, commentCompWrite } from '../../syntax/comment-comp.js';
import { tableModelWrite, tableNew, tablePropsGet } from './table-model.js';

export const TABLE = 'Table';

// the cells of each row as read: [[{ isPlain } | null]], by column (null: an
// empty cell). isPlain: text and nothing else, drawn as it is; else it holds
// Markdown, drawn the way the document draws it. a column is counted by the
// pipes before its cell, so an empty cell (no node of its own) keeps its place
function tableParsedRead(table) {
  const rowList = [];
  for (let row = table.firstChild; row; row = row.nextSibling) {
    if (row.name !== 'TableHeader' && row.name !== 'TableRow') continue;
    const cellList = [];
    let col = 0;
    for (let child = row.firstChild; child; child = child.nextSibling) {
      // the pipe at the start of a row opens its first cell; every other one starts a cell
      if (child.name === 'TableDelimiter') {
        if (child.from !== row.from) col += 1;
        continue;
      }
      if (child.name === 'TableCell') cellList[col] = { isPlain: child.firstChild === null };
    }
    // an empty cell: null in its place
    rowList.push(Array.from(cellList, (cell) => cell ?? null));
  }
  return { rowList };
}

export const tableForm = {
  nodeList: ['Table', 'CommentBlock'],
  read(node, context) {
    if (node.name === 'Table') return { raw: context.textGet(node.from, node.to), parsed: tableParsedRead(node) };
    // the comment that says its widths and its header, the table on the line under it
    const marker = commentCompRead(context.textGet(node.from, node.to));
    const table = node.nextSibling;
    if (marker?.compName !== TABLE || table?.name !== 'Table' || (context.textGet(node.to, table.from).match(/\n/g) || []).length !== 1) return undefined;
    return { to: table.to, raw: context.textGet(table.from, table.to), parsed: tableParsedRead(table), props: marker.props };
  },
  // the text is the table's own: the component asks for it written whole (table-model.js)
  write({ raw, props }) {
    const { width, cols, header, ...rest } = props || {};
    const marker = commentCompWrite(TABLE, { width, cols, header, ...rest });
    return `${marker === commentCompWrite(TABLE, {}) ? '' : `${marker}\n`}${String(raw ?? '')}`;
  },
  // Markdown reads the line right under a table as a row of it
  isLineAfterTaken: true,
};

// "3x4", "3 4", "3 × 4": columns, then rows of the body; "3x4 no header": without one
function sizeRead(text) {
  const match = /^\s*(\d{1,2})\s*(?:[x×*, ]\s*(\d{1,3}))?\s*(no header)?\s*$/i.exec(String(text ?? ''));
  if (!match) return null;
  const colCount = Number(match[1]);
  const rowCount = match[2] === undefined ? 2 : Number(match[2]);
  const isHeader = !match[3];
  if (colCount < 1 || colCount > 20 || rowCount > 100 || (!isHeader && rowCount < 1)) return null;
  return { colCount, rowCount, isHeader };
}

const sizeItem = ({ colCount, rowCount, isHeader = true }, detail = '') => ({
  id: `${colCount}x${rowCount}${isHeader ? '' : ' no header'}`,
  label: `${colCount} × ${rowCount}${isHeader ? '' : ', no header'}`,
  detail: detail || `${colCount} columns, ${isHeader ? 'a header and ' : ''}${rowCount} row${rowCount === 1 ? '' : 's'}`,
});

// a new table, its first cell open to be typed when the table is a component
const tableEffect = ({ colCount, rowCount, isHeader = true }) => {
  const model = tableNew(colCount, rowCount, { isHeader });
  return slashEffect.block(tableForm.write({ raw: tableModelWrite(model), props: tablePropsGet(model) }), { isEditOpened: true, isLineAfterTaken: true });
};

// /table: a table of two columns and two rows at the caret; /table 3x4: of
// three columns and four rows; each also without a header
export const tableSlashAction = slashActionDefine({
  name: 'table',
  label: 'Table',
  description: 'rows and columns, its cells typed in place',
  run: () => tableEffect({ colCount: 2, rowCount: 2 }),
  param: {
    placeholder: 'columns × rows: 3x4',
    emptyText: 'Type the number of columns and of rows: 3x4',
    itemListGet(param) {
      const typed = sizeRead(param);
      const itemList = slashItemMatchList([{ colCount: 2, rowCount: 2 }, { colCount: 3, rowCount: 3 }, { colCount: 4, rowCount: 3 }, { colCount: 2, rowCount: 2, isHeader: false }].map((size) => sizeItem(size)), '');
      if (typed) {
        const typedList = [sizeItem(typed, 'as typed'), ...(typed.isHeader && typed.rowCount > 0 ? [sizeItem({ ...typed, isHeader: false })] : [])];
        return [...typedList, ...itemList.filter((item) => !typedList.some((one) => one.id === item.id))];
      }
      return String(param ?? '').trim() === '' ? itemList : [];
    },
    itemChoose: (item) => tableEffect(sizeRead(item.id) || { colCount: 2, rowCount: 2 }),
  },
});
