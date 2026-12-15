import CrossElementSelectTest from './0-cross-el-select.jsx';

// Tests of plain browser behavior (contenteditable, selection) that both the
// jotai and the mobx version are built on. Shown by the tester page
// (tester/main.jsx); an item without parentKey is placed under the HTML group.
export const htmlTestItems = [
  {
    key: 'cross-element-select',
    label: 'Cross Element Select',
    description: 'Selection behavior across inline and block nodes.',
    Comp: CrossElementSelectTest,
  },
];
