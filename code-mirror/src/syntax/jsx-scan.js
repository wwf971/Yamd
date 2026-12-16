// Reading a JSX tag and a {expression} out of plain text, with no JavaScript
// parser: enough to know where a tag ends, what it is called and what its
// props are. Used by the MDX grammar (syntax-mdx.js) and by whoever reads the
// props of a component from its source.

const CHAR_LT = 60; // <
const CHAR_GT = 62; // >
const CHAR_SLASH = 47; // /
const CHAR_BRACE_OPEN = 123; // {
const CHAR_BRACE_CLOSE = 125; // }
const CHAR_EQUAL = 61; // =

export const JSX_TAG_OPEN = 'open';
export const JSX_TAG_SELF = 'self';
export const JSX_TAG_CLOSE = 'close';

// the tag starting at text[pos] ('<'):
//   { type, name, from, to, propList }   a whole tag; to is after its '>'
//   { isIncomplete: true, name }         the text ends before the tag does
//   undefined                            not a tag ("a < b", "<https://…>")
// name is '' for a fragment (<> and </>). propList: [{ name, value, valueKind }]
// (valueKind: 'string' | 'expression' | 'flag' | 'spread').
export function jsxTagScan(text, pos = 0) {
  if (text.charCodeAt(pos) !== CHAR_LT) return undefined;
  let index = pos + 1;
  const isClose = text.charCodeAt(index) === CHAR_SLASH;
  if (isClose) index += 1;
  const nameEnd = nameEndGet(text, index);
  const name = text.slice(index, nameEnd);
  index = nameEnd;
  const charAfterName = text.charCodeAt(index);
  // what follows a name: a space, '/', '>' or the end of the text
  if (name === '' && charAfterName !== CHAR_GT) return undefined;
  if (index < text.length && !spaceIs(charAfterName) && charAfterName !== CHAR_SLASH && charAfterName !== CHAR_GT) {
    return undefined;
  }
  if (isClose) {
    index = spaceSkip(text, index);
    if (index >= text.length) return { isIncomplete: true, name };
    if (text.charCodeAt(index) !== CHAR_GT) return undefined;
    return { type: JSX_TAG_CLOSE, name, from: pos, to: index + 1, propList: [] };
  }
  const propList = [];
  for (;;) {
    index = spaceSkip(text, index);
    if (index >= text.length) return { isIncomplete: true, name };
    const char = text.charCodeAt(index);
    if (char === CHAR_GT) return { type: JSX_TAG_OPEN, name, from: pos, to: index + 1, propList };
    if (char === CHAR_SLASH) {
      if (index + 1 >= text.length) return { isIncomplete: true, name };
      if (text.charCodeAt(index + 1) !== CHAR_GT) return undefined;
      return { type: JSX_TAG_SELF, name, from: pos, to: index + 2, propList };
    }
    if (char === CHAR_BRACE_OPEN) {
      // {...spread}
      const end = braceEndGet(text, index);
      if (end < 0) return { isIncomplete: true, name };
      propList.push({ name: '', value: text.slice(index + 1, end - 1).trim(), valueKind: 'spread' });
      index = end;
      continue;
    }
    const propNameEnd = nameEndGet(text, index);
    if (propNameEnd === index) return undefined;
    const propName = text.slice(index, propNameEnd);
    index = spaceSkip(text, propNameEnd);
    if (text.charCodeAt(index) !== CHAR_EQUAL) {
      if (index >= text.length) return { isIncomplete: true, name };
      propList.push({ name: propName, value: true, valueKind: 'flag' });
      continue;
    }
    index = spaceSkip(text, index + 1);
    if (index >= text.length) return { isIncomplete: true, name };
    const quote = text[index];
    if (quote === '"' || quote === "'") {
      const end = text.indexOf(quote, index + 1);
      if (end < 0) return { isIncomplete: true, name };
      propList.push({ name: propName, value: text.slice(index + 1, end), valueKind: 'string' });
      index = end + 1;
      continue;
    }
    if (text.charCodeAt(index) === CHAR_BRACE_OPEN) {
      const end = braceEndGet(text, index);
      if (end < 0) return { isIncomplete: true, name };
      propList.push({ name: propName, value: text.slice(index + 1, end - 1).trim(), valueKind: 'expression' });
      index = end;
      continue;
    }
    return undefined;
  }
}

// the position after the '}' matching the '{' at text[pos], or -1 when the
// text ends first. strings, template literals and comments are passed over.
export function braceEndGet(text, pos) {
  if (text.charCodeAt(pos) !== CHAR_BRACE_OPEN) return -1;
  let depth = 0;
  let index = pos;
  while (index < text.length) {
    const char = text[index];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return index + 1;
    } else if (char === '"' || char === "'" || char === '`') {
      index = stringEndGet(text, index);
      if (index < 0) return -1;
      continue;
    } else if (char === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2);
      if (end < 0) return -1;
      index = end + 2;
      continue;
    } else if (char === '/' && text[index + 1] === '/') {
      const end = text.indexOf('\n', index + 2);
      if (end < 0) return -1;
      index = end + 1;
      continue;
    }
    index += 1;
  }
  return -1;
}

// the props of a tag as an object: a string as it is, a flag as true, an
// expression read as a value when it is a plain one (a number, true, null,
// a quoted string, JSON), else kept as { expression: 'the source' }.
// a spread is left out: its names are not known from the text.
export function jsxPropsRead(propList) {
  const props = {};
  for (const prop of propList || []) {
    if (prop.valueKind === 'spread') continue;
    props[prop.name] = prop.valueKind === 'expression' ? expressionValueRead(prop.value) : prop.value;
  }
  return props;
}

export function expressionValueRead(source) {
  const text = String(source ?? '').trim();
  if (text === '') return undefined;
  if (text === 'undefined') return undefined;
  try {
    return JSON.parse(text);
  } catch (error) {
    // not JSON: a quoted string of another kind, or code
  }
  const quote = text[0];
  if ((quote === "'" || quote === '`') && text[text.length - 1] === quote && !text.slice(1, -1).includes(quote)) {
    if (quote === '`' && text.includes('${')) return { expression: text };
    return text.slice(1, -1);
  }
  return { expression: text };
}

// a tag written from a name and props: <Name a="b" count={3} isOpen />
//   props   values as jsxPropsRead answers them
export function jsxTagWrite(name, props, { isSelf = true } = {}) {
  const partList = [name];
  for (const [propName, value] of Object.entries(props || {})) {
    if (value === undefined || value === false) continue;
    if (value === true) partList.push(propName);
    else if (typeof value === 'string' && !value.includes('"') && !value.includes('\n')) partList.push(`${propName}="${value}"`);
    else if (value && typeof value === 'object' && typeof value.expression === 'string') partList.push(`${propName}={${value.expression}}`);
    else partList.push(`${propName}={${JSON.stringify(value)}}`);
  }
  return `<${partList.join(' ')}${isSelf ? ' />' : '>'}`;
}

function nameEndGet(text, pos) {
  let index = pos;
  if (!/[A-Za-z_$]/.test(text[index] || '')) return index;
  index += 1;
  while (index < text.length && /[\w$.-]/.test(text[index])) index += 1;
  return index;
}

function spaceIs(charCode) {
  return charCode === 32 || charCode === 9 || charCode === 10 || charCode === 13;
}

function spaceSkip(text, pos) {
  let index = pos;
  while (index < text.length && spaceIs(text.charCodeAt(index))) index += 1;
  return index;
}

// the position after the string starting at text[pos] (its quote), or -1
function stringEndGet(text, pos) {
  const quote = text[pos];
  let index = pos + 1;
  while (index < text.length) {
    const char = text[index];
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === quote) return index + 1;
    if (quote === '`' && char === '$' && text[index + 1] === '{') {
      const end = braceEndGet(text, index + 1);
      if (end < 0) return -1;
      index = end;
      continue;
    }
    if (quote !== '`' && char === '\n') return -1;
    index += 1;
  }
  return -1;
}
