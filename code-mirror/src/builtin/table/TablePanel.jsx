import React from 'react';
import { FloatPanel } from '../../comp/FloatPanel.js';
import { NumField } from '../../comp/NumField.js';
import { PropButton, PropChoice, PropRow } from '../../comp/PropRow.js';
import {
  COL_AUTO, COL_FILL, COL_FIX, COL_MAX, COL_PX_MAX, COL_PX_MIN, COL_SHARE_MAX, TABLE_FIT, TABLE_FULL, TABLE_PX_MAX, TABLE_PX_MIN,
  tableAlignSet, tableColInsert, tableColMove, tableColRemove, tableColRemoveProblem, tableColWidthReset, tableColWidthSet,
  tableRowInsert, tableRowMove, tableRowRemove, tableRowRemoveProblem, tableWidthSet,
} from './table-model.js';

// The panels of a table: of a column, of a row (a press on its handle), and
// of the table's own width (Width in its bar). What is set is written at once,
// as any change of the table: undo takes it back. Design: ./table.md#widths
//
//   model, onModel(modelNext, indexNext?)   the table, and what becomes of it
//                     (indexNext: where the row or the column is then)
//   anchorRef, onClose

const COL_MODE_LIST = [
  { name: COL_AUTO, label: 'Auto', description: 'As wide as its text.' },
  { name: COL_FIX, label: 'Fixed', description: 'Always this wide: longer text goes on in the next line.' },
  { name: COL_MAX, label: 'Up to', description: 'As wide as its text, but never wider than this.' },
  { name: COL_FILL, label: 'Stretch', description: 'Takes the room left in the table: 2 shares take twice as much as 1.' },
];
const TABLE_MODE_LIST = [
  { name: TABLE_FIT, label: 'Fit', description: 'As wide as its columns need.' },
  { name: TABLE_FULL, label: 'Full', description: 'As wide as the text it stands in.' },
  { name: COL_FIX, label: 'Fixed', description: 'This wide, and no wider than the text it stands in.' },
];
const ALIGN_LIST = [{ name: 'left', label: 'Left' }, { name: 'center', label: 'Center' }, { name: 'right', label: 'Right' }];

const descriptionOf = (list, name) => list.find((one) => one.name === name)?.description || '';

function Panel({ anchorRef, label, onClose, children }) {
  return (
    <FloatPanel config={{ anchorRef, widthMin: 312, widthMax: 312, label, className: 'lv-prop-panel lv-table-panel' }} onEvent={(eventType) => { if (eventType === 'close') onClose(); }}>
      <div className="lv-prop-head">{label}</div>
      {children}
    </FloatPanel>
  );
}

//   name    what the column is called; widthShown: how wide it is on the page now
export function TableColPanel({ model, col, name, widthShown, anchorRef, onModel, onClose }) {
  const { mode, value } = model.widthList[col];
  const set = (width) => onModel(tableColWidthSet(model, col, width));
  const isPx = mode === COL_FIX || mode === COL_MAX;
  const isLast = col === model.alignList.length - 1;
  const isRoomless = mode === COL_FILL && model.width === TABLE_FIT;
  return (
    <Panel anchorRef={anchorRef} label={name} onClose={onClose}>
      <PropRow label="Width">
        <PropChoice label="How wide the column is" itemList={COL_MODE_LIST} valueSelected={mode} onChoose={(item) => set({ mode: item.name, value: item.name === COL_FILL ? 1 : isPx ? value : Math.round(widthShown) })} />
      </PropRow>
      {/* always there, so that the panel keeps its height */}
      <PropRow label={mode === COL_FILL ? 'Shares' : mode === COL_MAX ? 'At most' : 'Wide'}>
        <NumField
          label={mode === COL_FILL ? 'Shares of the room' : 'Width'}
          value={mode === COL_AUTO ? Math.round(widthShown) : value}
          step={mode === COL_FILL ? 1 : 10}
          min={mode === COL_FILL ? 1 : COL_PX_MIN}
          max={mode === COL_FILL ? COL_SHARE_MAX : COL_PX_MAX}
          unit={mode === COL_FILL ? '' : 'px'}
          // a width given to a column as wide as its text is fixed from then on
          onChange={(next) => set({ mode: mode === COL_AUTO ? COL_FIX : mode, value: next })}
        />
      </PropRow>
      <div className="lv-table-panel-says">{isRoomless ? 'The table is as wide as its columns need: no room is left to take.' : descriptionOf(COL_MODE_LIST, mode)}</div>
      <PropRow label="Align">
        <PropChoice label="Alignment of the column" itemList={ALIGN_LIST} valueSelected={model.alignList[col] || 'left'} onChoose={(item) => onModel(tableAlignSet(model, col, item.name))} />
      </PropRow>
      <div className="lv-table-panel-foot">
        <PropButton label="← Move" title="One column to the left" disabledWhy={col === 0 ? 'It is the first column.' : ''} onPress={() => onModel(tableColMove(model, col, col - 1), col - 1)} />
        <PropButton label="Move →" title="One column to the right" disabledWhy={isLast ? 'It is the last column.' : ''} onPress={() => onModel(tableColMove(model, col, col + 2), col + 1)} />
        <PropButton label="Add left" title="A new column left of this one" onPress={() => onModel(tableColInsert(model, col), col + 1)} />
        <PropButton label="Add right" title="A new column right of this one" onPress={() => onModel(tableColInsert(model, col + 1), col)} />
        <PropButton label="Remove" title="Take this column away" isDanger disabledWhy={tableColRemoveProblem(model)} onPress={() => { onClose(); onModel(tableColRemove(model, col)); }} />
      </div>
    </Panel>
  );
}

export function TableRowPanel({ model, row, name, anchorRef, onModel, onClose }) {
  const isLast = row === model.rowList.length - 1;
  return (
    <Panel anchorRef={anchorRef} label={name} onClose={onClose}>
      <div className="lv-table-panel-foot is-alone">
        <PropButton label="↑ Move" title={row === 1 && model.isHeader ? 'Above the header: it is the header then' : 'One row up'} disabledWhy={row === 0 ? 'It is the first row.' : ''} onPress={() => onModel(tableRowMove(model, row, row - 1), row - 1)} />
        <PropButton label="Move ↓" title={row === 0 && model.isHeader ? 'Under the next row, which is the header then' : 'One row down'} disabledWhy={isLast ? 'It is the last row.' : ''} onPress={() => onModel(tableRowMove(model, row, row + 2), row + 1)} />
        <PropButton label="Add above" title="A new row above this one" onPress={() => onModel(tableRowInsert(model, row), row + 1)} />
        <PropButton label="Add below" title="A new row below this one" onPress={() => onModel(tableRowInsert(model, row + 1), row)} />
        <PropButton label="Remove" title="Take this row away" isDanger disabledWhy={tableRowRemoveProblem(model)} onPress={() => { onClose(); onModel(tableRowRemove(model, row)); }} />
      </div>
    </Panel>
  );
}

//   widthShown   how wide the table is on the page now
export function TableWidthPanel({ model, widthShown, anchorRef, onModel, onClose }) {
  const isPx = typeof model.width === 'number';
  const mode = isPx ? COL_FIX : model.width;
  const isRoomless = model.width === TABLE_FIT && model.widthList.some((one) => one.mode === COL_FILL);
  const isAllAuto = model.widthList.every((one) => one.mode === COL_AUTO);
  return (
    <Panel anchorRef={anchorRef} label="Width of the table" onClose={onClose}>
      <PropRow label="Table">
        <PropChoice label="How wide the table is" itemList={TABLE_MODE_LIST} valueSelected={mode} onChoose={(item) => onModel(tableWidthSet(model, item.name === COL_FIX ? Math.round(widthShown) : item.name))} />
      </PropRow>
      <PropRow label="Wide">
        <NumField label="Width of the table" value={isPx ? model.width : Math.round(widthShown)} step={10} min={TABLE_PX_MIN} max={TABLE_PX_MAX} unit="px" onChange={(next) => onModel(tableWidthSet(model, next))} />
      </PropRow>
      <div className="lv-table-panel-says">{isRoomless ? 'No room is left for its stretching columns: they are as wide as their text.' : descriptionOf(TABLE_MODE_LIST, mode)}</div>
      <div className="lv-table-panel-foot">
        <PropButton label="Every column Auto" title="Each column as wide as its text" disabledWhy={isAllAuto ? 'Every column is as wide as its text already.' : ''} onPress={() => onModel(tableColWidthReset(model))} />
      </div>
    </Panel>
  );
}
