// The rules of things dragged (code-mirror/doc/behavior/drag.md): what the
// text becomes. What is shown while a thing is dragged: code-mirror/test/ui/drag.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../../src/test-util.js';
import { compDefine } from '../../src/comp/comp-define.js';
import { liveConfigBuild } from '../../src/live-config.js';
import { changesJoin, textContentIs, textPutGet, textTakeGet } from '../../src/drag/text-place.js';
import { pieceOfDragSource, pieceOfText } from '../../src/drag/piece.js';
import { dragSourceAt } from '../../src/list/block-drag.js';
import { folderHold, folderOptions } from '../../src/builtin/folder/folder-options.js';
import { keyValueHold, keyValueOptions } from '../../src/builtin/key-value/key-value-options.js';
import { urlLinkOptions } from '../../src/builtin/label/label-options.js';

const draw = () => null;
const config = liveConfigBuild({
  compByName: { Folder: compDefine(draw, folderOptions), KeyValue: compDefine(draw, keyValueOptions), UrlLink: compDefine(draw, urlLinkOptions), Callout: compDefine(draw, { label: 'Callout' }) },
});
const stateOf = (text) => testStateBuild(text, { format: 'mdx', config });

// a thing of a line (between « and ») taken out, and put where ¦ stands
function moved(marked) {
  const plain = marked.replace('«', '').replace('»', '').replace('¦', '');
  const at = (mark) => marked.slice(0, marked.indexOf(mark)).replace(/[«»¦]/g, '').length;
  const state = stateOf(plain);
  const take = textTakeGet(state, at('«'), at('»'));
  const put = marked.includes('¦') ? textPutGet(state, at('¦'), plain.slice(at('«'), at('»'))) : null;
  return changesJoin(state, take, put).apply(state.doc).toString();
}

const LINK = '<UrlLink title="D" url="u" />';

test('drag-5, drag-11: a thing taken out of its line leaves no double space; put into another, it stands apart from the words', () => {
  assert.equal(moved(`see «${LINK}» here`), 'see here');
  assert.equal(moved(`«${LINK}» here`), 'here');
  assert.equal(moved(`see «${LINK}»`), 'see');
  assert.equal(moved(`see «${LINK}», then`), 'see , then');
  assert.equal(moved(`one «${LINK}» two\n\nthree¦ four`), `one two\n\nthree ${LINK} four`);
  assert.equal(moved(`one «${LINK}» two\n\n¦three`), `one two\n\n${LINK} three`);
  assert.equal(moved(`one «${LINK}» two (¦)`), `one two (${LINK})`);
  assert.equal(moved(`一つ «${LINK}» 二つ\n\n中¦文`), `一つ 二つ\n\n中${LINK}文`);
});

test('drag-5: alone on its line, the line goes with it; alone in an item, the item does, its list counted again', () => {
  assert.equal(moved(`a\n\n«${LINK}»\n\nb¦`), `a\n\nb ${LINK}`);
  assert.equal(moved(`- a\n- «${LINK}»\n- b¦`), `- a\n- b ${LINK}`);
  assert.equal(moved(`1. «${LINK}»\n2. b\n3. c¦`), `1. b\n2. c ${LINK}`);
  assert.equal(moved(`1. a\n2. «${LINK}»\n3. b¦`), `1. a\n2. b ${LINK}`);
  // an item that holds more keeps its place
  assert.equal(moved(`- «${LINK}»\n  - under it¦`), `- \n  - under it ${LINK}`);
});

test('drag-6: never into what is content: code, a tag, the address of a link', () => {
  const inside = (text, needle) => textContentIs(stateOf(text), text.indexOf(needle) + 1);
  assert.equal(inside('a `code` b', 'code'), true);
  assert.equal(inside('```js\nconst a;\n```', 'const'), true);
  assert.equal(inside('[a](https://x.org) b', 'https'), true);
  assert.equal(inside('**bold** b', 'bold'), false);
  assert.equal(inside('- item', 'item'), false);
});

const pieceAt = (text, needle) => {
  const state = stateOf(text);
  return pieceOfDragSource(state, dragSourceAt(state, text.indexOf(needle)));
};

test('drag-8: what a grip drags, as a thing: a line of text; an item with the items under it', () => {
  assert.deepEqual(pieceAt('a *line*\nof text\n\nb', 'line'), { text: 'a *line* of text', name: 'a line of text' });
  assert.equal(pieceAt('## A heading\n', 'heading').text, 'A heading');
  const piece = pieceAt('- one\n- two **b**\n  - in\n    more\n  - other\n    - deep\n- three', 'two');
  assert.deepEqual([piece.text, piece.childList.map((one) => [one.text, (one.childList || []).map((deep) => deep.text)])], ['two **b**', [['in more', []], ['other', ['deep']]]]);
  assert.equal(pieceAt(`- ${LINK}\n`, '<UrlLink').text, LINK);
  assert.equal(pieceAt('- [ ] a task\n', 'task').text, '[ ] a task');
  // more than one paragraph: the others are under it, nothing is lost
  assert.deepEqual(pieceAt('- one\n\n  more of it\n', 'one').childList.map((one) => one.text), ['more of it']);
});

test('drag-9: what takes lines of its own says so, also inside an item', () => {
  assert.match(pieceAt('```js\nconst a = 1;\n```\n', 'const').why, /^A code block takes lines of its own$/);
  assert.match(pieceAt('- one\n  ```js\n  a\n  ```\n', 'one').why, /^A code block/);
  assert.match(pieceAt('> a quote\n', 'quote').why, /^A quote/);
  for (const hold of [folderHold, keyValueHold]) {
    const answer = hold.put({ children: '', props: {}, raw: '' }, { path: '', index: 0 }, { text: '', name: 'Code block', why: 'A code block takes lines of its own' });
    assert.match(answer.why, /^A code block takes lines of its own: a /);
  }
});

test('drag-1, drag-4: a thing moved in a folder; a folder never into itself', () => {
  const data = { children: '<li>a</li><Folder title="F"><li>b</li></Folder>', props: { title: 'T' }, raw: '' };
  assert.deepEqual(folderHold.move(data, '0/0', { path: '0/1', index: 1 }).change, { children: '<Folder title="F"><li>b</li><li>a</li></Folder>' });
  assert.match(folderHold.move(data, '0/1', { path: '0/1', index: 0 }).why, /into itself/);
  assert.equal(folderHold.take(data, '0/1').piece.text, '<Folder title="F"><li>b</li></Folder>');
  assert.equal(folderHold.take(data, '0/9'), undefined);
  // out, beside the one it was in: its name goes from the tag to a folder of its own
  assert.deepEqual(folderHold.move(data, '0/1', { path: '', index: 1 }).change, { children: '<Folder title="T"><li>a</li></Folder><Folder title="F"><li>b</li></Folder>', props: { title: undefined, icon: undefined } });
});

test('drag-10: a row of a key-value table: in its table, into another as a row, elsewhere as "key: value"', () => {
  const data = { children: '<dt>a</dt><dd>1</dd><dt>b</dt><dd>2</dd>', props: {}, raw: '' };
  assert.equal(keyValueHold.move(data, 0, { index: 2 }).change.children, '<dt>b</dt><dd>2</dd><dt>a</dt><dd>1</dd>');
  const { piece, change } = keyValueHold.take(data, 1);
  assert.equal(change.children, '<dt>a</dt><dd>1</dd>');
  assert.equal(piece.text, 'b: 2');
  assert.equal(keyValueHold.put({ children: '<dt>c</dt><dd>3</dd>' }, { index: 0 }, piece).change.children, '<dt>b</dt><dd>2</dd><dt>c</dt><dd>3</dd>');
  assert.equal(keyValueHold.put({ children: '<dt>c</dt><dd>3</dd>' }, { index: 1 }, pieceOfText(LINK)).change.children, `<dt>c</dt><dd>3</dd><dt></dt><dd>${LINK}</dd>`);
});
