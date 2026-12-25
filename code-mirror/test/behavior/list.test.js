// The rules of lists (code-mirror/doc/behavior/list.md): what the text
// becomes, and what the drawing is told. What is drawn where:
// code-mirror/test/ui/list.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ensureSyntaxTree } from '@codemirror/language';
import { Transaction } from '@codemirror/state';
import { testEditorStateBuild, testKeyPress, testStateBuild } from '../../src/test-util.js';
import { liveBlockField, liveUnitListGet } from '../../src/core/draw.js';
import { unitEnterBeforeGet, unitEnterGet, unitInsertSpecGet } from '../../src/core/unit.js';
import { compDefine } from '../../src/comp/comp-define.js';
import { liveConfigBuild } from '../../src/live-config.js';
import { listBlankAfterBackspaceGet, listItemLiftGet, listKeymap, listLevelManyChangeGet } from '../../src/list/list-command.js';
import { listContentEnterGet, listLineBreakGet, listUnitJoinGet, markupContinueEnter } from '../../src/list/list-content.js';
import { taskBoxBackspaceChangeGet, taskBoxEnterAfterChangeGet, taskBoxEnterBeforeChangeGet, taskTypedChangeGet } from '../../src/list/task-input.js';
import { dragSourceAt, dropPlaceListGet, dropSpecGet } from '../../src/list/block-drag.js';
import { codeLeaveGet } from '../../src/builtin/code/code-kind.js';
import { fenceRead } from '../../src/kind/kind-util.js';

const CSS = readFileSync(new URL('../../src/LiveEditor.css', import.meta.url), 'utf8');

// an mdx document with a callout, as the test page has
const configCallout = liveConfigBuild({ compByName: { Callout: compDefine(() => null) } });
const mdxStateBuild = (text) => testStateBuild(text, { config: configCallout, format: 'mdx' });

const caretMarked = (state) => {
  const doc = state.doc.toString();
  const head = state.selection.main.head;
  return `${doc.slice(0, head)}§${doc.slice(head)}`;
};

// a change of the editor applied: the text with "§" where the caret goes
const applied = (state, result) => (result ? caretMarked(state.update({ ...result, filter: false }).state) : null);

// what the author types where "§" stands
function typed(textWithCaret, insert, { stateBuild = testStateBuild } = {}) {
  const pos = textWithCaret.indexOf('§');
  const state = stateBuild(textWithCaret.replace('§', ''));
  return caretMarked(state.update({ changes: { from: pos, insert }, selection: { anchor: pos + insert.length }, userEvent: 'input.type' }).state);
}

// a command of a key run on a state, as a view would run it
function keyRun(command, textWithCaret) {
  const pos = textWithCaret.indexOf('§');
  const view = {
    state: testStateBuild(textWithCaret.replace('§', ''), { anchor: pos }),
    dispatch(spec) { view.state = view.state.update(spec).state; },
  };
  const isRun = command(view);
  return isRun ? caretMarked(view.state) : null;
}

// the line decorations of the block layer, by the line they stand on: { class, style }
function lineDrawList(state) {
  const byLine = new Map();
  for (const iter = state.field(liveBlockField).deco.iter(); iter.value; iter.next()) {
    const { spec } = iter.value;
    if (!spec.class || iter.from !== iter.to) continue;
    const number = state.doc.lineAt(iter.from).number;
    const draw = byLine.get(number) || { class: '', style: '' };
    byLine.set(number, { class: `${draw.class} ${spec.class}`.trim(), style: `${draw.style};${spec.attributes?.style || ''}` });
  }
  return byLine;
}

// the class names of the widgets of the block layer, in order
function widgetClassList(state) {
  const list = [];
  for (const iter = state.field(liveBlockField).deco.iter(); iter.value; iter.next()) {
    const className = iter.value.spec.widget?.spec?.className;
    if (className) list.push(className);
  }
  return list;
}

// the nodes of a name, each with the names of the nodes holding it
function nodeParentList(state, name) {
  const list = [];
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({
    enter(node) {
      if (node.name !== name) return;
      const parentList = [];
      for (let parent = node.node.parent; parent; parent = parent.parent) parentList.push(parent.name);
      list.push(parentList);
    },
  });
  return list;
}

const hiddenListGet = (state) => state.field(liveBlockField).seamList.map((seam) => state.doc.sliceString(seam.from, seam.to));

const depthOf = (style) => Number(/--lv-li-depth:(\d+)/.exec(style)?.[1] ?? 0);

test('list-1: anything in an item is read as the item\'s and drawn at its depth', () => {
  const text = '- a\n  - b\n    ```js\n    x\n    ```\n    | t |\n    | - |\n    | 1 |\n\n    > q\n    <Callout>\n    kids\n    </Callout>\n';
  const state = mdxStateBuild(text);
  for (const name of ['FencedCode', 'Table', 'Blockquote']) {
    const [parentList] = nodeParentList(state, name);
    assert.ok(parentList, name);
    assert.equal(parentList.filter((one) => one === 'ListItem').length, 2, `${name} in the item of the item`);
  }
  // every line of what the item holds stands at the depth of the item
  const drawList = lineDrawList(state);
  for (const needle of ['```js', '    x', '> q']) {
    const number = state.doc.lineAt(text.indexOf(needle)).number;
    assert.equal(depthOf(drawList.get(number)?.style || ''), 2, needle);
  }
  // a block drawn as one is a unit of the item
  const unitList = liveUnitListGet(state);
  assert.ok(unitList.some((unit) => text.slice(unit.from, unit.to).trimStart().startsWith('| t |')), 'the table');
  assert.ok(unitList.some((unit) => text.slice(unit.from, unit.to).trimStart().startsWith('<Callout>')), 'the callout');
});

test('list-3: a level steps in by 0.96 of the size of the text', () => {
  assert.match(CSS, /--lv-li-step:\s*0\.96em;/);
  const drawList = lineDrawList(testStateBuild('- a\n  - b\n    - c\n'));
  assert.deepEqual([1, 2, 3].map((number) => depthOf(drawList.get(number).style)), [1, 2, 3]);
  assert.match(drawList.get(3).style, /--lv-li-indent:calc\(3 \* var\(--lv-li-step\)/);
});

test('list-4: the bullet is a dot of 0.4, the gap before the text 0.32; the same before a code block', () => {
  assert.match(CSS, /--lv-li-dot-size:\s*0\.4em;/);
  assert.match(CSS, /--lv-li-mark-gap:\s*0\.32em;/);
  // a code line is in a smaller face: the size of the dot and the gap are
  // lengths worked out where they are set, never ems of the code's face
  assert.match(CSS, /@property --lv-li-dot-size \{ syntax: '<length>'/);
  assert.match(CSS, /@property --lv-li-mark-gap \{ syntax: '<length>'/);
  assert.deepEqual(widgetClassList(testStateBuild('- ```js\n  x\n  ```\n- text\n')).filter((one) => one.includes('lv-li-mark')), ['lv-li-mark is-dot', 'lv-li-mark is-dot']);
});

test('list-5: the items of a numbered list take the room of its longest number', () => {
  const drawList = lineDrawList(testStateBuild('8. a\n9. b\n10. c\n'));
  const ownList = [1, 2, 3].map((number) => /--lv-li-own:([^;]*)/.exec(drawList.get(number).style)[1]);
  assert.deepEqual(new Set(ownList).size, 1, 'one room for all');
  assert.match(ownList[0], /2 \* var\(--lv-li-digit\)/);
});

test('list-6: a task keeps its bullet or its number before its box', () => {
  assert.deepEqual(widgetClassList(testStateBuild('- [ ] task\n\n1. [x] done\n')).filter((one) => one.includes('lv-li-mark')), ['lv-li-mark is-dot is-task', 'lv-li-mark is-number is-task']);
});

// "]" typed where "§" stands (task-input.js reads what is typed before it)
function bracketTyped(textWithCaret) {
  const pos = textWithCaret.indexOf('§');
  const state = testStateBuild(textWithCaret.replace('§', ''));
  return applied(state, taskTypedChangeGet(state, pos));
}

test('list-34: a line outside a list starting with a box: a box, as in a list', () => {
  const nameListOf = (text) => {
    const nameList = [];
    ensureSyntaxTree(testStateBuild(text), text.length, 1000).iterate({ enter(node) { nameList.push(node.name); } });
    return nameList;
  };
  for (const text of ['[ ] a line of the top\n', '[x] done\n', '[ ]\n', '> [ ] in a quote\n']) assert.ok(nameListOf(text).includes('TaskMarker'), text);
  // not a box: brackets with no space after them, other words in them, a link
  for (const text of ['[ ]x\n', '[a] b\n', 'a [ ] b\n', '[x]: https://x.org\n']) assert.ok(!nameListOf(text).includes('TaskMarker'), text);
  // Backspace right after it: the box goes whole
  const state = testStateBuild('[ ] a line\n', { anchor: 4 });
  assert.equal(applied(state, taskBoxBackspaceChangeGet(state)), '§a line\n');
});

test('list-7: "[]" typed at the start of an item or of a line makes a box at once', () => {
  assert.equal(bracketTyped('- [§'), '- [ ] §');
  assert.equal(bracketTyped('1. [x§text'), '1. [x] §text');
  assert.equal(bracketTyped('para\n[§'), 'para\n- [ ] §');
  // elsewhere, or in code: text
  assert.equal(bracketTyped('an array [§'), null);
  assert.equal(bracketTyped('`[§'), null);
  assert.equal(bracketTyped('```\n[§\n```'), null);
});

test('list-31, list-32: Enter right after a box cuts the item; right before it, an empty item above', () => {
  const run = (getter, textWithCaret) => {
    const pos = textWithCaret.indexOf('§');
    const state = testStateBuild(textWithCaret.replace('§', ''), { anchor: pos });
    return applied(state, getter(state));
  };
  assert.equal(run(taskBoxEnterAfterChangeGet, '- [ ] §click into it\n'), '- [ ]\n- [ ] §click into it\n');
  assert.equal(run(taskBoxEnterAfterChangeGet, '- [x] §done\n'), '- [x]\n- [ ] §done\n');
  // nothing after the box: left to the list (an empty task)
  assert.equal(run(taskBoxEnterAfterChangeGet, '- [ ] §\n'), null);
  assert.equal(run(taskBoxEnterBeforeChangeGet, '- §[ ] click\n'), '- \n- §[ ] click\n');
  assert.equal(run(taskBoxEnterBeforeChangeGet, '  1. §[ ] two\n'), '  1. \n  1. §[ ] two\n');
  // Backspace right after the box: the box with its space
  const state = testStateBuild('- [ ] click\n', { anchor: 6 });
  assert.equal(applied(state, taskBoxBackspaceChangeGet(state)), '- §click\n');
});

test('list-36: Enter in a list whose items stand apart: the new item right under the item, no empty line before it', () => {
  const entered = (textWithCaret) => {
    const pos = textWithCaret.indexOf('§');
    let state = testStateBuild(textWithCaret.replace('§', ''), { anchor: pos });
    const view = {
      get state() { return state; },
      dispatch(what) { state = what instanceof Transaction ? what.state : state.update(what).state; },
    };
    markupContinueEnter(view);
    return caretMarked(state);
  };
  assert.equal(entered('- first\n\n- HENNGE ![image.png|label](x.png)§\n'), '- first\n\n- HENNGE ![image.png|label](x.png)\n- §\n');
  assert.equal(entered('- first\n\n- ab§cd\n\n- next\n'), '- first\n\n- ab\n- §cd\n\n- next\n');
  // numbered: the numbers after it counted again
  assert.equal(entered('1. a\n\n2. b§\n\n3. c\n'), '1. a\n\n2. b\n3. §\n\n4. c\n');
  assert.equal(entered('> - a\n>\n> - b§\n'), '> - a\n>\n> - b\n> - §\n');
  // a list whose items stand together: as before
  assert.equal(entered('- a\n- b§\n'), '- a\n- b\n- §\n');
});

test('list-33: Enter in the middle of an item or a quote: the part after the caret right after its marker', () => {
  const entered = (textWithCaret) => {
    const pos = textWithCaret.indexOf('§');
    let state = testStateBuild(textWithCaret.replace('§', ''), { anchor: pos });
    const view = {
      get state() { return state; },
      dispatch(what) { state = what instanceof Transaction ? what.state : state.update(what).state; },
    };
    markupContinueEnter(view);
    return caretMarked(state);
  };
  assert.equal(entered('- one §two\n'), '- one\n- §two\n');
  assert.equal(entered('- [ ] click §into it\n'), '- [ ] click\n- [ ] §into it\n');
  assert.equal(entered('> quote one §two\n'), '> quote one\n> §two\n');
  assert.equal(entered('1. one §two\n'), '1. one\n2. §two\n');
});

test('list-8: a box goes whole, never a bracket of it', () => {
  const removed = (from, to) => testStateBuild('- [ ] task\n').update({ changes: { from, to }, userEvent: 'delete.backward' }).state.doc.toString();
  assert.equal(removed(2, 6), '- task\n', 'the box with its space');
  assert.equal(removed(4, 5), '- [ ] task\n', 'its "]" alone');
  assert.equal(removed(2, 3), '- [ ] task\n', 'its "[" alone');
  assert.equal(removed(5, 6), '- [ ] task\n', 'its space alone');
});

// Enter right after or right before the block at "§"
function enteredBeside(textWithCaret) {
  const pos = textWithCaret.indexOf('§');
  const state = mdxStateBuild(textWithCaret.replace('§', ''));
  const unitList = liveUnitListGet(state);
  const unitBefore = unitList.find((unit) => unit.to === pos);
  return applied(state, unitBefore ? unitEnterGet(state, unitBefore) : unitEnterBeforeGet(state, unitList.find((unit) => unit.from === pos)));
}

// Enter at the end of the last line of the code block of a text
function enteredCode(textWithCaret) {
  const state = testStateBuild(textWithCaret.replace('§', ''));
  let fence;
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({ enter(node) { if (node.name === 'FencedCode') fence = fenceRead(node.node, { doc: state.doc, state }); } });
  return applied(state, codeLeaveGet(state, fence));
}

const enteredContent = (textWithCaret) => {
  const pos = textWithCaret.indexOf('§');
  const state = testStateBuild(textWithCaret.replace('§', ''));
  return applied(state, listContentEnterGet(state, pos));
};

test('list-9: Enter right after a block that ends its item: a new empty item', () => {
  // a callout
  assert.equal(enteredBeside('- a\n  <Callout>\n  kids\n  </Callout>§\n- b\n'), '- a\n  <Callout>\n  kids\n  </Callout>\n- §\n- b\n');
  // numbered: the next number, the numbers after counted again
  assert.equal(enteredBeside('1. a\n   <Callout>\n   kids\n   </Callout>§\n2. b\n'), '1. a\n   <Callout>\n   kids\n   </Callout>\n2. §\n3. b\n');
  // a table
  assert.equal(enteredContent('1. a\n2. t:\n   | a |\n   | - |\n   | 1 |§\n3. c\n'), '1. a\n2. t:\n   | a |\n   | - |\n   | 1 |\n3. §\n4. c\n');
  assert.equal(enteredContent('- t:\n  | a |\n  | - |\n  | 1 |§\n'), '- t:\n  | a |\n  | - |\n  | 1 |\n- §\n');
  // a code block: Enter on its last line
  assert.equal(enteredCode('- a\n  ```js\n  x§\n  ```\n- b\n'), '- a\n  ```js\n  x\n  ```\n- §\n- b\n');
  assert.equal(enteredCode('1. a\n   ```js\n   x§\n   ```\n'), '1. a\n   ```js\n   x\n   ```\n2. §\n');
});

test('list-10: Enter right after a block with more of its item after it: a line of the item', () => {
  assert.equal(enteredBeside('- a\n  <Callout>\n  kids\n  </Callout>§\n  more\n'), '- a\n  <Callout>\n  kids\n  </Callout>\n  §\n  more\n');
  assert.equal(enteredContent('- t:\n  | a |\n  | - |\n  | 1 |§\n\n  after\n'), '- t:\n  | a |\n  | - |\n  | 1 |\n\n  §\n\n  after\n');
});

test('list-11: Enter right before a block beside a bullet: an empty item above it', () => {
  assert.equal(enteredBeside('- §<Callout>\n  kids\n  </Callout>\n'), '- \n- §<Callout>\n  kids\n  </Callout>\n');
  assert.equal(enteredBeside('1. §<Callout>\n   kids\n   </Callout>\n2. b\n'), '1. \n2. §<Callout>\n   kids\n   </Callout>\n3. b\n');
});

// Backspace right before the first block of a text
function joined(text, stateBuild = mdxStateBuild) {
  const state = stateBuild(text);
  const unit = liveUnitListGet(state)[0];
  return applied(state, listUnitJoinGet(state, unit.from, unit.to));
}

test('list-12: Backspace right before a block right under a list: the block goes into the item above', () => {
  // right under the item's text: the empty line between goes (it would show in the item)
  assert.equal(joined('- a\n\n<Callout>\nkids\n</Callout>\n'), '- a\n§  <Callout>\n  kids\n  </Callout>\n');
  // the empty line of its code at the text column too (code-block-21)
  assert.equal(joined('- aaa\n\n```\n\n```\n'), '- aaa\n§  ```\n  \n  ```\n');
  assert.equal(joined('1. a\n```js\nx\n```\n'), '1. a\n§   ```js\n   x\n   ```\n');
  // an item of its bullet alone: the block beside the bullet
  assert.equal(joined('- \n| a |\n| - |\n| 1 |\n'), '- §| a |\n  | - |\n  | 1 |\n');
  // the deepest item right above
  assert.equal(joined('- a\n  - b\n<Callout>\nkids\n</Callout>\n'), '- a\n  - b\n§    <Callout>\n    kids\n    </Callout>\n');
  // under no list it stays where it is
  assert.equal(joined('text\n\n<Callout>\nkids\n</Callout>\n'), null);
});

test('list-13: "- " typed right before a block makes it the text of a new item', () => {
  // the "-" goes to a line of its own above the block, the space joins them
  const state = testStateBuild('text\n\n```js\nx\n```\n');
  const dash = applied(state, unitInsertSpecGet(state, liveUnitListGet(state)[0].from, '-'));
  assert.equal(dash, 'text\n\n-§\n```js\nx\n```\n');
  assert.equal(typed(dash, ' '), 'text\n\n- §```js\n  x\n  ```\n');
  assert.equal(typed('text\n\n-§\n<Callout>\nkids\n</Callout>\n', ' ', { stateBuild: mdxStateBuild }), 'text\n\n- §<Callout>\n  kids\n  </Callout>\n');
});

test('list-14: a line typed right under the text of an item is not more of it', () => {
  assert.equal(typed('- an item\n§', 'q'), '- an item\n\nq§');
  assert.equal(typed('1. an item\n§\n', 'q'), '1. an item\n\nq§\n');
  // the empty line written before it is no line on the page: it stays on its row
  assert.ok(hiddenListGet(testStateBuild('- an item\n\nq')).includes('\n'));
  // at the text of the item: more of the item; a marker: the next item
  assert.equal(typed('- an item\n  §\n', 'q'), '- an item\n  q§\n');
  assert.equal(typed('- an item\n§', '-'), '- an item\n-§');
  assert.equal(typed('1. an item\n§', '2'), '1. an item\n2§');
  // under an item inside an item, at the text of the outer one: the outer item's
  assert.equal(typed('- a\n  - b\n  §', 'q'), '- a\n  - b\n\n  q§');
});

test('list-15: the empty line ending a list after its text is no line on the page', () => {
  assert.ok(hiddenListGet(testStateBuild('- an item\n\nafter\n')).includes('\n'));
  assert.ok(hiddenListGet(testStateBuild('1. an item\n\nafter\n')).includes('\n'));
  assert.ok(hiddenListGet(testStateBuild('- [ ] a task\n\nafter\n')).includes('\n'));
  // before another list, and as the last line: shown
  assert.ok(!hiddenListGet(testStateBuild('- a\n\n1. b\n')).includes('\n'));
  assert.ok(!hiddenListGet(testStateBuild('- a\n\n- b\n')).includes('\n'));
  assert.ok(!hiddenListGet(testStateBuild('- a\n')).includes('\n'));
});

test('list-16: Enter on an empty item: another empty item under it', () => {
  const enterEmpty = listKeymap.find((binding) => binding.key === 'Enter').run;
  assert.equal(keyRun(enterEmpty, '- a\n- §'), '- a\n- \n- §');
  assert.equal(keyRun(enterEmpty, '- aaa\n  ```\n  bbb\n  ```\n- \n- §\n'), '- aaa\n  ```\n  bbb\n  ```\n- \n- \n- §\n');
  // the next number, the numbers after it counted again
  assert.equal(keyRun(enterEmpty, '1. a\n2. §\n3. b\n'), '1. a\n2. \n3. §\n4. b\n');
  // a task: an empty task; inside an item: of the same list
  assert.equal(keyRun(enterEmpty, '- [ ] §\n'), '- [ ] \n- [ ] §\n');
  assert.equal(keyRun(enterEmpty, '- a\n  - §'), '- a\n  - \n  - §');
});

test('list-39: Tab moves the item alone a level in (listIndentMode item, the default), or with all it holds (subtree)', () => {
  const tab = listKeymap.find((binding) => binding.key === 'Tab').run;
  const tabbed = (text, config) => {
    const pos = text.indexOf('§');
    const view = { state: testStateBuild(text.replace('§', ''), { anchor: pos, config }), dispatch(spec) { view.state = view.state.update(spec).state; } };
    tab(view);
    return caretMarked(view.state);
  };
  const subtree = liveConfigBuild({ listIndentMode: 'subtree' });
  assert.equal(tabbed('- a\n- §b\n  - c\n  - d\n'), '- a\n  - §b\n  - c\n  - d\n');
  assert.equal(tabbed('- a\n- §b\n  - c\n  - d\n', subtree), '- a\n  - §b\n    - c\n    - d\n');
  // in a numbered list it starts its items' list, the numbers counted on
  assert.equal(tabbed('1. a\n2. §b\n   1. c\n   2. d\n3. e\n'), '1. a\n   1. §b\n   2. c\n   3. d\n2. e\n');
  // Shift + Tab: always with all it holds
  const shiftTab = listKeymap.find((binding) => binding.key === 'Tab').shift;
  const view = { state: testStateBuild('- a\n  - b\n    - c\n', { anchor: 8 }), dispatch(spec) { view.state = view.state.update(spec).state; } };
  shiftTab(view);
  assert.equal(view.state.doc.toString(), '- a\n- b\n  - c\n');
});

test('list-26: Enter at the start of the text of an item: an empty item above, drawn with its bullet', () => {
  assert.equal(enteredContent('- §rt879JNK!trKarb\n'), '- \n- §rt879JNK!trKarb\n');
  assert.equal(enteredContent('1. §abc\n2. d\n'), '1. \n2. §abc\n3. d\n');
  assert.equal(enteredContent('- a\n  - §b\n'), '- a\n  - \n  - §b\n');
  // in the middle of the text, or in a task: the editor's own Enter
  assert.equal(enteredContent('- ab§c\n'), null);
  assert.equal(enteredContent('- [ ] §task\n'), null);
  // the empty item above is drawn as an item
  const state = testStateBuild('- \n- rt879JNK!trKarb\n');
  assert.match(lineDrawList(state).get(1)?.class ?? '', /lv-li-line/);
});

test('list-22: Enter at the end of a paragraph above an empty first item makes one line, the empty line before the item stays hidden', () => {
  // an empty first item ("- "), and a "-" alone on its way to a rule
  for (const first of ['- ', '-']) {
    const before = testStateBuild(`text\n\n${first}\n- aa\n`);
    assert.ok(hiddenListGet(before).includes('\n'), `${JSON.stringify(first)}: before Enter, the empty line hidden`);
    const after = before.update({ changes: { from: 4, insert: '\n' }, selection: { anchor: 5 }, userEvent: 'input' }).state;
    const hiddenAfter = after.field(liveBlockField).seamList.find((seam) => after.doc.sliceString(seam.from, seam.to) === '\n');
    assert.ok(hiddenAfter && hiddenAfter.from === 5, `${JSON.stringify(first)}: after Enter, the line break after the new line hidden`);
  }
  const state = testStateBuild('text\n\n- \n- aa\n');
  const next = state.update({ changes: { from: 4, insert: '\n' }, selection: { anchor: 5 }, userEvent: 'input' }).state;
  assert.equal(next.doc.toString(), 'text\n\n\n- \n- aa\n');
  // what is hidden: the empty line right before the item (after the new one)
  const hidden = next.field(liveBlockField).seamList.find((seam) => next.doc.sliceString(seam.from, seam.to) === '\n');
  assert.ok(hidden && hidden.from === 5, 'the line break after the new line hidden');
  // a line typed on the new line: the paragraph goes on, the empty line still hidden
  const typedOn = next.update({ changes: { from: 5, insert: 'x' } }).state;
  assert.ok(typedOn.field(liveBlockField).seamList.some((seam) => seam.from === 6 && typedOn.doc.sliceString(seam.from, seam.to) === '\n'));
});

test('list-25: Shift + Enter in an item: a line of the same item at its text column, drawn as its line', () => {
  const broken = (textWithCaret) => {
    const pos = textWithCaret.indexOf('§');
    const state = testStateBuild(textWithCaret.replace('§', ''));
    return applied(state, listLineBreakGet(state, pos));
  };
  assert.equal(broken('1. a list\n   aaa§\n2. b\n'), '1. a list\n   aaa\n   §\n2. b\n');
  assert.equal(broken('- a\n  - bbb§\n- c\n'), '- a\n  - bbb\n    §\n- c\n');
  // in the middle: what stands after the caret goes to the new line
  assert.equal(broken('- one §two\n'), '- one\n  §two\n');
  // on a line being written: one more as deep
  assert.equal(broken('- a\n  - b\n  §\n'), '- a\n  - b\n  \n  §\n');
  // in code, the code's own
  assert.equal(broken('- a\n  ```js\n  x§\n  ```\n'), null);
  // drawn: a line of the item, its spaces hidden, and not the blank line that ends the list
  for (const [text, lineText] of [['1. a\n   aaa\n   \n2. b\n', '   '], ['1. a\n   aaa\n   \n', '   '], ['- a\n  - b\n  \n', '  ']]) {
    const state = testStateBuild(text);
    const lineFrom = text.indexOf(`\n${lineText}\n`) + 1;
    const hidden = state.field(liveBlockField).seamList.filter((seam) => seam.from <= lineFrom && seam.to >= lineFrom + lineText.length);
    assert.equal(hidden.length, 1, `${JSON.stringify(text)}: one hidden range over the line`);
    assert.ok(hidden[0].from === lineFrom && hidden[0].isIndent, `${JSON.stringify(text)}: its spaces, as an item's indentation`);
    assert.match(lineDrawList(state).get(state.doc.lineAt(lineFrom).number)?.class || '', /lv-li-line/, `${JSON.stringify(text)}: drawn as a line of the item`);
  }
});

test('list-35: Backspace on an empty item: as Enter there, never a line of the item above', () => {
  const backspace = listKeymap.find((binding) => binding.key === 'Backspace').run;
  assert.equal(keyRun(backspace, '- aaa\n- §'), '- aaa\n\n§');
  assert.equal(keyRun(backspace, '1. a\n2. §'), '1. a\n\n§');
  assert.equal(keyRun(backspace, '- aaa\n- §\n- b\n'), '- aaa\n\n§\n- b\n');
  assert.equal(keyRun(backspace, '- a\n  - §'), '- a\n- §');
  // after an item with nothing in it, or a code block: no empty line before the caret's line
  // (none needed; one there would be a line on the page when the list goes on below)
  assert.equal(keyRun(backspace, '- \n- §\n\n1. list\n'), '- \n§\n\n1. list\n');
  assert.equal(keyRun(backspace, '- x\n- \n- §\n\n- other\n'), '- x\n- \n§\n\n- other\n');
  assert.equal(keyRun(backspace, '- aaa\n  ```\n  bbb\n  ```\n- §\n'), '- aaa\n  ```\n  bbb\n  ```\n§\n');
  // after text, the list going on below: the empty line written is no line on the page either
  assert.equal(keyRun(backspace, '- aa\n- bb\n- §\n- other\n'), '- aa\n- bb\n\n§\n- other\n');
  const hiddenBlankList = (text) => testStateBuild(text).field(liveBlockField).seamList
    .filter((seam) => text.slice(seam.from, seam.to) === '\n').map((seam) => seam.from);
  assert.deepEqual(hiddenBlankList('- aa\n- bb\n\n\n- other\n'), [9]);
  // an empty line between two items (a loose list) shows
  assert.deepEqual(hiddenBlankList('- a\n\n- b\n'), []);
  // an item with text, a task's box: left to their own keys
  assert.equal(keyRun(backspace, '- aaa\n- b§'), null);
  assert.equal(keyRun(backspace, '- [ ] §'), null);
});

test('list-37: Backspace at the start of the line under a list: the hidden empty line goes too, the caret at the end of the item', () => {
  const joined = (textWithCaret) => {
    const pos = textWithCaret.indexOf('§');
    const state = testStateBuild(textWithCaret.replace('§', ''), { anchor: pos });
    return applied(state, listBlankAfterBackspaceGet(state));
  };
  assert.equal(joined('- aaaaa\n\n§\n'), '- aaaaa§\n');
  assert.equal(joined('- aaaaa\n\n§xyz\n'), '- aaaaa§xyz\n');
  assert.equal(joined('> quote\n\n§next\n'), '> quote§next\n');
  // an empty line on the page (between paragraphs, two of them, before another list): left to the editor
  assert.equal(joined('para\n\n§next\n'), null);
  assert.equal(joined('- a\n\n\n§x\n'), null);
  assert.equal(joined('- a\n\n§- b\n'), null);
  // then Enter at the end of the item makes the next item
  const enter = listKeymap.find((binding) => binding.key === 'Enter').run;
  assert.equal(enter({ state: testStateBuild('- aaaaa\n', { anchor: 7 }), dispatch() {} }), false, 'not an empty item: the Markdown Enter makes the next one');
});

test('list-38: Backspace right after the bullet of an item of the top: what it holds becomes the top\'s', () => {
  const lifted = (text, pos) => {
    const state = testStateBuild(text, { anchor: pos });
    const spec = listItemLiftGet(state);
    if (!spec || spec.isLevelOut) return spec ? 'a level out' : null;
    return applied(state, spec);
  };
  assert.equal(lifted('- aaa\n- a\n- aa\n', 12), '- aaa\n- a\n\n§aa\n');
  assert.equal(lifted('- aaa\n- a\n- aa\n', 8), '- aaa\n\n§a\n- aa\n');
  assert.equal(lifted('- first\n- b\n', 2), '§first\n- b\n');
  assert.equal(lifted('1. a\n2. b\n3. c\n', 8), '1. a\n\n§b\n\n3. c\n');
  assert.equal(lifted('- a\n- ```c\n  aa\n  ```\n', 6), '- a\n\n§```c\naa\n```\n');
  assert.equal(lifted('- a\n- [ ] task\n', 6), '- a\n\n§[ ] task\n');
  assert.equal(lifted('- a\n  - b\n', 8), 'a level out');
  // an empty item (list-35), an item in a quote: left to their keys
  assert.equal(lifted('- a\n- \n', 6), null);
  assert.equal(lifted('> - q\n', 4), null);
});

test('list-40: Tab and Shift + Tab on a selection over several items: every item it reaches, a level', () => {
  const binding = listKeymap.find((one) => one.key === 'Tab');
  const moved = (text, fromNeedle, toNeedle, { isShift = false, config } = {}) => {
    const view = { state: testStateBuild(text, { config }), dispatch(spec) { view.state = view.state.update(spec).state; } };
    view.state = view.state.update({ selection: { anchor: text.indexOf(fromNeedle) + 1, head: text.indexOf(toNeedle) + 1 } }).state;
    (isShift ? binding.shift : binding.run)(view);
    return view.state.doc.toString();
  };
  const text = '- aa\n  - bb\n- cc\n- dd\n  - ee\n';
  assert.equal(moved(text, 'dd', 'ee'), '- aa\n  - bb\n- cc\n  - dd\n    - ee\n');
  assert.equal(moved(text, 'dd', 'ee', { config: liveConfigBuild({ listIndentMode: 'subtree' }) }), '- aa\n  - bb\n- cc\n  - dd\n    - ee\n');
  assert.equal(moved('- a\n- b\n- c\n- d\n', 'b', 'd'), '- a\n  - b\n  - c\n  - d\n');
  assert.equal(moved('- aa\n- cc\n  - dd\n    - ee\n', 'dd', 'ee', { isShift: true }), '- aa\n- cc\n- dd\n  - ee\n');
  // the first cannot go: none goes
  assert.equal(moved(text, 'aa', 'cc'), text);
});

// the thing at a needle dropped at the place between two lines (their text;
// null for an end), at a level: the text after, with "§" where the caret goes
function moved(text, needle, aboveText, belowText, level) {
  const state = testStateBuild(text);
  const source = dragSourceAt(state, text.indexOf(needle));
  assert.ok(source, `a thing to drag at ${needle}`);
  const place = dropPlaceListGet(state, source).find((one) => (
    one.levelList.includes(level)
    && (one.aboveTo === null ? null : state.doc.lineAt(one.aboveTo).text) === aboveText
    && (one.belowFrom === null ? null : state.doc.lineAt(one.belowFrom).text) === belowText));
  assert.ok(place, `a place between ${aboveText} and ${belowText} at level ${level}`);
  const spec = dropSpecGet(state, source, place, level);
  return spec ? state.update({ ...spec, filter: false }).state.doc.toString() : text;
}

test('list-18: an item dropped goes with all it holds, in one change', () => {
  const text = '- a\n- b\n  - b1\n  ```js\n  x\n  ```\n- c\n';
  assert.equal(moved(text, 'b\n', '- c', null, 1), '- a\n- c\n- b\n  - b1\n  ```js\n  x\n  ```\n');
  // one change: one step of undo
  const state = testStateBuild(text);
  const source = dragSourceAt(state, text.indexOf('b\n'));
  const place = dropPlaceListGet(state, source).find((one) => one.belowFrom === null && one.levelList.includes(1));
  const spec = dropSpecGet(state, source, place, 1);
  assert.ok(spec.changes && !Array.isArray(spec), 'one spec of changes');
});

test('list-19: how deep it goes: a child of the item above, or an item further out', () => {
  const text = '- a\n- b\n- c\n';
  assert.equal(moved(text, 'b', '- a', '- c', 2), '- a\n  - b\n- c\n');
  assert.equal(moved('- a\n  - b\n- c\n', 'b', '- c', null, 1), '- a\n- c\n- b\n');
});

test('list-20: an item takes the marker of where it goes; the list it leaves keeps its first number', () => {
  assert.equal(moved('1. one\n2. two\n\n- x\n', 'x', '1. one', '2. two', 1), '1. one\n2. x\n3. two\n');
  assert.equal(moved('- a\n- b\n\n1. x\n2. y\n', 'b', '1. x', '2. y', 1), '- a\n\n1. x\n2. b\n3. y\n');
  // between blocks: a list of its own
  assert.equal(moved('- a\n- b\n\npara\n\nend\n', 'b', 'para', 'end', 1), '- a\n\npara\n- b\n\nend\n');
  // the numbered list it leaves keeps its first number
  assert.equal(moved('3. a\n4. b\n5. c\n\npara\n', 'a', 'para', null, 1), '3. b\n4. c\n\npara\n1. a\n');
});

test('list-24: a paragraph, a heading, a quote of the top dragged: into a list an item, between blocks a block', () => {
  assert.equal(moved('- a\n- b\n\ntext one\nline two\n', 'text', '- a', '- b', 1), '- a\n- text one\n  line two\n- b\n');
  assert.equal(moved('- a\n- b\n\n## Title\n', 'Title', '- a', '- b', 1), '- a\n- ## Title\n- b\n');
  assert.equal(moved('- a\n- b\n\n## Title\n', 'Title', '- a', '- b', 2), '- a\n  - ## Title\n- b\n');
  assert.equal(moved('- a\n- b\n\n> q1\n> q2\n', 'q2', '- b', null, 1), '- a\n- b\n- > q1\n  > q2\n');
  assert.equal(moved('one\n\ntwo\n\nthree\n', 'three', null, 'one', 0), 'three\n\none\n\ntwo\n');
  // what is dragged in an item is the item; in a quote, the quote
  const state = testStateBuild('- item text\n\n> a\n> b\n');
  assert.equal(dragSourceAt(state, 3).kind, 'item');
  const quote = dragSourceAt(state, state.doc.toString().indexOf('b\n'));
  assert.equal(state.doc.sliceString(quote.lineFrom, quote.lineTo), '> a\n> b');
});

test('list-21: a block dropped in a list is an item of it; between blocks it stays a block', () => {
  const text = '- a\n- b\n\n```js\nx\n```\n\nend\n';
  assert.equal(moved(text, 'x', '- a', '- b', 1), '- a\n- ```js\n  x\n  ```\n- b\n\nend\n');
  assert.equal(moved(text, 'x', 'end', null, 0), '- a\n- b\n\nend\n\n```js\nx\n```\n');
  // out of an item: a block of the top
  assert.equal(moved('para\n\n- a\n  ```js\n  x\n  ```\n', 'x', null, 'para', 0), '```js\nx\n```\npara\n\n- a\n');
});

// keys pressed in an editor with all its commands, the caret at "§"
const pressed = (textWithCaret, ...keyList) => {
  const pos = textWithCaret.indexOf('§');
  return caretMarked(keyList.reduce(testKeyPress, testEditorStateBuild(textWithCaret.replace('§', ''), { anchor: pos })));
};
// how deep each item of a text stands, by its words: { a: 1, b: 2 }
function depthByWordGet(text) {
  const state = testStateBuild(text);
  const depthByWord = {};
  ensureSyntaxTree(state, state.doc.length, 5000).iterate({
    enter(node) {
      if (node.name !== 'ListItem') return;
      let depth = 0;
      for (let up = node.node; up; up = up.parent) if (up.name === 'ListItem') depth += 1;
      const line = state.doc.lineAt(node.node.getChild('ListMark').from);
      depthByWord[/(\w+)$/.exec(line.text)[1]] = depth;
    },
  });
  return depthByWord;
}

test('list-45: Tab and Shift + Tab move an item one level as drawn, however its list is indented', () => {
  // a tab under an item written with spaces: moved by nothing, or the wrong way, when characters are counted
  assert.equal(pressed('  - a\n  - b\n\t- c§\n\t- d', 'Shift-Tab'), '  - a\n  - b\n  - c§\n\t- d');
  // a list of tabs stays one: Tab, Shift + Tab and Enter
  assert.equal(pressed('- a\n\t- b\n\t- c§', 'Tab'), '- a\n\t- b\n\t\t- c§');
  assert.equal(pressed('- a\n\t- b\n\t- c§', 'Tab', 'Shift-Tab'), '- a\n\t- b\n\t- c§');
  assert.equal(pressed('- a\n\t- b§', 'Enter'), '- a\n\t- b\n\t- §');
  // beside the items already there, at their column
  assert.equal(pressed('- a\n    - b\n- c§', 'Tab'), '- a\n    - b\n    - c§');
  // the items after it stay as deep as they were, not items of its last one
  assert.equal(pressed('- a\n    - b§\n      - c\n    - d', 'Shift-Tab'), '- a\n- b§\n  - c\n  - d');

  // every way to indent a list, every nested item of it: out by one, the others as they were, and back
  for (const top of ['', ' ', '  ']) {
    for (const step of ['  ', '   ', '    ', '\t', `  ${top}\t`]) {
      for (const deep of [`${step}  `, `${step}    `, '\t\t', `${step}\t`]) {
        const text = `${top}- a\n${top}- b\n${top}${step}- c\n${top}${deep}- d\n${top}${step}- e\n${top}${step}- f`;
        const before = depthByWordGet(text);
        if (JSON.stringify(before) !== JSON.stringify({ a: 1, b: 1, c: 2, d: 3, e: 2, f: 2 })) continue;
        for (const [word, gone] of [['c', ['c', 'd']], ['d', ['d']], ['e', ['e']], ['f', ['f']]]) {
          const after = depthByWordGet(pressed(text.replace(word, `${word}§`), 'Shift-Tab').replace('§', ''));
          const expected = Object.fromEntries(Object.entries(before).map(([name, depth]) => [name, gone.includes(name) ? depth - 1 : depth]));
          assert.deepEqual(after, expected, `${word} out of ${JSON.stringify(text)}`);
        }
      }
    }
  }
});

test('list-45: several items at once, in a list of tabs under spaces', () => {
  const text = '  - a\n  - b\n\t- cc\n\t- dd\n\t- ee';
  const state = testStateBuild(text);
  const { changes } = listLevelManyChangeGet(state, text.indexOf('cc') + 1, text.indexOf('ee') + 1, -1);
  assert.equal(changes.apply(state.doc).toString(), '  - a\n  - b\n  - cc\n  - dd\n  - ee');
});

test('list-46: Backspace on an empty item that only holds a list: its row is the one empty line', () => {
  for (const indent of ['  ', '    ', '\t', '  \t']) {
    assert.equal(pressed(`- a\n- §\n${indent}- b\n${indent}- c`, 'Backspace'), '- a\n§\n- b\n- c', JSON.stringify(indent));
  }
  // the empty line of the author's under it stays, and no other comes on the page
  assert.equal(pressed('- a\n- §\n\n  - b', 'Backspace'), '- a\n\n§\n\n- b');
  // with text of its own: apart from the item above, as before
  assert.equal(pressed('- a\n- §t\n    - b', 'Backspace'), '- a\n\n§t\n- b');
});
