import test from 'node:test';
import assert from 'node:assert/strict';
import { nodeNameListGet, testStateBuild, treeTextGet } from '../test-util.js';
import { jsxPropsRead, jsxTagScan, jsxTagWrite, braceEndGet } from './jsx-scan.js';
import { commentCompBlockWrite, commentCompRead, commentCompWrite } from './comment-comp.js';

const mdx = (text) => testStateBuild(text, { format: 'mdx' });

test('a tag is scanned: name, props, where it ends', () => {
  const tag = jsxTagScan('<Counter count={3} label="a b" isOpen />rest', 0);
  assert.equal(tag.type, 'self');
  assert.equal(tag.name, 'Counter');
  assert.equal(tag.to, '<Counter count={3} label="a b" isOpen />'.length);
  assert.deepEqual(jsxPropsRead(tag.propList), { count: 3, label: 'a b', isOpen: true });
});

test('what is no tag is not read as one', () => {
  assert.equal(jsxTagScan('a < b', 2), undefined);
  assert.equal(jsxTagScan('<https://example.com>', 0), undefined);
  assert.equal(jsxTagScan('<Comp a="1"', 0).isIncomplete, true);
});

test('an expression ends at its own brace, whatever it holds', () => {
  assert.equal(braceEndGet("{ x: '}' , y: `a${'}'}b` } tail", 0), "{ x: '}' , y: `a${'}'}b` }".length);
  assert.equal(braceEndGet('{ never closed', 0), -1);
});

test('a tag is written from a name and props', () => {
  assert.equal(jsxTagWrite('Counter', { count: 4, label: 'x', isOpen: true, isOff: false }), '<Counter count={4} label="x" isOpen />');
  assert.equal(jsxTagWrite('Callout', { type: 'info' }, { isSelf: false }), '<Callout type="info">');
});

test('the marker comment of a component is read and written', () => {
  assert.deepEqual(commentCompRead('<!--renderComp=StockTable,layout=compact-->'), { compName: 'StockTable', props: { layout: 'compact' } });
  assert.equal(commentCompRead('<!-- a comment -->'), undefined);
  assert.equal(commentCompWrite('Tag', { a: 'b' }), '<!--renderComp=Tag,a=b-->');
  assert.equal(commentCompBlockWrite({ compName: 'X', lang: 'text', raw: '```\ncode\n```' }).split('\n')[1], '````text');
});

test('an element with children is a block holding Markdown', () => {
  const state = mdx('<Callout type="info">\nsome **text**\n\n- a list\n</Callout>\n\nafter\n');
  const nameList = nodeNameListGet(state);
  assert.deepEqual(nameList.slice(0, 5), ['Document', 'JsxBlock', 'JsxOpenTag', 'Paragraph', 'StrongEmphasis']);
  assert.ok(nameList.includes('BulletList'));
  assert.match(treeTextGet(state), /\n  JsxCloseTag \d+-\d+\n  Paragraph/);
});

test('a component is an element of a list item at any depth', () => {
  const state = mdx('- item\n  <Counter count={1} />\n  - deep\n    <Note>\n    nested *md*\n    </Note>\n    after\n- <Counter />\n');
  const tree = treeTextGet(state);
  // the block of the first item, the element of the nested item with its children and its text after
  assert.match(tree, /ListItem 0-\d+\n {6}ListMark 0-1\n {6}Paragraph 2-6\n {6}JsxBlock 9-30\n {8}JsxSelfTag 9-30/);
  assert.match(tree, /JsxBlock \d+-\d+\n {12}JsxOpenTag \d+-\d+\n {12}Paragraph \d+-\d+\n {14}Emphasis/);
  assert.match(tree, /JsxCloseTag \d+-\d+\n {10}Paragraph \d+-\d+\n/);
  // an item that is a component and nothing else
  assert.match(tree, /ListItem \d+-\d+\n {6}ListMark \d+-\d+\n {6}JsxBlock \d+-\d+\n {8}JsxSelfTag/);
});

test('a tag spread over lines is one opening tag', () => {
  const state = mdx('<Tabs\n  a="1"\n  b={{ x: 1 }}\n>\nbody\n</Tabs>\n');
  assert.match(treeTextGet(state), /JsxBlock 0-35\n {4}JsxOpenTag 0-30\n {4}Paragraph 31-35\n {2}JsxCloseTag 36-43/);
});

test('an inner element closes before the outer one of the same name', () => {
  const state = mdx('<A>\n<A>\ninner\n</A>\nouter\n</A>\n');
  assert.deepEqual(nodeNameListGet(state), ['Document', 'JsxBlock', 'JsxOpenTag', 'JsxBlock', 'JsxOpenTag', 'Paragraph', 'JsxCloseTag', 'Paragraph', 'JsxCloseTag']);
});

test('tags, expressions and imports in text and on lines of their own', () => {
  const nameList = nodeNameListGet(mdx("import X from './x'\n\npress <Kbd>Ctrl</Kbd> and <Badge text=\"new\" /> {1 + 2}\n\n{/* note */}\n"));
  for (const name of ['MdxEsm', 'JsxOpenTag', 'JsxCloseTag', 'JsxSelfTag', 'MdxExpression', 'MdxFlowExpression']) assert.ok(nameList.includes(name), name);
});

test('a Markdown document reads no JSX', () => {
  const nameList = nodeNameListGet(testStateBuild('<Counter count={1} />\n\n{1 + 2}\n', { format: 'md' }));
  assert.ok(!nameList.some((name) => name.startsWith('Jsx') || name.startsWith('Mdx')));
});

test('math, highlight and what is neither', () => {
  const nameList = nodeNameListGet(testStateBuild('==hi== $a^2$ cost $5 and $6\n\n$$\nx = 1\n$$\n'));
  assert.equal(nameList.filter((name) => name === 'InlineMath').length, 1);
  assert.ok(nameList.includes('Highlight'));
  assert.ok(nameList.includes('BlockMath'));
});
