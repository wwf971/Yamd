import React from 'react';
import { createPortal } from 'react-dom';
import { useCompBarSlot } from '../../comp/CompFrame.jsx';
import { ARROW_NAME_BY_KEY, caretAtOf } from '../../comp/caret-edge.js';
import { LineField } from '../../comp/LineField.jsx';
import { langTextOf } from '../../comp/LangText.js';
import { TableHandles } from './TableHandles.jsx';
import { TableWidthPanel } from './TablePanel.jsx';
import {
  tableAlignSet, tableCellSet, tableColInsert, tableColRemove, tableColRemoveProblem, tableModelRead, tableModelWrite,
  tableHeaderSet, tablePropsGet, tableRowInsert, tableRowRemove, tableRowRemoveProblem, tableTemplateGet, TABLE_FULL,
} from './table-model.js';

// A table, written as a GFM table and drawn as one. It is never edited as
// its text: every change is made to its rows and cells and written whole
// (table-model.js), so it is always a table. Two edit modes:
//
//   cells   (default; a press on a cell opens it) a field over the cell pressed,
//           as large as the cell: an editor of the document's own, of one line
//           (comp/LineField.jsx), where the cell's Markdown is typed and drawn as
//           it is typed (styles, a formula, a component of one line, by keys,
//           the style bar and the slash menu); the table follows it. Tab and
//           Shift + Tab to the next and the cell before (Tab at the last cell: a
//           new row), Enter and the arrows Up and Down to the cell below and
//           above; Escape puts the cell back as it was and leaves the edit
//   grid    a press chooses a cell; the bar of the table holds the tools of
//           its row and its column: rows and columns put before and after it,
//           taken away, the alignment of the column
//
// In both, and while it is only looked at: rows and columns are moved, and
// columns made wider, by the pointer (TableHandles.jsx); how wide it is, by
// Width in its bar (TablePanel.jsx); whether its first row is a header, by Header there. It is drawn as a grid, whose tracks are
// the widths of its columns.
//
// Design: ./table.md
//
//   data     { raw, props, parsed }   the text of the table; its widths (width, cols), header ('none');
//            whether each cell is plain text
//   config   { editMode, isReadOnly, ChildrenRender, ChildrenEdit }
//            a cell that holds Markdown is drawn by ChildrenRender, the way the
//            document draws it; the field of a cell is a ChildrenEdit
//   onEvent  ('editOpen', { mode }) ('editEnd') ('rawChange', { raw, props })

export const TABLE_EDIT_CELLS = 'cells';
export const TABLE_EDIT_GRID = 'grid';

const CELL_KEY = Object.freeze({ Enter: 'below', Tab: 'next', 'Shift-Tab': 'previous', Escape: 'cancel' });

const cellClamp = (cell, model) => (cell
  ? { ...cell, row: Math.min(cell.row, model.rowList.length - 1), col: Math.min(cell.col, model.alignList.length - 1) }
  : null);

export function TableComp({ data, config, onEvent }) {
  const { width: widthProp, cols: colsProp, header: headerProp } = data.props || {};
  const model = React.useMemo(() => tableModelRead(data.raw, { width: widthProp, cols: colsProp, header: headerProp }), [data.raw, widthProp, colsProp, headerProp]);
  const editMode = config.isReadOnly ? '' : config.editMode || '';
  const isCells = editMode === TABLE_EDIT_CELLS;
  const isGrid = editMode === TABLE_EDIT_GRID;
  // the cell whose field is open (cells), or that is chosen (grid)
  const [cellRaw, cellSet] = React.useState(null);
  const cell = cellClamp(cellRaw, model);
  // a cell pressed while the table is read: its field opens with the mode
  const cellPendingRef = React.useRef(null);
  const tableRef = React.useRef(null);
  const boxRef = React.useRef(null);
  const scrollRef = React.useRef(null);
  const [hover, hoverSet] = React.useState(null);
  const slotEl = useCompBarSlot();

  React.useEffect(() => {
    // read now: the state may be worked out after this effect has ended
    const cellPending = cellPendingRef.current;
    if (isCells) cellSet((now) => cellPending || now || { row: 0, col: 0 });
    else if (!isGrid) cellSet(null);
    cellPendingRef.current = null;
  }, [isCells, isGrid]);

  const write = (modelNext) => {
    const raw = tableModelWrite(modelNext);
    const props = tablePropsGet(modelNext);
    if (raw !== data.raw || props.width !== widthProp || props.cols !== colsProp || props.header !== headerProp) onEvent('rawChange', { raw, props });
  };
  // the cell under the pointer: its row and its column show their handles
  const hoverRead = (event) => {
    if (document.body.classList.contains('lv-dragging')) return;
    const el = event.target instanceof Element ? event.target.closest('[data-row]') : null;
    // on a handle or an edge: as it was
    if (!el || !tableRef.current?.contains(el)) return;
    const row = Number(el.dataset.row);
    const col = Number(el.dataset.col);
    hoverSet((now) => (now && now.row === row && now.col === col ? now : { row, col }));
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
  const headerCount = model.isHeader ? 1 : 0;
  const cellRender = (text, row, col) => {
    const Tag = row < headerCount ? 'th' : 'td';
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
        {text === '' ? '\u00a0' : isMarkdown ? <config.ChildrenRender text={text} textPlace="line" className="lv-cell" /> : langTextOf(text, config.langNear)}
      </Tag>
    );
  };

  return (
    <div
      ref={boxRef}
      className={`lv-table lv-table-comp${editMode ? ` is-${editMode}` : ''}`}
      style={model.width === TABLE_FULL ? { width: '100%' } : typeof model.width === 'number' ? { width: `${model.width}px` } : undefined}
    >
      <div ref={scrollRef} className="lv-table-scroll" onMouseMove={config.isReadOnly ? undefined : hoverRead} onMouseLeave={() => hoverSet(null)}>
        <div className="lv-table-body">
          <table ref={tableRef} style={{ gridTemplateColumns: tableTemplateGet(model.widthList) }} title={editMode || config.isReadOnly ? undefined : 'Press a cell to type in it'}>
            {model.isHeader ? <thead><tr>{model.rowList[0].map((text, col) => cellRender(text, 0, col))}</tr></thead> : null}
            <tbody>
              {model.rowList.slice(headerCount).map((cellList, index) => <tr key={index + headerCount}>{cellList.map((text, col) => cellRender(text, index + headerCount, col))}</tr>)}
            </tbody>
          </table>
          {config.isReadOnly ? null : <TableHandles model={model} config={{ tableRef, boxRef, scrollRef, cell }} hover={hover} onModel={write} />}
        </div>
      </div>
      {isCells && cell ? (
        <LineField
          key={`${cell.row}/${cell.col}`}
          data={{ text: model.rowList[cell.row][cell.col] }}
          config={{
            anchorGet: () => tableRef.current?.querySelector(`[data-row="${cell.row}"][data-col="${cell.col}"]`),
            ChildrenEdit: config.ChildrenEdit,
            className: 'lv-table-field',
            keyEventByKey: CELL_KEY,
            // past the last cell: out of the table
            edgeKeyByKey: ARROW_NAME_BY_KEY,
            caretAt: cell.caretAt,
            // the bar of the table stands above its first row: the style bar of
            // a cell there goes below it, so it never covers the bar
            barSide: cell.row === 0 ? 'below' : 'above',
          }}
          onEvent={(eventType, eventData) => {
            if (eventType === 'leave') onEvent('editEnd', {});
            else if (eventType === 'textChange') write(tableCellSet(model, cell.row, cell.col, eventData.text));
            else if (eventData.name === 'cancel') {
              // the cell back as it was when its field opened
              write(tableCellSet(model, cell.row, cell.col, eventData.textOpen));
              onEvent('editEnd', {});
            } else {
              const next = cellNextGet(model, cell, eventData.name);
              if (next === 'before' || next === 'after') {
                onEvent('editEnd', { side: next });
              } else if (next === 'rowNew') {
                write(tableRowInsert(model, model.rowList.length));
                cellSet({ row: model.rowList.length, col: 0 });
              } else {
                cellSet({ ...next, caretAt: caretAtOf(eventData.name, eventData.x) });
              }
            }
            return undefined;
          }}
        />
      ) : null}
      {slotEl ? createPortal(<WidthTool model={model} tableRef={tableRef} onModel={write} />, slotEl) : null}
      {slotEl ? createPortal(<HeaderTool model={model} onModel={(modelNext) => {
        write(modelNext);
        // (a header nobody wrote in went: the cell typed in is one row up)
        const rowLess = model.rowList.length - modelNext.rowList.length;
        if (cell && rowLess) cellSet({ ...cell, row: Math.max(0, cell.row - rowLess) });
      }} />, slotEl) : null}
      {isGrid && slotEl ? createPortal(<GridTools model={model} cell={cell} onModel={(modelNext, cellNext) => {
        write(modelNext);
        if (cellNext !== undefined) cellSet(cellNext);
      }} />, slotEl) : null}
    </div>
  );
}

// the cell a key goes to from a cell: { row, col }, 'before' or 'after' (out of
// the table, on that side), or 'rowNew' (Tab at the last cell: a new row, its
// first cell). The arrow keys go as a text is read: past the end of a row to the next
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
  if (direction === 'down' || direction === 'below') return cell.row + 1 < rowCount ? { row: cell.row + 1, col: cell.col } : 'after';
  if (direction === 'up') return cell.row > 0 ? { row: cell.row - 1, col: cell.col } : 'before';
  if (direction === 'left' || direction === 'right') {
    const order = cell.row * colCount + cell.col + (direction === 'right' ? 1 : -1);
    if (order < 0) return 'before';
    return order < rowCount * colCount ? { row: Math.floor(order / colCount), col: order % colCount } : 'after';
  }
  return cell;
}

// Width, in the bar of the table: how wide the table is
function WidthTool({ model, tableRef, onModel }) {
  const [isOpen, isOpenSet] = React.useState(false);
  const buttonRef = React.useRef(null);
  // read once the table is drawn at what was just set, and when its place changes
  const [widthShown, widthShownSet] = React.useState(0);
  const measure = React.useCallback(() => { widthShownSet(tableRef.current?.getBoundingClientRect().width || 0); }, [tableRef]);
  React.useLayoutEffect(() => { if (isOpen) measure(); });
  React.useEffect(() => {
    if (!isOpen || !tableRef.current) return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(tableRef.current);
    return () => observer.disconnect();
  }, [isOpen, measure, tableRef]);
  return (
    <>
      <span
        ref={buttonRef}
        className={`lv-comp-bar-button lv-table-width-button${isOpen ? ' is-open is-selected' : ''}`}
        role="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        title="How wide the table is"
        onMouseDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
          isOpenSet((value) => !value);
        }}
      >
        Width
      </span>
      {isOpen ? <TableWidthPanel model={model} widthShown={widthShown} anchorRef={buttonRef} onModel={onModel} onClose={() => isOpenSet(false)} /> : null}
    </>
  );
}

// Header, in the bar of the table: whether its first row is a header. Marked while it is
function HeaderTool({ model, onModel }) {
  return (
    <span
      className={`lv-comp-bar-button lv-table-header-button${model.isHeader ? ' is-selected' : ''}`}
      role="button"
      aria-pressed={model.isHeader}
      title={model.isHeader ? 'The first row is the header: press for a table without one' : 'The table has no header: press to make its first row the header'}
      onMouseDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onModel(tableHeaderSet(model, !model.isHeader));
      }}
    >
      Header
    </span>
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
