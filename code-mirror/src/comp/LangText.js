import { createContext, createElement as h, useContext } from 'react';
import { textLangRunListGet } from '../core/text-lang.js';

// A text a component draws itself (a name, a plain cell), its runs of
// Chinese, Japanese and Korean each in the fonts of its language, as the text
// of a document is (core/text-lang-draw.js). Design: code-mirror/doc/text-lang.md
//
//   langTextOf(text, langNear) -> the text as it is where it needs nothing, else its pieces
//       langNear   what is around it (config.langNear): for a run that says nothing
//
//
// A part drawn inside a component (its label, its panel, a field for its name)
// is not told: it asks for what is around the component by useLangNear().
//
// Written without JSX, so that the kinds using it load in node.
export const LangNearContext = createContext('');
export const useLangNear = () => useContext(LangNearContext);

export function langTextOf(text, langNear = '') {
  if (typeof text !== 'string') return text;
  const runList = textLangRunListGet(text, langNear);
  if (runList.length === 0) return text;
  const list = [];
  let at = 0;
  for (const run of runList) {
    if (run.from > at) list.push(text.slice(at, run.from));
    list.push(h('span', { key: run.from, className: 'lv-lang', lang: run.lang }, text.slice(run.from, run.to)));
    at = run.to;
  }
  if (at < text.length) list.push(text.slice(at));
  return list;
}
