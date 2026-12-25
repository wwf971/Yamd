// What a component of a package may use of the editor: the one module a
// package imports of it. Design: code-mirror/doc/comp-package.md#what-a-component-may-use
//
//   import { compDefine, compPropRead, useAssetUrl } from '…/src/comp-package/comp-api.js';
//
// A package linked into a page imports this file as it is. A published
// package does not carry it: its build replaces this import by the host
// bridge of the page that loads it (comp-host.js), so the names here are a
// contract: COMP_API_NAME_LIST of comp-api-name.js lists them, and a name is
// added there, never taken away or changed, with a new COMP_HOST_API_VERSION.

export { compDefine, compViewGet, compPropRead } from '../comp/comp-define.js';
export { slashActionDefine, slashEffect, slashItemMatchList } from '../slash/slash-grammar.js';
export { useCompBarSlot } from '../comp/CompFrame.jsx';
export { SourceField } from '../comp/SourceField.jsx';
export { FloatPanel } from '../comp/FloatPanel.js';
export { useAssetUrl, assetUrlResolve } from '../comp/asset-url.js';
// the compact views every thing shares (since version 2 of the host bridge)
export { CompactLabel, CompactIcon, CompactPanel, CompactButton, FileMark, COMPACT_MARK } from '../comp/CompactView.js';
export { VIEW_DEF, compactViewIs, fileKindOf, fileSizeText, fileNameOf } from '../comp/compact-view.js';
// components that hold things written in one line, dragged into them and out of them (since version 3)
export { LineField } from '../comp/LineField.jsx';
export { useHoldZone } from '../drag/hold.js';
export { lineElementListRead, lineElementWrite, lineTextSafe, lineTextPlainIs, lineTextWordsGet } from '../comp/line-element.js';
export { langTextOf } from '../comp/LangText.js';
