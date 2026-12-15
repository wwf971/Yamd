import type { CompData, DocRecord, SelectionState } from './docStoreTypes';

export function docStoreGetOwningRowId(docRecord: DocRecord, compIdSegment: string) {
  const compIdSegmentSafe = String(compIdSegment || '');
  for (const compData of Object.values(docRecord.compDataById || {})) {
    if (String(compData.compName || '') !== 'Row') continue;
    if (getChildIdList(compData).includes(compIdSegmentSafe)) {
      return String(compData.compId || '');
    }
  }
  return '';
}

export function docStoreIsSegment(docRecord: DocRecord, compId: string) {
  return Boolean(docStoreGetOwningRowId(docRecord, compId));
}

export function docStoreGetSegmentIdListInRow(docRecord: DocRecord, rowId: string) {
  const rowData = docRecord.compDataById[String(rowId || '')];
  if (String(rowData?.compName || '') !== 'Row') return [];
  return getChildIdList(rowData).filter((compId) => Boolean(docRecord.compDataById[compId]));
}

export function docStoreCollectSegmentIds(docRecord: DocRecord) {
  const compIdList: string[] = [];
  collectSegmentIdsFromComp(docRecord, String(docRecord.compIdRoot || ''), compIdList, new Set<string>());
  return compIdList;
}

export function docStoreGetSegmentText(compData: CompData | null | undefined) {
  const fieldName = getSegmentTextFieldName(compData);
  return String(compData?.data?.[fieldName] || '');
}

export function docStoreSetSegmentText(compData: CompData, textNext: string) {
  const fieldName = getSegmentTextFieldName(compData);
  compData.data = {
    ...(compData.data || {}),
    [fieldName]: String(textNext ?? ''),
  };
}

export function docStoreCloneSegmentWithText(
  compDataTemplate: CompData,
  compId: string,
  text: string,
): CompData {
  const compDataNext: CompData = {
    ...compDataTemplate,
    compId,
    childIdList: [],
    data: { ...(compDataTemplate.data || {}) },
    config: { ...(compDataTemplate.config || {}) },
  };
  if (compDataNext.data?.sourceId === compDataTemplate.compId) {
    compDataNext.data.sourceId = compId;
  }
  docStoreSetSegmentText(compDataNext, text);
  return compDataNext;
}

function collectSegmentIdsFromComp(
  docRecord: DocRecord,
  compId: string,
  compIdList: string[],
  compIdSetVisited: Set<string>,
) {
  const compIdSafe = String(compId || '');
  if (!compIdSafe || compIdSetVisited.has(compIdSafe)) return;
  compIdSetVisited.add(compIdSafe);
  const compData = docRecord.compDataById[compIdSafe];
  if (!compData) return;
  if (String(compData.compName || '') === 'Row') {
    compIdList.push(...docStoreGetSegmentIdListInRow(docRecord, compIdSafe));
    return;
  }
  const mainCompId = String(compData.mainCompId || '');
  if (mainCompId) {
    collectSegmentIdsFromComp(docRecord, mainCompId, compIdList, compIdSetVisited);
  }
  for (const childId of getChildIdList(compData)) {
    collectSegmentIdsFromComp(docRecord, childId, compIdList, compIdSetVisited);
  }
}

export function docStoreGetSegmentTextFieldName(compData: CompData | null | undefined) {
  return getSegmentTextFieldName(compData);
}

// Whether an atomic segment (logical text length 1: offset 0 before, offset 1
// after) is covered by the active range selection. Atomic segments render
// their content user-select: none, so the native selection highlight skips
// them and isSelectionWithin only marks range endpoints; a covered segment
// paints its own covered state from this logical check instead. Used by
// MathInlineSeg and TableSeg.
export function docStoreGetIsSegCoveredByRange(
  docRecord: DocRecord,
  compId: string,
  selectionState: SelectionState | null | undefined,
) {
  if (!compId) return false;
  if (selectionState?.isSelectionActive !== true) return false;
  const pointAnchor = selectionState.pointAnchor;
  const pointFocus = selectionState.pointFocus;
  if (!pointAnchor || !pointFocus) return false;
  if (pointAnchor.segId === compId && pointFocus.segId === compId) {
    const offsetMin = Math.min(Number(pointAnchor.offset || 0), Number(pointFocus.offset || 0));
    const offsetMax = Math.max(Number(pointAnchor.offset || 0), Number(pointFocus.offset || 0));
    return offsetMin <= 0 && offsetMax >= 1;
  }
  const segIdList = docStoreCollectSegmentIds(docRecord);
  const indexSelf = segIdList.indexOf(compId);
  const indexAnchor = segIdList.indexOf(String(pointAnchor.segId || ''));
  const indexFocus = segIdList.indexOf(String(pointFocus.segId || ''));
  if (indexSelf === -1 || indexAnchor === -1 || indexFocus === -1) return false;
  const indexStart = Math.min(indexAnchor, indexFocus);
  const indexEnd = Math.max(indexAnchor, indexFocus);
  if (indexSelf < indexStart || indexSelf > indexEnd) return false;
  if (indexSelf > indexStart && indexSelf < indexEnd) return true;
  // The segment is a range endpoint: the atomic content [0, 1] is covered
  // when the endpoint offset reaches past it.
  const pointSelf = pointAnchor.segId === compId ? pointAnchor : pointFocus;
  return indexSelf === indexStart
    ? Number(pointSelf.offset || 0) <= 0
    : Number(pointSelf.offset || 0) >= 1;
}

function getSegmentTextFieldName(compData: CompData | null | undefined) {
  return String(compData?.config?.fieldNameText || 'text');
}

function getChildIdList(compData: CompData | null | undefined) {
  return Array.isArray(compData?.childIdList)
    ? compData.childIdList.map((compId) => String(compId || '')).filter(Boolean)
    : [];
}
