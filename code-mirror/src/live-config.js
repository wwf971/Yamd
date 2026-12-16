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
//     slashActionList,       slash actions beside the default ones (/code, /table) and those of
//                            the components; isSlashActionDefaultIncluded: false leaves them out
//     isSlashEnabled,        default true
//     slashFormatList,       the document formats the slash menu opens in; default: every format
//     assetUrlGet(src),      the address of a picture a document names
//     codeLanguageList,      languages of code blocks (LanguageDescription of
//                            @codemirror/language); default: none, the editor's
//                            component adds the usual ones
//   })

import { Autolink, Strikethrough, Table } from '@lezer/markdown';
import { liveConfigNormalize, syntaxDefine } from './core/config.js';
import { DOC_FORMAT_MDX, modeListDefault } from './core/doc-prop.js';
import { highlightSyntax, mathSyntax, taskListSyntax, underlineSyntax, wikiLinkSyntax } from './syntax/syntax-md.js';
import { mdxSyntaxBuild } from './syntax/syntax-mdx.js';
import { kindListInline } from './kind/kind-inline.js';
import { kindListBlock } from './kind/kind-block.js';
import { kindListList } from './kind/kind-list.js';
import { kindListMath } from './builtin/math/math-kind.js';
import { kindCode } from './builtin/code/code-kind.js';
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
export const kindListDefault = Object.freeze([...kindListInline, ...kindListBlock, kindCode, ...kindListList, ...kindListMath, ...kindListComp]);

// the slash actions of the built-in things: /code, /table (a GFM table:
// drawn by the kind table, or by the table component where it is in the config)
export const slashActionListDefault = Object.freeze([codeSlashAction, tableSlashAction]);

export function liveConfigBuild(options = {}) {
  const {
    syntaxList = [], kindList = [], modeList, slashActionList = [], compByName = {},
    isSyntaxDefaultIncluded = true, isKindDefaultIncluded = true, isSlashActionDefaultIncluded = true,
    ...rest
  } = options;
  return liveConfigNormalize({
    isSlashEnabled: true,
    ...rest,
    compByName,
    syntaxList: [...(isSyntaxDefaultIncluded ? syntaxListDefault : []), ...syntaxList],
    // the kinds of the components written in a Markdown form of their own come
    // last: they are asked first for their nodes ("$…$" drawn by a component)
    kindList: [...(isKindDefaultIncluded ? kindListDefault : []), ...kindList, ...compFormKindListBuild(compByName)],
    slashActionList: [...(isSlashActionDefaultIncluded ? slashActionListDefault : []), ...slashActionList],
    modeList: modeList && modeList.length > 0 ? modeList : modeListDefault,
  });
}
