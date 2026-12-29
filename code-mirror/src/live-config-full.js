// The config an editor in a page is given: the base config (live-config.js)
// with what needs a page to run: the languages of code blocks, the
// JavaScript inside MDX colored, and the built-in components (the math
// components, drawn by React and KaTeX). They are kept out of the base so
// that it loads without them (tests, a reader of the syntax tree).
//
//   isBuiltinCompIncluded   default true: the built-in components (the
//                           formulas, the table, the text panel, the link, the file,
//                           the key-value table, the folder, the text to copy, the
//                           password, the grid, the MDX block, the single line)
//                           and their slash actions
//                           (/math, /grid); a host's component of the same name
//                           replaces one

import { jsxLanguage } from '@codemirror/lang-javascript';
import { languages } from '@codemirror/language-data';
import { liveConfigBuild as liveConfigBaseBuild, syntaxMdxBuild } from './live-config.js';
import { featureListNormalize } from './core/feature.js';
import { mathCompByName } from './builtin/math/math-comp.js';
import { mathSlashAction } from './builtin/math/math-form.js';
import { tableCompByName } from './builtin/table/table-comp.js';
import { labelCompByName } from './builtin/label/label-comp.js';
import { fileCompByName } from './builtin/file/file-comp.js';
import { keyValueCompByName } from './builtin/key-value/key-value-comp.js';
import { folderCompByName } from './builtin/folder/folder-comp.js';
import { copyValueCompByName } from './builtin/copy-value/copy-value-comp.js';
import { gridCompByName } from './builtin/grid/grid-comp.js';
import { gridSlashAction } from './builtin/grid/grid-options.js';
import { mdxDocCompByName } from './builtin/mdx-doc/mdx-doc-comp.js';
import { mdxBlockSlashAction } from './builtin/mdx-doc/mdx-doc-options.js';
import { singleLineCompByName } from './builtin/single-line/single-line-comp.js';
import { singleLineSlashAction } from './builtin/single-line/single-line-options.js';

// the table is a component here: edited as a table, never as its text. The
// text panel and the link: shown as a label in the line, or expanded. A file:
// shown as a label or an icon (the compact views, comp/compact-view.js). A
// key-value table and a folder, both written in one line (comp/line-element.js).
// A text to copy and a password: labels with a button that copies them.
// A grid: pictures and lines of text in cells near square.
// An MDX block: a document of its own in the document. A single line: one line of
// text as a thing of its own.
export const builtinCompByName = Object.freeze({ ...mathCompByName, ...tableCompByName, ...labelCompByName, ...fileCompByName, ...keyValueCompByName, ...folderCompByName, ...copyValueCompByName, ...gridCompByName, ...mdxDocCompByName, ...singleLineCompByName });

export function liveConfigBuild(options = {}) {
  const { isBuiltinCompIncluded = true, ...rest } = options;
  return liveConfigBaseBuild({
    codeLanguageList: languages,
    ...rest,
    compByName: { ...(isBuiltinCompIncluded ? builtinCompByName : {}), ...(rest.compByName || {}) },
    // in the menu: the built-in ones, those of the host's features (featureList), the host's own
    slashActionList: [...(isBuiltinCompIncluded ? [mathSlashAction, gridSlashAction, mdxBlockSlashAction, singleLineSlashAction] : []), ...featureListNormalize(rest.featureList).flatMap((feature) => feature.slashActionList), ...(rest.slashActionList || [])],
    syntaxList: [syntaxMdxBuild({ jsParser: jsxLanguage.parser }), ...(rest.syntaxList || [])],
  });
}
