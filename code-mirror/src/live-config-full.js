// The config an editor in a page is given: the base config (live-config.js)
// with what needs a page to run: the languages of code blocks, the
// JavaScript inside MDX colored, and the built-in components (the math
// components, drawn by React and KaTeX). They are kept out of the base so
// that it loads without them (tests, a reader of the syntax tree).
//
//   isBuiltinCompIncluded   default true: the built-in components (the
//                           formulas, the table) and their slash actions
//                           (/math); a host's component of the same name
//                           replaces one

import { jsxLanguage } from '@codemirror/lang-javascript';
import { languages } from '@codemirror/language-data';
import { liveConfigBuild as liveConfigBaseBuild, syntaxMdxBuild } from './live-config.js';
import { mathCompByName } from './builtin/math/math-comp.js';
import { mathSlashAction } from './builtin/math/math-form.js';
import { tableCompByName } from './builtin/table/table-comp.js';

// the table is a component here: edited as a table, never as its text
export const builtinCompByName = Object.freeze({ ...mathCompByName, ...tableCompByName });

export function liveConfigBuild(options = {}) {
  const { isBuiltinCompIncluded = true, ...rest } = options;
  return liveConfigBaseBuild({
    codeLanguageList: languages,
    ...rest,
    compByName: { ...(isBuiltinCompIncluded ? builtinCompByName : {}), ...(rest.compByName || {}) },
    slashActionList: [...(isBuiltinCompIncluded ? [mathSlashAction] : []), ...(rest.slashActionList || [])],
    syntaxList: [syntaxMdxBuild({ jsParser: jsxLanguage.parser }), ...(rest.syntaxList || [])],
  });
}
