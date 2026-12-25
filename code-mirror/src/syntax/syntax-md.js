// Markdown syntaxes beyond CommonMark and GFM, as extensions of the Markdown
// parser (@lezer/markdown). Each is small and stands alone: a host turns on
// the ones its documents use, and writes its own the same way
// (code-mirror/doc/kind.md#a-syntax).
//
//   ==marked==          Highlight: HighlightMark … HighlightMark
//   $a^2$               InlineMath: InlineMathMark … InlineMathMark
//   $$ … $$             BlockMath: BlockMathMark … BlockMathMark   (lines of its own)
//   [[target|alias]]    WikiLink: WikiLinkMark WikiLinkTarget [WikiLinkAlias] WikiLinkMark
//   - [ ] task          Task: TaskMarker …   (GFM's, and "[ ]" with nothing after it too;
//   [ ] a line          also outside a list)
//   <u>under</u>        Underline: UnderlineMark … UnderlineMark   (Markdown has none of its
//                       own: the HTML element, which GitHub renders and MDX reads as one)

import { tags } from '@lezer/highlight';

const CHAR_EQUAL = 61;
const CHAR_DOLLAR = 36;
const CHAR_BRACKET_OPEN = 91;
const CHAR_BACKSLASH = 92;
const CHAR_LESS = 60;

// ---- ==highlight== ----

const highlightDelim = { resolve: 'Highlight', mark: 'HighlightMark' };

export const highlightSyntax = {
  defineNodes: [
    { name: 'Highlight', style: { 'Highlight/...': tags.special(tags.emphasis) } },
    { name: 'HighlightMark', style: tags.processingInstruction },
  ],
  parseInline: [{
    name: 'Highlight',
    after: 'Emphasis',
    parse(cx, next, pos) {
      if (next !== CHAR_EQUAL || cx.char(pos + 1) !== CHAR_EQUAL || cx.char(pos + 2) === CHAR_EQUAL) return -1;
      const before = cx.slice(pos - 1, pos);
      const after = cx.slice(pos + 2, pos + 3);
      const isSpaceBefore = before === '' || /\s/.test(before);
      const isSpaceAfter = after === '' || /\s/.test(after);
      return cx.addDelimiter(highlightDelim, pos, pos + 2, !isSpaceAfter, !isSpaceBefore);
    },
  }],
};

// ---- $math$ and $$math$$ ----

export const mathSyntax = {
  defineNodes: [
    { name: 'InlineMath' },
    { name: 'InlineMathMark', style: tags.processingInstruction },
    { name: 'BlockMath', block: true },
    { name: 'BlockMathMark', style: tags.processingInstruction },
  ],
  parseInline: [{
    name: 'InlineMath',
    before: 'Escape',
    parse(cx, next, pos) {
      if (next !== CHAR_DOLLAR) return -1;
      const isDouble = cx.char(pos + 1) === CHAR_DOLLAR;
      const markLength = isDouble ? 2 : 1;
      const start = pos + markLength;
      // a formula starts and ends on a character: "$5 and $6" is text
      if (start >= cx.end || /\s/.test(cx.slice(start, start + 1))) return -1;
      for (let index = start; index < cx.end; index += 1) {
        const char = cx.char(index);
        if (char === CHAR_BACKSLASH) {
          index += 1;
          continue;
        }
        if (char !== CHAR_DOLLAR) continue;
        if (isDouble && cx.char(index + 1) !== CHAR_DOLLAR) continue;
        if (/\s/.test(cx.slice(index - 1, index))) continue;
        if (!isDouble && /\d/.test(cx.slice(index + 1, index + 2))) return -1;
        return cx.addElement(cx.elt('InlineMath', pos, index + markLength, [
          cx.elt('InlineMathMark', pos, start),
          cx.elt('InlineMathMark', index, index + markLength),
        ]));
      }
      return -1;
    },
  }],
  parseBlock: [{
    name: 'BlockMath',
    before: 'FencedCode',
    // "$$" opening a line, to the line that ends with "$$"
    parse(cx, line) {
      if (line.next !== CHAR_DOLLAR || line.text.charCodeAt(line.pos + 1) !== CHAR_DOLLAR) return false;
      const from = cx.lineStart + line.pos;
      const markOpen = cx.elt('BlockMathMark', from, from + 2);
      const restFirst = line.text.slice(line.pos + 2);
      const closeFirst = restFirst.trimEnd().endsWith('$$') && restFirst.trim().length >= 2;
      if (closeFirst) {
        const to = cx.lineStart + line.text.trimEnd().length;
        cx.addElement(cx.elt('BlockMath', from, to, [markOpen, cx.elt('BlockMathMark', to - 2, to)]));
        cx.nextLine();
        return true;
      }
      // "$$a$$ and more" is a formula in a line of text
      if (restFirst.includes('$$')) return false;
      const depth = cx.depth;
      while (cx.nextLine()) {
        if (line.depth < depth) break;
        const text = line.text.trimEnd();
        if (text.endsWith('$$')) {
          const to = cx.lineStart + text.length;
          cx.addElement(cx.elt('BlockMath', from, to, [markOpen, cx.elt('BlockMathMark', to - 2, to)]));
          cx.nextLine();
          return true;
        }
      }
      cx.addElement(cx.elt('BlockMath', from, cx.prevLineEnd(), [markOpen]));
      return true;
    },
    endLeaf(cx, line) {
      return line.next === CHAR_DOLLAR && line.text.charCodeAt(line.pos + 1) === CHAR_DOLLAR;
    },
  }],
};

// ---- [[wiki link]] ----

export const wikiLinkSyntax = {
  defineNodes: [
    { name: 'WikiLink' },
    { name: 'WikiLinkMark', style: tags.processingInstruction },
    { name: 'WikiLinkTarget', style: tags.link },
    { name: 'WikiLinkAlias', style: tags.link },
  ],
  parseInline: [{
    name: 'WikiLink',
    before: 'Link',
    parse(cx, next, pos) {
      if (next !== CHAR_BRACKET_OPEN || cx.char(pos + 1) !== CHAR_BRACKET_OPEN) return -1;
      const text = cx.slice(pos + 2, cx.end);
      const end = text.indexOf(']]');
      if (end <= 0) return -1;
      const inner = text.slice(0, end);
      if (inner.includes('[') || inner.includes('\n')) return -1;
      const start = pos + 2;
      const bar = inner.indexOf('|');
      const childList = [cx.elt('WikiLinkMark', pos, start)];
      if (bar < 0) {
        childList.push(cx.elt('WikiLinkTarget', start, start + end));
      } else {
        childList.push(cx.elt('WikiLinkTarget', start, start + bar));
        childList.push(cx.elt('WikiLinkMark', start + bar, start + bar + 1));
        childList.push(cx.elt('WikiLinkAlias', start + bar + 1, start + end));
      }
      childList.push(cx.elt('WikiLinkMark', start + end, start + end + 2));
      return cx.addElement(cx.elt('WikiLink', pos, start + end + 2, childList));
    },
  }],
};

// ---- - [ ] a task ----

// GFM's task list, which also reads a box with no text after it yet ("- [ ]"
// at the end of its line): a box typed is a box at once, not two brackets
// until its first letter. And a box is a box wherever a paragraph starts with
// it, in a list or not ("[ ] a line of the top"): GFM reads one only in a
// list item, so another renderer shows the brackets there
class TaskParser {
  nextLine() {
    return false;
  }

  finish(cx, leaf) {
    cx.addLeafElement(leaf, cx.elt('Task', leaf.start, leaf.start + leaf.content.length, [
      cx.elt('TaskMarker', leaf.start, leaf.start + 3),
      ...cx.parser.parseInline(leaf.content.slice(3), leaf.start + 3),
    ]));
    return true;
  }
}

export const taskListSyntax = {
  defineNodes: [
    { name: 'Task', block: true, style: tags.list },
    { name: 'TaskMarker', style: tags.atom },
  ],
  parseBlock: [{
    name: 'TaskList',
    leaf: (cx, leaf) => (/^\[[ xX]\](?:[ \t]|$)/.test(leaf.content) ? new TaskParser() : null),
    after: 'SetextHeading',
  }],
};

// ---- <u>underline</u> ----

const underlineDelim = { resolve: 'Underline', mark: 'UnderlineMark' };

export const underlineSyntax = {
  defineNodes: [
    { name: 'Underline' },
    { name: 'UnderlineMark', style: tags.processingInstruction },
  ],
  parseInline: [{
    name: 'Underline',
    // before the tags of HTML (and of JSX in an .mdx document), which would read it as a tag
    before: 'HTMLTag',
    parse(cx, next, pos) {
      if (next !== CHAR_LESS) return -1;
      if (cx.slice(pos, pos + 3) === '<u>') return cx.addDelimiter(underlineDelim, pos, pos + 3, true, false);
      if (cx.slice(pos, pos + 4) === '</u>') return cx.addDelimiter(underlineDelim, pos, pos + 4, false, true);
      return -1;
    },
  }],
};
