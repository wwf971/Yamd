import React from 'react';
import { createPortal } from 'react-dom';
import { Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { useCompBarSlot } from '../../comp/CompFrame.jsx';
import { liveOneLineExtension } from '../../core/one-line.js';
import {
  tableAlignSet, tableCellSet, tableColInsert, tableColRemove, tableColRemoveProblem, tableModelRead, tableModelWrite,
  tableRowInsert, tableRowRemove, tableRowRemoveProblem,
} from './table-model.js';

// A table, written as a GFM table and drawn as one. It is never edited as
// its text: every change is made to its rows and cells and written whole
// (table-model.js), so it is always a table. Two edit modes:
//
//   cells   (default; a press on a cell opens it) a field over the cell pressed,
//           as large as the cell: an editor of the document's own, of one line
//           (core/one-line.js), where the cell's Markdown is typed and drawn as
//           it is typed (styles, a formula, a component of one line, by keys,
//           the style bar and the slash menu); the table follows it. Tab and
//           Shift + Tab to the next and the cell before (Tab at the last cell: a
//           new row), Enter and the arrows Up and Down to the cell below and
//           above; Escape puts the cell back as it was and leaves the edit
//   grid    a press chooses a cell; the bar of the table holds the tools of
//           its row and its column: rows and columns put before and after it,
//           taken away, the alignment of the column
//
// Design: ./table.md
//
//   data     { raw, parsed }   the text of the table; whether each cell is plain text
//   config   { editMode, isReadOnly, ChildrenRender, ChildrenEdit }
//            a cell that holds Markdown is drawn by ChildrenRender, the way the
//            document draws it; the field of a cell is a ChildrenEdit
//   onEvent  ('editOpen', { mode }) ('editEnd') ('rawChange', { raw })

export const TABLE_EDIT_CELLS = 'cells';
export const TABLE_EDIT_GRID = 'grid';

const cellClamp = (cell, model) => (cell
  ? { row: Math.min(cell.row, model.rowList.length - 1), col: Math.min(cell.col, model.alignList.length - 1) }
  : null);

export function TableComp({ data, config, onEvent }) {
  const model = React.useMemo(() => tableModelRead(data.raw), [data.raw]);
  const editMode = config.isReadOnly ? '' : config.editMode || '';
  const isCells = editMode === TABLE_EDIT_CELLS;
  const isGrid = editMode === TABLE_EDIT_GRID;
  // the cell whose field is open (cells), or that is chosen (grid)
  const [cellRaw, cellSet] = React.useState(null);
  const cell = cellClamp(cellRaw, model);
  // a cell pressed while the table is read: its field opens with the mode
  const cellPendingRef = React.useRef(null);
  const tableRef = React.useRef(null);
  const slotEl = useCompBarSlot();

  React.useEffect(() => {
    if (isCells) cellSet((now) => cellPendingRef.current || now || { row: 0, col: 0 });
    else if (!isGrid) cellSet(null);
    cellPendingRef.current = null;
  }, [isCells, isGrid]);

  const write = (modelNext) => {
    const raw = tableModelWrite(modelNext);
    if (raw !== data.raw) onEvent('rawChange', { raw });
  };

  const cellPress = (row, col) => (event) => {
    if (config.isReadOnly || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    if (isCells || isGrid) {
      cellSet({ row, col });
      return;
    }
    cellPendingRef.current = { row, col };
    onEvent('editOpen', { mode: TABLE_EDIT_CELLS });
  };

  const parsedRowList = data.parsed?.rowList || [];
  const [header, ...body] = model.rowList;
  const cellRender = (text, row, col) => {
    const Tag = row === 0 ? 'th' : 'td';
    const cellParsed = parsedRowList[row]?.[col];
    // a cell of plain text is drawn as it is; one that holds Markdown (a style,
    // a formula, a component) the way the document draws it
    const isMarkdown = text !== '' && cellParsed && !cellParsed.isPlain && config.ChildrenRender;
    const isChosen = cell && cell.row === row && cell.col === col;
    const isLine = isGrid && cell && (cell.row === row || cell.col === col);
    return (
      <Tag
        key={col}
        data-row={row}
        data-col={col}
        className={`${isChosen ? (isCells ? 'is-field' : 'is-chosen') : ''}${isLine && !isChosen ? ' is-line' : ''}`}
        style={model.alignList[col] ? { textAlign: model.alignList[col] } : undefined}
        onMouseDown={cellPress(row, col)}
      >
        {text === '' ? '\u00a0' : isMarkdown ? <config.ChildrenRender text={text} className="lv-cell" /> : text}
      </Tag>
    );
  };

  return (
    <div className={`lv-table lv-table-comp${editMode ? ` is-${editMode}` : ''}`} title={editMode || config.isReadOnly ? undefined : 'Press a cell to type in it'}>
      <table ref={tableRef}>
        <thead><tr>{header.map((text, col) => cellRender(text, 0, col))}</tr></thead>
        <tbody>
          {body.map((cellList, index) => <tr key={index}>{cellList.map((text, col) => cellRender(text, index + 1, col))}</tr>)}
        </tbody>
      </table>
      {isCells && cell ? (
        <CellField
          key={`${cell.row}/${cell.col}`}
          tableRef={tableRef}
          cell={cell}
          text={model.rowList[cell.row][cell.col]}
          ChildrenEdit={config.ChildrenEdit}
          onEvent={(eventType, eventData) => {
            if (eventType === 'textChange') write(tableCellSet(model, cell.row, cell.col, eventData.text));
            else if (eventType === 'move') {
              const next = cellNextGet(model, cell, eventData.direction);
              if (next === 'rowNew') {
                write(tableRowInsert(model, model.rowList.length));
                cellSet({ row: model.rowList.length, col: 0 });
              } else {
                cellSet(next);
              }
            } else if (eventType === 'cancel') {
              write(tableCellSet(model, cell.row, cell.col, eventData.text));
              onEvent('editEnd', {});
            }
          }}
        />
      ) : null}
      {isGrid && slotEl ? createPortal(<GridTools model={model} cell={cell} onModel={(modelNext, cellNext) => {
        write(modelNext);
        if (cellNext !== undefined) cellSet(cellNext);
      }} />, slotEl) : null}
    </div>
  );
}

// the cell a key goes to from a cell: { row, col }, null (the field closes),
// or 'rowNew' (Tab at the last cell: a new row, its first cell)
function cellNextGet(model, cell, direction) {
  const rowCount = model.rowList.length;
  const colCount = model.alignList.length;
  if (direction === 'next') {
    if (cell.col + 1 < colCount) return { row: cell.row, col: cell.col + 1 };
    return cell.row + 1 < rowCount ? { row: cell.row + 1, col: 0 } : 'rowNew';
  }
  if (direction === 'previous') {
    if (cell.col > 0) return { row: cell.row, col: cell.col - 1 };
    return cell.row > 0 ? { row: cell.row - 1, col: colCount - 1 } : cell;
  }
  if (direction === 'down') return cell.row + 1 < rowCount ? { row: cell.row + 1, col: cell.col } : null;
  if (direction === 'up') return cell.row > 0 ? { row: cell.row - 1, col: cell.col } : cell;
  return cell;
}

// the field of a cell: over the cell, as large as it (and wider as what is
// typed needs it, over what is beside it), in its face, so that opening it
// moves nothing. an editor of the document's own, of one
// line: what is typed is drawn as the document draws it, and written at once
// (the table follows it, and the field follows the cell)
function CellField({ tableRef, cell, text, ChildrenEdit, onEvent }) {
  const [place, placeSet] = React.useState(null);
  const [draft, draftSet] = React.useState(text);
  const viewRef = React.useRef(null);
  const onEventRef = React.useRef(onEvent);
  onEventRef.current = onEvent;
  // the text of the cell when its field opened: Escape puts it back
  const textOpenRef = React.useRef(text);

  React.useLayoutEffect(() => {
    let frame = 0;
    let placeLast = '';
    const follow = () => {
      const cellEl = tableRef.current?.querySelector(`[data-row="${cell.row}"][data-col="${cell.col}"]`);
      if (cellEl) {
        const rect = cellEl.getBoundingClientRect();
        const style = getComputedStyle(cellEl);
        const next = {
          left: rect.left, top: rect.top, minWidth: rect.width, minHeight: rect.height,
          font: style.font, padding: style.padding, textAlign: style.textAlign,
        };
        const key = JSON.stringify(next);
        if (key !== placeLast) {
          placeLast = key;
          placeSet(next);
        }
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [tableRef, cell.row, cell.col]);

  // the keys of a cell, after those of the editor (an open slash menu keeps
  // its own): the cells around it, and Escape
  const extensionList = React.useMemo(() => {
    const move = (direction) => () => {
      onEventRef.current('move', { direction });
      return true;
    };
    const cancel = () => {
      onEventRef.current('cancel', { text: textOpenRef.current });
      return true;
    };
    return [liveOneLineExtension, Prec.highest(keymap.of([
      { key: 'Enter', run: move('down') },
      { key: 'ArrowDown', run: move('down') },
      { key: 'ArrowUp', run: move('up') },
      { key: 'Tab', run: move('next'), shift: move('previous') },
      { key: 'Escape', run: cancel },
    ]))];
  }, []);

  // focused once placed, its text selected: what is typed takes its place
  const isPlaced = Boolean(place);
  React.useEffect(() => {
    const view = viewRef.current;
    if (!isPlaced || !view) return;
    view.focus();
    view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } });
  }, [isPlaced]);

  if (!ChildrenEdit) return null;
  return createPortal(
    <div
      className="lv-table-field"
      style={place ? {
        left: place.left, top: place.top, minWidth: place.minWidth, minHeight: place.minHeight,
        font: place.font, padding: place.padding, textAlign: place.textAlign,
      } : { visibility: 'hidden' }}
      onMouseDown={(event) => {
        event.stopPropagation();
        // a press on the field beside its text: the caret at the nearest place
        // of the text, the focus kept in the field
        const view = viewRef.current;
        if (!view || view.contentDOM.contains(event.target)) return;
        event.preventDefault();
        view.focus();
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY }, false);
        view.dispatch({ selection: { anchor: pos ?? view.state.doc.length }, userEvent: 'select.pointer' });
      }}
    >
      <ChildrenEdit
        text={draft}
        className="lv-cell lv-cell-editor"
        extensionList={extensionList}
        onEvent={(eventType, eventData) => {
          if (eventType === 'viewReady') {
            viewRef.current = eventData.view;
          } else if (eventType === 'textChange') {
            draftSet(eventData.text);
            onEventRef.current('textChange', { text: eventData.text });
          }
        }}
      />
    </div>,
    document.body,
  );
}

// the tools of the grid mode, in the bar of the table: what is done to the
// row and the column of the chosen cell
function GridTools({ model, cell, onModel }) {
  const press = (run) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (cell) run();
  };
  const noCell = cell ? '' : 'Press a cell of the table first';
  const rowRemoveProblem = noCell || tableRowRemoveProblem(model);
  const colRemoveProblem = noCell || tableColRemoveProblem(model);
  const align = cell ? model.alignList[cell.col] || 'left' : '';
  const button = (label, title, problem, run) => (
    <span
      className={`lv-comp-bar-button${problem ? ' is-disabled' : ''}`}
      role="button"
      aria-disabled={Boolean(problem)}
      title={problem || title}
      onMouseDown={problem ? (event) => { event.preventDefault(); event.stopPropagation(); } : press(run)}
    >
      {label}
    </span>
  );
  return (
    <span className="lv-table-tools">
      <span className="lv-table-tools-group">
        <span className="lv-table-tools-name">Row</span>
        {button('Add above', 'A new row above this one', noCell, () => onModel(tableRowInsert(model, cell.row), { row: cell.row + 1, col: cell.col }))}
        {button('Add below', 'A new row below this one', noCell, () => onModel(tableRowInsert(model, cell.row + 1)))}
        {button('Remove', 'Take this row away', rowRemoveProblem, () => onModel(tableRowRemove(model, cell.row)))}
      </span>
      <span className="lv-table-tools-group">
        <span className="lv-table-tools-name">Column</span>
        {button('Add left', 'A new column left of this one', noCell, () => onModel(tableColInsert(model, cell.col), { row: cell.row, col: cell.col + 1 }))}
        {button('Add right', 'A new column right of this one', noCell, () => onModel(tableColInsert(model, cell.col + 1)))}
        {button('Remove', 'Take this column away', colRemoveProblem, () => onModel(tableColRemove(model, cell.col)))}
      </span>
      <span className="lv-table-tools-group">
        <span className="lv-table-tools-name">Align</span>
        <span className="lv-comp-bar-seg" role="radiogroup" aria-label="Alignment of the column" title={noCell || 'The alignment of this column'}>
        {[['left', 'Left'], ['center', 'Center'], ['right', 'Right']].map(([value, label]) => (
          <span
            key={value}
            className={`lv-comp-bar-seg-item${align === value ? ' is-selected' : ''}${noCell ? ' is-disabled' : ''}`}
            role="radio"
            aria-checked={align === value}
            onMouseDown={press(() => onModel(tableAlignSet(model, cell.col, value)))}
          >
            {label}
          </span>
        ))}
        </span>
      </span>
    </span>
  );
}
