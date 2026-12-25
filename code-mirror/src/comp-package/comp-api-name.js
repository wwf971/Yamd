// The names a published package of components and the page that loads it
// agree on. Design: code-mirror/doc/comp-package.md#a-published-package
//
// A published package is one module that does not carry React or the
// editor: it takes them from the host bridge, an object the page puts at one
// known place before it loads any package. So every component of a page,
// wherever it comes from, shares one React and one editor.

// where the host bridge is: globalThis[COMP_HOST_KEY]
export const COMP_HOST_KEY = Symbol.for('live-editor.comp-host');

// the version of what the bridge offers. it grows when something is added;
// a package says the version it was built against (manifest.hostApiVersion),
// and a page loads a package built against its own version or an older one
// 2: the compact views (CompactLabel, CompactIcon, CompactPanel, CompactButton, FileMark,
// COMPACT_MARK, VIEW_DEF, compactViewIs, fileKindOf, fileSizeText, fileNameOf)
// 3: components that hold things written in one line (LineField, useHoldZone, lineElementListRead,
// lineElementWrite, lineTextSafe, lineTextPlainIs, lineTextWordsGet, langTextOf; compDefine hold, isNewEdited)
export const COMP_HOST_API_VERSION = 3;

// the version of the format of a manifest
export const COMP_PACKAGE_FORMAT_VERSION = 1;

// what a component may use of the editor (comp-api.js exports exactly these)
export const COMP_API_NAME_LIST = Object.freeze([
  'compDefine', 'compViewGet', 'compPropRead',
  'slashActionDefine', 'slashEffect', 'slashItemMatchList',
  'useCompBarSlot', 'SourceField', 'FloatPanel',
  'useAssetUrl', 'assetUrlResolve',
  'CompactLabel', 'CompactIcon', 'CompactPanel', 'CompactButton', 'FileMark', 'COMPACT_MARK',
  'VIEW_DEF', 'compactViewIs', 'fileKindOf', 'fileSizeText', 'fileNameOf',
  'LineField', 'useHoldZone', 'lineElementListRead', 'lineElementWrite', 'lineTextSafe', 'lineTextPlainIs', 'lineTextWordsGet', 'langTextOf',
]);

// the modules a published package takes from the bridge instead of carrying them
export const COMP_HOST_MODULE_LIST = Object.freeze(['react', 'react/jsx-runtime', 'react-dom']);
