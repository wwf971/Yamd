// The live editor of Markdown and MDX text on CodeMirror 6.
// Start from code-mirror/doc/README.md.

export { LiveEditor, LiveView } from './LiveEditor.jsx';
export { liveConfigBuild } from './live-config-full.js';
export {
  kindListDefault, syntaxListDefault, syntaxGfm, syntaxHighlight, syntaxUnderline, syntaxMath, syntaxWikiLink, syntaxFrontmatter, syntaxMdxBuild,
} from './live-config.js';
export { syntaxDefine, liveConfigGet } from './core/config.js';
export { kindDefine, part, KIND_LAYER_BLOCK, KIND_LAYER_INLINE, REVEAL_NEVER, REVEAL_CARET, REVEAL_LINE, REVEAL_SOURCE } from './core/kind.js';
export { kindMarkedBuild } from './kind/kind-inline.js';
// what a kind of a host needs to draw a unit of its own, as the editor draws a table
// (doc/kind.md#a-unit-of-a-hosts-own): a widget in place of whole lines at its place in lists and
// quotes, the source of a unit opened in the room it took, the lines of a block, where a line stands
export { blockPartBuild, unitSourceOpen, lineListGet, placeStyleGet } from './kind/kind-util.js';
export { hiddenWidgetGet } from './kind/kind-block.js';
export { modeDefine, modeListDefault, docPropSet, docPropGet, DOC_FORMAT_MD, DOC_FORMAT_MDX, DOC_MODE_EDIT, DOC_MODE_VIEW, DOC_MODE_SOURCE } from './core/doc-prop.js';
export { liveBlockThingListGet } from './core/draw.js';

// components (doc/mdx.md, doc/comp-package.md)
export { compDefine, compViewGet, compPropRead, COMP_EDIT_SOURCE, COMP_VIEW_PROP } from './comp/comp-define.js';
export { useCompBarSlot } from './comp/CompFrame.jsx';
export { SourceField } from './comp/SourceField.jsx';
export { FloatPanel } from './comp/FloatPanel.js';
export { useAssetUrl, assetUrlResolve } from './comp/asset-url.js';

// packages of components: linked into a page, or published and loaded (doc/comp-package.md)
export { compHostInstall } from './comp-package/comp-host.js';
export { compPackageLoad, compPackageLinkedGet, compPackageListMerge, compPackageStyleApply, sha256HexGet } from './comp-package/comp-package-load.js';
export { compManifestProblemList, compListDescribe } from './comp-package/comp-manifest.js';
export { COMP_HOST_API_VERSION, COMP_PACKAGE_FORMAT_VERSION } from './comp-package/comp-api-name.js';

// the slash menu, direct triggers and lists that arrive later (doc/slash.md)
export { slashActionDefine, slashEffect, slashItemMatchList } from './slash/slash-grammar.js';

// the properties a document starts with (doc/kind.md#frontmatter)
export { frontmatterRead, frontmatterDataRead } from './syntax/syntax-frontmatter.js';
export { FRONTMATTER_VIEW_BLOCK, FRONTMATTER_VIEW_HIDDEN } from './kind/kind-frontmatter.js';

// pictures: their display options, a picture on its way while a host uploads it (src/builtin/picture/picture.md)
export { pictureAltRead, pictureAltWrite, PICTURE_ALIGN_LIST } from './builtin/picture/picture-alt.js';
export { pictureUploadBegin, pictureUploadEnd, pictureUploadFail } from './builtin/picture/picture-upload.js';

// the code block and its views (src/builtin/code/code.md)
export { codeViewList, CODE_VIEW_CARD, CODE_VIEW_PLAIN, CODE_VIEW_ICON } from './builtin/code/CodeLabel.js';
export { fenceInfoRead, fenceInfoWrite } from './kind/kind-util.js';

// text typed and not saved yet, kept in the browser (doc/README.md#drafts)
export { draftKeeperCreate, draftStorageMemoryCreate, draftStorageLocalCreate, draftStorageIndexedCreate } from './draft/draft-keeper.js';
