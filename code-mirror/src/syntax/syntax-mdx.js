// The MDX part of the grammar, as an extension of the Markdown parser
// (@lezer/markdown): JSX elements as blocks and in text, {expressions}, and
// import / export lines. Design: code-mirror/doc/mdx.md
//
//   <Callout type="info">      JsxBlock
//   some **text**                JsxOpenTag
//   </Callout>                   Paragraph …            the children are Markdown
//                              JsxCloseTag            (a sibling of the block)
//
//   <Counter count={3} />      JsxBlock
//                                JsxSelfTag
//
//   a <Tag name="x" /> here    Paragraph: … JsxSelfTag …
//   a <Kbd>Ctrl</Kbd> here     Paragraph: … JsxOpenTag … JsxCloseTag …
//   {/* a comment */}          MdxFlowExpression (alone on its lines), MdxExpression (in text)
//   import X from './x'        MdxEsm (to the next blank line, at the top level)
//
// An element with children is a composite block, like a quote or a list
// item: what stands between its tags is parsed as Markdown by the same
// parser, in the same pass, so it nests in list items like anything else.

import { parseMixed } from '@lezer/common';
import { tags } from '@lezer/highlight';
import { jsxTagScan, braceEndGet, JSX_TAG_OPEN, JSX_TAG_SELF, JSX_TAG_CLOSE } from './jsx-scan.js';

const CHAR_LT = 60;
const CHAR_BRACE_OPEN = 123;

const TAG_CLOSE_LINE = /^<\/([A-Za-z_$][\w$.-]*)?\s*>\s*$/;

// the tag names of the open elements of a parse, by their place among its
// open blocks: a closing tag ends the innermost element of its name
const jsxNameByContext = new WeakMap();

//   jsParser   optional: a JavaScript parser (with JSX) for the code inside
//              tags, expressions and import / export lines, so it is colored
export function mdxSyntaxBuild({ jsParser } = {}) {
  return {
    defineNodes: [
      { name: 'JsxBlock', block: true, composite: jsxBlockContinue },
      { name: 'JsxOpenTag', style: tags.tagName },
      { name: 'JsxSelfTag', style: tags.tagName },
      { name: 'JsxCloseTag', block: true, style: tags.tagName },
      { name: 'MdxExpression', style: tags.processingInstruction },
      { name: 'MdxFlowExpression', block: true, style: tags.processingInstruction },
      { name: 'MdxEsm', block: true, style: tags.processingInstruction },
    ],
    parseBlock: [
      { name: 'MdxEsm', parse: esmParse, before: 'LinkReference' },
      { name: 'JsxCloseTag', parse: jsxCloseTagParse, endLeaf: jsxCloseTagIs, before: 'HTMLBlock' },
      { name: 'JsxBlock', parse: jsxBlockParse, endLeaf: jsxBlockInterruptIs, before: 'HTMLBlock' },
      { name: 'MdxFlowExpression', parse: flowExpressionParse, before: 'HTMLBlock' },
    ],
    parseInline: [
      { name: 'JsxInline', parse: jsxInlineParse, before: 'HTMLTag' },
      { name: 'MdxExpression', parse: expressionInlineParse, before: 'HTMLTag' },
    ],
    ...(jsParser ? { wrap: jsNestBuild(jsParser) } : {}),
  };
}

// ---- blocks ----

// a JSX element standing on lines of its own
function jsxBlockParse(cx, line) {
  if (line.next !== CHAR_LT) return false;
  const from = cx.lineStart + line.pos;
  const scan = scanAcrossLines(cx, line, (text) => jsxTagScan(text, 0));
  if (scan === false) return false;
  if (!scan.isDone) {
    // the tag never ends: its lines are a block all the same, so the rest of
    // the document is not read as text of a paragraph
    cx.addElement(cx.elt('JsxBlock', from, cx.prevLineEnd(), [cx.elt('JsxOpenTag', from, cx.prevLineEnd())]));
    return true;
  }
  const tag = scan.result;
  const tagEnd = from + tag.to;
  if (tag.type === JSX_TAG_SELF) {
    cx.addElement(cx.elt('JsxBlock', from, tagEnd, [cx.elt('JsxSelfTag', from, tagEnd)]));
    cx.nextLine();
    return true;
  }
  const index = cx.depth;
  let nameByIndex = jsxNameByContext.get(cx);
  if (!nameByIndex) jsxNameByContext.set(cx, nameByIndex = new Map());
  nameByIndex.set(index, tag.name);
  cx.startComposite('JsxBlock', from - cx.lineStart, index);
  cx.addElement(cx.elt('JsxOpenTag', from, tagEnd));
  line.moveBase(Math.min(line.text.length, tagEnd - cx.lineStart));
  return null;
}

// whether an open element goes on at a new line: until the line that is its
// closing tag. that line is left to the block after it (JsxCloseTag).
//   value   the place of this element among the open blocks
function jsxBlockContinue(cx, line, value) {
  const match = TAG_CLOSE_LINE.exec(line.text.slice(line.pos));
  if (!match) return true;
  const nameClose = match[1] || '';
  const nameByIndex = jsxNameByContext.get(cx);
  const nameOf = (index) => (nameByIndex?.has(index) ? nameByIndex.get(index) : nameClose);
  for (let index = cx.depth - 1; index > value; index -= 1) {
    if (cx.parentType(index).name === 'JsxBlock' && nameOf(index) === nameClose) return true;
  }
  return nameOf(value) !== nameClose;
}

function jsxCloseTagIs(cx, line) {
  return line.next === CHAR_LT && TAG_CLOSE_LINE.test(line.text.slice(line.pos));
}

function jsxCloseTagParse(cx, line) {
  if (!jsxCloseTagIs(cx, line)) return false;
  const from = cx.lineStart + line.pos;
  cx.addElement(cx.elt('JsxCloseTag', from, from + line.text.slice(line.pos).trimEnd().length));
  cx.nextLine();
  return true;
}

// a component tag alone on its line ends the paragraph above it, so a block
// of a component can follow a line of text with no blank line (in a list item)
function jsxBlockInterruptIs(cx, line) {
  if (line.next !== CHAR_LT) return false;
  if (!/^<[A-Z]/.test(line.text.slice(line.pos, line.pos + 2))) return false;
  const tag = jsxTagScan(line.text, line.pos);
  if (!tag) return false;
  if (tag.isIncomplete) return true;
  return tag.type !== JSX_TAG_CLOSE && line.text.slice(tag.to).trim() === '';
}

// {an expression} alone on its lines
function flowExpressionParse(cx, line) {
  if (line.next !== CHAR_BRACE_OPEN) return false;
  const from = cx.lineStart + line.pos;
  const scan = scanAcrossLines(cx, line, (text) => {
    const end = braceEndGet(text, 0);
    return end < 0 ? { isIncomplete: true } : { to: end };
  });
  if (scan === false) return false;
  if (!scan.isDone) {
    cx.addElement(cx.elt('MdxFlowExpression', from, cx.prevLineEnd()));
    return true;
  }
  cx.addElement(cx.elt('MdxFlowExpression', from, from + scan.result.to));
  cx.nextLine();
  return true;
}

// import / export, at the top level, to the next blank line
function esmParse(cx, line) {
  if (cx.depth > 1 || line.pos !== 0) return false;
  if (!/^(import|export)\s/.test(line.text)) return false;
  const from = cx.lineStart;
  while (cx.nextLine() && line.pos < line.text.length) { /* its lines */ }
  cx.addElement(cx.elt('MdxEsm', from, cx.prevLineEnd()));
  return true;
}

// reads something that starts at the current position of the line and may go
// on over the next lines (a tag with its props on several lines):
//   scan(text) -> undefined (not it) | { isIncomplete } | { to, … }
// answers false when the first line says it is not a block of this kind
// (not it, or text follows it on its line: it belongs to a paragraph), else
// { isDone, result }. on isDone the current line is the one it ends on, and
// only blank text follows it there; otherwise the lines read are behind.
function scanAcrossLines(cx, line, scan) {
  let text = line.text.slice(line.pos);
  let result = scan(text);
  if (!result) return false;
  if (!result.isIncomplete) {
    if (result.type === JSX_TAG_CLOSE) return false;
    if (text.slice(result.to).trim() !== '') return false;
    return { isDone: true, result };
  }
  const depth = cx.depth;
  while (cx.nextLine()) {
    if (line.depth < depth) break;
    text += `\n${line.text}`;
    result = scan(text);
    if (!result) break;
    if (!result.isIncomplete) return { isDone: true, result };
  }
  return { isDone: false };
}

// ---- in text ----

function jsxInlineParse(cx, next, pos) {
  if (next !== CHAR_LT) return -1;
  const tag = jsxTagScan(cx.text, pos - cx.offset);
  if (!tag || tag.isIncomplete) return -1;
  const type = tag.type === JSX_TAG_SELF ? 'JsxSelfTag' : tag.type === JSX_TAG_OPEN ? 'JsxOpenTag' : 'JsxCloseTag';
  if (tag.type === JSX_TAG_CLOSE) elementContentClose(cx, tag.name);
  return cx.addElement(cx.elt(type, pos, cx.offset + tag.to));
}

// What stands between the tags of an element is its own: a mark of a style
// opened there closes there or is text, and none from outside closes in it
// (as MDX reads it: a style never crosses a tag). So a lone "*" in an element
// written in a line takes neither its closing tag nor its neighbours into an
// emphasis, and the element stays one. Done as a link does it, at its end:
// the marks met since the opening tag of that name are resolved among
// themselves, the elements put back as they stood
function elementContentClose(cx, name) {
  const { parts } = cx;
  const typeOpen = cx.parser.getNodeType('JsxOpenTag');
  const typeClose = cx.parser.getNodeType('JsxCloseTag');
  let depth = 0;
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index];
    if (!part || (part.type !== typeOpen && part.type !== typeClose)) continue;
    const tag = jsxTagScan(cx.text, part.from - cx.offset);
    if (!tag || tag.name !== name) continue;
    if (part.type === typeClose) {
      depth += 1;
    } else if (depth > 0) {
      depth -= 1;
    } else {
      for (const element of cx.takeContent(index)) cx.addElement(element);
      return;
    }
  }
}

function expressionInlineParse(cx, next, pos) {
  if (next !== CHAR_BRACE_OPEN) return -1;
  const end = braceEndGet(cx.text, pos - cx.offset);
  if (end < 0) return -1;
  return cx.addElement(cx.elt('MdxExpression', pos, cx.offset + end));
}

// ---- the JavaScript inside ----

function jsNestBuild(jsParser) {
  return parseMixed((node) => {
    if (node.name === 'MdxEsm') return { parser: jsParser };
    if (node.name === 'MdxExpression' || node.name === 'MdxFlowExpression') {
      if (node.to - node.from <= 2) return null;
      return { parser: jsParser, overlay: [{ from: node.from + 1, to: node.to - 1 }] };
    }
    return null;
  });
}
