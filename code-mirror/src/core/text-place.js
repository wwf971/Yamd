// Where the text of an editor stands, when it is no document of its own but
// one line in a component. Design: code-mirror/doc/mdx.md#a-field-of-one-line
//
//   ''       a document (the default)
//   'line'   a line in a component: a cell of a table, a thing of a folder
//   'box'    a line that has a box to itself: a cell of a grid. what has a view
//            for a box is drawn in it (compDefine({ viewInBox }): a file, its icon;
//            a kind asks boxAloneIs: a link alone there, its tile)
//
// ONE LINE HOLDS NO BLOCKS, and is read so: "- a", "1. a", "# a", "> a", "---"
// are the words typed, never a list, a heading, a quote or a divider, neither
// while they are typed nor when they are drawn. What stands in a line is read as
// anywhere: styles, links, formulas, components whose source is one line.
//
// Given to an editor by its config (LiveEditor config.textPlace), and by a
// component to what it draws and edits (ChildrenRender, ChildrenEdit textPlace).

import { Facet } from '@codemirror/state';

export const TEXT_PLACE_LINE = 'line';
export const TEXT_PLACE_BOX = 'box';

export const textPlaceFacet = Facet.define({ combine: (valueList) => valueList.find(Boolean) ?? '' });
export const textPlaceGet = (state) => state.facet(textPlaceFacet);

// whether what stands from one position to another is alone in a box: the text is a line that has a box to itself,
// and nothing else is written in it. What a kind draws then may fill the box (a link: its tile, as a file its icon);
// a component says the same by its definition (compDefine({ viewInBox }))
export function boxAloneIs(state, from, to) {
  if (textPlaceGet(state) !== TEXT_PLACE_BOX) return false;
  const { doc } = state;
  return doc.sliceString(0, from).trim() === '' && doc.sliceString(to).trim() === '';
}

// the grammar of one line: the parser of Markdown without its blocks (@lezer/markdown). a
// component alone in the line stays what it is; import and export are words
export const oneLineSyntax = {
  remove: ['IndentedCode', 'FencedCode', 'Blockquote', 'HorizontalRule', 'BulletList', 'OrderedList', 'ATXHeading', 'SetextHeading', 'LinkReference'],
  parseBlock: [{ name: 'MdxEsm', parse: () => false }],
};
