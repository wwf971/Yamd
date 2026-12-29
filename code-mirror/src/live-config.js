// The config of a live editor with the defaults in it: the syntaxes and
// kinds this version brings. A host builds its config from here, adding,
// replacing or leaving out. Design: code-mirror/doc/README.md#the-config
//
//   liveConfigBuild({
//     syntaxList,            syntaxes beside (or, isSyntaxDefaultIncluded: false, instead of) the default ones
//     kindList,              kinds beside (or, isKindDefaultIncluded: false, instead of) the default ones;
//                            a kind of the name of a default one replaces it
//     modeList,              the document modes; default: edit, view, source
//     compByName,            the components of documents, by tag name (compDefine)
//     slashActionList,       slash actions beside the default ones (/code, /image, /table) and those of
//                            the components; isSlashActionDefaultIncluded: false leaves them out
//     isSlashEnabled,        default true
//     slashFormatList,       the document formats the slash menu opens in; default: every format
//     assetUrlGet(src),      the address of a picture a document names
//     pictureRemoveConfirm({ src, alt }) -> Promise<boolean>
//                            asked before a picture is taken away by its bar; absent: the
//                            editor asks itself (builtin/picture/picture.md)
//     hostFile,              { isOf(src), NameComp, MenuComp, boxOpen }: the name and the menu of the files the
//                            host keeps, where the editor draws one (comp/host-file.js)
//     featureList,           the features of the host (core/feature.js featureDefine): parts of the
//                            editor that are not of its core, each bringing its components, its
//                            slash actions and what it adds to the editor; default: none
//     frontmatterView,       how a block of properties (syntaxFrontmatter) is shown where
//                            the document is only read: 'block' (default: its lines) or
//                            'hidden' (a host showing properties in a place of its own)
//     listIndentMode,        how Tab moves an item a level in: 'item' (default: the item
//                            alone, the items it holds staying where they were) or
//                            'subtree' (with all it holds); Shift + Tab always moves all
//     pictureManyMode,       where several pictures given at once (pasted, dropped, handed
//                            over) go: 'grid' (default: into a grid made for them at the
//                            caret) or 'line' (one after another); file-take/file-take.js
//     fileManyTake,          fileManyTake(fileList, { isPasted }): several files given at once to
//                            the text may be taken together by the host, asked first: it answers
//                            { text } (what is written for all of them), { isDropped: true }, or
//                            nothing (each is taken by itself); file-take/file-take.js
//     folderTake,            folderTake({ name, itemList: [{ file, path }] }): a folder of the computer
//                            given whole is taken by the host as one thing: it answers { text },
//                            what is written for it; absent: no folder is offered; file-take/file-take.js
//     codeLanguageList,      languages of code blocks (LanguageDescription of
//                            @codemirror/language); default: none, the editor's
//                            component adds the usual ones
//   })

import { Autolink, Strikethrough, Table } from '@lezer/markdown';
import { liveConfigNormalize, syntaxDefine } from './core/config.js';
import { featureListNormalize } from './core/feature.js';
import { DOC_FORMAT_MDX, modeListDefault } from './core/doc-prop.js';
import { highlightSyntax, mathSyntax, taskListSyntax, underlineSyntax, wikiLinkSyntax } from './syntax/syntax-md.js';
import { mdxSyntaxBuild } from './syntax/syntax-mdx.js';
import { frontmatterDocIs, frontmatterSyntax } from './syntax/syntax-frontmatter.js';
import { frontmatterExtension, kindFrontmatter } from './kind/kind-frontmatter.js';
import { kindLineBreak, kindListInline } from './kind/kind-inline.js';
import { kindListBlock } from './kind/kind-block.js';
import { kindListList } from './kind/kind-list.js';
import { kindListMath } from './builtin/math/math-kind.js';
import { kindCode } from './builtin/code/code-kind.js';
import { pictureSlashAction } from './builtin/picture/picture-slash.js';
import { kindPicture } from './builtin/picture/picture-kind.js';
import { compFormKindListBuild, kindListComp } from './kind/kind-comp.js';
import { codeSlashAction } from './builtin/code/code-slash.js';
import { tableSlashAction } from './builtin/table/table-form.js';

// the syntaxes a host may pick from by name
// GFM, its task list replaced by one that reads a box with no text yet
export const syntaxGfm = syntaxDefine({ name: 'gfm', extension: [Table, taskListSyntax, Strikethrough, Autolink] });
export const syntaxHighlight = syntaxDefine({ name: 'highlight', extension: highlightSyntax });
export const syntaxUnderline = syntaxDefine({ name: 'underline', extension: underlineSyntax });
export const syntaxMath = syntaxDefine({ name: 'math', extension: mathSyntax });
export const syntaxWikiLink = syntaxDefine({ name: 'wikiLink', extension: wikiLinkSyntax });
// the block of properties a document starts with (not on by default). it is
// one only once its closing line is there, so the document is parsed anew
// when that changes
export const syntaxFrontmatter = syntaxDefine({
  name: 'frontmatter',
  extension: frontmatterSyntax,
  reparseKeyGet: (doc) => (frontmatterDocIs(doc) ? 'closed' : ''),
  editorExtension: frontmatterExtension,
});

// MDX: read in .mdx documents only
//   jsParser   optional, colors the JavaScript inside (syntax-mdx.js)
export function syntaxMdxBuild({ jsParser } = {}) {
  return syntaxDefine({
    name: 'mdx',
    formatList: [DOC_FORMAT_MDX],
    extension: mdxSyntaxBuild({ jsParser }),
    compositeNodeList: ['JsxBlock'],
  });
}

// underline before MDX, whose tags in a line would read <u> as an element
export const syntaxListDefault = Object.freeze([syntaxGfm, syntaxHighlight, syntaxUnderline, syntaxMath, syntaxMdxBuild()]);

// the order matters where two kinds read one node: a later kind is asked first
export const kindListDefault = Object.freeze([...kindListInline, kindPicture, ...kindListBlock, kindFrontmatter, kindCode, ...kindListList, ...kindListMath, ...kindListComp, kindLineBreak]);

// the slash actions of the built-in things: /code, /image, /table (a GFM table:
// drawn by the kind table, or by the table component where it is in the config)
export const slashActionListDefault = Object.freeze([codeSlashAction, pictureSlashAction, tableSlashAction]);

export function liveConfigBuild(options = {}) {
  const {
    syntaxList = [], kindList = [], modeList, slashActionList = [], compByName: compByNameGiven = {},
    isSyntaxDefaultIncluded = true, isKindDefaultIncluded = true, isSlashActionDefaultIncluded = true,
    ...rest
  } = options;
  // what the features bring: their components and their slash actions. One the host gives under
  // the same name replaces a feature's
  const featureList = featureListNormalize(rest.featureList);
  const slashNameSet = new Set(slashActionList.map((action) => action.name));
  const compByName = { ...Object.assign({}, ...featureList.map((feature) => feature.compByName)), ...compByNameGiven };
  return liveConfigNormalize({
    isSlashEnabled: true,
    ...rest,
    featureList,
    compByName,
    syntaxList: [...(isSyntaxDefaultIncluded ? syntaxListDefault : []), ...syntaxList],
    // the kinds of the components written in a Markdown form of their own come
    // last: they are asked first for their nodes ("$…$" drawn by a component)
    kindList: [...(isKindDefaultIncluded ? kindListDefault : []), ...kindList, ...compFormKindListBuild(compByName)],
    slashActionList: [...(isSlashActionDefaultIncluded ? slashActionListDefault : []), ...slashActionList, ...featureList.flatMap((feature) => feature.slashActionList).filter((action) => !slashNameSet.has(action.name))],
    modeList: modeList && modeList.length > 0 ? modeList : modeListDefault,
  });
}
