import React from 'react';
import { EditorView } from '@codemirror/view';
import { ARROW_NAME_BY_KEY, caretAtOf } from '../../comp/caret-edge.js';
import { LineField } from '../../comp/LineField.jsx';
import { langTextOf } from '../../comp/LangText.js';
import { lineTextPlainIs, lineTextPressTakenIs } from '../../comp/line-element.js';
import { useHoldZone } from '../../drag/hold.js';
import { cellSet as rowCellSet, rowEmptyIs, rowEmptyTake, rowInsert, rowListOfText, rowListRead, rowListWrite, rowNew, rowRemove } from './key-value-model.js';
import { CELL_KEY, CELL_VALUE, KEY_VALUE_EDIT_CELLS } from './key-value-options.js';

// A key-value table: rows of a key and its value, each one line of Markdown.
// Design: ./key-value.md
//
//   <KeyValue><dt>Status</dt><dd>in **progress**</dd></KeyValue>
//
// Typed in place (a press on a cell): Enter and Tab go on, from a key to its
// value, from a value to the next key, at the end to a new row; Enter on an
// empty row at the end leaves the table. An arrow key goes on to the next cell
// where the caret can go no further in this one, past the last out of the table.
// The pointer over a row shows what
// drags it and what takes it away; under the last one, what adds one.
//
//   data     { children }
//   config   { editMode, isReadOnly, hold, ChildrenRender, ChildrenEdit }
//   onEvent  ('editOpen', { mode }) ('editEnd') ('childrenChange', { children })

const CELL_KEY_EVENT = Object.freeze({
  Enter: 'enter', Tab: 'next', 'Shift-Tab': 'previous', 'Mod-Enter': 'rowNew', Backspace: 'backspace', Escape: 'cancel',
});

const pressOwn = (run) => (event) => {
  event.preventDefault();
  event.stopPropagation();
  if (event.button === 0) run(event);
};

export function KeyValueComp({ data, config, onEvent }) {
  const rowList = React.useMemo(() => rowListRead(data.children), [data.children]);
  const isEditable = !config.isReadOnly && Boolean(config.ChildrenEdit);
  const isEdit = isEditable && config.editMode === KEY_VALUE_EDIT_CELLS;
  // the cell whose field is open: { index, name, caretAt? }, or null
  const [cellRaw, cellSet] = React.useState(null);
  const cell = cellRaw && rowList[cellRaw.index] ? cellRaw : null;
  // a cell pressed while the table is read: its field opens with the edit
  const cellPendingRef = React.useRef(null);
  const rootRef = React.useRef(null);

  const write = (rowListNext) => {
    const children = rowListWrite(rowListNext);
    if (children !== rowListWrite(rowList)) onEvent('childrenChange', { children });
  };
  const wasEditRef = React.useRef(false);
  React.useEffect(() => {
    // read now: the state may be worked out after this effect has ended
    const cellPending = cellPendingRef.current;
    if (isEdit) {
      cellSet((now) => cellPending || now || { index: 0, name: CELL_KEY });
    } else {
      cellSet(null);
      // rows left empty go with the edit
      if (wasEditRef.current && isEditable) write(rowEmptyTake(rowList));
    }
    wasEditRef.current = isEdit;
    cellPendingRef.current = null;
    // when the edit opens or ends, not at every change of the rows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit]);

  const cellOpen = (next) => {
    if (isEdit) {
      cellSet(next);
      return;
    }
    cellPendingRef.current = next;
    onEvent('editOpen', { mode: KEY_VALUE_EDIT_CELLS });
  };
  const rowAdd = (index) => {
    write(rowInsert(rowList, index, rowNew()));
    cellOpen({ index, name: CELL_KEY });
  };
  const leave = () => onEvent('editEnd', {});

  // a key of the field of a cell
  const cellKeyHandle = ({ name, text, textOpen, view, x }) => {
    const { index } = cell;
    const isKey = cell.name === CELL_KEY;
    const isLast = index === rowList.length - 1;
    if (name === 'enter' || name === 'next') {
      if (name === 'enter' && isLast && rowEmptyIs(rowList[index])) leave();
      else if (isKey) cellSet({ index, name: CELL_VALUE });
      else if (!isLast) cellSet({ index: index + 1, name: CELL_KEY });
      else rowAdd(index + 1);
    } else if (name === 'previous') {
      if (!isKey) cellSet({ index, name: CELL_KEY });
      else if (index > 0) cellSet({ index: index - 1, name: CELL_VALUE });
    } else if (name === 'down' || name === 'up') {
      const next = index + (name === 'down' ? 1 : -1);
      if (rowList[next]) cellSet({ index: next, name: cell.name, caretAt: caretAtOf(name, x) });
      else onEvent('editEnd', { side: name === 'down' ? 'after' : 'before' });
    } else if (name === 'left' || name === 'right') {
      // in the order they are read: a key, its value, the next key
      const order = index * 2 + (isKey ? 0 : 1) + (name === 'right' ? 1 : -1);
      if (rowList[Math.floor(order / 2)]) cellSet({ index: Math.floor(order / 2), name: order % 2 === 0 ? CELL_KEY : CELL_VALUE, caretAt: caretAtOf(name) });
      else onEvent('editEnd', { side: name === 'right' ? 'after' : 'before' });
    } else if (name === 'rowNew') {
      rowAdd(index + 1);
    } else if (name === 'cancel') {
      // the cell back as it was when its field opened
      if (textOpen !== text) write(rowCellSet(rowList, index, cell.name, textOpen));
      leave();
    } else if (name === 'backspace') {
      // at the start of an empty cell: back to the one before it, an empty row taken away
      if (text !== '' || view.state.selection.main.head !== 0) return false;
      if (!isKey) {
        cellSet({ index, name: CELL_KEY });
      } else if (rowEmptyIs(rowList[index]) && rowList.length > 1) {
        write(rowRemove(rowList, index));
        cellSet(index > 0 ? { index: index - 1, name: CELL_VALUE } : { index: 0, name: CELL_KEY });
      } else if (index > 0) {
        cellSet({ index: index - 1, name: CELL_VALUE });
      }
    }
    return undefined;
  };

  // lines pasted into a cell that are rows (cells of a spreadsheet, "key: value" lines) become rows
  const pasteRef = React.useRef(null);
  pasteRef.current = (text) => {
    const pastedList = rowListOfText(text);
    if (!pastedList || !cell) return false;
    const isPlaced = rowEmptyIs(rowList[cell.index]);
    const list = isPlaced ? rowList.filter((row, index) => index !== cell.index) : rowList;
    const at = isPlaced ? cell.index : cell.index + 1;
    write(rowInsert(list, at, ...pastedList));
    cellSet({ index: at + pastedList.length - 1, name: CELL_VALUE });
    return true;
  };
  const extensionList = React.useMemo(() => [EditorView.domEventHandlers({
    paste(event) {
      if (!pasteRef.current(event.clipboardData?.getData('text/plain') || '')) return false;
      event.preventDefault();
      return true;
    },
  })], []);

  // where a thing dragged over it goes: between the two rows nearest the pointer
  useHoldZone(config, rootRef, ({ y }) => {
    const rectList = [...rootRef.current.children].filter((el) => el.dataset.index !== undefined).map((el) => el.getBoundingClientRect());
    if (rectList.length === 0) return null;
    let index = rectList.findIndex((rect) => y < (rect.top + rect.bottom) / 2);
    if (index < 0) index = rectList.length;
    const top = index < rectList.length ? rectList[index].top : rectList[index - 1].bottom;
    return { place: { index }, mark: { type: 'line', left: rectList[0].left, top, width: rectList[0].width } };
  });

  const cellRender = (row, index, name) => {
    const text = row[name];
    const isField = cell && cell.index === index && cell.name === name;
    const isMarkdown = text !== '' && !lineTextPlainIs(text) && config.ChildrenRender;
    return (
      <span
        className={`lv-kv-${name}${isField ? ' is-field' : ''}${text === '' ? ' is-empty' : ''}`}
        data-cell={name}
        data-press-own=""
        onMouseDown={isEditable ? (event) => {
          if (event.button !== 0 || lineTextPressTakenIs(event)) return;
          event.preventDefault();
          event.stopPropagation();
          cellOpen({ index, name });
        } : undefined}
      >
        {text === '' ? <span className="lv-kv-hint">{isEditable ? (name === CELL_KEY ? 'Key' : 'Value') : '\u00a0'}</span> : isMarkdown ? <config.ChildrenRender text={text} textPlace="line" className="lv-cell" /> : langTextOf(text, config.langNear)}
      </span>
    );
  };

  return (
    <span ref={rootRef} className={`lv-kv${isEditable ? ' is-editable' : ''}${isEdit ? ' is-edited' : ''}`} role="table">
      {rowList.map((row, index) => (
        // a row has no name of its own: it is its place
        <span key={index} className="lv-kv-row" role="row" data-index={index} data-hold-item="">
          {isEditable ? (
            <span className="lv-kv-grip" title="Drag to move this row" onMouseDown={pressOwn(() => {})} onPointerDown={(event) => config.hold?.itemPress(event, index)}><span className="lv-grip-dots" aria-hidden="true" /></span>
          ) : null}
          {cellRender(row, index, CELL_KEY)}
          {cellRender(row, index, CELL_VALUE)}
          {isEditable ? (
            <span
              className="lv-kv-remove"
              role="button"
              aria-label="Take this row away"
              title="Take this row away"
              onMouseDown={pressOwn(() => {
                write(rowRemove(rowList, index));
                if (cell && cell.index >= index) cellSet(cell.index === index ? null : { ...cell, index: cell.index - 1 });
              })}
            >×</span>
          ) : null}
        </span>
      ))}
      {isEditable ? <span className="lv-kv-add" role="button" data-press-own="" title="Add a row" onMouseDown={pressOwn(() => rowAdd(rowList.length))}>+</span> : null}
      {isEdit && cell ? (
        <LineField
          key={`${cell.index}/${cell.name}`}
          data={{ text: rowList[cell.index][cell.name] }}
          config={{
            anchorGet: () => rootRef.current?.querySelector(`:scope > [data-index="${cell.index}"] > [data-cell="${cell.name}"]`),
            ChildrenEdit: config.ChildrenEdit,
            keyEventByKey: CELL_KEY_EVENT,
            edgeKeyByKey: ARROW_NAME_BY_KEY,
            caretAt: cell.caretAt,
            placeholder: cell.name === CELL_KEY ? 'Key' : 'Value',
            isWidthKept: cell.name === CELL_VALUE,
            barSide: cell.index === 0 ? 'below' : 'above',
            extensionList,
          }}
          onEvent={(eventType, eventData) => {
            if (eventType === 'key') return cellKeyHandle(eventData);
            if (eventType === 'leave') return leave();
            write(rowCellSet(rowList, cell.index, cell.name, eventData.text));
            return undefined;
          }}
        />
      ) : null}
    </span>
  );
}
