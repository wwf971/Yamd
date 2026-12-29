// The rules of code blocks (code-mirror/doc/behavior/code-block.md): what the
// text becomes, where the caret goes. What is drawn where:
// code-mirror/test/ui/code-block.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureSyntaxTree } from '@codemirror/language';
import { testEditorStateBuild, testKeyPress, testStateBuild } from '../../src/test-util.js';
import { liveBlockField, liveUnitListGet } from '../../src/core/draw.js';
import { unitInsertSpecGet, unitRemoveChangeGet } from '../../src/core/unit.js';
import { codeAllRangeGet, codeBlockRemoveChangeGet, codeLeaveGet, codeLineNumbersGet, codeTypedChangeGet } from '../../src/builtin/code/code-kind.js';
import { liveConfigGet } from '../../src/core/config.js';
import { EditorView } from '@codemirror/view';
import { selectAllKeyIs } from '../../src/builtin/code/code-select.js';
import { codeSlashAction } from '../../src/builtin/code/code-slash.js';
import { fenceRead } from '../../src/kind/kind-util.js';
import { listCodeTypedSpecGet, listContentEnterGet, listUnitJoinGet } from '../../src/list/list-content.js';
import { listItemLiftGet } from '../../src/list/list-command.js';
import { dragSourceAt, dropPlaceListGet, dropSpecGet } from '../../src/list/block-drag.js';

// a text with the caret where "§" is
function caretMarked(state) {
  const doc = state.doc.toString();
  const head = state.selection.main.head;
  return `${doc.slice(0, head)}§${doc.slice(head)}`;
}

function stateAt(textWithCaret) {
  const pos = textWithCaret.indexOf('§');
  return { state: testStateBuild(textWithCaret.replace('§', '')), pos };
}

// what a change typed by the author makes of a text: "§" where it is made
// and where the caret ends
function typed(textWithCaret, insert, { userEvent = 'input.type' } = {}) {
  const { state, pos } = stateAt(textWithCaret);
  return caretMarked(state.update({ changes: { from: pos, insert }, selection: { anchor: pos + insert.length }, userEvent }).state);
}

// a change the author makes with the editor's own rules on (a deletion over a fence)
const changed = (text, change, userEvent = 'delete') => testStateBuild(text).update({ changes: change, userEvent }).state.doc.toString();

// what the editor writes itself for a key: { changes, selection } applied
const applied = (state, spec) => caretMarked(state.update({ ...spec, filter: false }).state);

// the names of the blocks of a text, from its syntax tree
function blockNameList(state) {
  const nameList = [];
  ensureSyntaxTree(state, state.doc.length, 1000).topNode.cursor().iterate((node) => {
    if (node.name === 'Document') return true;
    nameList.push(node.name);
    return node.name === 'BulletList' || node.name === 'OrderedList' || node.name === 'ListItem';
  });
  return nameList;
}

// the first fenced block of a state, as the editor reads it
function fenceOf(state) {
  let fence;
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({
    enter(node) {
      if (node.name === 'FencedCode' && !fence) fence = fenceRead(node.node, { doc: state.doc });
    },
  });
  return fence;
}

const codeOf = (state) => liveUnitListGet(state).find((unit) => unit.type === 'code');
const hiddenListGet = (state) => state.field(liveBlockField).seamList.map((seam) => state.doc.sliceString(seam.from, seam.to));

const TEXT = 'para\n\n```js\nconst a = 1;\nb();\n```\n\nafter\n';
const at = (text, needle, offset = 0) => text.indexOf(needle) + offset;

// ---- drawn ----

test('code-block-1: its fences are hidden, its lines are the block; it is one unit drawn as lines', () => {
  const state = testStateBuild(TEXT);
  const hidden = hiddenListGet(state);
  assert.ok(hidden.includes('```js\n'), 'the opening fence hidden with its line break');
  assert.ok(hidden.includes('\n```'), 'the closing fence hidden with its line break');
  const code = codeOf(state);
  assert.ok(code && code.isLines, 'a unit drawn as lines');
  assert.equal(state.doc.sliceString(code.from, code.to), '```js\nconst a = 1;\nb();\n```');
  // as the text of an item: the fence beside the bullet hidden too
  const inItem = testStateBuild('- ```js\n  x\n  ```\n');
  assert.ok(hiddenListGet(inItem).some((text) => text.startsWith('```js')), 'the opening fence beside a bullet hidden');
});

test('code-block-2: a block as the text of an item stands beside its bullet, an element of the item', () => {
  const state = testStateBuild('- a\n- ```js\n  x\n  ```\n- b\n');
  const code = codeOf(state);
  assert.equal(state.doc.sliceString(state.doc.lineAt(code.from).from, code.from), '- ', 'the block starts beside the marker');
  assert.deepEqual(blockNameList(state), ['BulletList', 'ListItem', 'ListMark', 'Paragraph', 'ListItem', 'ListMark', 'FencedCode', 'ListItem', 'ListMark', 'Paragraph']);
});

// ---- made ----

test('code-block-3: "```" typed at the start of a line makes a closed block at once', () => {
  const run = (textWithCaret, char = '`') => {
    const { state, pos } = stateAt(textWithCaret);
    const spec = codeTypedChangeGet(state, pos, char);
    return spec ? applied(state, spec) : null;
  };
  // on an empty line: the caret on the empty line between the fences
  assert.equal(run('a\n\n``§\n\nnext\n'), 'a\n\n```\n§\n```\n\nnext\n');
  const made = testStateBuild('a\n\n```\n\n```\n\nnext\n');
  assert.deepEqual(blockNameList(made), ['Paragraph', 'FencedCode', 'Paragraph'], 'what follows stays as it was');
  // "~~~" too
  assert.equal(run('``~~§', '~') === null, true, 'a fence of two kinds is none');
  assert.equal(run('~~§', '~'), '~~~\n§\n~~~');
  // as the text of an item: in the item, at its text column
  assert.equal(run('- a\n- ``§\n'), '- a\n- ```\n  §\n  ```\n');
  // after text on the line, or in code: no block
  assert.equal(run('text``§\n'), null);
  assert.equal(run('```\nx``§\n```\n'), null);
});

test('code-block-4: /code writes a closed block, the caret on its empty line; with a language, that language', () => {
  const effect = codeSlashAction.run();
  assert.equal(effect.source, '```\n\n```');
  assert.equal(effect.source.slice(0, effect.caretOffset), '```\n', 'the caret on the empty line');
  const chosen = codeSlashAction.param.itemChoose({ id: 'python' });
  assert.equal(chosen.source, '```python\n\n```');
  assert.equal(chosen.source.slice(0, chosen.caretOffset), '```python\n');
});

// ---- the caret, typing ----

test('code-block-10: Enter in the code of an item: a line of code at the item\'s text column', () => {
  const { state, pos } = stateAt('- a\n  ```js\n  x§y\n  ```\n');
  assert.equal(applied(state, listContentEnterGet(state, pos)), '- a\n  ```js\n  x\n  §y\n  ```\n');
  // a line deeper than the column keeps its indentation
  const deeper = stateAt('- a\n  ```js\n  if (x) {\n    y();§\n  }\n  ```\n');
  assert.equal(applied(deeper.state, listContentEnterGet(deeper.state, deeper.pos)), '- a\n  ```js\n  if (x) {\n    y();\n    §\n  }\n  ```\n');
});

test('code-block-11: Enter at the end of the last line: out of the block; the next item when it ends its item', () => {
  const left = (text) => {
    const state = testStateBuild(text);
    return applied(state, codeLeaveGet(state, fenceOf(state)));
  };
  // a line of its own under it
  assert.equal(left(TEXT), 'para\n\n```js\nconst a = 1;\nb();\n```\n§\n\nafter\n');
  assert.equal(left('```js\nx\n```\n'), '```js\nx\n```\n§');
  // more of the item after it: a line of the item, at its text column
  assert.equal(left('- a\n  ```js\n  x\n  ```\n  more\n'), '- a\n  ```js\n  x\n  ```\n  §\n  more\n');
  // it ends its item: the next item, numbered next
  assert.equal(left('- a\n  ```js\n  x\n  ```\n- b\n'), '- a\n  ```js\n  x\n  ```\n- §\n- b\n');
  assert.equal(left('1. a\n   ```js\n   x\n   ```\n2. b\n'), '1. a\n   ```js\n   x\n   ```\n2. §\n3. b\n');
  assert.equal(left('- ```js\n  x\n  ```\n'), '- ```js\n  x\n  ```\n- §\n');
});

test('code-block-23: pasted right after a block, right before it: where a letter typed there would stand', () => {
  for (const view of ['', ' view=label']) {
    const block = `\`\`\`js${view}\n  x\n  \`\`\``;
    const paste = (text, at, pasted) => testStateBuild(text).update({ changes: { from: at, insert: pasted }, userEvent: 'input.paste' }).state.doc.toString();
    const text = `- a\n  ${block}\n- b\n`;
    const after = text.indexOf('\n- b');
    assert.equal(paste(text, after, 'words'), `- a\n  ${block}\n  words\n- b\n`);
    assert.equal(paste(text, after, '![p](x.png)'), `- a\n  ${block}\n  ![p](x.png)\n- b\n`);
    if (!view) assert.equal(paste(`- ${block}\n- b\n`, 2, 'words'), `- words\n  ${block}\n- b\n`);
  }
});

test('code-block-13: text typed after the block: a line of its own under it, in its item', () => {
  const insert = (text, insertText = 'x') => {
    const state = testStateBuild(text);
    return applied(state, unitInsertSpecGet(state, codeOf(state).to, insertText));
  };
  assert.equal(insert('para\n\n```js\ny\n```\n\nafter\n'), 'para\n\n```js\ny\n```\nx§\n\nafter\n');
  // in an item: more of the item, at its text column
  assert.equal(insert('- a\n  ```js\n  y\n  ```\n- b\n'), '- a\n  ```js\n  y\n  ```\n  x§\n- b\n');
  assert.equal(insert('- ```js\n  y\n  ```\n- b\n'), '- ```js\n  y\n  ```\n  x§\n- b\n');
  const after = testStateBuild('- ```js\n  y\n  ```\n  x\n- b\n');
  assert.deepEqual(blockNameList(after).slice(0, 6), ['BulletList', 'ListItem', 'ListMark', 'FencedCode', 'Paragraph', 'ListItem'], 'the line typed is the item\'s');
});

test('code-block-14: text typed before the block: a line of its own above it', () => {
  const insert = (text) => {
    const state = testStateBuild(text);
    return applied(state, unitInsertSpecGet(state, codeOf(state).from, 'x'));
  };
  assert.equal(insert('para\n\n```js\ny\n```\n'), 'para\n\nx§\n```js\ny\n```\n');
  // beside a bullet: the item's text, the block under it in the item
  assert.equal(insert('- ```js\n  y\n  ```\n'), '- x§\n  ```js\n  y\n  ```\n');
});

// ---- deleting, selecting ----

test('code-block-15: its fences are never typed in or deleted alone; all its code deleted, the block stays', () => {
  // a fence, its info, the line breaks around it: held
  assert.equal(changed(TEXT, { from: at(TEXT, '```js'), to: at(TEXT, '```js', 1) }), TEXT);
  assert.equal(changed(TEXT, { from: at(TEXT, '```js') - 1, to: at(TEXT, '```js') }), TEXT);
  assert.equal(changed(TEXT, { from: at(TEXT, '```\n\nafter'), to: at(TEXT, '```\n\nafter', 3) }), TEXT);
  assert.equal(changed(TEXT, { from: at(TEXT, '```\n\nafter', 3), to: at(TEXT, '```\n\nafter', 4) }), TEXT);
  assert.equal(changed(TEXT, { from: at(TEXT, '```js', 3), insert: 'x' }, 'input.type'), TEXT);
  // a selection from the text above into the code: what it covers goes, the fence stays
  assert.equal(changed(TEXT, { from: 2, to: at(TEXT, 'a = 1') }), 'pa\n```js\na = 1;\nb();\n```\n\nafter\n');
  // all of its code: the block stays, with one empty line
  assert.equal(changed(TEXT, { from: at(TEXT, 'const'), to: at(TEXT, 'b();', 4) }), 'para\n\n```js\n\n```\n\nafter\n');
  // the marker of the item the block is the text of stays
  const inItem = '1. a\n2. ```js\n   x\n   ```\n';
  assert.equal(changed(inItem, { from: 3, to: at(inItem, 'x', 1) }), '1. \n2. ```js\n   \n   ```\n');
});

test('code-block-16: Backspace after the block (or its cross) takes it away whole, with its lines', () => {
  const removed = (text) => {
    const state = testStateBuild(text);
    return state.update({ changes: unitRemoveChangeGet(state, codeOf(state)), filter: false }).state.doc.toString();
  };
  assert.equal(removed('para\n\n```js\nx\n```\nafter\n'), 'para\n\nafter\n');
  // beside a bullet: the block, the item's marker kept
  assert.equal(removed('- ```js\n  x\n  ```\n- b\n'), '- \n- b\n');
  // the cross on its label: the same
  const state = testStateBuild('para\n\n```js\nx\n```\nafter\n');
  assert.equal(state.update({ changes: codeBlockRemoveChangeGet(state, fenceOf(state)), filter: false }).state.doc.toString(), 'para\n\nafter\n');
});

test('code-block-17: selected whole and taken away, it leaves no two empty lines in a row', () => {
  const state = testStateBuild('para\n\n```js\nx\n```\n\nafter\n');
  assert.equal(state.update({ changes: unitRemoveChangeGet(state, codeOf(state)), filter: false }).state.doc.toString(), 'para\n\nafter\n');
});

// ---- lists, dragging ----

test('code-block-18: "- " typed on the left of a block makes it the text of a new item', () => {
  // "-" typed before it: on a line of its own above it
  const state = testStateBuild('para\n\n```js\nx\n```\n');
  const dash = applied(state, unitInsertSpecGet(state, codeOf(state).from, '-'));
  assert.equal(dash, 'para\n\n-§\n```js\nx\n```\n');
  // then the space: the block beside the bullet, its lines at the item's text column
  const made = typed(dash, ' ');
  assert.equal(made.replace('§', ''), 'para\n\n- ```js\n  x\n  ```\n');
  assert.deepEqual(blockNameList(testStateBuild(made.replace('§', ''))), ['Paragraph', 'BulletList', 'ListItem', 'ListMark', 'FencedCode']);
});

test('code-block-19: Backspace on the left of a block right under a list takes it into the item above', () => {
  const joined = (text) => {
    const state = testStateBuild(text);
    const code = codeOf(state);
    return applied(state, listUnitJoinGet(state, code.from, code.to));
  };
  // under the text of the item, at its text column
  assert.equal(joined('- a\n```js\nx\n```\n').replace('§', ''), '- a\n  ```js\n  x\n  ```\n');
  // an empty item: beside its bullet
  assert.equal(joined('- a\n- \n```js\nx\n```\n'), '- a\n- §```js\n  x\n  ```\n');
  // under no list: nothing to join
  const state = testStateBuild('para\n\n```js\nx\n```\n');
  const code = codeOf(state);
  assert.equal(listUnitJoinGet(state, code.from, code.to), undefined);
});

test('code-block-20: dragged, a block goes into a list as an item, out of it, or between blocks', () => {
  const moved = (text, aboveText, belowText, level) => {
    const state = testStateBuild(text);
    const source = dragSourceAt(state, text.indexOf('x'));
    assert.equal(source.kind, 'block');
    assert.ok(!source.isTopOnly, 'a code block may go into a list');
    const gap = dropPlaceListGet(state, source).find((one) => (
      (one.aboveTo === null ? null : state.doc.lineAt(one.aboveTo).text) === aboveText
      && (one.belowFrom === null ? null : state.doc.lineAt(one.belowFrom).text) === belowText));
    assert.ok(gap, `a place between ${aboveText} and ${belowText}`);
    return state.update({ ...dropSpecGet(state, source, gap, level), filter: false }).state.doc.toString();
  };
  const text = '- a\n- b\n\n```js\nx\n```\n\nend\n';
  assert.equal(moved(text, '- a', '- b', 1), '- a\n- ```js\n  x\n  ```\n- b\n\nend\n');
  assert.equal(moved(text, 'end', null, 0), '- a\n- b\n\nend\n\n```js\nx\n```\n');
  // no place inside its own lines
  const state = testStateBuild(text);
  const placeList = dropPlaceListGet(state, dragSourceAt(state, text.indexOf('x')));
  assert.ok(placeList.every((place) => place.aboveTo === null || state.doc.lineAt(place.aboveTo).text !== '```js'), 'none between its fence and its code');
});

test('code-block-21: the code of a block in an item stays at its text column, an empty line too', () => {
  const mark = (state) => {
    const doc = state.doc.toString();
    return `${doc.slice(0, state.selection.main.head)}§${doc.slice(state.selection.main.head)}`;
  };
  // made a block of the top (Backspace right after the bullet), then given back (Backspace before it)
  let state = testStateBuild('- aaa\n- ```\n  \n  ```\n- bb\n', { anchor: 8 });
  state = state.update({ ...listItemLiftGet(state), filter: false }).state;
  assert.equal(mark(state), '- aaa\n\n§```\n\n```\n- bb\n');
  const unit = liveUnitListGet(state).find((one) => one.type === 'code');
  state = state.update({ ...listUnitJoinGet(state, unit.from, unit.to), filter: false }).state;
  assert.equal(mark(state), '- aaa\n§  ```\n  \n  ```\n- bb\n', 'its empty line at the text column');
  // typed on a line of its code written short of the column: the indentation first
  const short = testStateBuild('- aaa\n  ```\n\n  ```\n- bb\n');
  const spec = listCodeTypedSpecGet(short, 12, 'a');
  assert.equal(mark(short.update({ ...spec, filter: false }).state), '- aaa\n  ```\n  a§\n  ```\n- bb\n');
  // a line of code at its column, and code of no item: as typed
  assert.equal(listCodeTypedSpecGet(testStateBuild('- aaa\n  ```\n  y\n  ```\n'), 14, 'a'), null);
  assert.equal(listCodeTypedSpecGet(testStateBuild('```\n\n```\n'), 4, 'a'), null);
});

// ---- with all the editor has: what is typed, pasted and deleted in the code ----

// a text with the caret where "§" is, in the whole editor
const editorAt = (textWithCaret) => testEditorStateBuild(textWithCaret.replace('§', ''), { anchor: textWithCaret.indexOf('§') });
const editorTyped = (textWithCaret, keys) => caretMarked([...keys].reduce((state, key) => testKeyPress(state, key), editorAt(textWithCaret)));
const editorPasted = (textWithCaret, text, to) => {
  const state = editorAt(textWithCaret);
  const { head } = state.selection.main;
  return caretMarked(state.update({ changes: { from: head, to: to === undefined ? head : head + to, insert: text }, selection: { anchor: head + text.length }, userEvent: 'input.paste' }).state);
};
// the code blocks of a text: [language, code]
const codeListOf = (textWithCaret) => {
  const state = testStateBuild(textWithCaret.replace('§', ''));
  const list = [];
  ensureSyntaxTree(state, state.doc.length, 5000).iterate({ enter(node) { if (node.name === 'FencedCode') { const fence = fenceRead(node.node, { doc: state.doc }); list.push([fence.lang, fence.raw]); } } });
  return list;
};

test('code-block-28: the lines of a block are numbered where neither the block nor the config says otherwise', () => {
  const state = testEditorStateBuild('```js\nx\n```\n');
  assert.deepEqual(codeLineNumbersGet({ optionByName: {} }, liveConfigGet(state)), { isOn: true, start: 1 });
  assert.deepEqual(codeLineNumbersGet({ optionByName: { lineNumbers: 'false' } }, liveConfigGet(state)), { isOn: false, start: 1 });
  assert.deepEqual(codeLineNumbersGet({ optionByName: {} }, { codeLineNumbers: false }), { isOn: false, start: 1 });
});

test('code-block-29: a line of backquotes typed, pasted or left by a deletion in the code is code: the block stays whole, its fences written longer', () => {
  // the third backquote of a line: the block would end there
  const third = editorTyped('a\n\n```js\nx\n``§\ny\n```\n\nb\n', '`');
  assert.equal(third, 'a\n\n````js\nx\n```§\ny\n````\n\nb\n');
  assert.deepEqual(codeListOf(third), [['js', 'x\n```\ny']]);
  // typed on: the fences stay longer than the line
  assert.equal(editorTyped('```js\n§\n```\n', '`````'), '``````js\n`````§\n``````\n');
  // a line that would not end it changes nothing: backquotes after text, or before it
  assert.equal(editorTyped('```js\n``§js\n```\n', '`'), '```js\n```§js\n```\n');
  assert.equal(editorTyped('```js\nx ``§\n```\n', '`'), '```js\nx ```§\n```\n');
  // the marks of its own fence only
  assert.equal(editorTyped('~~~js\n``§\n~~~\n', '`'), '~~~js\n```§\n~~~\n');
  assert.equal(editorTyped('~~~js\n~~§\n~~~\n', '~'), '~~~~js\n~~~§\n~~~~\n');
  // in an item
  const item = editorTyped('- a\n  ```js\n  x\n  ``§\n  ```\n- b\n', '`');
  assert.equal(item, '- a\n  ````js\n  x\n  ```§\n  ````\n- b\n');
  assert.deepEqual(codeListOf(item), [['js', 'x\n```']]);
  // pasted: a text with blocks in it, with text around them
  const pasted = editorPasted('```md\n§\n```\n\nend\n', 'see\n```js\na\n```\nand\n````\nb\n````\nlast');
  assert.equal(pasted, '`````md\nsee\n```js\na\n```\nand\n````\nb\n````\nlast§\n`````\n\nend\n');
  assert.deepEqual(codeListOf(pasted), [['md', 'see\n```js\na\n```\nand\n````\nb\n````\nlast']]);
  // left by a deletion: the word after the backquotes taken away, two lines joined
  const state = editorAt('```md\n```js§\nx\n```\n');
  const { head } = state.selection.main;
  assert.equal(state.update({ changes: { from: head - 2, to: head }, userEvent: 'delete.backward' }).state.doc.toString(), '````md\n```\nx\n````\n');
  assert.equal(testKeyPress(editorAt('```md\n``\n§`\n```\n'), 'Backspace').doc.toString(), '````md\n```\n````\n');
  // a line of code cut in two by Shift + Enter
  assert.equal(testKeyPress(editorAt('```md\n```§js\n```\n'), 'Shift-Enter').doc.toString(), '````md\n```\njs\n````\n');
  // fences written longer than they need be stay as they are
  assert.equal(editorTyped('`````js\n``§\n`````\n', '`'), '`````js\n```§\n`````\n');
  // in its source the text is typed as it is meant
  const source = testStateBuild('```js\n``\nx\n```\n', { mode: 'source' });
  assert.equal(source.update({ changes: { from: 8, insert: '`' }, userEvent: 'input.type' }).state.doc.toString(), '```js\n```\nx\n```\n');
});

test('code-block-30: a fenced block pasted into the code of a block is its code, without the fences it came with', () => {
  assert.equal(editorPasted('```js\na\n§\n```\n', '```js\nconst b = 1;\nb();\n```'), '```js\na\nconst b = 1;\nb();§\n```\n');
  // with empty lines around it, as a copy brings them; with tildes
  assert.equal(editorPasted('```js\n§\n```\n', '\n```\nb\n```\n\n'), '```js\nb§\n```\n');
  assert.equal(editorPasted('```js\n§\n```\n', '~~~py\nb\n~~~'), '```js\nb§\n```\n');
  // into a block of no language whose code it then is alone: its language with it
  assert.equal(editorPasted('```\n§\n```\n', '```python\nprint(1)\n```'), '```python\nprint(1)§\n```\n');
  assert.equal(editorPasted('```view=label title=t\n§old\n```\n', '```python\nprint(1)\n```', 3), '```python view=label title=t\nprint(1)§\n```\n');
  assert.equal(editorPasted('```\nkept\n§\n```\n', '```python\nprint(1)\n```'), '```\nkept\nprint(1)§\n```\n');
  // what it holds may hold blocks: the fences longer
  const nested = editorPasted('```\n§\n```\n', '````md\n```js\nx\n```\n````');
  assert.equal(nested, '````md\n```js\nx\n```§\n````\n');
  assert.deepEqual(codeListOf(nested), [['md', '```js\nx\n```']]);
  // in an item: its lines at the item's text column
  assert.equal(editorPasted('- a\n  ```js\n  §\n  ```\n- b\n', '```js\nif (a) {\n  b();\n}\n```'), '- a\n  ```js\n  if (a) {\n    b();\n  }§\n  ```\n- b\n');
  // more than one block, or text beside it: pasted as it is (code-block-29)
  assert.equal(editorPasted('```\n§\n```\n', '```\na\n```\n```\nb\n```'), '````\n```\na\n```\n```\nb\n```§\n````\n');
});

// the text a selection of a state is copied as
const copiedOf = (state) => state.facet(EditorView.clipboardOutputFilter).reduce((text, filter) => filter(text, state), state.sliceDoc(state.selection.main.from, state.selection.main.to));

test('code-block-31: Ctrl + A in the code: all of the code; again: all of the document', () => {
  const selected = (state) => state.sliceDoc(state.selection.main.from, state.selection.main.to);
  for (const text of ['para\n\n```js\nconst a = 1;\n§\nb();\n```\n\nafter\n', '- a\n  ```js\n  const a = 1;\n  §\n  b();\n  ```\n- b\n']) {
    let state = testKeyPress(editorAt(text), 'Mod-a');
    assert.equal(copiedOf(state), 'const a = 1;\n\nb();');
    assert.ok(selected(state).startsWith('const') && selected(state).endsWith('b();'), selected(state));
    state = testKeyPress(state, 'Mod-a');
    assert.equal(selected(state), text.replace('§', ''));
  }
  // some of it selected: all of it. the caret beside the block, or in other text: the document
  const some = editorAt('```js\nab§cd\n```\n\nx\n');
  assert.equal(selected(testKeyPress(some.update({ selection: { anchor: 7, head: 9 } }).state, 'Mod-a')), 'abcd');
  for (const text of ['```js\nx\n```§\n\nafter\n', '```js\nx\n```\n\naf§ter\n']) assert.equal(selected(testKeyPress(editorAt(text), 'Mod-a')), text.replace('§', ''));
  assert.equal(codeAllRangeGet(testStateBuild('para\n'), 1), null);
  // the key itself: Ctrl, or Cmd on a Mac, alone
  const key = (event, isMac) => selectAllKeyIs({ key: 'a', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...event }, isMac);
  assert.deepEqual([key({ ctrlKey: true }, false), key({ metaKey: true }, true), key({ ctrlKey: true, key: 'A' }, false)], [true, true, true]);
  assert.deepEqual([key({ ctrlKey: true }, true), key({ metaKey: true }, false), key({ ctrlKey: true, shiftKey: true }, false), key({ ctrlKey: true, altKey: true }, false), key({}, false)], [false, false, false, false, false]);
});

test('code-block-32: code copied from an item is the code; code pasted into an item keeps its own indentation', () => {
  const text = '- a\n  ```py\n  if a:\n      b()\n\n      c()\n  ```\n';
  const from = text.indexOf('if a');
  const part = (anchor, head) => copiedOf(testEditorStateBuild(text).update({ selection: { anchor, head } }).state);
  assert.equal(part(from, text.indexOf('c()') + 3), 'if a:\n    b()\n\n    c()');
  assert.equal(part(from + 3, text.indexOf('b()') + 3), 'a:\n    b()', 'from the middle of a line');
  assert.equal(part(from - 2, text.indexOf('b()') + 3), 'if a:\n    b()', 'from the start of its line');
  assert.equal(part(text.indexOf('b()'), text.indexOf('b()') + 3), 'b()');
  // more than the code: the text as it is
  assert.equal(part(0, text.length), text);
  for (const code of ['if a:\n    b()\n    c()', '```py\nif a:\n    b()\n    c()\n```']) {
    assert.equal(editorPasted('- a\n  ```py\n  §\n  ```\n', code), '- a\n  ```py\n  if a:\n      b()\n      c()§\n  ```\n');
    assert.equal(editorPasted('```py\n§\n```\n', code), '```py\nif a:\n    b()\n    c()§\n```\n');
  }
  // in the text of an item, not in code: as before, what its lines share is taken off
  assert.equal(editorPasted('- §\n', 'a\n    b'), '- a\n  b§\n');
});
