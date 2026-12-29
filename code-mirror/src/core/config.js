// The config of a live editor: what is parsed as what, how each parsed
// thing is drawn, in which modes, with which components.
// Design: code-mirror/doc/README.md#the-config
//
// A config is built once (liveConfigBuild of ../live-config.js adds the
// defaults) and handed to the editor; everything that reads the text or
// draws it reads the config from the state of the editor (liveConfigGet).

import { Facet } from '@codemirror/state';
import { kindIndexBuild } from './kind.js';
import { featureListNormalize } from './feature.js';
import { modeListDefault } from './doc-prop.js';

// a syntax: an extension of the Markdown parser, for some formats
//   name               a word for it ('gfm', 'math', 'mdx')
//   formatList         the document formats it reads; absent: every format
//   extension          a MarkdownConfig of @lezer/markdown (or a list of them)
//   compositeNodeList  its block nodes that hold blocks (a JSX element holds
//                      paragraphs and lists), so the blocks inside are read
//   reparseKeyGet(doc) optional, for a syntax that reads the start of a text by
//                      what stands further down (a block of properties is one
//                      only once its closing line is there). the parser keeps
//                      what it read of a part of the text that did not change,
//                      so such a start would stay as it was read: when the key
//                      this answers (a text) changes, the document is parsed anew
//   editorExtension    optional: CodeMirror extensions an editor reading this
//                      syntax needs (a key of its own)
//
// WHAT A THING OF THE CONFIG ADDS TO THE EDITOR: a syntax, a kind (core/kind.js), a component
// (comp/comp-define.js) and a feature (core/feature.js) may each bring CodeMirror extensions
// of their own, as editorExtension: its keys, its state, its entry of the right-click menu. So
// the editor is put together from its config alone (core/extension.js), and names none of the
// things it is given. editorExtension is the extensions, or a function answering them (for one
// defined before what it brings, in the same file): read with editorExtensionOf.
export function syntaxDefine(options) {
  const name = String(options?.name || '').trim();
  if (!name) throw new Error('syntaxDefine: a syntax needs a name');
  return Object.freeze({
    name,
    formatList: Array.isArray(options.formatList) ? options.formatList.map(String) : undefined,
    extension: options.extension,
    compositeNodeList: Array.isArray(options.compositeNodeList) ? options.compositeNodeList.map(String) : [],
    reparseKeyGet: typeof options.reparseKeyGet === 'function' ? options.reparseKeyGet : undefined,
    editorExtension: options.editorExtension || [],
  });
}

// the block nodes of plain Markdown that hold blocks
const COMPOSITE_NODE_LIST_BASE = ['Document', 'Blockquote', 'BulletList', 'OrderedList', 'ListItem'];

// the parts of a config brought into the forms the editor reads:
//   syntaxList, kindList, modeList, compByName   as given
//   kindByNode    { block: { NodeName: [kind, …] }, inline: { … } }
//   kindByName, modeByName
//   compositeNodeSet
//   syntaxListOf(format)
//   featureList, featureByName   the features of the host (feature.js), each name once
//   boxToolList   what the features offer on a thing alone in a box (comp/box-tool.js)
//   boxModeList   what the features add to the things an empty box is offered to hold (builtin/grid/grid-cell-mode.js)
export function liveConfigNormalize(options = {}) {
  // a syntax given again under a name replaces the earlier one
  const syntaxByName = new Map();
  for (const syntax of options.syntaxList || []) syntaxByName.set(syntax.name, syntax);
  const syntaxList = [...syntaxByName.values()];
  const kindList = options.kindList || [];
  const modeList = options.modeList && options.modeList.length > 0 ? options.modeList : modeListDefault;
  const modeByName = {};
  for (const mode of modeList) modeByName[mode.name] = mode;
  const featureList = featureListNormalize(options.featureList);
  const featureByName = {};
  for (const feature of featureList) featureByName[feature.name] = feature;
  const compositeNodeSet = new Set(COMPOSITE_NODE_LIST_BASE);
  for (const syntax of syntaxList) for (const nodeName of syntax.compositeNodeList) compositeNodeSet.add(nodeName);
  return Object.freeze({
    ...options,
    syntaxList,
    kindList,
    modeList,
    modeByName,
    ...kindIndexBuild(kindList),
    compositeNodeSet,
    compByName: options.compByName || {},
    featureList,
    featureByName,
    boxToolList: featureList.flatMap((feature) => feature.boxToolList),
    boxModeList: featureList.flatMap((feature) => feature.boxModeList || []),
    syntaxListOf: (format) => syntaxList.filter((syntax) => !syntax.formatList || syntax.formatList.includes(format)),
  });
}

// what a thing of the config adds to the editor (above): [] when it adds nothing
export function editorExtensionOf(one) {
  const extension = one?.editorExtension;
  return (typeof extension === 'function' ? extension() : extension) || [];
}

const liveConfigEmpty = liveConfigNormalize();

export const liveConfigFacet = Facet.define({ combine: (valueList) => valueList[0] || liveConfigEmpty });

export function liveConfigGet(state) {
  return state.facet(liveConfigFacet);
}

// what the editor reports to its host: onEvent(eventType, eventData)
export const liveEventFacet = Facet.define({ combine: (valueList) => valueList[0] || null });

export function liveEventEmit(state, eventType, eventData) {
  const onEvent = state.facet(liveEventFacet);
  return onEvent ? onEvent(eventType, eventData) : undefined;
}
