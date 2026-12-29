// The live editor of Markdown and MDX text on CodeMirror 6.
// Start from code-mirror/doc/README.md.

export { LiveEditor, LiveView } from './LiveEditor.jsx';
export { liveConfigBuild } from './live-config-full.js';
export {
  kindListDefault, syntaxListDefault, syntaxGfm, syntaxHighlight, syntaxUnderline, syntaxMath, syntaxWikiLink, syntaxFrontmatter, syntaxMdxBuild,
} from './live-config.js';
export { syntaxDefine, liveConfigGet, liveEventEmit } from './core/config.js';
export { kindDefine, part, KIND_LAYER_BLOCK, KIND_LAYER_INLINE, REVEAL_NEVER, REVEAL_CARET, REVEAL_LINE, REVEAL_SOURCE } from './core/kind.js';
// where a text stands when it is one line in a component, and whether a thing is alone in a box there: what a kind
// of a host draws then may fill the box, as the editor's own link does (core/text-place.js)
export { TEXT_PLACE_LINE, TEXT_PLACE_BOX, textPlaceGet, boxAloneIs } from './core/text-place.js';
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
export { SourceField } from './comp/SourceField.js';
export { LineField } from './comp/LineField.jsx';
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

// what a component written in one line keeps between its tags (doc/mdx.md#a-component-holding-things-in-one-line)
export { lineElementListRead, lineElementWrite, lineTextSafe, lineTextPlainIs, lineTextWordsGet } from './comp/line-element.js';
// things dragged into a component, out of it and inside it (doc/drag.md)
export { useHoldZone } from './drag/hold.js';
// files a host hands over, as those pasted or dropped are taken (LiveEditor config.fileTake, doc/file-take.md)
export { filesTake, fileTextGet } from './file-take/file-take.js';
// a picture that arrived when no editor of its text is there any more: its address put into the text (doc/file-take.md)
export { pictureAddressPut } from './file-take/picture-place.js';
// what a host puts at the caret from outside the text: the caret first moved off the marks that begin a line
export { caretTextPlaceSet } from './core/caret.js';
// a press in the empty room a host has under the editor: the caret on the last line, over the press
export { caretBelowPut } from './core/press-below.js';
// the marks of the entries of a link in the right-click menu, for a host's link of its own (menuGet of a widget)
export { MENU_ICON } from './menu/link-menu.js';
export { textCopy } from './comp/CopyButton.js';
// the language of a text of Chinese, Japanese or Korean (doc/text-lang.md)
export { textLangOf, textLangRunListGet, langOfReader, LANG_JA, LANG_ZH_HANS, LANG_ZH_HANT, LANG_KO } from './core/text-lang.js';
export { langTextOf } from './comp/LangText.js';

// pictures: their display options, a picture on its way while the host takes it (src/builtin/picture/picture.md)
export { pictureAltRead, pictureAltWrite, PICTURE_ALIGN_LIST, PICTURE_VIEW_FULL, pictureViewList } from './builtin/picture/picture-alt.js';
export { picturePendingBegin, picturePendingEnd, picturePendingFail, filePendingBegin, filePendingEnd, filePendingFail } from './builtin/picture/picture-pending.js';
// the compact views every thing shares: a label, an icon (comp/compact-view.js); the file
export { VIEW_LABEL, VIEW_ICON, VIEW_DEF, compactViewIs, fileKindOf, fileSizeText, fileNameOf, fileFactTextOf } from './comp/compact-view.js';
export { CompactLabel, CompactIcon, CompactPanel, CompactButton, FileMark, COMPACT_MARK } from './comp/CompactView.js';
// Display: the views of a thing in one button (a head of a panel, a bar of a host's own)
export { ViewMenu } from './comp/ViewMenu.js';
export { FILE_LINK, fileLinkTextBuild } from './builtin/file/file-options.js';
// the MDX block written in one line, where a fenced block cannot stand: its tag for a text (src/builtin/mdx-doc/mdx-doc.md#written-in-one-line)
export { MDX_BLOCK, mdxBlockTextBuild, mdxBlockTextRead } from './builtin/mdx-doc/mdx-doc-options.js';
// the MDX block of a text that is one, and its title line shown or not (src/builtin/mdx-doc/mdx-doc.md#its-title)
export { mdxDocTextRead, mdxDocTextTitleShown, mdxDocTitleShownIs } from './builtin/mdx-doc/mdx-doc-form.js';
// one line of text as a thing of its own (src/builtin/single-line/single-line.md)
export { SINGLE_LINE, singleLineTextBuild, singleLineTextRead } from './builtin/single-line/single-line-options.js';

// WHAT A HOST BUILDS PARTS OF ITS OWN WITH (index-base.js: everything there loads without a page, so a
// host's tests in node import it from there): features, parts of the editor a host adds whole by its
// config (liveConfigBuild({ featureList }): doc/README.md#features), what one offers in the bar of a block
// and on a thing alone in a box, a document held to one thing (doc/one-unit.md), the CodeMirror the
// editor runs on. The editor names no feature: what one means is its host's.
export * from './index-base.js';
// the menu of a right click, for a part of a host that opens one of its own
export { ContextMenu } from './menu/ContextMenu.jsx';

// the code block and its views (src/builtin/code/code.md)
export { codeViewList, CODE_VIEW_CARD, CODE_VIEW_PLAIN, CODE_VIEW_LABEL, CODE_VIEW_ICON } from './builtin/code/CodeLabel.js';
export { fenceInfoRead, fenceInfoWrite } from './kind/kind-util.js';

// text typed and not saved yet, kept in the browser (doc/README.md#drafts)
export { draftKeeperCreate, draftStorageMemoryCreate, draftStorageLocalCreate, draftStorageIndexedCreate } from './draft/draft-keeper.js';
