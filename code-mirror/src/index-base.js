// What a host builds its own parts of the editor with, where no page is there: a feature
// (core/feature.js), an extension of the editor, and their tests in node. Nothing here loads
// React, a stylesheet or the languages of code blocks, so it loads in node as it is.
// index.js gives all of it too, beside what needs a page (the editor's component, the built-in
// components): a host imports from there in a page, from here in a test.
// Design: code-mirror/doc/README.md#features

// THE CODEMIRROR THE EDITOR RUNS ON. An extension of a host is built with these and never with a
// copy of its own: a state field, a facet or a plugin of another copy of CodeMirror is no part of
// this editor.
export { EditorSelection, EditorState, Facet, Prec, StateEffect, StateField } from '@codemirror/state';
export { EditorView, ViewPlugin, keymap } from '@codemirror/view';
export { ensureSyntaxTree, syntaxTree } from '@codemirror/language';

// the config without what needs a page (live-config.js), read from the state of an editor
export { liveConfigBuild } from './live-config.js';
export { liveConfigGet, liveEventEmit, editorExtensionOf } from './core/config.js';
export { liveExtensionBuild } from './core/extension.js';
export { liveFocusSet } from './core/doc-prop.js';

// a feature: a part of the editor a host adds whole by its config; what one offers in the bar of
// a block and on a thing alone in a box
export { featureDefine, featureDataGet } from './core/feature.js';
export { compToolFacet, compToolListGet, compToolRun } from './comp/comp-tool.js';
export { boxToolListGet } from './comp/box-tool.js';

// components: how one is defined, its views, the compact views every thing shares
export { compDefine, compViewGet, compWideIs } from './comp/comp-define.js';
export { VIEW_LABEL, VIEW_ICON, VIEW_DEF, compactViewIs } from './comp/compact-view.js';
export { TEXT_PLACE_BOX } from './core/text-place.js';

// the things of a document as they are drawn; the component at a position; a block put in the
// place of a range, on lines of its own at its place in a list; a tag written
export { liveBlockThingListGet } from './core/draw.js';
// what a feature's things are drawn by beyond the text: when it changes, the document is drawn again (core/draw.js)
export { liveDrawDependFacet } from './core/draw.js';
export { compThingFindAt } from './kind/kind-comp.js';
export { blockInsertGet } from './list/list-command.js';
export { jsxPropsRead, jsxTagScan, jsxTagWrite } from './syntax/jsx-scan.js';

// a document that is one thing (doc/one-unit.md)
export { liveOneUnitExtension, liveOneUnitFacet, oneUnitRangeGet, oneUnitTextRangeGet, oneUnitSideGet } from './core/one-unit.js';

// slash actions
export { slashActionDefine, slashEffect } from './slash/slash-grammar.js';

// what the built-in things are written as, for a config of a test that names them
export { tableForm } from './builtin/table/table-form.js';
export { MDX_BLOCK, MDX_DOC, mdxBlockOptions, mdxDocOptions, mdxDocTextRead, mdxDocTextTitleShown, mdxDocTitleShownIs } from './builtin/mdx-doc/mdx-doc-options.js';
export { SINGLE_LINE, singleLineOptions, singleLineTextBuild, singleLineTextRead } from './builtin/single-line/single-line-options.js';

// a state of the editor for a test: a text, its format and mode, a config (test-util.js)
export { testStateBuild } from './test-util.js';
