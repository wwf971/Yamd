import React from 'react';
import yaml from 'js-yaml';
import { reaction } from 'mobx';
import { observer } from 'mobx-react-lite';
import { RefreshClockwise, RefreshCounterClockwise, RefreshIcon } from '@wwf971/react-comp-misc';
import {
  registerCompEntry,
  compRegistryGetByName,
  compRegistryGetComp,
  compRegistryIsType,
} from '../CompCommon';
import { DocStoreProvider } from '../DocStoreContext';
import { DocStore } from '../docStore';
import { selectionStateReadFromDom } from '../event/eventLogicRow';
import { useDocUnfocusBoundary } from '../util/useDocUnfocusBoundary';
import EventTester from './EventTester';
import StyleTester from './StyleTester';
import { DocCompRenderProvider } from './DocCompRenderContext';
import TEST_TEXT_BASIC_YAML_RAW from './test-text-basic.yaml?raw';
import TEST_ROW_YAML_RAW from './test-row.yaml?raw';
import TEST_LIST_ROW_EDITABLE_YAML_RAW from './test-list-row-editable.yaml?raw';
import TEST_LIST_ROW_NOT_EDITABLE_YAML_RAW from './test-list-row-not-editable.yaml?raw';
import TEST_LIST_ROW_YAML_RAW from './test-list-row.yaml?raw';
import TEST_LIST_BULLET_TYPES_YAML_RAW from './test-list-bullet-types.yaml?raw';
import TEST_LIST_RENDER_DEBUG_YAML_RAW from './test-list-render-debug.yaml?raw';
import TEST_FOCUS_FEATURE_YAML_RAW from './test-focus-feature.yaml?raw';
import TEST_HISTORY_YAML_RAW from './test-history.yaml?raw';
import TEST_TEXT_BLOCK_SEG_YAML_RAW from './test-text-block-seg.yaml?raw';
import TEST_TEXT_STYLE_YAML_RAW from './test-text-style.yaml?raw';
import TEST_MATH_INLINE_YAML_RAW from './test-math-inline.yaml?raw';
import TEST_TABLE_SEG_YAML_RAW from './test-table-seg.yaml?raw';
import './testMobx.css';

// Test-only components join the same unified component registry as the
// standard components (registered by CompCommon.ts). Type 'test' marks them
// as test-panel helpers; rendering resolves them the same way.
registerCompEntry({ compDefId: 'yamd-test/EventTester', compName: 'EventTester', compTypeList: ['test'], Comp: EventTester });
registerCompEntry({ compDefId: 'yamd-test/StyleTester', compName: 'StyleTester', compTypeList: ['test'], Comp: StyleTester });

const TestItemDoc = observer(function TestItemDoc({ yamlRaw, isHistoryVisible = false }) {
  const docTemplate = React.useMemo(() => parseTestDocTemplate(yamlRaw), [yamlRaw]);
  const docIdRef = React.useRef('');
  const compRefById = React.useRef({});
  const storeRef = React.useRef(null);

  if (!docIdRef.current) {
    docIdRef.current = createRandomId();
  }
  if (!storeRef.current) {
    storeRef.current = new DocStore();
  }

  const storeDocTest = storeRef.current;
  const docId = docIdRef.current;
  const rootElRef = React.useRef(null);
  const isCopyModifierDownRef = React.useRef(false);
  const isApplyingSelectionFromStoreRef = React.useRef(false);
  const parentIdByCompId = React.useMemo(() => buildParentMap(docTemplate.compDataById, docTemplate.compIdRoot), [docTemplate]);

  useDocUnfocusBoundary({
    store: storeDocTest,
    docId,
    focusAreaRef: rootElRef,
    isEnabled: !docTemplate.validationError,
    reason: 'docUnfocus',
  });

  React.useEffect(() => {
    if (docTemplate.validationError) return;
    storeDocTest.ensureDoc(docId, {
      docId,
      docName: docTemplate.docName,
      text: docTemplate.dataInitial.text,
    }, docTemplate.configInitial);
    storeDocTest.initDoc(docId, {
      docId,
      docName: docTemplate.docName,
      text: docTemplate.dataInitial.text,
    });
    storeDocTest.updateConfig(docId, docTemplate.configInitial);
    storeDocTest.initCompData(docId, docTemplate.compDataById, docTemplate.compIdRoot);
  }, [docId, docTemplate, storeDocTest]);

  React.useEffect(() => {
    if (docTemplate.validationError) return undefined;
    const compIdList = Object.keys(docTemplate.compDataById);
    for (const compId of compIdList) {
      const parentId = parentIdByCompId[compId] || null;
      storeDocTest.registerComp(
        docId,
        compId,
        async (event) => {
          const compRef = compRefById.current[compId];
          if (!compRef?.dispatchEvent) {
            return { code: -1, message: `Component is not ready. compId=${compId}` };
          }
          return compRef.dispatchEvent(event);
        },
        { parentId },
      );
    }
    return () => {
      for (const compId of compIdList) {
        storeDocTest.unregisterComp(docId, compId);
      }
    };
  }, [docId, docTemplate, parentIdByCompId, storeDocTest]);

  const handleCompEvent = React.useCallback(async (eventInput, compIdSource) => {
    const eventNormalized = {
      type: String(eventInput?.type || ''),
      sourceId: String(eventInput?.sourceId || compIdSource),
      targetId: docId,
      data: eventInput?.data ?? {},
    };
    return storeDocTest.receiveEvent(docId, eventNormalized);
  }, [docId, storeDocTest]);

  const dataDoc = storeDocTest.getDocData(docId);
  const configDoc = storeDocTest.getDocConfig(docId);
  React.useEffect(() => {
    if (docTemplate.validationError) return undefined;
    const rootEl = rootElRef.current;
    if (!rootEl) return undefined;

    const handleFocusIn = (event) => {
      const targetEl = event.target instanceof Element ? event.target : null;
      const compEl = targetEl?.closest('[data-mobx-comp-id]');
      const compId = String(compEl?.dataset?.mobxCompId || '');
      storeDocTest.updateElActiveState(docId, compId);
    };

    const handleSelectionChange = () => {
      // A structure edit restored the selection state and its DOM restore has
      // not run yet. The DOM selection in between is a transient artifact of
      // the edit's DOM mutations, not user intent; reading it would clear the
      // restored selection state.
      if (storeDocTest.isSelectionRestorePending(docId)) {
        return;
      }
      if (isApplyingSelectionFromStoreRef.current) {
        isApplyingSelectionFromStoreRef.current = false;
        return;
      }
      const selectionState = selectionStateReadFromDom(rootEl);
      const selectionStateCurrent = storeDocTest.getInteractionState(docId).selectionState;
      if (
        isCopyModifierDownRef.current
        && selectionStateCurrent.isSelectionActive === true
        && (!selectionState || selectionState.isSelectionActive !== true)
      ) {
        return;
      }
      if (!selectionState) {
        storeDocTest.clearSelectionState(docId);
        return;
      }
      if (selectionState.isSelectionActive !== true && selectionState.pointFocus?.compId) {
        if (selectionStateCurrent.isSelectionActive === true) {
          storeDocTest.clearSelectionState(docId);
        }
        storeDocTest.segFocus(docId, selectionState.pointFocus.segId, selectionState.pointFocus.offset, 'selectionChange');
        return;
      }
      storeDocTest.updateSelectionState(docId, selectionState);
    };

    const handleCopy = (event) => {
      const selectionStateCurrent = storeDocTest.getInteractionState(docId).selectionState;
      if (selectionStateCurrent.isSelectionActive !== true) {
        return;
      }
      const textSelected = storeDocTest.getSelectionMarkdownTextSync(docId);
      if (!textSelected) {
        return;
      }
      event.preventDefault();
      event.clipboardData?.setData('text/plain', textSelected);
      void storeDocTest.getSelectionMarkdownText(docId).then((textSelectedAsync) => {
        if (!textSelectedAsync || !navigator.clipboard?.writeText) {
          return;
        }
        return navigator.clipboard.writeText(textSelectedAsync);
      }).catch(() => undefined);
    };

    const handleCut = (event) => {
      const targetEl = event.target instanceof Node ? event.target : null;
      if (!targetEl || !rootEl.contains(targetEl)) return;
      const selectionStateCurrent = storeDocTest.getInteractionState(docId).selectionState;
      if (selectionStateCurrent.isSelectionActive !== true) return;
      const textSelected = storeDocTest.getSelectionMarkdownTextSync(docId);
      if (!textSelected) return;
      event.preventDefault();
      event.clipboardData?.setData('text/plain', textSelected);
      void storeDocTest.cutSelection(docId, textSelected);
    };

    const handleKeyDown = (event) => {
      const targetEl = event.target instanceof Node ? event.target : null;
      const isEventInDoc = Boolean(targetEl && rootEl.contains(targetEl));
      const isEditModifier = event.ctrlKey || event.metaKey;
      const keyLower = String(event.key || '').toLowerCase();
      if (isEventInDoc && isEditModifier && (keyLower === 'z' || keyLower === 'y')) {
        const isRedo = keyLower === 'y' || (keyLower === 'z' && event.shiftKey);
        const result = isRedo
          ? storeDocTest.redoDocEdit(docId)
          : storeDocTest.undoDocEdit(docId);
        if (result.code === 0) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === 'Control' || event.key === 'Meta' || event.ctrlKey || event.metaKey) {
        isCopyModifierDownRef.current = true;
      }
    };

    const handleKeyUp = (event) => {
      if (event.key === 'Control' || event.key === 'Meta' || (!event.ctrlKey && !event.metaKey)) {
        window.setTimeout(() => {
          isCopyModifierDownRef.current = false;
        }, 0);
      }
    };

    rootEl.addEventListener('focusin', handleFocusIn);
    rootEl.addEventListener('copy', handleCopy);
    rootEl.addEventListener('cut', handleCut);
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('keyup', handleKeyUp, true);
    document.addEventListener('selectionchange', handleSelectionChange);

    return () => {
      rootEl.removeEventListener('focusin', handleFocusIn);
      rootEl.removeEventListener('copy', handleCopy);
      rootEl.removeEventListener('cut', handleCut);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('keyup', handleKeyUp, true);
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [docId, docTemplate.validationError, storeDocTest]);

  React.useEffect(() => {
    if (docTemplate.validationError) return undefined;
    return reaction(
      () => {
        const selectionState = storeDocTest.getInteractionState(docId).selectionState;
        return {
          isSelectionActive: selectionState.isSelectionActive,
          mode: selectionState.mode,
          pointAnchor: cloneSelectionPoint(selectionState.pointAnchor),
          pointFocus: cloneSelectionPoint(selectionState.pointFocus),
        };
      },
      (selectionStateCurrent) => {
        const rootEl = rootElRef.current;
        if (!rootEl || selectionStateCurrent.isSelectionActive !== true) return;
        const pointAnchor = selectionStateCurrent.pointAnchor;
        const pointFocus = selectionStateCurrent.pointFocus;
        if (!pointAnchor || !pointFocus) return;
        const selectionFromDom = selectionStateReadFromDom(rootEl);
        if (isRangeSelectionEqual(selectionFromDom, selectionStateCurrent)) {
          return;
        }
        const isApplied = applyRangeSelectionToDom(rootEl, pointAnchor, pointFocus);
        if (isApplied) {
          isApplyingSelectionFromStoreRef.current = true;
        }
      },
      { fireImmediately: true },
    );
  }, [docId, docTemplate.validationError, storeDocTest]);

  const setCompRef = React.useCallback((compIdNext, element) => {
    if (element) {
      compRefById.current[compIdNext] = element;
      storeDocTest.registerComp(
        docId,
        compIdNext,
        async (event) => {
          const compRef = compRefById.current[compIdNext];
          if (!compRef?.dispatchEvent) {
            return { code: -1, message: `Component is not ready. compId=${compIdNext}` };
          }
          return compRef.dispatchEvent(event);
        },
        { parentId: storeDocTest.getParentCompId(docId, compIdNext) },
      );
      return;
    }
    delete compRefById.current[compIdNext];
    storeDocTest.unregisterComp(docId, compIdNext);
  }, [docId, storeDocTest]);

  const handleDataChange = React.useCallback((dataPatch, compData) => {
    const compIdTarget = String(dataPatch?.compIdTarget || compData.compId);
    const patchData = dataPatch?.dataPatch || dataPatch;
    return storeDocTest.updateCompDataByPatch(docId, compIdTarget, patchData || {});
  }, [docId, storeDocTest]);

  const renderContextValue = React.useMemo(() => ({
    renderCompListByParentId: (parentId) => (
      <TestCompChildren
        parentId={parentId}
        storeDocTest={storeDocTest}
        docId={docId}
        onCompEvent={handleCompEvent}
        onDataChange={handleDataChange}
        setCompRef={setCompRef}
      />
    ),
    renderCompById: (compId) => (
      <TestCompById
        key={String(compId || '')}
        compId={String(compId || '')}
        storeDocTest={storeDocTest}
        docId={docId}
        onCompEvent={handleCompEvent}
        onDataChange={handleDataChange}
        setCompRef={setCompRef}
      />
    ),
    getCompDataById: (compId) => storeDocTest.getCompDataById(docId, String(compId || '')),
  }), [docId, handleCompEvent, handleDataChange, setCompRef, storeDocTest]);

  // translate="no" + notranslate: page translators (Google Translate)
  // rewrite text nodes with replaced text inside wrapper elements. That makes
  // the DOM text differ from the document data, breaking selection offset
  // mapping and React reconciliation of the segment DOM.
  if (docTemplate.validationError) {
    return (
      <div className="mobx-test-page notranslate" translate="no" ref={rootElRef} data-mobx-doc-id={docId}>
        <p className="tester-note" data-error="">{docTemplate.validationError}</p>
      </div>
    );
  }

  return (
    <div className="mobx-test-page notranslate" translate="no" ref={rootElRef} data-mobx-doc-id={docId}>
      <div className="tester-facts">
        <div className="tester-fact">
          <span className="tester-fact-label">Document</span>
          <span className="tester-fact-value">{dataDoc.docName}</span>
        </div>
        <div className="tester-fact">
          <span className="tester-fact-label">Id</span>
          <span className="tester-fact-value">{docId}</span>
        </div>
        <div className="tester-fact">
          <span className="tester-fact-label">Mode</span>
          <span className="tester-fact-value">{configDoc.isEditable ? 'Editable' : 'Read only'}</span>
        </div>
      </div>
      <DocStoreProvider value={{ store: storeDocTest, docId }}>
        <DocCompRenderProvider
          value={renderContextValue}
        >
          <div className="mobx-test-doc">
            <TestCompById
              compId={docTemplate.compIdRoot}
              storeDocTest={storeDocTest}
              docId={docId}
              onCompEvent={handleCompEvent}
              onDataChange={handleDataChange}
              setCompRef={setCompRef}
            />
          </div>
        </DocCompRenderProvider>
      </DocStoreProvider>
      {isHistoryVisible ? (
        <HistoryPanel store={storeDocTest} docId={docId} />
      ) : null}
      {/* mounted once the document is in the store, so its first read finds it */}
      {storeDocTest.getCompDataById(docId, docTemplate.compIdRoot) ? (
        <DocDataPanel store={storeDocTest} docId={docId} />
      ) : null}
    </div>
  );
});

// the data of the document as YAML, read again on Refresh
function DocDataPanel({ store, docId }) {
  const [yamlRaw, setYamlRaw] = React.useState('');
  const refreshYaml = React.useCallback(() => {
    setYamlRaw(store.getDocYamlRaw(docId));
  }, [store, docId]);
  React.useEffect(() => {
    refreshYaml();
  }, [refreshYaml]);
  return (
    <section className="tester-panel">
      <div className="tester-panel-head">
        <div className="tester-panel-title">Document data</div>
        <div className="tester-panel-note">YAML, as read at the last refresh</div>
        <div className="tester-panel-actions">
          <button type="button" className="tester-button" onClick={refreshYaml}>
            <span className="tester-button-icon"><RefreshIcon /></span>
            Refresh
          </button>
        </div>
      </div>
      <pre className="tester-code mobx-test-yaml">{yamlRaw}</pre>
    </section>
  );
}

const HistoryPanel = observer(function HistoryPanel({ store, docId }) {
  const historyState = store.getDocHistoryState(docId);
  const nodeRoot = historyState.nodeById[historyState.nodeIdRoot];
  const nodeCurrent = historyState.nodeById[historyState.nodeIdCurrent];
  const branchList = store.getDocHistoryBranchList(docId);
  return (
    <section className="tester-panel">
      <div className="tester-panel-head">
        <div className="tester-panel-title">Edit history</div>
        <div className="tester-panel-note">undoing then editing starts a branch; a mark at the left shows where redo goes</div>
        <div className="tester-panel-actions">
          <div className="tester-button-group">
            <button
              type="button"
              className="tester-button"
              disabled={!historyState.isUndoAvailable}
              onClick={() => store.undoDocEdit(docId)}
            >
              <span className="tester-button-icon"><RefreshCounterClockwise /></span>
              Undo
            </button>
            <button
              type="button"
              className="tester-button"
              disabled={!historyState.isRedoAvailable}
              onClick={() => store.redoDocEdit(docId)}
            >
              <span className="tester-button-icon"><RefreshClockwise /></span>
              Redo
            </button>
          </div>
          <button
            type="button"
            className="tester-button"
            onClick={() => store.pruneDocHistory(docId, 5)}
          >
            Prune to 5
          </button>
          <button
            type="button"
            className="tester-button"
            data-danger=""
            onClick={() => store.clearDocHistory(docId)}
          >
            Reset
          </button>
        </div>
      </div>
      <div className="tester-panel-body">
        <div className="tester-facts">
          <div className="tester-fact">
            <span className="tester-fact-label">Current</span>
            <span className="tester-fact-value">{nodeCurrent?.typeEdit || 'root'}</span>
          </div>
          <div className="tester-fact">
            <span className="tester-fact-label">Nodes</span>
            <span className="tester-fact-value">{Object.keys(historyState.nodeById).length}</span>
          </div>
          <div className="tester-fact">
            <span className="tester-fact-label">Versions</span>
            <span className="tester-fact-value">{Object.keys(historyState.versionStore.versionById).length}</span>
          </div>
        </div>
        {branchList.length > 1 ? (
          <div className="tester-section">
            <div className="tester-section-label">Redo along a branch</div>
            <div className="tester-toolbar">
              {branchList.map((nodeBranch) => (
                <button
                  key={nodeBranch.nodeId}
                  type="button"
                  className="tester-button"
                  onClick={() => store.redoDocEdit(docId, nodeBranch.nodeId)}
                >
                  <span className="tester-button-icon"><RefreshClockwise /></span>
                  {nodeBranch.typeEdit}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="mobx-history-tree">
          {nodeRoot ? (
            <HistoryNodeView
              historyState={historyState}
              nodeId={nodeRoot.nodeId}
              depth={0}
            />
          ) : null}
        </div>
      </div>
    </section>
  );
});

const HistoryNodeView = observer(function HistoryNodeView({ historyState, nodeId, depth }) {
  const node = historyState.nodeById[nodeId];
  if (!node) return null;
  const isCurrent = historyState.nodeIdCurrent === nodeId;
  const isPreferred = node.nodeIdParent
    && historyState.nodeIdRedoPreferredByNodeId[node.nodeIdParent] === nodeId;
  const className = [
    'mobx-history-node',
    isCurrent ? 'mobx-history-node-current' : '',
    isPreferred ? 'mobx-history-node-preferred' : '',
  ].filter(Boolean).join(' ');
  return (
    <div className="mobx-history-node-group">
      <div className={className} title={isPreferred ? 'redo goes here' : undefined}>
        <span className="mobx-history-node-depth">{depth}</span>
        <span className="mobx-history-node-type">{node.typeEdit}</span>
        <span className="mobx-history-node-kind">{node.kindEdit}</span>
        <span className="mobx-history-node-patch">
          {node.changeSet.compChangeList.length} comps
          {node.changeSet.docChange ? ' + doc' : ''}
        </span>
        {isCurrent ? <span className="tester-badge" data-tone="busy">Current</span> : null}
      </div>
      {node.nodeIdChildList.length > 0 ? (
        <div className="mobx-history-node-children">
          {node.nodeIdChildList.map((nodeIdChild) => (
            <HistoryNodeView
              key={nodeIdChild}
              historyState={historyState}
              nodeId={nodeIdChild}
              depth={depth + 1}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
});

const TestCompChildren = observer(function TestCompChildren({
  parentId,
  storeDocTest,
  docId,
  onCompEvent,
  onDataChange,
  setCompRef,
}) {
  const compDataParent = storeDocTest.getCompDataById(docId, String(parentId || ''));
  const childIdList = Array.isArray(compDataParent?.childIdList) ? compDataParent.childIdList : [];
  return childIdList.map((childId) => (
    <TestCompById
      key={String(childId || '')}
      compId={String(childId || '')}
      storeDocTest={storeDocTest}
      docId={docId}
      onCompEvent={onCompEvent}
      onDataChange={onDataChange}
      setCompRef={setCompRef}
    />
  ));
});

const TestCompById = observer(function TestCompById({
  compId,
  storeDocTest,
  docId,
  onCompEvent,
  onDataChange,
  setCompRef,
}) {
  const compIdSafe = String(compId || '');
  const compData = storeDocTest.getCompDataById(docId, compIdSafe);
  const handleRef = React.useCallback((element) => {
    setCompRef(compIdSafe, element);
  }, [compIdSafe, setCompRef]);
  const dataCompProp = React.useMemo(() => ({
    compId: compIdSafe,
  }), [compIdSafe]);
  const configCompProp = React.useMemo(() => ({}), []);
  const handleEvent = React.useCallback((event) => {
    return onCompEvent(event, compIdSafe);
  }, [compIdSafe, onCompEvent]);
  const handleDataChangeFromComp = React.useCallback((dataPatch) => {
    if (!compData) {
      return { code: -1, message: `Component data missing. compId=${compIdSafe}` };
    }
    return onDataChange(dataPatch, compData);
  }, [compData, compIdSafe, onDataChange]);
  if (!compData) {
    return null;
  }
  const Comp = compRegistryGetComp(compData.compName);
  if (!Comp) {
    return (
      <p className="tester-note" data-error="">
        Unsupported compName: {compData.compName}
      </p>
    );
  }
  return (
    <Comp
      key={compData.compId}
      ref={handleRef}
      data={dataCompProp}
      config={configCompProp}
      onEvent={handleEvent}
      onDataChange={handleDataChangeFromComp}
    />
  );
});

const TestTextBasicYaml = () => <TestItemDoc yamlRaw={TEST_TEXT_BASIC_YAML_RAW} />;
const TestRowYaml = () => <TestItemDoc yamlRaw={TEST_ROW_YAML_RAW} />;
const TestListRowEditableYaml = () => <TestItemDoc yamlRaw={TEST_LIST_ROW_EDITABLE_YAML_RAW} />;
const TestListRowNotEditableYaml = () => <TestItemDoc yamlRaw={TEST_LIST_ROW_NOT_EDITABLE_YAML_RAW} />;
const TestListRowYaml = () => <TestItemDoc yamlRaw={TEST_LIST_ROW_YAML_RAW} />;
const TestListBulletTypesYaml = () => <TestItemDoc yamlRaw={TEST_LIST_BULLET_TYPES_YAML_RAW} />;
const TestListRenderDebugYaml = () => <TestItemDoc yamlRaw={TEST_LIST_RENDER_DEBUG_YAML_RAW} />;
const TestFocusFeatureYaml = () => <TestItemDoc yamlRaw={TEST_FOCUS_FEATURE_YAML_RAW} />;
const TestHistoryYaml = () => <TestItemDoc yamlRaw={TEST_HISTORY_YAML_RAW} isHistoryVisible />;
const TestTextBlockSegYaml = () => <TestItemDoc yamlRaw={TEST_TEXT_BLOCK_SEG_YAML_RAW} />;
const TestTextStyleYaml = () => <TestItemDoc yamlRaw={TEST_TEXT_STYLE_YAML_RAW} />;
const TestMathInlineYaml = () => <TestItemDoc yamlRaw={TEST_MATH_INLINE_YAML_RAW} />;
const TestTableSegYaml = () => <TestItemDoc yamlRaw={TEST_TABLE_SEG_YAML_RAW} />;

export const mobxYamlTestItems = [
  {
    key: 'mobx-text-basic',
    label: 'TextBasic Live',
    description: 'YAML viewer + EventTester + TextBasic.',
    Comp: TestTextBasicYaml,
  },
  {
    key: 'mobx-row-basic',
    label: 'Row.tsx',
    description: 'YAML viewer + EventTester + Row with TextSeg children only.',
    Comp: TestRowYaml,
  },
  {
    key: 'mobx-focus-feature',
    label: 'Focus feature',
    description: 'Shift-click focus cycling and text selection tracking.',
    Comp: TestFocusFeatureYaml,
  },
  {
    key: 'mobx-list',
    label: 'List.tsx',
    description: 'List tests for TextSeg editability modes.',
  },
  {
    key: 'mobx-list-text-seg-editable',
    label: 'TextSeg.tsx editable',
    description: 'List with editable TextSeg children only.',
    parentKey: 'mobx-list',
    Comp: TestListRowEditableYaml,
  },
  {
    key: 'mobx-list-text-seg-not-editable',
    label: 'TextSeg.tsx notEditable',
    description: 'List with not-editable TextSeg children only.',
    parentKey: 'mobx-list',
    Comp: TestListRowNotEditableYaml,
  },
  {
    key: 'mobx-list-text-seg-mixed',
    label: 'TextSeg.tsx editable/notEditable',
    description: 'YAML viewer + EventTester + nested List and Row.',
    parentKey: 'mobx-list',
    Comp: TestListRowYaml,
  },
  {
    key: 'mobx-list-bullet-types',
    label: 'bulletType variants',
    description: 'List children rendered with circle, flat, and index marker policies.',
    parentKey: 'mobx-list',
    Comp: TestListBulletTypesYaml,
  },
  {
    key: 'mobx-list-render-debug',
    label: 'TextSeg render debug',
    description: 'List test with TextSeg render counters enabled.',
    parentKey: 'mobx-list',
    Comp: TestListRenderDebugYaml,
  },
  {
    key: 'mobx-text-block-seg',
    label: 'TextBlockSeg.tsx',
    description: 'Row-exclusive multi-line text block segment with style config.',
    Comp: TestTextBlockSegYaml,
  },
  {
    key: 'mobx-math-inline',
    label: 'MathInlineSeg.tsx',
    description: 'Inline latex math segment: svg rendering, source tooltip editing, whole-segment selection, $...$ copy/paste.',
    Comp: TestMathInlineYaml,
  },
  {
    key: 'mobx-table-seg',
    label: 'TableSeg.tsx',
    description: 'Row-exclusive markdown table: cell editing, row/column toolbar, whole-table selection, block-line copy/paste.',
    Comp: TestTableSegYaml,
  },
  {
    key: 'mobx-text-style',
    label: 'Text style',
    description: 'Toolbar sets bold/italic/underline/deleteline/colors/font on the selection; segments split and merge by style.',
    Comp: TestTextStyleYaml,
  },
  {
    key: 'mobx-edit-history',
    label: 'Edit history',
    description: 'Undo, redo, branches, and same-segment, cross-segment, or cross-row cut followed by paste/undo.',
    Comp: TestHistoryYaml,
  },
];

export default TestTextBasicYaml;

function parseTestDocTemplate(textYaml) {
  const docTemplateRaw = parseYamlRaw(textYaml);
  const docName = String(docTemplateRaw?.docName || 'mobx-test-doc');
  const dataDocInitial = docTemplateRaw?.dataDocInitial || {};
  const configDocInitial = docTemplateRaw?.configDocInitial || {};
  const compIdRoot = String(docTemplateRaw?.compIdRoot || '');
  const compByIdRaw = docTemplateRaw?.compById || {};

  const compDataById = Object.entries(compByIdRaw).reduce((acc, [compId, compDataRaw]) => {
    const compData = {
      compId: String(compId),
      compName: String(compDataRaw?.compName || ''),
      childIdList: Array.isArray(compDataRaw?.childIdList) ? compDataRaw.childIdList.map((id) => String(id)) : [],
      mainCompId: compDataRaw?.mainCompId ? String(compDataRaw.mainCompId) : undefined,
      data: compDataRaw?.data ?? {},
      config: compDataRaw?.config ?? {},
    };
    acc[compData.compId] = compData;
    return acc;
  }, {});

  const validationError = validateDocTemplate(compDataById);

  return {
    docName,
    dataInitial: {
      text: String(dataDocInitial?.text || findFirstTextBasicValue(compDataById, 'text') || ''),
    },
    configInitial: {
      isEditable: configDocInitial?.isEditable !== false,
      isCompCreateEnabled: configDocInitial?.isCompCreateEnabled !== false,
    },
    compIdRoot,
    compDataById,
    validationError,
  };
}

// Template validation resolves component references through the unified
// component registry, so it stays free of hard-coded component lists.
function validateDocTemplate(compDataById) {
  const compDataList = Object.values(compDataById || {});

  for (const compData of compDataList) {
    if (!compRegistryGetByName(compData.compName)) {
      return `Doc data rejected: compName is not registered in the component registry: ${compData.compName}.`;
    }
  }

  for (const compData of compDataList) {
    if (!compRegistryIsType(compData.compName, 'row')) continue;
    for (const childId of compData.childIdList) {
      const compDataChild = compDataById[childId];
      if (!compDataChild) {
        return `Doc data rejected: row child is missing: ${childId}.`;
      }
      if (!compRegistryIsType(compDataChild.compName, 'seg')) {
        return `Doc data rejected: row child must be a seg-type component: ${compDataChild.compName}.`;
      }
    }
  }

  const compRootList = compDataList.filter((compData) => compData?.config?.isRoot === true);
  if (compRootList.length === 0) {
    return '';
  }
  if (compRootList.length > 1) {
    return 'Doc data rejected: exactly one root component is allowed.';
  }
  const compRoot = compRootList[0];
  if (!compRegistryIsType(compRoot.compName, 'list')) {
    return 'Doc data rejected: root component must be a list-type component.';
  }
  if (String(compRoot.mainCompId || '').trim()) {
    return 'Doc data rejected: root List must not have mainCompId.';
  }
  return '';
}

function parseYamlRaw(textYaml) {
  const dataYaml = yaml.load(textYaml);
  return (dataYaml && typeof dataYaml === 'object') ? dataYaml : {};
}

function buildParentMap(compDataById, compIdRoot) {
  const parentByCompId = {};
  if (!compIdRoot || !compDataById[compIdRoot]) {
    return parentByCompId;
  }
  const stack = [{ compId: compIdRoot, parentId: null }];
  while (stack.length > 0) {
    const next = stack.pop();
    if (!next) {
      continue;
    }
    parentByCompId[next.compId] = next.parentId;
    const compData = compDataById[next.compId];
    const childIdList = Array.isArray(compData?.childIdList) ? compData.childIdList : [];
    for (const childId of childIdList) {
      stack.push({ compId: childId, parentId: next.compId });
    }
    const mainCompId = String(compData?.mainCompId || '').trim();
    if (mainCompId) {
      stack.push({ compId: mainCompId, parentId: next.compId });
    }
  }
  return parentByCompId;
}

function findFirstTextBasicValue(compDataById, fieldName) {
  const compDataList = Object.values(compDataById || {});
  const compTextBasic = compDataList.find((compData) => compData.compName === 'TextBasic');
  return compTextBasic?.data?.[fieldName];
}

function createRandomId() {
  const chars = '0123456789abcdefghijklmnopqrstuvwxyz';
  let id = '';
  for (let i = 0; i < 12; i += 1) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

function cloneSelectionPoint(point) {
  if (!point) return null;
  return {
    compId: String(point.compId || ''),
    segId: String(point.segId || ''),
    offset: Number(point.offset || 0),
  };
}

function applyRangeSelectionToDom(rootEl, pointAnchor, pointFocus) {
  if (!pointAnchor?.segId || !pointFocus?.segId) return false;
  const segAnchor = rootEl.querySelector(`[data-mobx-seg-id="${cssEscape(pointAnchor.segId)}"]`);
  const segFocus = rootEl.querySelector(`[data-mobx-seg-id="${cssEscape(pointFocus.segId)}"]`);
  if (!segAnchor || !segFocus) return false;
  const pointDomAnchor = getDomPointByOffset(segAnchor, Number(pointAnchor.offset || 0));
  const pointDomFocus = getDomPointByOffset(segFocus, Number(pointFocus.offset || 0));
  if (!pointDomAnchor || !pointDomFocus) return false;
  const selection = window.getSelection?.();
  if (!selection) return false;
  if (typeof selection.setBaseAndExtent === 'function') {
    selection.setBaseAndExtent(
      pointDomAnchor.node,
      pointDomAnchor.offset,
      pointDomFocus.node,
      pointDomFocus.offset,
    );
    return true;
  }
  const range = document.createRange();
  const order = compareDomPoint(pointDomAnchor, pointDomFocus);
  const pointStart = order <= 0 ? pointDomAnchor : pointDomFocus;
  const pointEnd = order <= 0 ? pointDomFocus : pointDomAnchor;
  range.setStart(pointStart.node, pointStart.offset);
  range.setEnd(pointEnd.node, pointEnd.offset);
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}

function getDomPointByOffset(segEl, offsetRaw) {
  const offsetTarget = clampOffsetByText(segEl, offsetRaw);
  const walker = document.createTreeWalker(segEl, NodeFilter.SHOW_TEXT);
  let offsetPassed = 0;
  let textNodeLast = null;
  while (true) {
    const nodeCurrent = walker.nextNode();
    if (!nodeCurrent) break;
    textNodeLast = nodeCurrent;
    const textLength = String(nodeCurrent.textContent || '').length;
    if (offsetTarget <= offsetPassed + textLength) {
      return {
        node: nodeCurrent,
        offset: Math.max(0, offsetTarget - offsetPassed),
      };
    }
    offsetPassed += textLength;
  }
  if (textNodeLast) {
    return {
      node: textNodeLast,
      offset: String(textNodeLast.textContent || '').length,
    };
  }
  return {
    node: segEl,
    offset: 0,
  };
}

function clampOffsetByText(segEl, offsetRaw) {
  const textLength = String(segEl?.textContent || '').length;
  return Math.min(textLength, Math.max(0, Number(offsetRaw || 0)));
}

function compareDomPoint(pointA, pointB) {
  if (pointA.node === pointB.node) {
    return pointA.offset - pointB.offset;
  }
  const position = pointA.node.compareDocumentPosition(pointB.node);
  if (position & Node.DOCUMENT_POSITION_FOLLOWING) {
    return -1;
  }
  if (position & Node.DOCUMENT_POSITION_PRECEDING) {
    return 1;
  }
  return 0;
}

function isRangeSelectionEqual(selectionStateDom, selectionStateStore) {
  if (!selectionStateDom || !selectionStateStore) return false;
  if (selectionStateDom.isSelectionActive !== true || selectionStateStore.isSelectionActive !== true) {
    return false;
  }
  const pointAnchorDom = selectionStateDom.pointAnchor;
  const pointFocusDom = selectionStateDom.pointFocus;
  const pointAnchorStore = selectionStateStore.pointAnchor;
  const pointFocusStore = selectionStateStore.pointFocus;
  if (!pointAnchorDom || !pointFocusDom || !pointAnchorStore || !pointFocusStore) {
    return false;
  }
  return (
    String(pointAnchorDom.compId || '') === String(pointAnchorStore.compId || '')
    && String(pointAnchorDom.segId || '') === String(pointAnchorStore.segId || '')
    && Number(pointAnchorDom.offset || 0) === Number(pointAnchorStore.offset || 0)
    && String(pointFocusDom.compId || '') === String(pointFocusStore.compId || '')
    && String(pointFocusDom.segId || '') === String(pointFocusStore.segId || '')
    && Number(pointFocusDom.offset || 0) === Number(pointFocusStore.offset || 0)
  );
}

function cssEscape(value) {
  const cssWithEscape = window.CSS;
  return cssWithEscape?.escape ? cssWithEscape.escape(String(value || '')) : String(value || '').replace(/"/g, '\\"');
}

