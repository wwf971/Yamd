import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild, treeTextGet } from '../test-util.js';
import { lineElementListRead, lineElementWrite, lineTextPlainIs, lineTextSafe, lineTextWordsGet } from './line-element.js';

const pairList = (text) => lineElementListRead(text).map((part) => (part.type === 'element' ? [part.name, part.inner] : part.text));

test('the elements of a line: their props, what stands between their tags, the text between them', () => {
  assert.deepEqual(lineElementListRead('<li>a **b**</li> loose <Folder title="Old"><li>x</li></Folder><UrlLink url="u" />'), [
    { type: 'element', name: 'li', props: {}, inner: 'a **b**', source: '<li>a **b**</li>' },
    { type: 'text', text: ' loose ' },
    { type: 'element', name: 'Folder', props: { title: 'Old' }, inner: '<li>x</li>', source: '<Folder title="Old"><li>x</li></Folder>' },
    { type: 'element', name: 'UrlLink', props: { url: 'u' }, inner: '', source: '<UrlLink url="u" />' },
  ]);
  // one inside another of the same name; a tag in code, in an expression, escaped: text
  assert.deepEqual(pairList('<li><Folder><li>in</li></Folder></li><li>out</li>'), [['li', '<Folder><li>in</li></Folder>'], ['li', 'out']]);
  assert.deepEqual(pairList('<li>`</li>` {"</li>"} \\</li> end</li><li>b</li>'), [['li', '`</li>` {"</li>"} \\</li> end'], ['li', 'b']]);
  // never closed: to the end; a closing tag alone is left out
  assert.deepEqual(pairList('<li>a'), [['li', 'a']]);
  assert.deepEqual(pairList('</li>a'), ['a']);
});

test('whatever is typed stays in its element: written, it is read back as one, and shows the same', () => {
  const typedList = [
    'plain', '', 'a </li> b', '<li>', '<UrlLink title="half', 'one ` tick', 'a ``` b', '{ open', 'costs $5', '$a^2$ and $b', 'ends in \\', 'ends in \\\\',
    '<Kbd>a</Kbd> fine', '<b><i>x</b></i>', '</dd></dt>', 'a < b > c', '`</li>`', '<Folder><li>x</li></Folder>', 'two\nlines', '<Badge text="</li>" />',
  ];
  const source = typedList.map((text) => lineElementWrite('li', {}, { inner: text })).join('');
  const read = lineElementListRead(source);
  assert.equal(read.length, typedList.length);
  assert.ok(read.every((part) => part.type === 'element' && part.name === 'li'));
  // only what reached over its end is escaped
  assert.equal(lineTextSafe('<Kbd>a</Kbd> fine `code` $a$ {1}'), '<Kbd>a</Kbd> fine `code` $a$ {1}');
  assert.equal(lineTextSafe('a </li> b'), 'a \\</li> b');
  assert.equal(lineTextSafe('<b><i>x</b>'), '<b>\\<i>x</b>');
  assert.equal(lineTextSafe('one ` tick'), 'one \\` tick');
  assert.equal(lineTextSafe('ends in \\'), 'ends in \\\\');
  // safe once, the same again
  for (const text of typedList) assert.equal(lineTextSafe(lineTextSafe(text)), lineTextSafe(text));
});

test('the document reads such a line as the component does: its tags paired, whatever its elements hold', () => {
  const inner = ['a *b', 'c* d', '~~x', '** y **', 'one ` tick', 'another `', 'costs $5', '$6'].map((text) => lineElementWrite('li', {}, { inner: text })).join('');
  const text = `before *here <Folder title="T">${inner}</Folder> and* after ~~x`;
  const tree = treeTextGet(testStateBuild(text, { format: 'mdx' }));
  const lineOf = (name) => tree.split('\n').filter((line) => line.trim().startsWith(name));
  assert.equal(lineOf('JsxOpenTag').length, 9);
  assert.equal(lineOf('JsxCloseTag').length, 9);
  // all side by side: no style holds a tag of the element without its other one
  assert.equal(new Set([...lineOf('JsxOpenTag'), ...lineOf('JsxCloseTag')].map((line) => /^ */.exec(line)[0].length)).size, 1);
  assert.equal(lineOf('InlineCode').length, 0);
});

test('a style never crosses a tag; one around an element, or inside it, is a style', () => {
  const treeOf = (text) => treeTextGet(testStateBuild(text, { format: 'mdx' }));
  assert.doesNotMatch(treeOf('a *b <Kbd>c* d</Kbd> e'), /Emphasis/);
  assert.match(treeOf('a *b <Kbd>c</Kbd> d* e'), /Emphasis 2-20/);
  assert.match(treeOf('a <Kbd>*c*</Kbd> e'), /Emphasis 7-10/);
  assert.match(treeOf('a <Kbd>x</Kbd> *c* <Kbd>**y**</Kbd>'), /Emphasis 15-18[\s\S]*StrongEmphasis 24-29/);
});

test('the words of a line, and whether it is plain text', () => {
  assert.equal(lineTextWordsGet('see **bold** <UrlLink title="React docs" url="https://react.dev" /> and [a link](https://x.org)'), 'see bold React docs and a link');
  assert.equal(lineTextWordsGet('![a field|240](asset:curl)'), 'a field');
  assert.equal(lineTextWordsGet('[ ] buy `milk`'), 'buy milk');
  assert.equal(lineTextWordsGet('<UrlLink url="https://x.org" />'), 'https://x.org');
  assert.equal(lineTextWordsGet('<KeyValue><dt>Status</dt><dd>in **progress**</dd><dt>Owner</dt><dd>Tim</dd></KeyValue>'), 'Status in progress Owner Tim');
  for (const text of ['plain text', 'a, b: c (d)', '日本語の文']) assert.equal(lineTextPlainIs(text), true, text);
  for (const text of ['**b**', '<Kbd>a</Kbd>', 'https://x.org', '$a$', 'a\\*b', '[x](y)']) assert.equal(lineTextPlainIs(text), false, text);
});
