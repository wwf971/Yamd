// Two places where what the parser (@lezer/markdown 1.8) keeps of a text being
// edited is not what it reads of the same text opened anew: the page then shows
// what the text no longer says. Both are part of every document of the editor
// (core/extension.js). Held by a test of random edits: syntax-item.test.js.
//
// 1. A list item whose first line is empty ("- ", and what it holds on the lines
//    under it). Markdown ends such an item at an empty line when it holds
//    nothing yet. The parser asks whether it holds anything by the blocks it has
//    read to their end, so the first empty line inside a code block (or a list)
//    of such an item ended the item, and the block with it: half of the code was
//    drawn as text. And it stayed so when a word was then written on the first
//    line, for what did not change is not read again. So an item is said to hold
//    something from where that begins.
//
// 2. A line whose beginning was taken away (the spaces before a line of indented
//    code). What is left of it did not change, so it was kept as it had been
//    read. So the line right after a change is read again.

import { TreeFragment } from '@lezer/common';

const ITEM = 'ListItem';

// what was kept of a text, less the line each piece begins on after a change
function fragmentListTrim(fragments) {
  const list = [];
  for (const one of fragments) {
    if (!one.openStart) list.push(one);
    else if (one.from + 1 < one.to) list.push(new TreeFragment(one.from + 1, one.to, one.tree, one.offset, true, one.openEnd));
  }
  return list;
}

export const readAsNewSyntax = {
  parseBlock: [{
    name: 'ItemContent',
    // before the parser's own: it looks at a line, and takes nothing
    before: 'LinkReference',
    parse(cx, line) {
      // (block: the parser's own record of the item being read)
      if (line.next >= 0 && cx.block?.blankFirstLine && cx.parentType().name === ITEM) cx.block.blankFirstLine = false;
      return false;
    },
  }],
  // (nothing of the text is read yet; kept: the parser's own cursor through what it kept)
  wrap(parse, input, fragments) {
    const kept = parse.fragments;
    if (kept?.fragments === fragments && kept.i === 1) {
      kept.fragments = fragmentListTrim(fragments);
      kept.fragment = kept.fragments[0] ?? null;
    }
    return parse;
  },
};
