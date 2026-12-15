import React from 'react';
import type { useDocStoreContext } from '../../DocStoreContext';
import { applyCaretByOffset, getCaretClientX, getCaretOffset } from '../../util/caretUtils';
import { focusStoreFocusedSegIfKeyEventIsStale } from '../seg-text/TextSeg.keyboard';
import { applyRangeSelectionByOffset } from '../seg-text/TextSeg.dom';
import { getCaretOffsetClamped, getSelectionOffsetRange } from '../seg-text-block/TextBlockSeg.dom';
import {
  getTableCellText,
  getTableCountCol,
  getTableCountRowGrid,
  type TableModel,
} from './TableSeg.model';
import type { TableCellPos } from './TableSeg.uiState';

// Pending caret action for the active cell, applied by the component once the
// cell element is mounted and focused (same pattern as the MathInlineSeg
// editor focus pending).
export type TableCaretPending =
  | { kind: 'start' }
  | { kind: 'end' }
  | { kind: 'offset'; offset: number }
  | { kind: 'point'; x: number; y?: number };

type TableSegCellKeyDownOptions = {
  contextDocStore: ReturnType<typeof useDocStoreContext>;
  compId: string;
  model: TableModel;
  isEditable: boolean;
  isTableEmpty: boolean;
  emitEvent: (type: string, dataEvent?: any) => any;
  // Activate another cell of the grid with a pending caret action.
  applyCellActive: (cellPos: TableCellPos, caretPending: TableCaretPending) => void;
  // Splice the active cell's text (Backspace/Delete go through the store,
  // never through native contentEditable deletion of the phantom newline).
  applyCellTextSplice: (cellPos: TableCellPos, textCellNext: string, offsetCaretNext: number) => void;
  // Insert an empty body row and activate its cell at indexCol.
  applyRowInsert: (indexRowBodyInsert: number, indexColActive: number) => void;
  // Leave cell editing: the table becomes selected as a whole (root mode).
  focusRootWhole: () => void;
};

// Keyboard behavior inside one table cell. A cell is a single-line text
// editor; typing stays native (onInput syncs to the store), while everything
// that crosses the cell boundary moves the active cell, and everything that
// crosses the table boundary turns into inter-segment navigation.
// - Tab / Shift+Tab: next / previous cell in reading order; Tab on the very
//   last cell appends a new body row (row indent/outdent stays available in
//   root mode, where Tab keeps its document meaning).
// - Enter: the cell below; on the last row it leaves the table downward.
// - Mod+Enter: insert a row below the current one.
// - Escape: back to root mode (table selected as a whole).
export function useTableSegCellKeyDown({
  contextDocStore,
  compId,
  model,
  isEditable,
  isTableEmpty,
  emitEvent,
  applyCellActive,
  applyCellTextSplice,
  applyRowInsert,
  focusRootWhole,
}: TableSegCellKeyDownOptions) {
  return React.useCallback((event: React.KeyboardEvent<HTMLElement>, cellPos: TableCellPos) => {
    // Root-level whole-table keys must not see cell keys.
    event.stopPropagation();
    const cellEl = event.currentTarget as HTMLElement;
    if (event.nativeEvent.isComposing || event.key === 'Process') return;
    const countCol = getTableCountCol(model);
    const countRowGrid = getTableCountRowGrid(model);
    const indexRowGrid = cellPos.indexRowGrid;
    const indexCol = cellPos.indexCol;
    const textCell = getTableCellText(model, indexRowGrid, indexCol);

    const isEditModifier = event.ctrlKey || event.metaKey;
    if (isEditModifier && event.key.toLowerCase() === 'a') {
      // Keep select-all inside the cell instead of the whole page.
      event.preventDefault();
      applyRangeSelectionByOffset(cellEl, 0, textCell.length);
      return;
    }
    if (isEditModifier && event.key === 'Enter') {
      event.preventDefault();
      if (!isEditable) return;
      // Insert a row below the current grid row: below the header means the
      // first body row; below body row n means body row n + 1.
      applyRowInsert(indexRowGrid, indexCol);
      return;
    }
    if (isEditModifier) {
      // Undo/redo reach the document shell; copy/cut of the internal cell
      // selection stay native.
      return;
    }
    if (event.key === 'Shift' || event.key === 'Alt') return;
    if (focusStoreFocusedSegIfKeyEventIsStale(contextDocStore, compId, event)) {
      event.preventDefault();
      return;
    }

    const isArrowKey = event.key === 'ArrowLeft'
      || event.key === 'ArrowRight'
      || event.key === 'ArrowUp'
      || event.key === 'ArrowDown';
    if (event.shiftKey && isArrowKey) {
      // Selection inside a cell is component-internal; shift-arrows never
      // escape the cell (up/down collapse to the cell edges natively).
      return;
    }

    const selection = window.getSelection();
    const isSelectionCollapsed = selection ? selection.isCollapsed === true : true;
    const offsetCaret = getCaretOffsetClamped(cellEl, textCell.length);

    if (event.key === 'Escape') {
      event.preventDefault();
      focusRootWhole();
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      const indexCellLinear = indexRowGrid * countCol + indexCol;
      if (event.shiftKey) {
        if (indexCellLinear <= 0) return;
        const indexPrev = indexCellLinear - 1;
        applyCellActive(
          { indexRowGrid: Math.floor(indexPrev / countCol), indexCol: indexPrev % countCol },
          { kind: 'end' },
        );
        return;
      }
      const indexNext = indexCellLinear + 1;
      if (indexNext >= countRowGrid * countCol) {
        // Tab on the very last cell appends a new body row.
        if (!isEditable) return;
        applyRowInsert(countRowGrid - 1, 0);
        return;
      }
      applyCellActive(
        { indexRowGrid: Math.floor(indexNext / countCol), indexCol: indexNext % countCol },
        { kind: 'start' },
      );
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (indexRowGrid >= countRowGrid - 1) {
        emitEvent('segNavigate', { direction: 'down', offset: 1, x: getCaretClientX(cellEl) });
        return;
      }
      applyCellActive({ indexRowGrid: indexRowGrid + 1, indexCol }, { kind: 'start' });
      return;
    }

    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      if (!isEditable) return;
      if (isTableEmpty) {
        // Deleting inside a fully empty table deletes the table itself.
        emitEvent('childDeleteAttempt', {
          compIdChild: compId,
          direction: 'left',
          point: { offset: 0 },
        });
        return;
      }
      // The splice goes through the store; native deletion could eat the
      // trailing phantom newline of the cell.
      const offsetRange = getSelectionOffsetRange(cellEl, textCell.length);
      let offsetStart = offsetRange.offsetStart;
      let offsetEnd = offsetRange.offsetEnd;
      if (offsetStart === offsetEnd) {
        if (event.key === 'Backspace') {
          if (offsetStart <= 0) return;
          offsetStart -= 1;
        } else {
          if (offsetEnd >= textCell.length) return;
          offsetEnd += 1;
        }
      }
      const textCellNext = textCell.slice(0, offsetStart) + textCell.slice(offsetEnd);
      applyCellTextSplice(cellPos, textCellNext, offsetStart);
      return;
    }

    if (event.key === 'ArrowLeft' && isSelectionCollapsed && offsetCaret <= 0) {
      event.preventDefault();
      if (indexRowGrid === 0 && indexCol === 0) {
        emitEvent('segNavigate', { direction: 'left', offset: 0 });
        return;
      }
      const indexCellLinear = indexRowGrid * countCol + indexCol - 1;
      applyCellActive(
        { indexRowGrid: Math.floor(indexCellLinear / countCol), indexCol: indexCellLinear % countCol },
        { kind: 'end' },
      );
      return;
    }
    if (event.key === 'ArrowRight' && isSelectionCollapsed && offsetCaret >= textCell.length) {
      event.preventDefault();
      if (indexRowGrid === countRowGrid - 1 && indexCol === countCol - 1) {
        emitEvent('segNavigate', { direction: 'right', offset: 1 });
        return;
      }
      const indexCellLinear = indexRowGrid * countCol + indexCol + 1;
      applyCellActive(
        { indexRowGrid: Math.floor(indexCellLinear / countCol), indexCol: indexCellLinear % countCol },
        { kind: 'start' },
      );
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      const xCaret = getCaretClientX(cellEl);
      if (indexRowGrid === 0) {
        emitEvent('segNavigate', { direction: 'up', offset: 0, x: xCaret });
        return;
      }
      applyCellActive({ indexRowGrid: indexRowGrid - 1, indexCol }, { kind: 'point', x: xCaret });
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const xCaret = getCaretClientX(cellEl);
      if (indexRowGrid >= countRowGrid - 1) {
        emitEvent('segNavigate', { direction: 'down', offset: 1, x: xCaret });
        return;
      }
      applyCellActive({ indexRowGrid: indexRowGrid + 1, indexCol }, { kind: 'point', x: xCaret });
      return;
    }
    if (isArrowKey) return;

    if (!isEditable) {
      event.preventDefault();
      return;
    }
    // Everything else edits the cell text natively; onInput syncs to store.
    // The caret must not sit past the trailing phantom newline when a real
    // character is about to be typed. Snap it back before native input runs.
    if (isSelectionCollapsed && getCaretOffset(cellEl) > textCell.length) {
      applyCaretByOffset(cellEl, textCell.length);
    }
  }, [
    applyCellActive,
    applyCellTextSplice,
    applyRowInsert,
    compId,
    contextDocStore,
    emitEvent,
    focusRootWhole,
    isEditable,
    isTableEmpty,
    model,
  ]);
}
