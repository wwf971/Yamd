import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../../test-util.js';
import { codeBlockRemoveChangeGet, codeFenceRead, codeLeaveGet, codeLineNumbersGet, codeViewGet } from './code-kind.js';
import { codePanelTextGet, codePanelTextRead } from './CodeIcon.js';
import { fenceInfoRead, fenceInfoWrite, fenceRead } from '../../kind/kind-util.js';
import { liveInLineListGet, liveUnitListGet } from '../../core/draw.js';
import { liveConfigBuild } from '../../live-config.js';
import { ensureSyntaxTree } from '@codemirror/language';

function changed(text, change) {
  const state = testStateBuild(text);
  return state.update({ changes: change, userEvent: 'delete' }).state.doc.toString();
}
const at = (text, needle, offset = 0) => text.indexOf(needle) + offset;

const TEXT = 'para\n\n```js\nconst a = 1;\nb();\n```\n\nafter\n';

test('the fences of a code block are not typed in or deleted on their own', () => {
  assert.equal(changed(TEXT, { from: at(TEXT, '```js'), to: at(TEXT, '```js', 1) }), TEXT);
  assert.equal(changed(TEXT, { from: at(TEXT, 'js'), to: at(TEXT, 'js', 2) }), TEXT);
  assert.equal(changed(TEXT, { from: at(TEXT, '```\n\nafter'), to: at(TEXT, '```\n\nafter', 3) }), TEXT);
  // the line breaks around them: no line joins a fence
  assert.equal(changed(TEXT, { from: at(TEXT, '```js') - 1, to: at(TEXT, '```js') }), TEXT);
  assert.equal(changed(TEXT, { from: at(TEXT, '\n\nafter'), to: at(TEXT, '\n\nafter', 1) }), TEXT);
});

test('a change across a fence keeps the block whole; one over the whole block takes it', () => {
  // from the paragraph into the code: what is selected goes, the fence stays
  assert.equal(changed(TEXT, { from: 2, to: at(TEXT, 'a = 1') }), 'pa\n```js\na = 1;\nb();\n```\n\nafter\n');
  // from the code to after it
  assert.equal(changed(TEXT, { from: at(TEXT, 'b();'), to: at(TEXT, 'after', 2) }), 'para\n\n```js\nconst a = 1;\n\n```\nter\n');
  assert.equal(changed(TEXT, { from: 0, to: TEXT.length }), '');
  // all of its code deleted: the block stays, empty
  assert.equal(changed(TEXT, { from: at(TEXT, 'const'), to: at(TEXT, 'b();', 4) }), 'para\n\n```js\n\n```\n\nafter\n');
});

test('a block that is the text of an item keeps its marker', () => {
  const text = '1. a\n2. ```js\n   x\n   ```\n';
  assert.equal(changed(text, { from: 3, to: at(text, 'x', 1) }), '1. \n2. ```js\n   \n   ```\n');
});

test('a block taken away whole: its lines; after a marker, the block alone', () => {
  const blockOf = (text) => {
    const state = testStateBuild(text);
    let fence;
    ensureSyntaxTree(state, state.doc.length, 1000).iterate({ enter(node) { if (node.name === 'FencedCode' && !fence) fence = fenceRead(node.node, { doc: state.doc }); } });
    return state.update({ changes: codeBlockRemoveChangeGet(state, fence), filter: false }).state.doc.toString();
  };
  assert.equal(blockOf(TEXT), 'para\n\n\nafter\n');
  assert.equal(blockOf('- ```js\n  x\n  ```\n- b\n'), '- \n- b\n');
});

// Enter at the end of the last line of the block: the caret leaves it; "§"
// where the caret goes
function left(text) {
  const state = testStateBuild(text);
  let fence;
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({ enter(node) { if (node.name === 'FencedCode' && !fence) fence = fenceRead(node.node, { doc: state.doc }); } });
  const next = state.update({ ...codeLeaveGet(state, fence), filter: false }).state;
  const doc = next.doc.toString();
  const caret = next.selection.main.head;
  return `${doc.slice(0, caret)}§${doc.slice(caret)}`;
}

test('Enter at the end of the last line: out of the block', () => {
  // a line of its own under it, the blank line before what follows kept
  assert.equal(left(TEXT), 'para\n\n```js\nconst a = 1;\nb();\n```\n§\n\nafter\n');
  // nothing after it but an empty line: the caret goes there
  assert.equal(left('```js\nx\n```\n'), '```js\nx\n```\n§');
  // in an item, under the block at the text column of the item
  assert.equal(left('- a\n  ```js\n  x\n  ```\n  more\n'), '- a\n  ```js\n  x\n  ```\n  §\n  more\n');
});

test('Enter at the end of the last line of a block that ends its item: the next item', () => {
  assert.equal(left('- a\n  ```js\n  x\n  ```\n- b\n'), '- a\n  ```js\n  x\n  ```\n- §\n- b\n');
  assert.equal(left('1. a\n   ```js\n   x\n   ```\n2. b\n'), '1. a\n   ```js\n   x\n   ```\n2. §\n3. b\n');
  assert.equal(left('- a\n  - b\n    ```js\n    x\n    ```\n'), '- a\n  - b\n    ```js\n    x\n    ```\n  - §\n');
});

// ---- its info, its views, its line numbers ----

function fenceOf(text, config) {
  const state = testStateBuild(text, config ? { config } : undefined);
  let fence;
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({
    enter(node) {
      if (node.name === 'FencedCode' && !fence) fence = fenceRead(node.node, { doc: state.doc });
    },
  });
  return fence;
}

test('the info of a fence: its language first, then options in their order', () => {
  assert.deepEqual(fenceInfoRead('py view=icon title="a b.py" lineNumbers=5'), { lang: 'py', optionByName: { view: 'icon', title: 'a b.py', lineNumbers: '5' } });
  assert.deepEqual(fenceInfoRead('js lineNumbers'), { lang: 'js', optionByName: { lineNumbers: true } });
  // an option alone is no language
  assert.deepEqual(fenceInfoRead('view=plain'), { lang: '', optionByName: { view: 'plain' } });
  assert.deepEqual(fenceInfoRead(''), { lang: '', optionByName: {} });
  // written back as it was read; an option taken away is left out
  for (const info of ['py view=icon title="a b.py" lineNumbers=5', 'js lineNumbers', 'view=plain', 'python', '']) assert.equal(fenceInfoWrite(fenceInfoRead(info)), info);
  assert.equal(fenceInfoWrite({ lang: 'js', optionByName: { view: undefined, title: 'x y', lineNumbers: true, off: false } }), 'js title="x y" lineNumbers');
  // without a language, a name alone never stands first: it would be read as the language
  assert.equal(fenceInfoWrite({ lang: '', optionByName: { lineNumbers: true } }), 'lineNumbers=true');
  assert.equal(fenceInfoWrite({ lang: '', optionByName: { lineNumbers: true, view: 'label' } }), 'lineNumbers=true view=label');
  assert.equal(fenceInfoWrite({ lang: '', optionByName: { view: 'label', lineNumbers: true } }), 'view=label lineNumbers');
  for (const optionByName of [{ lineNumbers: true }, { lineNumbers: true, view: 'label' }, { view: 'label', lineNumbers: true }]) {
    const read = fenceInfoRead(fenceInfoWrite({ lang: '', optionByName }));
    assert.equal(read.lang, '');
    assert.deepEqual(codeLineNumbersGet({ optionByName: read.optionByName }, {}), { isOn: true, start: 1 });
  }
});

test('a block with no language whose info begins with lineNumbers: numbered, and of no language', () => {
  const read = (text) => {
    const state = testStateBuild(text);
    let fence;
    ensureSyntaxTree(state, state.doc.length, 5000).iterate({ enter(node) { if (node.name === 'FencedCode' && !fence) fence = codeFenceRead(node.node, { doc: state.doc }); } });
    return fence;
  };
  const fence = read('```lineNumbers view=label\nx = 1\n```\n');
  assert.equal(fence.lang, '');
  assert.deepEqual(fence.optionByName, { lineNumbers: true, view: 'label' });
  assert.deepEqual(codeLineNumbersGet(fence, {}), { isOn: true, start: 1 });
  // a language is a language
  assert.equal(read('```python lineNumbers\nx = 1\n```\n').lang, 'python');
});

test('a fence read gives its language and its options apart', () => {
  const fence = fenceOf('```py view=icon title="area.py"\nx = 1\n```\n');
  assert.equal(fence.lang, 'py');
  assert.deepEqual(fence.optionByName, { view: 'icon', title: 'area.py' });
  assert.equal(fence.raw, 'x = 1');
  assert.equal(fenceOf('``` view=plain\nx\n```\n').lang, '');
});

test('how a block is displayed: what its info says, else the config, else a card', () => {
  const fence = (info) => ({ optionByName: fenceInfoRead(info).optionByName });
  assert.equal(codeViewGet(fence('js'), {}), 'card');
  assert.equal(codeViewGet(fence('js view=icon'), {}), 'icon');
  assert.equal(codeViewGet(fence('js view=label'), {}), 'label', 'the compact views every thing shares: label and icon');
  assert.equal(codeViewGet(fence('js view=plain'), { codeView: 'icon' }), 'plain');
  assert.equal(codeViewGet(fence('js'), { codeView: 'plain' }), 'plain');
  // a view nobody knows is not one
  assert.equal(codeViewGet(fence('js view=poster'), {}), 'card');
  assert.equal(codeViewGet(fence('js'), { codeView: 'poster' }), 'card');
});

test('whether its lines are numbered, and from which number', () => {
  const fence = (info) => ({ optionByName: fenceInfoRead(info).optionByName });
  // numbered, unless the config says no
  assert.deepEqual(codeLineNumbersGet(fence('js'), {}), { isOn: true, start: 1 });
  assert.deepEqual(codeLineNumbersGet(fence('js'), { codeLineNumbers: true }), { isOn: true, start: 1 });
  assert.deepEqual(codeLineNumbersGet(fence('js'), { codeLineNumbers: false }), { isOn: false, start: 1 });
  assert.deepEqual(codeLineNumbersGet(fence('js lineNumbers'), {}), { isOn: true, start: 1 });
  assert.deepEqual(codeLineNumbersGet(fence('js lineNumbers=5'), {}), { isOn: true, start: 5 });
  assert.deepEqual(codeLineNumbersGet(fence('js lineNumbers=false'), { codeLineNumbers: true }), { isOn: false, start: 1 });
  assert.deepEqual(codeLineNumbersGet(fence('js lineNumbers=many'), {}), { isOn: false, start: 1 });
  assert.deepEqual(codeLineNumbersGet(fence('js lineNumbers=false'), {}), { isOn: false, start: 1 });
});

test('the label and icon views are drawn in the line, one thing in place of its lines; the other views are its lines', () => {
  const unitOf = (text) => liveUnitListGet(testStateBuild(text)).map((unit) => [unit.type, Boolean(unit.isLines)]);
  assert.deepEqual(unitOf('```js\na\n```\n'), [['code', true]]);
  assert.deepEqual(unitOf('```js view=plain lineNumbers\na\n```\n'), [['code', true]]);
  for (const view of ['icon', 'label']) {
    assert.deepEqual(unitOf(`\`\`\`js view=${view}\na\n\`\`\`\n`), []);
    assert.deepEqual(liveInLineListGet(testStateBuild(`\`\`\`js view=${view}\na\n\`\`\`\n`)).map((place) => place.type), ['codeIcon']);
  }
  // the config says what holds where the info says nothing
  const state = testStateBuild('```js\na\n```\n', { config: liveConfigBuild({ codeView: 'icon' }) });
  assert.deepEqual(liveInLineListGet(state).map((place) => place.type), ['codeIcon']);
});

test('the block a tile opens in its panel: one fenced block, read back as code', () => {
  const text = codePanelTextGet({ lang: 'js', raw: 'a();\nb();', lineNumbers: '5' });
  assert.equal(text, '```js view=card lineNumbers=5\na();\nb();\n```');
  assert.deepEqual(codePanelTextRead(text), { lang: 'js', raw: 'a();\nb();' });
  // its fence is longer than any run of backquotes its lines start with
  const nested = codePanelTextGet({ lang: 'md', raw: '```js\nx\n```' });
  assert.ok(nested.startsWith('````md view=card\n'));
  assert.deepEqual(codePanelTextRead(nested), { lang: 'md', raw: '```js\nx\n```' });
  assert.deepEqual(codePanelTextRead(codePanelTextGet({ lang: '', raw: '' })), { lang: '', raw: '' });
  // numbered, with no language: the option is no language of the block in the panel
  assert.equal(codePanelTextGet({ lang: '', raw: 'x', lineNumbers: 'true' }), '``` view=card lineNumbers\nx\n```');
  assert.deepEqual(fenceInfoRead(' view=card lineNumbers'), { lang: '', optionByName: { view: 'card', lineNumbers: true } });
  // what is no fenced block is not read
  assert.equal(codePanelTextRead('just text'), undefined);
  assert.equal(codePanelTextRead('```js\nno closing fence'), undefined);
});
