import React from 'react';
import { observer } from 'mobx-react-lite';
import { useDocStoreContext } from '../../DocStoreContext';
import { docStoreGetIsSegCoveredByRange } from '../../docStoreSegment';
import { registerSegTrait } from '../../docStoreSegTrait';
import type { CompEvent, SelectionState, SelectionTrackPoint } from '../../docStoreTypes';
import {
  applyCaretByOffset,
  applyCaretByPoint,
  getCaretOffset,
} from '../../util/caretUtils';
import { useDocDragInteraction } from '../../util/useDocDragInteraction';
import { focusStoreFocusedSegIfKeyEventIsStale } from '../seg-text/TextSeg.keyboard';
import { getCaretOffsetClamped, getSelectionOffsetRange } from '../seg-text-block/TextBlockSeg.dom';
import {
  createSelfClipboardTextResult,
  createSelfSelectionDeleteResult,
  createSelfSelectionEdgeDeleteResult,
} from './TableSeg.editResults';
import { useTableSegCellKeyDown, type TableCaretPending } from './TableSeg.keyboard';
import {
  COMP_NAME_TABLE,
  createModelWithCellText,
  createModelWithColAlignCycled,
  createModelWithColDeleted,
  createModelWithColInserted,
  createModelWithRowDeleted,
  createModelWithRowInserted,
  createTableClipboardText,
  createTableText,
  getIsTableEmpty,
  getTableCellText,
  getTableCountCol,
  getTableCountRowGrid,
  parsePasteTableBlockLines,
  parseTableText,
  type TableModel,
} from './TableSeg.model';
import TableSegToolbar from './TableSeg.toolbar';
import { getTableCellActive, setTableCellActive, type TableCellPos } from './TableSeg.uiState';
import './TableSeg.history';
import './TableSeg.css';

// TableSeg is a row-exclusive markdown table. See seg_table.md in this folder.
// - isRowExclusive: the table is the only segment of its Row.
// - isCopyAsBlockLines: copy emits the markdown table lines under an empty
//   list item; parsePasteBlockLines recognizes the same shape on paste.
registerSegTrait(COMP_NAME_TABLE, {
  isRowExclusive: true,
  isCopyAsBlockLines: true,
  createClipboardText: createTableClipboardText,
  parsePasteBlockLines: parsePasteTableBlockLines,
});

type TableSegProps = {
  data?: {
    compId?: string;
    sourceId?: string;
    targetId?: string;
    text?: string;
  };
  config?: {
    isEditable?: boolean;
  };
  onEvent?: (event: CompEvent) => Promise<any> | any;
};

const TableSeg = observer(React.forwardRef<any, TableSegProps>(({ data = {}, config = {}, onEvent }, ref) => {
  const contextDocStore = useDocStoreContext();
  const compId = String(data.compId || '');
  const docId = String(contextDocStore?.docId || '');
  const compData = contextDocStore && compId
    ? contextDocStore.store.getCompDataById(docId, compId)
    : null;
  const dataComp = compData?.data || data || {};
  const configComp = compData?.config || config || {};
  const sourceId = String(compId || dataComp.sourceId || 'table-seg');
  const targetId = String(dataComp.targetId || docId || '');
  const text = String(dataComp.text || '');
  const isEditable = configComp.isEditable === true;
  const model = parseTableText(text);
  const isTableEmpty = getIsTableEmpty(model);
  const countCol = getTableCountCol(model);
  const countRowGrid = getTableCountRowGrid(model);
  const runtimeState = contextDocStore && compId
    ? contextDocStore.store.getCompRuntimeState(docId, compId)
    : null;
  const isFocusedLogical = runtimeState?.isFocusedLogical === true;
  const isElActive = runtimeState?.isElActive === true;
  const isSelectionWithin = runtimeState?.isSelectionWithin === true;
  const interactionState = contextDocStore
    ? contextDocStore.store.getInteractionState(docId)
    : null;
  const selectionState = interactionState?.selectionState;
  const isCoveredBySelection = getIsSegCoveredByRangeSelection(contextDocStore, compId, selectionState);
  const isSelectionActive = (isFocusedLogical || isSelectionWithin || isCoveredBySelection)
    && selectionState?.isSelectionActive === true;
  const cellActiveRaw = contextDocStore && compId
    ? getTableCellActive(docId, compId)
    : null;
  const cellActive = getCellActiveClamped(cellActiveRaw, countRowGrid, countCol);
  const isToolbarVisible = isEditable && isFocusedLogical && Boolean(cellActive) && !isSelectionActive;
  const dragItemId = compId ? `segment:${compId}` : '';
  const dragRuntimeState = contextDocStore && dragItemId
    ? contextDocStore.store.getDragItemRuntimeState(docId, dragItemId)
    : null;
  const bulletPositionState = contextDocStore && compId
    ? contextDocStore.store.getCompBulletPosState(docId, compId)
    : null;
  const counterBulletMeasureReq = Number(bulletPositionState?.counterBulletMeasureReq || 0);
  const compIdBasisBullet = String(bulletPositionState?.compIdBasis || '');
  const isBulletMeasureEnabled = bulletPositionState?.isBulletMeasureEnabled !== false;

  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const cellElActiveRef = React.useRef<HTMLElement | null>(null);
  const caretPendingRef = React.useRef<TableCaretPending | null>(null);
  const offsetPendingRestoreRef = React.useRef<number | null>(null);
  const isComposingRef = React.useRef(false);

  const className = [
    'mobx-table-seg',
    isCoveredBySelection ? 'mobx-table-range-selected' : '',
    isFocusedLogical ? 'mobx-seg-focused-logical' : '',
    isElActive ? 'mobx-seg-el-active' : '',
    isSelectionWithin ? 'mobx-seg-selection-within' : '',
    dragRuntimeState?.isDragged ? 'mobx-drag-item-dragged' : '',
    dragRuntimeState?.isDragHovered ? 'mobx-drag-item-hovered' : '',
    dragRuntimeState?.isDropAllowed === false ? 'mobx-drag-item-drop-denied' : '',
    dragRuntimeState?.isInsertSegmentBefore ? 'mobx-drag-seg-insert-before' : '',
    dragRuntimeState?.isInsertSegmentAfter ? 'mobx-drag-seg-insert-after' : '',
  ].filter(Boolean).join(' ');

  const { handlePointerDownCapture } = useDocDragInteraction({
    docId,
    compId,
    store: contextDocStore?.store,
  });

  const emitEvent = React.useCallback((type: string, dataEvent: any = {}) => {
    if (
      (type === 'segNavigate' || type === 'childDeleteAttempt')
      && contextDocStore
      && compId
    ) {
      setTableCellActive(docId, compId, null);
    }
    if (!onEvent) return undefined;
    return onEvent({
      type,
      sourceId,
      targetId,
      data: {
        segId: compId,
        ...dataEvent,
      },
    });
  }, [compId, contextDocStore, docId, onEvent, sourceId, targetId]);

  const applyModelText = React.useCallback((modelNext: TableModel) => {
    if (!contextDocStore || !compId || !isEditable) return;
    const textNext = createTableText(modelNext);
    if (textNext === text) return;
    contextDocStore.store.updateCompDataByPatch(docId, compId, { text: textNext });
  }, [compId, contextDocStore, docId, isEditable, text]);

  const applyCellFocusIfPending = React.useCallback(() => {
    const pending = caretPendingRef.current;
    const cellEl = cellElActiveRef.current;
    if (!pending || !cellEl) return;
    caretPendingRef.current = null;
    cellEl.focus();
    const textCell = getCellTextFromEl(cellEl);
    if (pending.kind === 'start') {
      applyCaretByOffset(cellEl, 0);
      return;
    }
    if (pending.kind === 'end') {
      applyCaretByOffset(cellEl, textCell.length);
      return;
    }
    if (pending.kind === 'offset') {
      applyCaretByOffset(cellEl, Math.min(textCell.length, Math.max(0, pending.offset)));
      return;
    }
    const rect = cellEl.getBoundingClientRect();
    const yCaret = Number.isFinite(pending.y) ? Number(pending.y) : rect.top + rect.height / 2;
    applyCaretByPoint(cellEl, pending.x, yCaret);
    if (getCaretOffset(cellEl) > textCell.length) {
      applyCaretByOffset(cellEl, textCell.length);
    }
  }, []);

  const applyCellActive = React.useCallback((cellPos: TableCellPos, caretPending: TableCaretPending) => {
    if (!contextDocStore || !compId || !isEditable) return;
    contextDocStore.store.clearSelectionState(docId);
    contextDocStore.store.updateElActiveState(docId, compId);
    contextDocStore.store.segFocus(docId, compId, 0, 'tableCellActive');
    caretPendingRef.current = caretPending;
    setTableCellActive(docId, compId, cellPos);
    applyCellFocusIfPending();
  }, [applyCellFocusIfPending, compId, contextDocStore, docId, isEditable]);

  const applyCellTextSplice = React.useCallback((
    cellPos: TableCellPos,
    textCellNext: string,
    offsetCaretNext: number,
  ) => {
    offsetPendingRestoreRef.current = offsetCaretNext;
    applyModelText(createModelWithCellText(model, cellPos.indexRowGrid, cellPos.indexCol, textCellNext));
  }, [applyModelText, model]);

  const applyRowInsert = React.useCallback((indexRowBodyInsert: number, indexColActive: number) => {
    applyModelText(createModelWithRowInserted(model, indexRowBodyInsert));
    applyCellActive(
      { indexRowGrid: indexRowBodyInsert + 1, indexCol: indexColActive },
      { kind: 'start' },
    );
  }, [applyCellActive, applyModelText, model]);

  const focusRootWhole = React.useCallback((reason = 'tableRoot') => {
    if (!contextDocStore || !compId) return;
    setTableCellActive(docId, compId, null);
    contextDocStore.store.clearSelectionState(docId);
    contextDocStore.store.updateElActiveState(docId, compId);
    contextDocStore.store.segFocus(docId, compId, 0, reason);
    rootRef.current?.focus();
  }, [compId, contextDocStore, docId]);

  const focusFromEvent = React.useCallback((reason: string, dataEvent: any = {}) => {
    if (!contextDocStore || !compId) return;
    const direction = String(dataEvent?.direction || '');
    const isFromEnd = direction === 'fromRight' || direction === 'fromBelow';
    if (dataEvent?.isSelectionExtend === true && dataEvent?.selectionAnchor) {
      const selectionAnchorRaw = dataEvent.selectionAnchor;
      const pointAnchor: SelectionTrackPoint = {
        compId: String(selectionAnchorRaw.compId || compId),
        segId: String(selectionAnchorRaw.segId || compId),
        offset: Math.max(0, Number(selectionAnchorRaw.offset || 0)),
      };
      const offsetFocus = isFromEnd ? 0 : 1;
      setTableCellActive(docId, compId, null);
      contextDocStore.store.updateSelectionState(docId, {
        isSelectionActive: true,
        mode: 'range',
        pointAnchor,
        pointFocus: { compId, segId: compId, offset: offsetFocus },
      });
      contextDocStore.store.updateElActiveState(docId, compId);
      contextDocStore.store.segFocus(docId, compId, offsetFocus, reason);
      rootRef.current?.focus();
      return;
    }
    if (!isEditable) {
      focusRootWhole(reason);
      return;
    }
    const xMouse = Number(dataEvent?.mousePos?.clientX ?? dataEvent?.mousePos?.x ?? dataEvent?.x);
    const yMouse = Number(dataEvent?.mousePos?.clientY ?? dataEvent?.mousePos?.y);
    const isFromVertical = direction === 'fromAbove' || direction === 'fromBelow';
    if (isFromVertical && Number.isFinite(xMouse)) {
      const indexCol = getIndexColByClientX(rootRef.current, xMouse, countCol);
      const indexRowGrid = direction === 'fromBelow' ? countRowGrid - 1 : 0;
      applyCellActive(
        { indexRowGrid, indexCol },
        { kind: 'point', x: xMouse, y: Number.isFinite(yMouse) ? yMouse : undefined },
      );
      return;
    }
    if (direction === 'fromRight') {
      applyCellActive(
        { indexRowGrid: countRowGrid - 1, indexCol: countCol - 1 },
        { kind: 'end' },
      );
      return;
    }
    applyCellActive({ indexRowGrid: 0, indexCol: 0 }, { kind: 'start' });
  }, [
    applyCellActive,
    compId,
    contextDocStore,
    countCol,
    countRowGrid,
    docId,
    focusRootWhole,
    isEditable,
  ]);

  const getContentCenterX = React.useCallback(() => {
    const rootEl = rootRef.current;
    if (!rootEl) return 0;
    const rect = rootEl.getBoundingClientRect();
    return rect.left + rect.width / 2;
  }, []);

  const resolveSelectionAnchorForExtend = React.useCallback((direction: string): SelectionTrackPoint => {
    const pointAnchorSelection = selectionState?.pointAnchor;
    const pointFocusSelection = selectionState?.pointFocus;
    if (
      selectionState?.isSelectionActive === true
      && pointAnchorSelection
      && pointFocusSelection
      && pointFocusSelection.segId === compId
    ) {
      return {
        compId: String(pointAnchorSelection.compId || compId),
        segId: String(pointAnchorSelection.segId || compId),
        offset: Math.max(0, Number(pointAnchorSelection.offset || 0)),
      };
    }
    return { compId, segId: compId, offset: direction === 'left' ? 1 : 0 };
  }, [compId, selectionState?.isSelectionActive, selectionState?.pointAnchor, selectionState?.pointFocus]);

  const syncCellTextFromEl = React.useCallback((cellEl: HTMLElement | null, cellPos: TableCellPos) => {
    if (!contextDocStore || !compId || !isEditable || !cellEl) return;
    const textCellNext = getCellTextFromEl(cellEl);
    const textCellCurrent = getTableCellText(model, cellPos.indexRowGrid, cellPos.indexCol);
    if (textCellNext === textCellCurrent) return;
    offsetPendingRestoreRef.current = getCaretOffsetClamped(cellEl, textCellNext.length);
    applyModelText(createModelWithCellText(model, cellPos.indexRowGrid, cellPos.indexCol, textCellNext));
  }, [applyModelText, compId, contextDocStore, isEditable, model]);

  const handleCellKeyDown = useTableSegCellKeyDown({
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
  });

  const handleRootKeyDown = React.useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (cellActive) return;
    if (event.nativeEvent.isComposing) return;
    if (event.ctrlKey || event.metaKey) return;
    if (focusStoreFocusedSegIfKeyEventIsStale(contextDocStore, compId, event)) {
      event.preventDefault();
      return;
    }
    if (event.shiftKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      const direction = event.key === 'ArrowLeft' ? 'left' : 'right';
      emitEvent('segNavigate', {
        direction,
        offset: direction === 'left' ? 0 : 1,
        isSelectionExtend: true,
        selectionAnchor: resolveSelectionAnchorForExtend(direction),
      });
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      emitEvent(event.shiftKey ? 'rowOutdentAttempt' : 'rowIndentAttempt', {
        compIdChild: compId,
        point: { offset: 0 },
      });
      return;
    }
    if (event.key === 'Enter' && isEditable) {
      event.preventDefault();
      applyCellActive({ indexRowGrid: 0, indexCol: 0 }, { kind: 'start' });
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      emitEvent('segNavigate', { direction: 'left', offset: 0 });
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      emitEvent('segNavigate', { direction: 'right', offset: 1 });
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      emitEvent('segNavigate', { direction: 'up', offset: 0, x: getContentCenterX() });
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      emitEvent('segNavigate', { direction: 'down', offset: 1, x: getContentCenterX() });
      return;
    }
    if ((event.key === 'Backspace' || event.key === 'Delete') && isEditable) {
      event.preventDefault();
      emitEvent('childDeleteAttempt', {
        compIdChild: compId,
        direction: 'left',
        point: { offset: 0 },
      });
    }
  }, [
    applyCellActive,
    cellActive,
    compId,
    contextDocStore,
    emitEvent,
    getContentCenterX,
    isEditable,
    resolveSelectionAnchorForExtend,
  ]);

  const handleCellPaste = React.useCallback((
    event: React.ClipboardEvent<HTMLElement>,
    cellPos: TableCellPos,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const cellEl = event.currentTarget;
    if (!contextDocStore || !compId || !isEditable) return;
    const textPaste = String(event.clipboardData?.getData('text/plain') || '')
      .replace(/\r\n|\r|\n/g, ' ');
    if (!textPaste) return;
    const textCell = getTableCellText(model, cellPos.indexRowGrid, cellPos.indexCol);
    const offsetRange = getSelectionOffsetRange(cellEl, textCell.length);
    const textCellNext = textCell.slice(0, offsetRange.offsetStart) + textPaste + textCell.slice(offsetRange.offsetEnd);
    offsetPendingRestoreRef.current = offsetRange.offsetStart + textPaste.length;
    applyModelText(createModelWithCellText(model, cellPos.indexRowGrid, cellPos.indexCol, textCellNext));
  }, [applyModelText, compId, contextDocStore, isEditable, model]);

  const measureBulletPosition = React.useCallback(() => {
    if (!contextDocStore || !compId || !isBulletMeasureEnabled) return;
    const rootEl = rootRef.current;
    const basisEl = contextDocStore.store.getCompElement(docId, compIdBasisBullet || compId);
    if (!rootEl || !basisEl) {
      contextDocStore.store.updateCompBulletPosResult(docId, compId, {
        compIdBasis: compIdBasisBullet || compId,
        compIdProvider: compId,
        posYBulletPreferred: null,
        messageBulletMeasure: rootEl ? 'Basis element missing.' : 'TableSeg element missing.',
      });
      return;
    }
    const rectContent = rootEl.getBoundingClientRect();
    const rectBasis = basisEl.getBoundingClientRect();
    contextDocStore.store.updateCompBulletPosResult(docId, compId, {
      compIdBasis: compIdBasisBullet || compId,
      compIdProvider: compId,
      posYBulletPreferred: rectContent.top - rectBasis.top + 8,
      messageBulletMeasure: 'measured',
    });
  }, [compId, compIdBasisBullet, contextDocStore, docId, isBulletMeasureEnabled]);

  React.useLayoutEffect(() => {
    applyCellFocusIfPending();
  });

  React.useLayoutEffect(() => {
    if (!contextDocStore || !compId) return undefined;
    const rootEl = rootRef.current;
    if (!rootEl) return undefined;
    contextDocStore.store.registerCompElement(docId, compId, rootEl);
    return () => {
      contextDocStore.store.unregisterCompElement(docId, compId, rootEl);
    };
  }, [compId, contextDocStore, docId]);

  React.useLayoutEffect(() => {
    if (counterBulletMeasureReq <= 0) return;
    measureBulletPosition();
  }, [counterBulletMeasureReq, text, measureBulletPosition]);

  React.useLayoutEffect(() => {
    const offsetPending = offsetPendingRestoreRef.current;
    if (offsetPending === null) return;
    if (isComposingRef.current) return;
    offsetPendingRestoreRef.current = null;
    const cellEl = cellElActiveRef.current;
    if (!cellEl || document.activeElement !== cellEl) return;
    const textCell = getCellTextFromEl(cellEl);
    applyCaretByOffset(cellEl, Math.min(textCell.length, Math.max(0, offsetPending)));
  }, [text]);

  React.useEffect(() => {
    if (isFocusedLogical) return;
    if (!contextDocStore || !compId) return;
    if (!cellActiveRaw) return;
    setTableCellActive(docId, compId, null);
  }, [cellActiveRaw, compId, contextDocStore, docId, isFocusedLogical]);

  React.useImperativeHandle(ref, () => ({
    dispatchEvent: async (event: CompEvent) => {
      const type = String(event?.type || '');
      if (type === 'focus') {
        focusFromEvent('focus', event?.data || {});
        emitEvent('focus', { ...(event?.data || {}), offset: 0 });
        return { code: 0, message: 'TableSeg focused.' };
      }
      if (type === 'clickSingle') {
        focusFromEvent('clickSingle', event?.data || {});
        emitEvent('clickSingle', { ...(event?.data || {}), offset: 0 });
        return { code: 0, message: 'TableSeg click received.' };
      }
      if (type === 'selfSplitQuery') {
        return { code: -1, message: 'TableSeg does not split.' };
      }
      if (type === 'selfMergeQuery') {
        return { code: -1, message: 'TableSeg does not merge with other segments.' };
      }
      if (type === 'selfDeleteQuery') {
        if (configComp?.isEditable !== true) {
          return { code: -1, message: 'TableSeg is not editable.' };
        }
        return {
          code: 0,
          message: 'TableSeg delete result created.',
          data: {
            op: 'deleteSelf',
            compIdListOriginal: [compId],
            compListNext: [],
          },
        };
      }
      if (type === 'selfIsEmptyQuery') {
        return {
          code: 0,
          message: 'TableSeg empty state created.',
          data: {
            isEmpty: getIsTableEmpty(parseTableText(String(dataComp?.text || ''))),
          },
        };
      }
      if (type === 'selfSelectionEdgeDeleteQuery') {
        return createSelfSelectionEdgeDeleteResult({
          compId,
          dataComp,
          configComp,
          point: event?.data?.point,
          side: String(event?.data?.side || ''),
        });
      }
      if (type === 'selfSelectionDeleteQuery') {
        return createSelfSelectionDeleteResult({
          compId,
          dataComp,
          configComp,
          pointAnchor: event?.data?.pointAnchor,
          pointFocus: event?.data?.pointFocus,
        });
      }
      if (type === 'selfClipboardTextQuery') {
        return createSelfClipboardTextResult({
          compData,
          offsetStartRaw: event?.data?.offsetStart,
          offsetEndRaw: event?.data?.offsetEnd,
        });
      }
      return { code: -1, message: `Unsupported event: ${type}` };
    },
  }), [compData, compId, configComp, dataComp, emitEvent, focusFromEvent]);

  const renderCell = (indexRowGrid: number, indexCol: number, textCell: string, CellTag: 'th' | 'td') => {
    const isCellActive = Boolean(
      cellActive
      && cellActive.indexRowGrid === indexRowGrid
      && cellActive.indexCol === indexCol,
    );
    const align = model.alignList[indexCol] || '';
    const classNameCell = [
      'mobx-table-seg-cell',
      indexRowGrid === 0 ? 'mobx-table-seg-cell-header' : '',
      isCellActive ? 'mobx-table-seg-cell-active' : '',
    ].filter(Boolean).join(' ');
    const cellPos: TableCellPos = { indexRowGrid, indexCol };
    return (
      <CellTag
        key={`${indexRowGrid}:${indexCol}`}
        ref={(el) => {
          if (isCellActive && el) {
            cellElActiveRef.current = el;
          }
        }}
        className={classNameCell}
        style={{ textAlign: align === 'center' ? 'center' : align === 'right' ? 'right' : 'left' }}
        contentEditable={isCellActive && isEditable}
        suppressContentEditableWarning
        tabIndex={isCellActive ? 0 : -1}
        onMouseDown={(event) => {
          if (event.shiftKey) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          event.stopPropagation();
          if (!isEditable) return;
          if (!isCellActive) {
            event.preventDefault();
            applyCellActive(cellPos, { kind: 'point', x: event.clientX, y: event.clientY });
            return;
          }
          const selection = window.getSelection();
          if (event.button === 0 && selection && selection.isCollapsed !== true) {
            selection.removeAllRanges();
          }
        }}
        onMouseUp={(event) => {
          event.stopPropagation();
        }}
        onClick={(event) => {
          event.stopPropagation();
          if (event.shiftKey) {
            event.preventDefault();
            if (contextDocStore?.store.consumeFocusClickSuppressed(docId)) {
              return;
            }
            contextDocStore?.store.focusExpandToParent(docId, compId, 'shiftClickExpand');
          }
        }}
        onInput={(event) => {
          if (isComposingRef.current) return;
          syncCellTextFromEl(event.currentTarget, cellPos);
        }}
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionEnd={(event) => {
          isComposingRef.current = false;
          syncCellTextFromEl(event.currentTarget, cellPos);
        }}
        onKeyDown={(event) => {
          handleCellKeyDown(event, cellPos);
        }}
        onPaste={(event) => {
          handleCellPaste(event, cellPos);
        }}
        onBlur={() => {
          syncCellTextFromEl(cellElActiveRef.current, cellPos);
        }}
      >
        {isCellActive ? `${textCell}\n` : textCell}
      </CellTag>
    );
  };

  return (
    <div className="mobx-table-seg-wrap">
      {isToolbarVisible && cellActive ? (
        <TableSegToolbar
          model={model}
          cellActive={cellActive}
          onRowInsertAbove={() => applyRowInsert(cellActive.indexRowGrid - 1, cellActive.indexCol)}
          onRowInsertBelow={() => applyRowInsert(cellActive.indexRowGrid, cellActive.indexCol)}
          onRowDelete={() => {
            if (cellActive.indexRowGrid <= 0) return;
            const indexRowBody = cellActive.indexRowGrid - 1;
            applyModelText(createModelWithRowDeleted(model, indexRowBody));
            const indexRowGridNext = Math.min(cellActive.indexRowGrid, getTableCountRowGrid(model) - 2);
            applyCellActive(
              { indexRowGrid: Math.max(1, indexRowGridNext), indexCol: cellActive.indexCol },
              { kind: 'start' },
            );
          }}
          onColInsertLeft={() => {
            applyModelText(createModelWithColInserted(model, cellActive.indexCol));
            applyCellActive({ indexRowGrid: cellActive.indexRowGrid, indexCol: cellActive.indexCol }, { kind: 'start' });
          }}
          onColInsertRight={() => {
            applyModelText(createModelWithColInserted(model, cellActive.indexCol + 1));
            applyCellActive({ indexRowGrid: cellActive.indexRowGrid, indexCol: cellActive.indexCol + 1 }, { kind: 'start' });
          }}
          onColDelete={() => {
            const indexColNext = Math.min(cellActive.indexCol, countCol - 2);
            applyModelText(createModelWithColDeleted(model, cellActive.indexCol));
            applyCellActive(
              { indexRowGrid: cellActive.indexRowGrid, indexCol: Math.max(0, indexColNext) },
              { kind: 'start' },
            );
          }}
          onColAlignCycle={() => {
            applyModelText(createModelWithColAlignCycled(model, cellActive.indexCol));
          }}
        />
      ) : null}
      <div
        ref={rootRef}
        tabIndex={0}
        className={className}
        data-mobx-comp-id={compId}
        data-mobx-comp-name={COMP_NAME_TABLE}
        data-mobx-seg-id={compId}
        data-mobx-drag-item-id={dragItemId}
        onPointerDownCapture={handlePointerDownCapture}
        onFocus={() => {
          if (!contextDocStore || !compId) return;
          contextDocStore.store.updateElActiveState(docId, compId);
          if (!isFocusedLogical) {
            contextDocStore.store.segFocus(docId, compId, 0, 'focus');
          }
        }}
        onMouseDown={(event) => {
          if (event.shiftKey) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          event.preventDefault();
        }}
        onMouseUp={(event) => {
          event.stopPropagation();
        }}
        onClick={(event) => {
          if (event.shiftKey) {
            event.preventDefault();
            event.stopPropagation();
            if (contextDocStore?.store.consumeFocusClickSuppressed(docId)) {
              return;
            }
            contextDocStore?.store.focusExpandToParent(docId, compId, 'shiftClickExpand');
            return;
          }
          if (!isEditable) {
            focusRootWhole('clickSingle');
            return;
          }
          const cellPos = getCellPosByPoint(rootRef.current, event.clientX, event.clientY, countRowGrid, countCol);
          if (cellPos) {
            applyCellActive(cellPos, { kind: 'point', x: event.clientX, y: event.clientY });
            return;
          }
          focusRootWhole('clickSingle');
        }}
        onKeyDown={handleRootKeyDown}
      >
        <table className="mobx-table-seg-table" data-mobx-seg-selection-internal="true">
          <thead>
            <tr>
              {model.cellListHeader.map((textCell, indexCol) => (
                renderCell(0, indexCol, textCell, 'th')
              ))}
            </tr>
          </thead>
          <tbody>
            {model.cellListByRowBody.map((cellList, indexRowBody) => (
              <tr key={`body-${indexRowBody}`}>
                {cellList.map((textCell, indexCol) => (
                  renderCell(indexRowBody + 1, indexCol, textCell, 'td')
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}));

export default TableSeg;

function getIsSegCoveredByRangeSelection(
  contextDocStore: ReturnType<typeof useDocStoreContext>,
  compId: string,
  selectionState: SelectionState | undefined,
) {
  if (!contextDocStore || !compId) return false;
  const docRecord = contextDocStore.store.ensureDoc(contextDocStore.docId);
  return docStoreGetIsSegCoveredByRange(docRecord, compId, selectionState);
}

function getCellTextFromEl(cellEl: HTMLElement | null) {
  const textRaw = String(cellEl?.textContent || '');
  return textRaw.endsWith('\n') ? textRaw.slice(0, -1) : textRaw;
}

function getCellActiveClamped(
  cellActive: TableCellPos | null,
  countRowGrid: number,
  countCol: number,
): TableCellPos | null {
  if (!cellActive) return null;
  if (cellActive.indexRowGrid < 0 || cellActive.indexRowGrid >= countRowGrid) return null;
  if (cellActive.indexCol < 0 || cellActive.indexCol >= countCol) return null;
  return cellActive;
}

function getIndexColByClientX(rootEl: HTMLElement | null, x: number, countCol: number) {
  if (!rootEl) return 0;
  const cellList = rootEl.querySelectorAll('.mobx-table-seg-cell');
  const countHeader = Math.min(countCol, cellList.length);
  for (let indexCol = 0; indexCol < countHeader; indexCol += 1) {
    const rect = cellList[indexCol].getBoundingClientRect();
    if (x <= rect.right) return indexCol;
  }
  return Math.max(0, countCol - 1);
}

function getCellPosByPoint(
  rootEl: HTMLElement | null,
  x: number,
  y: number,
  countRowGrid: number,
  countCol: number,
): TableCellPos | null {
  if (!rootEl) return null;
  const cellList = rootEl.querySelectorAll('.mobx-table-seg-cell');
  for (let index = 0; index < cellList.length; index += 1) {
    const rect = cellList[index].getBoundingClientRect();
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
      return {
        indexRowGrid: Math.floor(index / countCol),
        indexCol: index % countCol,
      };
    }
  }
  if (countRowGrid <= 0 || countCol <= 0) return null;
  return {
    indexRowGrid: 0,
    indexCol: getIndexColByClientX(rootEl, x, countCol),
  };
}
