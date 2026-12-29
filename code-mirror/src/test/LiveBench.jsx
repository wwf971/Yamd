import React from 'react';
import { syntaxTree } from '@codemirror/language';
import { LiveEditor } from '../LiveEditor.jsx';
import { liveBlockThingListGet } from '../core/draw.js';
import { filesTake } from '../file-take/file-take.js';
import { testAssetUrlGet, testFileTake } from './test-asset.js';

// The bench of a test: one document in a live editor, with what a test
// needs around it: its format and its mode switched, the same text beside
// it as source (a second editor in the mode source: the text is the only
// truth, so typing in either shows in the other), or the tree it is parsed
// into.
//
// It takes files as a host does: pasted, dropped on the text, or picked with
// Add a file…. They are kept in the memory of the page only (test-asset.js).
//
//   data     { text, format }          the document the test starts with
//   config   { liveConfig, isFormatSwitched, tryList }
export function LiveBench({ data, config }) {
  const { liveConfig: liveConfigGiven, isFormatSwitched = false, tryList = [] } = config;
  // a config of the same made anew, as a host does when the components of its page change
  const [liveConfig, liveConfigSet] = React.useState(liveConfigGiven);
  React.useEffect(() => {
    liveConfigSet(liveConfigGiven);
    // a text given by the host, as when what is kept of a document arrives after the editor is shown
    window.cmtTextGive = (given) => textSet(given);
    window.cmtConfigRenew = () => liveConfigSet((now) => Object.freeze({ ...now }));
  }, [liveConfigGiven]);
  const [text, textSet] = React.useState(data.text);
  const [format, formatSet] = React.useState(data.format);
  const [mode, modeSet] = React.useState('edit');
  const [side, sideSet] = React.useState('source');
  const [caret, caretSet] = React.useState(0);
  const [inspect, inspectSet] = React.useState({ tree: '', thingList: [] });
  const viewRef = React.useRef(null);
  const fileRef = React.useRef(null);

  const inspectRead = React.useCallback(() => {
    const view = viewRef.current;
    if (!view) return;
    inspectSet({ tree: treeTextGet(view.state), thingList: liveBlockThingListGet(view.state) });
  }, []);

  React.useEffect(() => {
    if (side !== 'tree' && side !== 'thing') return undefined;
    // the tree is read a moment after a change: the parser may still be working
    const timer = setTimeout(inspectRead, 120);
    return () => clearTimeout(timer);
  }, [side, text, format, mode, caret, inspectRead]);

  const lineCount = text === '' ? 1 : text.split('\n').length;

  return (
    <div className="tester-stack">
      {tryList.length > 0 ? (
        <div className="tester-panel">
          <div className="tester-panel-head">
            <div className="tester-panel-title">What to check</div>
          </div>
          <div className="tester-panel-body">
            <ol className="cmt-try">
              {tryList.map((item) => <li key={item}>{item}</li>)}
            </ol>
          </div>
        </div>
      ) : null}
      <div className="tester-panel">
        <div className="tester-panel-head">
          <div className="tester-panel-title">Document</div>
          <div className="tester-panel-actions">
            {isFormatSwitched ? (
              <Segment label="Format" value={format} itemList={[{ id: 'md', label: 'Markdown' }, { id: 'mdx', label: 'MDX' }]} onChoose={formatSet} />
            ) : <span className="tester-badge">{format === 'mdx' ? 'MDX' : 'Markdown'}</span>}
            <Segment label="Mode" value={mode} itemList={liveConfig.modeList.map((item) => ({ id: item.name, label: item.label, title: item.description }))} onChoose={modeSet} />
            <Segment
              label="Beside"
              value={side}
              itemList={[{ id: 'source', label: 'Source' }, { id: 'thing', label: 'Things' }, { id: 'tree', label: 'Tree' }, { id: 'none', label: 'None' }]}
              onChoose={sideSet}
            />
            {mode === 'edit' ? (
              <>
                <span
                  className="tester-button"
                  role="button"
                  title="A picture or a file, at the caret. Pasting one or dropping one on the text does the same. It is kept in the memory of this page only: nothing is written to a disk"
                  // the caret stays where it is in the text
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => fileRef.current?.click()}
                >
                  Add a file…
                </span>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  hidden
                  data-test="file-pick"
                  onChange={(event) => {
                    const fileList = [...event.target.files];
                    event.target.value = '';
                    if (viewRef.current) void filesTake(viewRef.current, fileList);
                  }}
                />
              </>
            ) : null}
            <span
              className="tester-button"
              role="button"
              data-quiet=""
              onClick={() => {
                textSet(data.text);
                formatSet(data.format);
              }}
            >
              Reset
            </span>
          </div>
        </div>
        <div className="tester-panel-body">
          <div className="cmt-bench" data-side={side}>
            <div className="tester-paper cmt-paper">
              <LiveEditor
                data={{ text, format, mode }}
                config={{ liveConfig, fileTake: testFileTake }}
                onEvent={(eventType, eventData) => {
                  if (eventType === 'linkOpen' && eventData.href.startsWith('asset:')) {
                    // a file of the bench: its address looked up, then opened
                    Promise.resolve(testAssetUrlGet(eventData.href)).then((url) => window.open(url, '_blank'), () => {});
                    return true;
                  }
                  if (eventType === 'textChange') {
                    // how often a change was told, for whoever drives the page from outside
                    window.cmtTextTold = (window.cmtTextTold ?? 0) + 1;
                    textSet(eventData.text);
                  } else if (eventType === 'selectionChange') caretSet(eventData.head);
                  else if (eventType === 'viewReady') {
                    viewRef.current = eventData.view;
                    // the view of the document on the bench, for whoever drives the page from outside
                    window.cmtView = eventData.view;
                  }
                  return undefined;
                }}
              />
            </div>
            {side === 'source' ? (
              <div className="tester-paper cmt-paper cmt-paper-source">
                <LiveEditor
                  data={{ text, format, mode: 'source' }}
                  config={{ liveConfig, className: 'cmt-source' }}
                  onEvent={(eventType, eventData) => {
                    if (eventType === 'textChange') textSet(eventData.text);
                  }}
                />
              </div>
            ) : null}
            {side === 'tree' ? <pre className="tester-code cmt-inspect">{inspect.tree}</pre> : null}
            {side === 'thing' ? (
              <pre className="tester-code cmt-inspect">
                {inspect.thingList.map((thing) => `${thing.name} ${thing.from}-${thing.to}${thing.isRevealed ? '  (source shown)' : ''}${thing.place?.liDepth ? `  in list, depth ${thing.place.liDepth}` : ''}`).join('\n') || 'no block things'}
              </pre>
            ) : null}
          </div>
          <div className="tester-facts">
            <div className="tester-fact"><span className="tester-fact-label">Lines</span><span className="tester-fact-value">{lineCount}</span></div>
            <div className="tester-fact"><span className="tester-fact-label">Characters</span><span className="tester-fact-value">{text.length}</span></div>
            <div className="tester-fact"><span className="tester-fact-label">Caret</span><span className="tester-fact-value">{caret}</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}

// a few states, one chosen: a row of buttons in one frame
function Segment({ label, value, itemList, onChoose }) {
  return (
    <span className="tester-button-group" role="group" aria-label={label} title={label}>
      {itemList.map((item) => (
        <span
          key={item.id}
          className="tester-button"
          role="button"
          title={item.title || undefined}
          aria-pressed={item.id === value}
          onClick={() => onChoose(item.id)}
        >
          {item.label}
        </span>
      ))}
    </span>
  );
}

function treeTextGet(state) {
  const lineList = [];
  let depth = 0;
  syntaxTree(state).iterate({
    enter(node) {
      lineList.push(`${'  '.repeat(depth)}${node.name} ${node.from}-${node.to}`);
      depth += 1;
    },
    leave() {
      depth -= 1;
    },
  });
  return lineList.join('\n');
}
