import React from 'react';
import ReactDOM from 'react-dom/client';
import { ItemTree, PanelDual } from '@wwf971/react-comp-misc';
import './main.css';

// The tester page: one tree of test items, gathered from the versions.
// Each group of tests is exported by a version (or by common/, for the
// versions it serves) and loaded only when shown. An item without parentKey
// goes under its group.
//
// YAMD_VERSION (given when the dev server starts, see vite.config.js) picks
// the version whose tests are shown; without it every group is shown.
const testGroupList = [
  {
    key: 'group-html-tests',
    label: 'HTML Tests',
    versionList: ['jotai', 'mobx'],
    itemListLoad: () => import('../common/test/TestItems.jsx').then((m) => m.htmlTestItems),
  },
  {
    key: 'group-jotai-tests',
    label: 'Jotai Tests',
    versionList: ['jotai'],
    itemKeyDefault: 'main-editor',
    itemListLoad: () => import('../jotai/src/dev/TestItems.jsx').then((m) => m.jotaiTestItems),
  },
  {
    key: 'group-mobx-tests',
    label: 'MobX Tests',
    versionList: ['mobx'],
    itemKeyDefault: 'mobx-text-basic',
    itemListLoad: () => import('../mobx/src/test/TestItems.jsx').then((m) => m.mobxYamlTestItems),
  },
];

const versionShown = String(import.meta.env.YAMD_VERSION || '').trim();
const versionKnownList = [...new Set(testGroupList.flatMap((groupData) => groupData.versionList))];

async function testItemsLoad() {
  const groupShownList = versionShown
    ? testGroupList.filter((groupData) => groupData.versionList.includes(versionShown))
    : testGroupList;
  const itemListByGroup = await Promise.all(groupShownList.map((groupData) => groupData.itemListLoad()));
  const testItems = groupShownList.flatMap((groupData, groupIndex) => [
    { key: groupData.key, label: groupData.label, description: '' },
    ...itemListByGroup[groupIndex].map((itemData) => ({
      ...itemData,
      parentKey: itemData.parentKey || groupData.key,
    })),
  ]);
  const itemKeyDefault = groupShownList.find((groupData) => groupData.itemKeyDefault)?.itemKeyDefault || '';
  return { testItems, itemKeyDefault };
}

const App = ({ testItems, itemKeyDefault }) => {
  const testItemByKey = React.useMemo(() => testItems.reduce((acc, itemData) => {
    if (itemData.Comp) {
      acc[itemData.key] = itemData;
    }
    return acc;
  }, {}), [testItems]);
  const [selectedItemKey, setSelectedItemKey] = React.useState(itemKeyDefault);
  const selectedItem = testItemByKey[selectedItemKey] || null;
  const SelectedComp = selectedItem?.Comp || null;

  return (
    <div className="yamd-test-page">
      <PanelDual orientation="vertical" initialWidth={240}>
        <div className="yamd-test-sidebar">
          <ItemTree
            data={{
              items: testItems,
              selectedItemKey,
            }}
            config={{
              className: 'yamd-item-tree',
              titleText: versionShown ? `Yamd Test Suite (${versionShown})` : 'Yamd Test Suite',
              searchPlaceholder: 'Search tests...',
            }}
            onEvent={(eventType, eventData) => {
              if (eventType !== 'itemSelect') return;
              const nextItemKey = String(eventData.itemData?.key || '').trim();
              if (!nextItemKey) return;
              if (!testItemByKey[nextItemKey]) return;
              setSelectedItemKey(nextItemKey);
            }}
          />
        </div>
        <div className="yamd-test-content">
          <div className="yamd-test-content-header">
            <div className="yamd-test-content-title">{selectedItem?.label || 'Test'}</div>
            <div className="yamd-test-content-description">{selectedItem?.description || ''}</div>
          </div>
          <div className="yamd-test-content-body">
            {SelectedComp ? <SelectedComp /> : null}
          </div>
        </div>
      </PanelDual>
    </div>
  );
};

const root = ReactDOM.createRoot(document.getElementById('root'));
if (versionShown) {
  document.title = `Yamd tests (${versionShown})`;
}
if (versionShown && !versionKnownList.includes(versionShown)) {
  root.render(
    <div className="yamd-test-message">
      No version called "{versionShown}". Versions: {versionKnownList.join(', ')}.
    </div>
  );
} else {
  testItemsLoad().then(({ testItems, itemKeyDefault }) => {
    root.render(
      <React.StrictMode>
        <App testItems={testItems} itemKeyDefault={itemKeyDefault} />
      </React.StrictMode>
    );
  });
}
