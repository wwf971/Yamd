// Elements written in one line: how a component whose source stands in a
// line of text (layout 'inline') keeps more than one thing between its tags.
// Design: code-mirror/doc/mdx.md#a-component-holding-things-in-one-line
//
//   <KeyValue><dt>Status</dt><dd>in **progress**</dd></KeyValue>
//   <Folder title="Papers"><li><UrlLink … /></li><Folder title="Old">…</Folder></Folder>
//
// What stands between the tags is read into its elements, each with the text
// it holds (one line of Markdown), and written back whole. The text of an
// element is whatever the author types, so it is made safe when it is
// written (lineTextSafe): a tag not closed, a lone back tick or brace would
// otherwise reach over the end of its element and take its neighbours with
// it. What is made safe reads the same: the character escaped, as Markdown
// escapes it.

import { braceEndGet, jsxPropsRead, jsxTagScan, jsxTagWrite, JSX_TAG_CLOSE, JSX_TAG_OPEN, JSX_TAG_SELF } from '../syntax/jsx-scan.js';

// the next thing of a line from a position that has an extent of its own, as
// the grammar of the document reads it:
//   { type: 'tag', from, to, tag }       a whole tag
//   { type: 'skip', from, to }           an escape, a piece of code, an {expression}
//   { type: 'open', from, to, char }     something opened and never closed: a tag, back ticks, a brace
// or undefined at the end of the text
function lineThingNext(text, pos) {
  for (let index = pos; index < text.length; index += 1) {
    const char = text[index];
    if (char === '\\') return { type: 'skip', from: index, to: Math.min(text.length, index + 2) };
    if (char === '`') {
      let length = 1;
      while (text[index + length] === '`') length += 1;
      const run = /`+/g;
      run.lastIndex = index + length;
      for (let match = run.exec(text); match; match = run.exec(text)) {
        if (match[0].length === length) return { type: 'skip', from: index, to: match.index + length };
      }
      return { type: 'open', from: index, to: index + length, char };
    }
    if (char === '{') {
      const end = braceEndGet(text, index);
      return end < 0 ? { type: 'open', from: index, to: index + 1, char } : { type: 'skip', from: index, to: end };
    }
    if (char === '<') {
      const tag = jsxTagScan(text, index);
      if (!tag) continue;
      if (tag.isIncomplete) return { type: 'open', from: index, to: index + 1, char };
      return { type: 'tag', from: index, to: tag.to, tag };
    }
  }
  return undefined;
}

// where the element opened by a tag ends: { innerTo, to }. one never closed
// goes on to the end of the text
function elementEndGet(text, tag) {
  let depth = 0;
  for (let thing = lineThingNext(text, tag.to); thing; thing = lineThingNext(text, thing.to)) {
    if (thing.type !== 'tag' || thing.tag.name !== tag.name) continue;
    if (thing.tag.type === JSX_TAG_OPEN) depth += 1;
    else if (thing.tag.type === JSX_TAG_CLOSE) {
      if (depth === 0) return { innerTo: thing.from, to: thing.to };
      depth -= 1;
    }
  }
  return { innerTo: text.length, to: text.length };
}

// what a text holds, in its order:
//   { type: 'text', text }                              text between the elements
//   { type: 'element', name, props, inner, source }     an element: its props, what stands between its
//                                                       tags, its whole source
// a closing tag that closes nothing is left out
export function lineElementListRead(text) {
  const source = String(text ?? '');
  const list = [];
  let textFrom = 0;
  const textPush = (to) => {
    if (to > textFrom) list.push({ type: 'text', text: source.slice(textFrom, to) });
  };
  let thing = lineThingNext(source, 0);
  while (thing) {
    let { to } = thing;
    if (thing.type === 'tag') {
      textPush(thing.from);
      const { tag } = thing;
      if (tag.type === JSX_TAG_OPEN) {
        const end = elementEndGet(source, tag);
        to = end.to;
        list.push({ type: 'element', name: tag.name, props: jsxPropsRead(tag.propList), inner: source.slice(tag.to, end.innerTo), source: source.slice(tag.from, to) });
      } else if (tag.type === JSX_TAG_SELF) {
        list.push({ type: 'element', name: tag.name, props: jsxPropsRead(tag.propList), inner: '', source: source.slice(tag.from, to) });
      }
      textFrom = to;
    }
    thing = lineThingNext(source, to);
  }
  textPush(source.length);
  return list;
}

// a text as it may stand between two tags of a line: one line, and nothing
// in it reaching over its end
export function lineTextSafe(text) {
  let source = String(text ?? '').replace(/\s*\r?\n\s*/g, ' ').trim();
  // an escape with nothing to escape would take the tag after it
  const slashRun = /\\+$/.exec(source);
  if (slashRun && slashRun[0].length % 2 === 1) source += '\\';
  const escapeSet = new Set();
  const stack = [];
  const dollarList = [];
  let from = 0;
  const plainRead = (to) => {
    for (let index = from; index < to; index += 1) if (source[index] === '$') dollarList.push(index);
  };
  for (let thing = lineThingNext(source, 0); thing; thing = lineThingNext(source, thing.to)) {
    plainRead(thing.from);
    from = thing.to;
    if (thing.type === 'open') {
      for (let index = thing.from; index < thing.to; index += 1) escapeSet.add(index);
    } else if (thing.type === 'tag') {
      const { tag } = thing;
      if (tag.type === JSX_TAG_OPEN) stack.push({ name: tag.name, from: thing.from });
      else if (tag.type === JSX_TAG_CLOSE) {
        let index = stack.length - 1;
        while (index >= 0 && stack[index].name !== tag.name) index -= 1;
        if (index < 0) {
          escapeSet.add(thing.from);
        } else {
          for (const open of stack.splice(index)) if (open.name !== tag.name) escapeSet.add(open.from);
        }
      }
    }
  }
  plainRead(source.length);
  for (const open of stack) escapeSet.add(open.from);
  if (dollarList.length % 2 === 1) escapeSet.add(dollarList[dollarList.length - 1]);
  if (escapeSet.size === 0) return source;
  return source.split('').map((char, index) => (escapeSet.has(index) ? `\\${char}` : char)).join('');
}

// an element written in a line: its tag with its props, the text it holds
// (made safe when it is text: inner; as it is when it is elements already
// written: innerSource)
export function lineElementWrite(name, props, { inner, innerSource } = {}) {
  return `${jsxTagWrite(name, props, { isSelf: false })}${innerSource ?? lineTextSafe(inner)}</${name}>`;
}

// whether a line of Markdown is text and nothing else, drawn as it is (else
// it is drawn the way the document draws it). says no where it is not sure
export function lineTextPlainIs(text) {
  return !/[\\`*_~=$<>[\]!&{}@#|^]|:\/\/|www\./.test(String(text ?? ''));
}

// whether a press on an element that shows a line of Markdown is taken by
// something in that line: a label opens, a link is followed
export function lineTextPressTakenIs(event) {
  const taken = event.target.closest('.lv-comp, .lv-link, .lv-picture, [data-press-own]');
  return Boolean(taken) && taken !== event.currentTarget && event.currentTarget.contains(taken);
}

// the words of a line of Markdown: what it is called where it cannot be
// drawn (beside the pointer while it is dragged, as the name of a folder)
export function lineTextWordsGet(text) {
  let words = '';
  let isElementLast = false;
  for (const part of lineElementListRead(text)) {
    // two side by side (the cells of a row) are two words
    if (part.type === 'element' && isElementLast) words += ' ';
    isElementLast = part.type === 'element';
    if (part.type === 'element') words += part.props.title || part.props.label || part.props.text || lineTextWordsGet(part.inner) || part.props.url || part.props.src || part.name;
    else {
      words += part.text
        .replace(/!\[([^\]|]*)[^\]]*\]\([^)]*\)/g, (whole, alt) => alt || 'picture')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/^\s*\[[ xX]\]\s+/, '')
        .replace(/(\*\*|__|~~|==|[*_`$])/g, '')
        .replace(/\\([!-/:-@[-`{-~])/g, '$1');
    }
  }
  return words.replace(/\s+/g, ' ').trim();
}
