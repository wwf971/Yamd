// A document of one line: what a field of a component is edited as (a cell
// of a table, the text of a text panel). Design: code-mirror/doc/mdx.md#a-field-of-one-line
//
// Its text never takes a line break: one typed or pasted is written as a
// space (liveOneLineExtension), or as the tag of a line break, <br />
// (liveOneLineBreakExtension: Enter writes one too), drawn as a line break
// inside the line (kind/kind-inline.js kindLineBreak). Whatever is done in
// it, it stays one line. The slash menu offers only what stands in a line
// (slashActionDefine({ isInLine })): a style, a formula in the line, a
// component of the inline layout.
//
// A host puts it in the extensions of its editor (LiveEditor config.extensionList).

import { Facet, Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { LINE_BREAK_TAG } from '../kind/kind-inline.js';
import { oneLineFilterBuild } from './one-line-filter.js';

export const liveOneLineFacet = Facet.define({ combine: (valueList) => valueList.some(Boolean) });

export function liveOneLineIs(state) {
  return state.facet(liveOneLineFacet);
}

const lineBreakInsert = (view) => {
  if (view.state.readOnly) return false;
  view.dispatch(view.state.replaceSelection(LINE_BREAK_TAG), { userEvent: 'input.type', scrollIntoView: true });
  return true;
};

export const liveOneLineExtension = [liveOneLineFacet.of(true), oneLineFilterBuild(' ')];

// A LINE THAT HOLDS WORDS, AND WHAT IS AS SMALL AS A WORD: its slash menu offers no thing that is as large as a block
// though it is written in a line (a grid, a folder, a document of its own, the place of an image:
// slashActionDefine({ isBlockLike }), compDefine({ isBlockLike })). Given beside one of the two extensions of one line
export const liveLineWordsFacet = Facet.define({ combine: (valueList) => valueList.some(Boolean) });
export const liveLineWordsExtension = liveLineWordsFacet.of(true);

// line breaks kept as <br />: typed by Enter (and Shift + Enter), pasted ones
// written so. Its keys come after the editor's own (an open slash menu keeps
// Enter), before those of the host given after it
export const liveOneLineBreakExtension = [
  liveOneLineFacet.of(true),
  oneLineFilterBuild(LINE_BREAK_TAG),
  Prec.highest(keymap.of([{ key: 'Enter', run: lineBreakInsert, shift: lineBreakInsert }])),
];
