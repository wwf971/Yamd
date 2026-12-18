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
