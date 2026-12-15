import { action, observable } from 'mobx';

// Position of the active (edited) cell in the table grid. indexRowGrid 0 is
// the header row, body rows follow.
export type TableCellPos = {
  indexRowGrid: number;
  indexCol: number;
};

// Which cell of a table is active is operational ui state: it never enters
// document data or history. Like the shared MathJax svg cache, it lives in a
// module-level observable, keyed per doc and comp so every table instance has
// its own entry. A null (or absent) entry means root mode: the table is
// selected as a whole and no cell is being edited.
const cellActiveByTableKey = observable.map<string, TableCellPos | null>({}, { deep: false });

function createTableKey(docId: string, compId: string) {
  return `${String(docId || '')}:${String(compId || '')}`;
}

export function getTableCellActive(docId: string, compId: string): TableCellPos | null {
  return cellActiveByTableKey.get(createTableKey(docId, compId)) || null;
}

export const setTableCellActive = action(
  'setTableCellActive',
  (docId: string, compId: string, cellPos: TableCellPos | null) => {
    cellActiveByTableKey.set(createTableKey(docId, compId), cellPos);
  },
);
