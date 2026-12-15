import React from 'react';
import { PlusIcon, MinusIcon } from '@wwf971/react-comp-misc';
import {
  getTableCountCol,
  type TableModel,
} from './TableSeg.model';
import type { TableCellPos } from './TableSeg.uiState';

type TableSegToolbarProps = {
  model: TableModel;
  cellActive: TableCellPos;
  onRowInsertAbove: () => void;
  onRowInsertBelow: () => void;
  onRowDelete: () => void;
  onColInsertLeft: () => void;
  onColInsertRight: () => void;
  onColDelete: () => void;
  onColAlignCycle: () => void;
};

// Structure operation toolbar, shown above the table while a cell is active
// (store-derived visibility, decided by the parent). Every operation applies
// to the active cell's row or column. The toolbar lives outside any
// contentEditable element and swallows mousedown, so pressing a button never
// moves the cell caret.
const TableSegToolbar = ({
  model,
  cellActive,
  onRowInsertAbove,
  onRowInsertBelow,
  onRowDelete,
  onColInsertLeft,
  onColInsertRight,
  onColDelete,
  onColAlignCycle,
}: TableSegToolbarProps) => {
  const isHeaderRowActive = cellActive.indexRowGrid === 0;
  const isRowDeleteAllowed = !isHeaderRowActive && model.cellListByRowBody.length > 1;
  const isColDeleteAllowed = getTableCountCol(model) > 1;
  const alignCurrent = model.alignList[cellActive.indexCol] || '';
  const textAlignLabel = alignCurrent === '' ? 'auto' : alignCurrent;

  const renderButton = (
    labelText: string,
    titleText: string,
    isDisabled: boolean,
    onPress: () => void,
    iconNode: React.ReactNode = null,
  ) => (
    <button
      type="button"
      className="mobx-table-toolbar-btn"
      title={titleText}
      disabled={isDisabled}
      onMouseDown={(event) => {
        // Keep the cell caret and any internal selection untouched.
        event.preventDefault();
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onPress();
      }}
    >
      {iconNode}
      <span>{labelText}</span>
    </button>
  );

  return (
    <div
      className="mobx-table-toolbar"
      data-mobx-seg-selection-internal="true"
      onMouseUp={(event) => {
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
      }}
    >
      {renderButton('row above', 'Insert row above (header row has no row above)', isHeaderRowActive, onRowInsertAbove, <PlusIcon size={10} />)}
      {renderButton('row below', 'Insert row below (Mod+Enter)', false, onRowInsertBelow, <PlusIcon size={10} />)}
      {renderButton('row', 'Delete this row (header and the last body row cannot be deleted)', !isRowDeleteAllowed, onRowDelete, <MinusIcon size={10} />)}
      <span className="mobx-table-toolbar-divider" />
      {renderButton('col left', 'Insert column to the left', false, onColInsertLeft, <PlusIcon size={10} />)}
      {renderButton('col right', 'Insert column to the right', false, onColInsertRight, <PlusIcon size={10} />)}
      {renderButton('col', 'Delete this column', !isColDeleteAllowed, onColDelete, <MinusIcon size={10} />)}
      <span className="mobx-table-toolbar-divider" />
      {renderButton(`align: ${textAlignLabel}`, 'Cycle column alignment (auto/left -> center -> right)', false, onColAlignCycle)}
    </div>
  );
};

export default TableSegToolbar;
