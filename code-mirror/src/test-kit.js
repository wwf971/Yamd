// The bench of the test page, for a host that checks a part of its own in a page (a feature it adds
// to the editor) with the runner of the editor's browser checks (test/ui/check-ui.mjs):
//
//   <LiveBench data={{ text, format }} config={{ liveConfig, tryList }} />
//
// one document in a live editor, with its source beside it and its mode switched, the editor
// reachable as window.cmtView. testOptions: what the test page gives liveConfigBuild (its demo
// components, its pictures), to which a host adds its own.

import './test/test-cm.css';
import '../../tester/test-kit.css';

export { LiveBench } from './test/LiveBench.jsx';
export { testOptions } from './test/test-config.js';
// what takes the files given to the editor of the bench, a moment later
export { testFileTake } from './test/test-asset.js';
