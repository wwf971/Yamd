import React from 'react';
import { ItemTree, PanelDual } from '@wwf971/react-comp-misc';
import '@fontsource-variable/geist';
import './main.css';
import './test-kit.css';

// The shell of the test page: the tree of the tests of one part at the
// left, the test chosen at the right. A part is one version of Yamd
// (CodeMirror, MobX, Jotai); the test page shows one part at a time, and
// which one is decided by who draws the shell (tester/TesterPortal.jsx: one
// portal of the doc page per part).
//
// Each group of tests is exported by a version (or by common/, for the
// versions it serves) and loaded only when its part is shown, so a part
// fetches none of the code of another. An item without parentKey goes
// under its group.
export const testerPartList = [
  {
    id: 'code-mirror',
    label: 'CodeMirror',
    description: 'Markdown and MDX as text in a live editor on CodeMirror 6',
    itemKeyDefault: 'cm-playground',
    groupList: [
      {
        key: 'group-code-mirror-tests',
        label: 'CodeMirror Tests',
        itemListLoad: () => import('../code-mirror/src/test/TestItems.jsx').then((m) => m.codeMirrorTestItems),
      },
    ],
  },
  {
    id: 'mobx',
    label: 'MobX',
    description: 'documents as data, edited through a MobX store',
    itemKeyDefault: 'mobx-text-basic',
    groupList: [
      {
        key: 'group-mobx-tests',
        label: 'MobX Tests',
        itemListLoad: () => import('../mobx/src/test/TestItems.jsx').then((m) => m.mobxYamlTestItems),
      },
      {
        key: 'group-html-tests',
        label: 'HTML Tests',
        itemListLoad: () => import('../common/test/TestItems.jsx').then((m) => m.htmlTestItems),
      },
    ],
  },
  {
    id: 'jotai',
    label: 'Jotai',
    description: 'the first version, on Jotai (being deprecated)',
    itemKeyDefault: 'main-editor',
    groupList: [
      {
        key: 'group-jotai-tests',
        label: 'Jotai Tests',
        itemListLoad: () => import('../jotai/src/dev/TestItems.jsx').then((m) => m.jotaiTestItems),
      },
      {
        key: 'group-html-tests',
        label: 'HTML Tests',
        itemListLoad: () => import('../common/test/TestItems.jsx').then((m) => m.htmlTestItems),
      },
    ],
  },
];

export function testerPartGet(partId) {
  return testerPartList.find((part) => part.id === partId);
}

// the tests of a part as one list for the tree: each group, then its items
async function testItemsLoad(part) {
  const itemListByGroup = await Promise.all(part.groupList.map((groupData) => groupData.itemListLoad()));
  return part.groupList.flatMap((groupData, groupIndex) => [
    { key: groupData.key, label: groupData.label, description: '' },
    ...itemListByGroup[groupIndex].map((itemData) => ({
      ...itemData,
      parentKey: itemData.parentKey || groupData.key,
    })),
  ]);
}

//   data     { partId, itemKey }   the part shown, and the test of it shown
//                                  ('': the first test of the part)
//   config   { headSlot }          what stands at the top left of the side
//                                  panel, before the name of the part
//   onEvent  ('itemSelect', { itemKey })
export function TesterShell({ data, config, onEvent }) {
  const part = testerPartGet(data.partId);
  const [load, loadSet] = React.useState({ partId: '', testItems: null, error: null });

  React.useEffect(() => {
    if (!part) return undefined;
    let isCurrent = true;
    loadSet({ partId: part.id, testItems: null, error: null });
    testItemsLoad(part).then(
      (testItems) => { if (isCurrent) loadSet({ partId: part.id, testItems, error: null }); },
      (error) => { if (isCurrent) loadSet({ partId: part.id, testItems: null, error }); },
    );
    return () => { isCurrent = false; };
  }, [part]);

  if (!part) {
    return <div className="tester-page"><div className="tester-message">No part called "{data.partId}". Parts: {testerPartList.map((item) => item.id).join(', ')}.</div></div>;
  }
  if (load.error) {
    return <div className="tester-page"><div className="tester-message">The tests of {part.label} failed to load: {String(load.error?.message || load.error)}</div></div>;
  }
  if (!load.testItems || load.partId !== part.id) {
    return <div className="tester-page"><div className="tester-message">Loading the tests of {part.label}…</div></div>;
  }
  return <TesterBody part={part} testItems={load.testItems} itemKey={data.itemKey} headSlot={config?.headSlot} onEvent={onEvent} />;
}

const TesterBody = ({ part, testItems, itemKey, headSlot, onEvent }) => {
  const itemByKey = React.useMemo(() => testItems.reduce((acc, itemData) => {
    acc[itemData.key] = itemData;
    return acc;
  }, {}), [testItems]);
  const selectedItemKey = itemByKey[itemKey]?.Comp ? itemKey : part.itemKeyDefault;
  const [isScrolled, setIsScrolled] = React.useState(false);
  const contentRef = React.useRef(null);
  const selectedItem = itemByKey[selectedItemKey]?.Comp ? itemByKey[selectedItemKey] : null;
  const SelectedComp = selectedItem?.Comp || null;
  const pathLabelList = selectedItem ? itemPathLabelList(selectedItem, itemByKey) : [];

  React.useLayoutEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
    setIsScrolled(false);
  }, [selectedItemKey]);

  return (
    <div className="tester-page">
      <PanelDual orientation="vertical" initialWidth={272}>
        <aside className="tester-side">
          <div className="tester-side-head">
            {headSlot || <div className="tester-side-title">Yamd tests</div>}
          </div>
          <div className="tester-side-tree">
            <ItemTree
              data={{
                items: testItems,
                selectedItemKey,
              }}
              config={{
                className: 'tester-item-tree',
                isHeaderVisible: false,
                searchPlaceholder: 'Search tests',
                indentPx: 0,
              }}
              onEvent={(eventType, eventData) => {
                if (eventType !== 'itemSelect') return;
                const nextItemKey = String(eventData.itemData?.key || '').trim();
                if (!nextItemKey) return;
                if (!itemByKey[nextItemKey]?.Comp) return;
                onEvent?.('itemSelect', { itemKey: nextItemKey });
              }}
            />
          </div>
        </aside>
        <main
          ref={contentRef}
          className="tester-content"
          onScroll={(event) => setIsScrolled(event.currentTarget.scrollTop > 0)}
        >
          <header className="tester-head" data-scrolled={isScrolled ? '' : undefined}>
            <nav className="tester-path">
              {pathLabelList.map((label) => (
                <React.Fragment key={label}>
                  <span>{label}</span>
                  <span className="tester-path-sep" />
                </React.Fragment>
              ))}
              <span className="tester-path-current">{selectedItem?.label || ''}</span>
            </nav>
            <h1 className="tester-title">{selectedItem?.label || 'Choose a test'}</h1>
          </header>
          {selectedItem?.description ? <p className="tester-lead">{selectedItem.description}</p> : null}
          <div className="tester-body">
            {SelectedComp ? (
              <TestErrorBoundary key={selectedItemKey}>
                <SelectedComp />
              </TestErrorBoundary>
            ) : null}
          </div>
        </main>
      </PanelDual>
    </div>
  );
};

// the labels of the groups holding an item, outermost first
function itemPathLabelList(itemData, itemByKey) {
  const labelList = [];
  let parentKey = itemData?.parentKey;
  while (parentKey && itemByKey[parentKey]) {
    labelList.unshift(itemByKey[parentKey].label);
    parentKey = itemByKey[parentKey].parentKey;
  }
  return labelList;
}

// a test that fails to draw shows why in its place; the page and the other tests go on
class TestErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="tester-panel tester-failed">
        <div className="tester-panel-head">
          <div className="tester-panel-title">This test failed to draw</div>
        </div>
        <pre className="tester-code tester-failed-text">{String(this.state.error?.message || this.state.error)}</pre>
      </div>
    );
  }
}
