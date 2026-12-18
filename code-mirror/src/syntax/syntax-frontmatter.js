// Frontmatter: the properties of a document, written as a block of YAML at
// its very top, between two lines of three hyphens. Design: code-mirror/doc/kind.md#frontmatter
//
//   ---
//   title: Maxwell's equations
//   tags: [physics, field]
//   ---
//
//   Frontmatter: FrontmatterMark [FrontmatterContent] FrontmatterMark
//
// Only at the very start of the text, and only once its closing line is
// there: without one, the first line is a rule, as Markdown reads it. The
// closing line is three hyphens, or three dots (YAML's own end of a document).

import { tags } from '@lezer/highlight';

// a block of properties longer than this is not looked for
const FRONTMATTER_LENGTH_MAX = 64 * 1024;
const LINE_OPEN = /^---[ \t\r]*$/;
const LINE_CLOSE = /^(?:---|\.\.\.)[ \t\r]*$/;

// the block of properties a text starts with, or undefined:
//   from, to                 the whole block: 0, and the end of its closing line
//   raw                      what stands between the two lines, as text
//   data                     raw read as properties (frontmatterDataRead), or
//                            undefined when it is no YAML this reader knows
//   contentFrom, contentTo   where raw stands (contentTo < contentFrom: no line between)
//   closeFrom                where the closing line starts
export function frontmatterRead(text) {
  const value = String(text ?? '');
  if (!value.startsWith('---')) return undefined;
  const openTo = value.indexOf('\n');
  if (openTo < 0 || !LINE_OPEN.test(value.slice(0, openTo))) return undefined;
  for (let lineFrom = openTo + 1; lineFrom <= value.length && lineFrom <= FRONTMATTER_LENGTH_MAX;) {
    const index = value.indexOf('\n', lineFrom);
    const lineTo = index < 0 ? value.length : index;
    if (LINE_CLOSE.test(value.slice(lineFrom, lineTo))) {
      const hasContent = lineFrom > openTo + 1;
      const contentFrom = hasContent ? openTo + 1 : openTo;
      const contentTo = hasContent ? lineFrom - 1 : openTo - 1;
      const raw = hasContent ? value.slice(contentFrom, contentTo) : '';
      return { from: 0, to: lineTo, raw, data: frontmatterDataRead(raw), contentFrom, contentTo, closeFrom: lineFrom };
    }
    if (index < 0) break;
    lineFrom = index + 1;
  }
  return undefined;
}

// whether a document (a Text of the editor) starts with a block of
// properties: read line by line, so that a long document costs nothing
export function frontmatterDocIs(doc) {
  if (doc.lines < 2 || !LINE_OPEN.test(doc.line(1).text)) return false;
  let length = 0;
  for (let number = 2; number <= doc.lines; number += 1) {
    const { text } = doc.line(number);
    if (LINE_CLOSE.test(text)) return true;
    length += text.length + 1;
    if (length > FRONTMATTER_LENGTH_MAX) return false;
  }
  return false;
}

// ---- the YAML of properties ----
//
// Properties are almost always flat: a name and a value a line, a list here
// and there. This reads that much of YAML and no more, so that the editor
// needs no YAML library:
//
//   title: Maxwell's equations        a text (quoted or not), a number, true / false, null
//   tags: [physics, "field theory"]   a list in a line
//   aliases:                          a list of lines
//     - Maxwell
//   note: |                           a text of several lines (| keeps its lines, > joins them)
//     first line
//   source:                           properties in a property
//     url: https://…
//
// Anything else (anchors, a list of properties, several documents) answers
// undefined: a host that needs all of YAML reads raw with a library of its own.

const scalarRead = (text) => {
  const value = text.trim();
  if (value === '' || value === '~' || value === 'null') return null;
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?$/.test(value)) return Number(value);
  if (value.length >= 2 && value[0] === '"' && value[value.length - 1] === '"') {
    try {
      return JSON.parse(value);
    } catch {
      return value.slice(1, -1);
    }
  }
  if (value.length >= 2 && value[0] === "'" && value[value.length - 1] === "'") return value.slice(1, -1).replace(/''/g, "'");
  return value;
};

// the items of a list written in a line: [a, "b, c", d]
function flowListRead(text) {
  const inner = text.trim().slice(1, -1);
  const itemList = [];
  let item = '';
  let quote = '';
  for (const char of inner) {
    if (quote) {
      item += char;
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'") {
      quote = char;
      item += char;
    } else if (char === ',') {
      itemList.push(item);
      item = '';
    } else if (char === '[' || char === ']' || char === '{' || char === '}') {
      return undefined;
    } else {
      item += char;
    }
  }
  if (quote) return undefined;
  if (item.trim() !== '' || itemList.length > 0) itemList.push(item);
  return itemList.map(scalarRead);
}

const indentOf = (line) => /^[ \t]*/.exec(line)[0].length;
const lineBlankIs = (line) => line.trim() === '' || line.trim().startsWith('#');

// the lines after a name with no value on its line, deeper than it (a list
// may stand at the depth of its name): [lineList, indexNext]
function blockTake(lineList, index, indent) {
  const taken = [];
  let next = index;
  while (next < lineList.length) {
    const line = lineList[next];
    if (!lineBlankIs(line)) {
      const depth = indentOf(line);
      if (depth < indent || (depth === indent && !line.trim().startsWith('- ') && line.trim() !== '-')) break;
    }
    taken.push(line);
    next += 1;
  }
  while (taken.length > 0 && taken[taken.length - 1].trim() === '') taken.pop();
  return [taken, next];
}

function mappingRead(lineList) {
  const data = {};
  let index = 0;
  while (index < lineList.length) {
    const line = lineList[index];
    if (lineBlankIs(line)) {
      index += 1;
      continue;
    }
    const indent = indentOf(line);
    const match = /^([^\s:#\-&*!|>'"%@`{}[\],][^:]*?|"[^"]*"|'[^']*')[ \t]*:(?:[ \t]+(.*))?$/.exec(line.slice(indent));
    if (!match) return undefined;
    const name = match[1][0] === '"' || match[1][0] === "'" ? match[1].slice(1, -1) : match[1];
    const rest = (match[2] ?? '').trim();
    index += 1;
    if (rest === '|' || rest === '>' || /^[|>][-+]$/.test(rest)) {
      const [taken, next] = blockTake(lineList, index, indent + 1);
      const depth = taken.length > 0 ? Math.min(...taken.filter((one) => one.trim() !== '').map(indentOf)) : 0;
      const textList = taken.map((one) => one.slice(Math.min(depth, one.length)));
      data[name] = rest[0] === '|' ? textList.join('\n') : textList.join(' ').replace(/\s+/g, ' ').trim();
      index = next;
    } else if (rest === '') {
      const [taken, next] = blockTake(lineList, index, indent);
      index = next;
      const filled = taken.filter((one) => !lineBlankIs(one));
      if (filled.length === 0) {
        data[name] = null;
      } else if (filled.every((one) => one.trim() === '-' || one.trim().startsWith('- '))) {
        data[name] = filled.map((one) => scalarRead(one.trim().slice(1)));
      } else if (filled.some((one) => one.trim().startsWith('- ')) || indentOf(filled[0]) <= indent) {
        return undefined;
      } else {
        const inner = mappingRead(taken);
        if (inner === undefined) return undefined;
        data[name] = inner;
      }
    } else if (rest.startsWith('[')) {
      if (!rest.endsWith(']')) return undefined;
      const itemList = flowListRead(rest);
      if (itemList === undefined) return undefined;
      data[name] = itemList;
    } else if (rest.startsWith('{') || rest.startsWith('&') || rest.startsWith('*') || rest.startsWith('!')) {
      return undefined;
    } else {
      // a note after the value, apart from it by a space: not part of it
      const value = /^["']/.test(rest) ? rest : rest.replace(/\s+#.*$/, '');
      data[name] = scalarRead(value);
    }
  }
  return data;
}

// the properties a text of YAML says: { name: value }, or undefined
export function frontmatterDataRead(raw) {
  const lineList = String(raw ?? '').replace(/\r/g, '').split('\n');
  try {
    return mappingRead(lineList);
  } catch {
    return undefined;
  }
}

// ---- the syntax ----

export const frontmatterSyntax = {
  defineNodes: [
    { name: 'Frontmatter', block: true },
    { name: 'FrontmatterMark', style: tags.processingInstruction },
    { name: 'FrontmatterContent' },
  ],
  parseBlock: [{
    name: 'Frontmatter',
    // before the rule its first line would be, and the heading its last line would make of the line above it
    before: 'HorizontalRule',
    parse(cx, line) {
      if (cx.lineStart !== 0 || line.pos !== 0 || !LINE_OPEN.test(line.text)) return false;
      // the closing line is looked for ahead, in the text the parser reads
      if (!cx.input || typeof cx.input.read !== 'function') return false;
      const found = frontmatterRead(cx.input.read(0, Math.min(cx.input.length, FRONTMATTER_LENGTH_MAX + 8)));
      if (!found) return false;
      const childList = [cx.elt('FrontmatterMark', 0, 3)];
      if (found.contentTo > found.contentFrom) childList.push(cx.elt('FrontmatterContent', found.contentFrom, found.contentTo));
      childList.push(cx.elt('FrontmatterMark', found.closeFrom, found.closeFrom + 3));
      while (cx.lineStart < found.closeFrom && cx.nextLine()) {
        // the lines of the block
      }
      cx.addElement(cx.elt('Frontmatter', 0, found.to, childList));
      cx.nextLine();
      return true;
    },
  }],
};
