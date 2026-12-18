import React from 'react';
import { LiveBench } from './LiveBench.jsx';
import { liveConfigBuild } from '../live-config-full.js';
import { compHostInstall } from '../comp-package/comp-host.js';
import { compPackageLinkedGet, compPackageListMerge, compPackageLoad, compPackageStyleApply } from '../comp-package/comp-package-load.js';
import { demoCompByName } from './DemoComp.jsx';
import { testAssetUrlGet } from './test-asset.js';
import calloutPackage from '../../mdx-comp-packages/callout/index.js';
import mediaPackage from '../../mdx-comp-packages/media/index.js';
import DOC_COMP_PACKAGE from './doc/comp-package.mdx?raw';

// The tests of the packages of components (doc/comp-package.md): the same
// document with the packages linked into the page, and with the packages
// loaded from what the build wrote (mdx-comp-packages/dist), as a page loads
// them from a registry.

const optionsOwn = { compByName: { Counter: demoCompByName.Counter, Kbd: demoCompByName.Kbd }, assetUrlGet: testAssetUrlGet };

// linked: the packages imported as source
export const testConfigPackageLinked = liveConfigBuild(compPackageListMerge(
  [compPackageLinkedGet(calloutPackage), compPackageLinkedGet(mediaPackage)],
  optionsOwn,
));

const TRY_LIST = [
  'Move the pointer over the first callout: its bar offers Full and Compact, and Properties. Choose Compact: the tag gets view="compact" (see the source); Full takes it away again.',
  'Press Properties: a panel floats under the bar, and nothing moves. Choose another kind, type a title and press Enter: the tag is written anew.',
  'Press the title of the folded callout: it opens. That is what its reader did, not a change of the document: the source stays as it is.',
  'The picture says "Looking for it…" for a moment: the page looks its address up. Its icon view is a tile; press it: the picture opens in a panel under it.',
  'The film says why there is nothing to show. In its properties, set its address to asset:curl: it is asked for again.',
  'After "Try it here:" type /callout, /picture, /audio, /file: each is put as its layout says (a file in the line).',
  'Switch the mode to View: no bar, the tiles still open, the folded callout still opens.',
  'Switch the format to Markdown: tags are text there. Type /callout after "Try it here:": a callout in its marker form (a comment, then a block of Markdown), with the same views and properties, written into its comment.',
  'With the console open: no "[live-editor] … changed its height" when Properties opens.',
];

export function TestPackageLinked() {
  return <LiveBench data={{ text: DOC_COMP_PACKAGE, format: 'mdx' }} config={{ liveConfig: testConfigPackageLinked, isFormatSwitched: true, tryList: TRY_LIST }} />;
}

// the files the build wrote, each read when asked for (none when nothing was built)
const distFileByPath = import.meta.glob('../../mdx-comp-packages/dist/*/*', { query: '?raw', import: 'default' });

function distPackageListGet() {
  const fileByName = {};
  for (const [filePath, load] of Object.entries(distFileByPath)) {
    const [, name, fileName] = /dist\/([^/]+)\/([^/]+)$/.exec(filePath) || [];
    if (!name) continue;
    (fileByName[name] || (fileByName[name] = {}))[fileName] = load;
  }
  return Object.entries(fileByName).filter(([, files]) => files['manifest.json']).map(([name, files]) => ({ name, files }));
}

async function distLoad() {
  compHostInstall();
  const loadedList = [];
  const factList = [];
  for (const { name, files } of distPackageListGet()) {
    const manifest = JSON.parse(await files['manifest.json']());
    const fileGet = (fileName) => files[fileName]();
    const loaded = await compPackageLoad({ manifest, fileGet });
    compPackageStyleApply(loaded);
    // a file that is not the one published is refused: shown once a package
    let refusal = 'it was loaded (wrong)';
    try {
      await compPackageLoad({ manifest, fileGet: async (fileName) => `${await fileGet(fileName)}${fileName === 'index.js' ? '\n// changed' : ''}` });
    } catch (error) {
      refusal = String(error.message);
    }
    loadedList.push(loaded);
    factList.push({ name, manifest, refusal });
  }
  return { loadedList, factList };
}

export function TestPackageLoaded() {
  const [state, stateSet] = React.useState({ status: 'loading' });
  React.useEffect(() => {
    let isCurrent = true;
    distLoad().then(
      ({ loadedList, factList }) => {
        if (!isCurrent) return;
        stateSet({ status: 'ready', factList, liveConfig: liveConfigBuild(compPackageListMerge(loadedList, optionsOwn)) });
      },
      (error) => { if (isCurrent) stateSet({ status: 'failed', message: String(error?.message || error) }); },
    );
    return () => { isCurrent = false; };
  }, []);
  if (state.status === 'loading') return <div className="tester-message">Loading the packages…</div>;
  if (state.status === 'failed') return <div className="tester-message">The packages could not be loaded: {state.message}</div>;
  if (state.factList.length === 0) {
    return (
      <div className="tester-message">
        No package is built yet. Build them, then reload this page:
        <pre className="tester-code">node code-mirror/mdx-comp-packages/script/package-build.mjs</pre>
      </div>
    );
  }
  return (
    <div className="tester-stack">
      <div className="tester-panel">
        <div className="tester-panel-head">
          <div className="tester-panel-title">Loaded from the build</div>
        </div>
        <div className="tester-panel-body">
          <div className="cmt-package-list">
            {state.factList.map(({ name, manifest, refusal }) => (
              <div className="cmt-package" key={name}>
                <div className="cmt-package-name">{manifest.label} <span className="tester-badge">{manifest.name} {manifest.version}</span></div>
                <div className="cmt-package-says">{manifest.says}</div>
                <div className="cmt-package-fact-list">
                  <div className="cmt-package-fact"><span>Components</span><span>{manifest.compList.map((comp) => comp.name).join(', ')}</span></div>
                  {manifest.fileList.map((file) => (
                    <div className="cmt-package-fact" key={file.name}><span>{file.name} ({file.role})</span><span>{(file.size / 1024).toFixed(1)} KB, sha256 {file.hash.slice(0, 12)}…</span></div>
                  ))}
                  <div className="cmt-package-fact"><span>A changed file</span><span>{refusal}</span></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <LiveBench
        data={{ text: DOC_COMP_PACKAGE, format: 'mdx' }}
        config={{
          liveConfig: state.liveConfig,
          tryList: [
            'This document is drawn by modules loaded as text from mdx-comp-packages/dist, each compared with the sha256 of its manifest, then imported: the code of the packages is not part of this page.',
            'Everything of the test "Linked into the page" holds here too: views, properties, folding, the tiles, the slash menu.',
            'The components share the React of the page: the bar of a callout, its properties panel and its Markdown text are drawn by the editor around a component that came from outside.',
          ],
        }}
      />
    </div>
  );
}
