import type { CompData, SelectionTrackPoint } from '../../docStoreTypes';
import { COMP_NAME_TABLE, createTableClipboardText } from './TableSeg.model';

// TableSeg is atomic for document-level selection, like MathInlineSeg: its
// logical text length is 1, offset 0 means "before the table" and offset 1
// means "after the table". A selection range either covers the whole table or
// does not touch its content. Editing inside cells is component-internal.

function createCompDataWithText(
  compId: string,
  dataComp: any,
  configComp: any,
  textNext: string,
): CompData {
  return {
    compId,
    compName: COMP_NAME_TABLE,
    childIdList: [],
    data: {
      ...(dataComp || {}),
      sourceId: compId,
      text: String(textNext ?? ''),
    },
    config: { ...(configComp || {}) },
  };
}

export function createSelfSelectionDeleteResult({
  compId,
  dataComp,
  configComp,
  pointAnchor,
  pointFocus,
}: {
  compId: string;
  dataComp: any;
  configComp: any;
  pointAnchor: SelectionTrackPoint | null | undefined;
  pointFocus: SelectionTrackPoint | null | undefined;
}) {
  if (configComp?.isEditable !== true) {
    return { code: -1, message: 'TableSeg is not editable.' };
  }
  if (!pointAnchor || !pointFocus || pointAnchor.segId !== compId || pointFocus.segId !== compId) {
    return { code: -1, message: 'Selection is not within this component.' };
  }
  const offsetMin = Math.min(Number(pointAnchor.offset || 0), Number(pointFocus.offset || 0));
  const offsetMax = Math.max(Number(pointAnchor.offset || 0), Number(pointFocus.offset || 0));
  const isCovered = offsetMin <= 0 && offsetMax >= 1;
  if (!isCovered) {
    return {
      code: 0,
      message: 'Selection delete has no range.',
      data: { op: 'noop', compIdListOriginal: [compId], compListNext: [] },
    };
  }
  // The covered table keeps its identity with an empty source (rendered as
  // the empty table skeleton). A following Backspace on the empty table
  // deletes it entirely. Same policy as MathInlineSeg.
  return {
    code: 0,
    message: 'TableSeg selection delete result created.',
    data: {
      op: 'replaceSelf',
      compIdListOriginal: [compId],
      compListNext: [createCompDataWithText(compId, dataComp, configComp, '')],
      focus: {
        compId,
        point: { offset: 0 },
      },
    },
  };
}

export function createSelfSelectionEdgeDeleteResult({
  compId,
  dataComp,
  configComp,
  point,
  side,
}: {
  compId: string;
  dataComp: any;
  configComp: any;
  point: SelectionTrackPoint | null | undefined;
  side: string;
}) {
  if (configComp?.isEditable !== true) {
    return { code: -1, message: 'TableSeg is not editable.' };
  }
  if (!point || point.segId !== compId) {
    return { code: -1, message: 'Selection point is not within this component.' };
  }
  if (side !== 'keepBefore' && side !== 'keepAfter') {
    return { code: -1, message: `Unsupported selection edge side. side=${side}` };
  }
  const offset = Number(point.offset || 0);
  const text = String(dataComp?.text || '');
  // keepBefore with the point after the table keeps the whole table;
  // keepBefore with the point before it means the table is fully inside the
  // deleted range, so its content clears. keepAfter mirrors this.
  const isKeptWhole = side === 'keepBefore' ? offset >= 1 : offset <= 0;
  const textNext = isKeptWhole ? text : '';
  return {
    code: 0,
    message: 'TableSeg selection edge delete result created.',
    data: {
      op: 'replaceSelf',
      compIdListOriginal: [compId],
      compListNext: [createCompDataWithText(compId, dataComp, configComp, textNext)],
      focus: {
        compId,
        point: { offset: side === 'keepBefore' && isKeptWhole ? 1 : 0 },
      },
    },
  };
}

export function createSelfClipboardTextResult({
  compData,
  offsetStartRaw,
  offsetEndRaw,
}: {
  compData: CompData | null | undefined;
  offsetStartRaw: number | undefined;
  offsetEndRaw: number | undefined;
}) {
  return {
    code: 0,
    message: 'TableSeg clipboard text created.',
    data: {
      text: createTableClipboardText(compData, offsetStartRaw, offsetEndRaw),
    },
  };
}
