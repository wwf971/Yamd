import React from 'react';
import { pressDrag } from '../../comp/press-drag.js';
import { lineTextWordsGet } from '../../comp/line-element.js';
import { dragGhostShow } from '../../drag/drop-zone.js';
import { scrollParentGet } from '../../drag/drag-session.js';
import {
  COL_AUTO, COL_FIX, COL_MAX, COL_PX_MAX, COL_PX_MIN, TABLE_FIT, TABLE_FULL, TABLE_PX_MIN,
  gapIndexGet, tableColMove, tableColWidthSet, tableRowMove, tableTemplateGet, tableWidthSet,
} from './table-model.js';
import { TableColPanel, TableRowPanel } from './TablePanel.jsx';

// What a table is arranged with by the pointer, drawn over it while the
// pointer is on it (nothing takes room). Design: ./table.md#arranging-it
//
//   a handle on the top edge of the column, on the left edge of the row
//        under the pointer: dragged, the column (the row) goes where the line
//        shows; pressed, its panel opens (TablePanel.jsx)
//   the right edge of a column: dragged, the column is as wide; pressed twice,
//        as wide as its text again. The right edge of a table that has a width
//        of its own is the table's
//
//   config   { tableRef, boxRef, scrollRef, cell }   the table, the element drawn
//            around it (its width is the table's), what scrolls it; the cell typed
//            in, whose handles show where there is no pointer to show them
//   hover    { row, col } under the pointer, or null

const NAME_MAX = 32;
// an edge that moves by less than this part of what its column is given stands still
const SLOPE_MIN = 0.2;

export function tablePartName(model, kind, index) {
  const text = kind === 'col' ? (model.isHeader ? model.rowList[0][index] : '') : model.rowList[index].find((one) => one.trim() !== '');
  const words = text ? lineTextWordsGet(text).trim() : '';
  const place = kind === 'col' ? `Column ${index + 1}` : !model.isHeader ? `Row ${index + 1}` : index === 0 ? 'Header' : `Row ${index}`;
  return words ? `${place}: ${words.length > NAME_MAX ? `${words.slice(0, NAME_MAX - 1).trimEnd()}…` : words}` : place;
}

// where the columns and the rows stand, from the corner of the table
function geometryRead(table) {
  if (!table?.rows?.length) return null;
  const base = table.getBoundingClientRect();
  const cellRect = (el) => el.getBoundingClientRect();
  return {
    colList: [...table.rows[0].cells].map(cellRect).map((rect) => ({ from: rect.left - base.left, to: rect.right - base.left })),
    rowList: [...table.rows].map((row) => cellRect(row.cells[0])).map((rect) => ({ from: rect.top - base.top, to: rect.bottom - base.top })),
  };
}

// the part a place falls in, and the gap between parts nearest to it
export const partAt = (list, at) => Math.max(0, Math.min(list.length - 1, list.findIndex((one) => at < one.to) < 0 ? list.length - 1 : list.findIndex((one) => at < one.to)));
export function gapAt(list, at) {
  const edgeList = [list[0].from, ...list.map((one) => one.to)];
  return edgeList.reduce((best, edge, index) => (Math.abs(edge - at) < Math.abs(edgeList[best] - at) ? index : best), 0);
}

export function TableHandles({ model, config, hover, onModel }) {
  const { tableRef, boxRef, scrollRef, cell } = config;
  const [geometry, geometrySet] = React.useState(null);
  // { kind: 'col' | 'row', index, gap } moved; { kind: 'edge', index } while a width is dragged
  const [drag, dragSet] = React.useState(null);
  const [panel, panelSet] = React.useState(null);
  const colRef = React.useRef(null);
  const rowRef = React.useRef(null);
  const stopRef = React.useRef(null);
  const nowRef = React.useRef(null);
  nowRef.current = { model, onModel };

  const measure = React.useCallback(() => {
    const next = geometryRead(tableRef.current);
    geometrySet((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
  }, [tableRef]);
  // after each drawing, and when what a cell draws has come (a picture, a font)
  React.useLayoutEffect(measure);
  React.useEffect(() => {
    const observer = new ResizeObserver(measure);
    if (tableRef.current) observer.observe(tableRef.current);
    return () => observer.disconnect();
  }, [measure, tableRef]);
  React.useEffect(() => () => stopRef.current?.(), []);

  if (!geometry || geometry.colList.length !== model.alignList.length || geometry.rowList.length !== model.rowList.length) return null;

  const moveBegin = (kind, index) => (event) => {
    event.stopPropagation();
    const count = kind === 'col' ? model.alignList.length : model.rowList.length;
    const name = tablePartName(model, kind, index);
    let gap = index;
    const end = () => {
      dragSet(null);
      dragGhostShow(null);
    };
    stopRef.current = pressDrag(event, {
      bodyClass: 'lv-table-moving',
      scrollerX: kind === 'col' ? scrollRef.current : null,
      scrollerY: kind === 'row' && tableRef.current ? scrollParentGet(tableRef.current) : null,
      onStart: () => panelSet(null),
      onMove: ({ x, y }) => {
        const rect = tableRef.current?.getBoundingClientRect();
        const now = geometryRead(tableRef.current);
        if (!rect || !now) return;
        gap = kind === 'col' ? gapAt(now.colList, x - rect.left) : gapAt(now.rowList, y - rect.top);
        const to = gapIndexGet(count, index, gap);
        dragSet({ kind, index, gap: to < 0 ? -1 : gap });
        dragGhostShow({ x, y, name, note: to < 0 ? 'stays where it is' : !model.isHeader ? '' : kind === 'row' && to === 0 ? 'becomes the header' : kind === 'row' && index === 0 ? 'the next row becomes the header' : '' });
      },
      onDrop: () => {
        end();
        const now = nowRef.current;
        if (gapIndexGet(count, index, gap) >= 0) now.onModel((kind === 'col' ? tableColMove : tableRowMove)(now.model, index, gap));
      },
      onCancel: end,
      onPress: () => panelSet((opened) => (opened?.kind === kind && opened.index === index ? null : { kind, index })),
    });
  };

  // the right edge of a column kept under the pointer: what the column is given
  // is worked out from how far the edge goes, as the other columns share the room
  const edgeBegin = (index) => (event) => {
    event.stopPropagation();
    const table = tableRef.current;
    const box = boxRef.current;
    const isTable = index === model.alignList.length - 1 && model.width !== TABLE_FIT;
    const widthStart = isTable ? box.getBoundingClientRect().width : geometry.colList[index].to - geometry.colList[index].from;
    const room = box.parentElement.getBoundingClientRect().width;
    const edgeGet = () => table.rows[0].cells[index].getBoundingClientRect().right - table.getBoundingClientRect().left;
    const edgeStart = edgeGet();
    const { mode } = model.widthList[index];
    const modeNew = mode === COL_MAX ? COL_MAX : COL_FIX;
    const shown = { template: table.style.gridTemplateColumns, width: box.style.width };
    let width = null;
    const draw = (value) => {
      table.style.gridTemplateColumns = tableTemplateGet(model.widthList.map((one, at) => (at === index ? { mode: modeNew, value } : one)));
    };
    const end = () => {
      dragSet(null);
      dragGhostShow(null);
    };
    stopRef.current = pressDrag(event, {
      bodyClass: 'lv-table-sizing',
      onStart: () => panelSet(null),
      onMove: ({ x, y, dx }) => {
        if (isTable) {
          width = Math.round(Math.max(TABLE_PX_MIN, Math.min(room, widthStart + dx)));
          // let go at the edge of the text: as wide as the text
          if (width >= room - 4) width = TABLE_FULL;
          box.style.width = width === TABLE_FULL ? '100%' : `${width}px`;
        } else {
          const clamp = (value) => Math.round(Math.max(COL_PX_MIN, Math.min(COL_PX_MAX, value)));
          width = clamp(widthStart + dx);
          draw(width);
          const slope = Math.abs(width - widthStart) < 1 ? 1 : (edgeGet() - edgeStart) / (width - widthStart);
          if (slope >= SLOPE_MIN && slope < 0.98) {
            width = clamp(widthStart + dx / slope);
            draw(width);
          }
        }
        measure();
        dragSet({ kind: 'edge', index });
        dragGhostShow({ x, y, name: width === TABLE_FULL ? 'Full width' : `${width} px`, note: isTable ? 'the table' : modeNew === COL_MAX ? 'at most' : '' });
      },
      onDrop: () => {
        end();
        const now = nowRef.current;
        if (width !== null) now.onModel(isTable ? tableWidthSet(now.model, width) : tableColWidthSet(now.model, index, { mode: modeNew, value: width }));
      },
      onCancel: () => {
        end();
        table.style.gridTemplateColumns = shown.template;
        box.style.width = shown.width;
        measure();
      },
    });
  };

  const pressOwn = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const { colList, rowList } = geometry;
  const height = rowList[rowList.length - 1].to;
  const width = colList[colList.length - 1].to;
  // the part that is moved, whose panel is open, under the pointer, typed in
  const isPointerBusy = drag !== null;
  const colShown = drag?.kind === 'col' ? drag.index : isPointerBusy ? -1 : panel?.kind === 'col' ? panel.index : hover?.col ?? cell?.col ?? -1;
  const rowShown = drag?.kind === 'row' ? drag.index : isPointerBusy ? -1 : panel?.kind === 'row' ? panel.index : hover?.row ?? cell?.row ?? -1;
  const panelModel = (kind) => (modelNext, indexNext) => {
    if (indexNext !== undefined) panelSet({ kind, index: indexNext });
    onModel(modelNext);
  };
  const handle = (kind, index, ref, style) => (
    <span
      ref={ref}
      className={`lv-table-handle is-${kind}${panel?.kind === kind ? ' is-open' : ''}`}
      style={style}
      role="button"
      aria-haspopup="dialog"
      aria-label={tablePartName(model, kind, index)}
      title={kind === 'col' ? 'Drag to move the column, press for its width and more' : 'Drag to move the row, press for more'}
      onPointerDown={moveBegin(kind, index)}
      onMouseDown={pressOwn}
    />
  );
  const colPart = drag?.kind === 'col' ? colList[drag.index] : null;
  const rowPart = drag?.kind === 'row' ? rowList[drag.index] : null;
  const gapPlace = (list, gap) => (gap === 0 ? list[0].from : list[gap - 1].to);
  const isPanelCol = panel?.kind === 'col' && panel.index < colList.length;
  const isPanelRow = panel?.kind === 'row' && panel.index < rowList.length;
  return (
    <>
      {colList.map((part, index) => (
        <span
          key={index}
          className={`lv-table-edge${index === colList.length - 1 ? ' is-last' : ''}${drag?.kind === 'edge' && drag.index === index ? ' is-dragged' : ''}`}
          // (the last one ends where the table ends: past it, the table would scroll)
          style={{ left: part.to - (index === colList.length - 1 ? 7 : 4), height }}
          title={index === colList.length - 1 && model.width !== TABLE_FIT ? 'Drag to set the width of the table' : 'Drag to set the width of the column, press twice for the width of its text'}
          onPointerDown={edgeBegin(index)}
          onMouseDown={pressOwn}
          onDoubleClick={(event) => {
            pressOwn(event);
            if (index === colList.length - 1 && model.width !== TABLE_FIT) onModel(tableWidthSet(model, TABLE_FIT));
            else onModel(tableColWidthSet(model, index, { mode: COL_AUTO }));
          }}
        />
      ))}
      {colPart ? <span className="lv-table-moved" style={{ left: colPart.from, width: colPart.to - colPart.from, top: 0, height }} /> : null}
      {rowPart ? <span className="lv-table-moved" style={{ top: rowPart.from, height: rowPart.to - rowPart.from, left: 0, width }} /> : null}
      {colPart && drag.gap >= 0 ? <span className="lv-table-drop is-col" style={{ left: gapPlace(colList, drag.gap), height }} /> : null}
      {rowPart && drag.gap >= 0 ? <span className="lv-table-drop is-row" style={{ top: gapPlace(rowList, drag.gap), width }} /> : null}
      {colList[colShown] ? handle('col', colShown, colRef, { left: (colList[colShown].from + colList[colShown].to) / 2 }) : null}
      {rowList[rowShown] ? handle('row', rowShown, rowRef, { top: (rowList[rowShown].from + rowList[rowShown].to) / 2 }) : null}
      {isPanelCol ? (
        <TableColPanel model={model} col={panel.index} name={tablePartName(model, 'col', panel.index)} widthShown={colList[panel.index].to - colList[panel.index].from} anchorRef={colRef} onModel={panelModel('col')} onClose={() => panelSet(null)} />
      ) : null}
      {isPanelRow ? (
        <TableRowPanel model={model} row={panel.index} name={tablePartName(model, 'row', panel.index)} anchorRef={rowRef} onModel={panelModel('row')} onClose={() => panelSet(null)} />
      ) : null}
    </>
  );
}
