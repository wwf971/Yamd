// The rules of a block drawn in the line (code-mirror/doc/behavior/in-line.md): what
// the text becomes of what is typed beside a code block shown as a label, and what
// its rows are on the page. What the browser draws: test/ui/in-line.ui.mjs
//
// A text is written with {C} for such a block (its lines at the column it starts
// at) and | for the caret; the rows of the page with [C], a line break of the page
// as a line break: an empty line that is no line on the page is none here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { liveBlockField, liveInLineListGet } from '../../src/core/draw.js';
import { liveConfigBuild } from '../../src/live-config.js';
import { compDefine } from '../../src/comp/comp-define.js';
import { MDX_DOC, mdxDocOptions } from '../../src/builtin/mdx-doc/mdx-doc-options.js';
import { dragSourceAt, dropPlaceListGet, dropSpecGet } from '../../src/list/block-drag.js';
import { changesJoin, inLinePutGet, inLineTakeGet } from '../../src/drag/text-place.js';
import { blankKept } from '../../src/core/blank-keep.js';
import { testEditorStateBuild, testKeyPress, testStateBuild } from '../../src/test-util.js';

const FENCE = /```js view=label\n *x\n *```/g;
const textWrite = (text) => text.split(/(\{C\})/).reduce((out, part) => {
  if (part !== '{C}') return out + part;
  const pad = ' '.repeat(out.replace('|', '').split('\n').at(-1).length);
  return `${out}\`\`\`js view=label\n${pad}x\n${pad}\`\`\``;
}, '');
const stateOf = (text) => {
  const whole = textWrite(text);
  return testEditorStateBuild(whole.replace('|', ''), { anchor: Math.max(0, whole.indexOf('|')) });
};
const textOf = (state) => state.doc.toString().replace(FENCE, '{C}');

// the rows of the page, the caret in them
function rowsOf(state) {
  const { head } = state.selection.main;
  const coverList = [
    ...liveInLineListGet(state).map((place) => ({ from: place.from, to: place.to, text: '[C]' })),
    ...state.field(liveBlockField).seamList.filter((seam) => seam.isBlankLine).map((seam) => ({ from: seam.from, to: seam.to, text: '' })),
  ].sort((a, b) => a.from - b.from || a.to - b.to);
  const doc = state.doc.toString();
  let out = '';
  let pos = 0;
  let isCaretSaid = false;
  const add = (to) => {
    const piece = doc.slice(pos, to);
    if (!isCaretSaid && head >= pos && head <= to) {
      isCaretSaid = true;
      out += `${piece.slice(0, head - pos)}|${piece.slice(head - pos)}`;
    } else out += piece;
  };
  for (const cover of coverList) {
    if (cover.from < pos) continue;
    add(cover.from);
    if (!isCaretSaid && head > cover.from && head < cover.to) {
      isCaretSaid = true;
      out += '<caret inside>';
    }
    out += cover.text;
    pos = cover.to;
  }
  add(doc.length);
  return out;
}

// [text, the keys pressed, the rows then, the text then]
function keysCheck(list) {
  for (const [text, keyList, rows, textNext] of list) {
    const state = keyList.reduce((now, key) => testKeyPress(now, key), stateOf(text));
    const what = `${JSON.stringify(text)}: ${keyList.join(' ')}`;
    assert.equal(rowsOf(state), rows, `${what}: the rows`);
    if (textNext !== undefined) assert.equal(textOf(state), textNext, `${what}: the text`);
  }
}

test('in-line-1: right against text with no empty line between, it is in the line of that text', () => {
  for (const [text, rows] of [
    ['a\n{C}\nb\n|', 'a[C]b\n|'],
    ['- a\n  {C}\n  b\n|', '- a[C]b\n|'],
    ['- {C}\n- [ ] a\n  {C}\n|', '- [C]\n- [ ] a[C]\n|'],
    ['{C}\n{C}\n|', '[C][C]\n|'],
    // a row of its own: an empty line between, no line on the page
    ['a\n\n{C}\n\nb\n|', 'a\n[C]\nb\n|'],
    ['{C}\n\n{C}\n|', '[C]\n[C]\n|'],
    ['a\n\n\n{C}\n|', 'a\n\n[C]\n|'],
    // beside what is no text: a row of its own
    ['# H\n{C}\n# H\n|', '# H\n[C]\n# H\n|'],
    ['{C}\n- a\n|', '[C]\n- a\n|'],
  ]) assert.equal(rowsOf(stateOf(text)), rows, JSON.stringify(text));
});

test('in-line-1: an MDX block shown as a label or an icon too, and a component of a line beside one', () => {
  const config = liveConfigBuild({ compByName: { [MDX_DOC]: compDefine(() => null, mdxDocOptions), Dot: compDefine(() => null, { layout: 'inline' }), Box: compDefine(() => null, { layout: 'block' }) } });
  const placeOf = (text) => liveInLineListGet(testStateBuild(text, { format: 'mdx', config })).map((place) => [place.above, place.under]);
  for (const view of ['label', 'icon']) assert.deepEqual(placeOf(`a\n\`\`\`mdx doc view=${view}\nx\n\`\`\`\nb\n`), [['text', 'text']]);
  assert.deepEqual(placeOf('a\n```mdx doc\nx\n```\nb\n'), [], 'shown in full it takes its row');
  assert.deepEqual(placeOf('<Dot />\n```js view=label\nx\n```\n<Dot />\n'), [['text', 'text']]);
  assert.deepEqual(placeOf('<Box />\n```js view=label\nx\n```\n<Box>b</Box>\n'), [['row', 'row']]);
});

test('in-line-2: text typed right before or after it stands in its line', () => {
  keysCheck([
    ['a|\n{C}\nb\n', ['x'], 'ax|[C]b\n', 'ax\n{C}\nb\n'],
    ['a\n{C}\n|b\n', ['x'], 'a[C]x|b\n', 'a\n{C}\nxb\n'],
    ['|{C}\n', ['x', 'y'], 'xy|[C]\n', 'xy\n{C}\n'],
    ['{C}|\n', ['x', 'y'], '[C]xy|\n', '{C}\nxy\n'],
    ['{C}|', [' ', 'x'], '[C] x|', '{C}\n x'],
    ['- |{C}\n- b\n', ['x'], '- x|[C]\n- b\n', '- x\n  {C}\n- b\n'],
    ['- {C}|\n- b\n', ['x'], '- [C]x|\n- b\n', '- {C}\n  x\n- b\n'],
    ['a\n\n|{C}\n', ['x'], 'a\nx|[C]\n', 'a\nx\n{C}\n'],
    ['{C}|\n\nb\n', ['x'], '[C]x|\nb\n', '{C}\nx\nb\n'],
    ['{C}|\n{C}\n', ['x'], '[C]x|[C]\n', '{C}\nx\n{C}\n'],
    ['- a\n|{C}\n', ['x'], '- a\nx|[C]\n', '- a\n\nx\n{C}\n'],
  ]);
});

test('in-line-3: what would start a block at the start of a line is text after it', () => {
  keysCheck([
    ['{C}|\n', ['-', ' ', 'a'], '[C]\\- a|\n', '{C}\n\\- a\n'],
    ['{C}|\n', ['1', '.', ' ', 'a'], '[C]1\\. a|\n', '{C}\n1\\. a\n'],
    ['{C}|\n', ['#', ' ', 'a'], '[C]\\# a|\n', '{C}\n\\# a\n'],
    ['{C}|\n', ['#', 'a'], '[C]#a|\n', '{C}\n#a\n'],
    ['{C}|\n', ['>', 'a'], '[C]\\>a|\n', '{C}\n\\>a\n'],
    ['{C}|\n', ['-', '-', '-'], '[C]\\---|\n', '{C}\n\\---\n'],
    ['{C}|\n', ['`', '`', '`'], '[C]\\```|\n', '{C}\n\\```\n'],
    ['{C}|\n', [' ', ' ', ' ', ' ', 'a'], '[C]\u00a0   a|\n'],
    // before it they start a block, as at the start of any row, and it goes along
    ['|{C}\n', ['-', ' '], '- |[C]\n', '- \n  {C}\n'],
    ['-|a\n{C}\nb\n', [' '], '- |a[C]b\n', '- a\n  {C}\n  b\n'],
    ['1.|a\n{C}\n{C}\n', [' '], '1. |a[C][C]\n', '1. a\n   {C}\n   {C}\n'],
    // a heading holds none
    ['#|a\n{C}\nb\n', [' '], '# |a\n[C]b\n'],
  ]);
});

test('in-line-4: its text taken away letter by letter, it stays where it is', () => {
  keysCheck([
    ['a|\n{C}\nb\n', ['Backspace'], '|[C]b\n', '{C}\nb\n'],
    ['a|\n{C}\nb\n', ['Backspace', 'c'], 'c|[C]b\n', 'c\n{C}\nb\n'],
    ['a\n{C}\nb|\n', ['Backspace', 'c'], 'a[C]c|\n', 'a\n{C}\nc\n'],
    ['- a|\n  {C}\n  b\n', ['Backspace'], '- |[C]b\n', '- {C}\n  b\n'],
    ['x\n- a|\n  {C}\n', ['Backspace'], 'x\n- |[C]\n', 'x\n- {C}\n'],
    ['- a\n  {C}\n  b|\n- c\n', ['Backspace'], '- a[C]|\n- c\n', '- a\n  {C}\n- c\n'],
    ['c\na|\n{C}\n', ['Backspace'], 'c\n|[C]\n', 'c\n\n{C}\n'],
  ]);
});

test('in-line-5: Enter before it or after it puts what follows on a row of its own; in an item, on the next item', () => {
  keysCheck([
    ['a|\n{C}\nb\n', ['Enter'], 'a\n|[C]b\n', 'a\n\n{C}\nb\n'],
    ['a\n{C}\n|b\n', ['Enter'], 'a[C]\n|b\n', 'a\n{C}\n\nb\n'],
    ['{C}|', ['Enter', 'x'], '[C]\nx|', '{C}\n\nx'],
    ['{C}|\n\nb\n', ['Enter', 'x'], '[C]\nx|\nb\n', '{C}\n\nx\nb\n'],
    ['a\n\n|{C}\n', ['Enter'], 'a\n\n|[C]\n'],
    ['{C}|\n{C}\n', ['Enter'], '[C]\n|[C]\n'],
    ['- a|\n  {C}\n  b\n', ['Enter'], '- a\n- |[C]b\n', '- a\n- {C}\n  b\n'],
    ['- a\n  {C}\n  |b\n', ['Enter'], '- a[C]\n- |b\n', '- a\n  {C}\n- b\n'],
    ['- a\n  {C}\n  b|\n- c\n', ['Enter', 'x'], '- a[C]b\n- x|\n- c\n'],
    ['- a\n  {C}\n  b|c\n', ['Enter'], '- a[C]b\n- |c\n'],
    ['- {C}|\n- b\n', ['Enter'], '- [C]\n- |\n- b\n'],
    ['- |{C}\n- b\n', ['Enter'], '- \n- |[C]\n- b\n'],
    ['9. a|\n   {C}\n   b\n', ['Enter'], '9. a\n10. |[C]b\n', '9. a\n10. {C}\n    b\n'],
    ['- [ ] a|\n  {C}\n', ['Enter', 'x'], '- [ ] a\n- [ ] x|[C]\n'],
    ['- [x] a\n  {C}|\n', ['Enter'], '- [x] a[C]\n- [ ] |\n'],
    // on a later row of the item, and with Shift: a row of the same item
    ['- a\n  b\n  {C}\n  |c\n', ['Enter'], '- a\n  b[C]\n  |c\n'],
    ['- a\n  {C}\n  |b\n', ['Shift-Enter'], '- a[C]\n  |b\n', '- a\n  {C}\n\n  b\n'],
    ['- a|\n  {C}\n', ['Shift-Enter'], '- a\n  |[C]\n', '- a\n\n  {C}\n'],
  ]);
});

test('in-line-6: Backspace at the start of its row, or of the row under it, joins the two; Delete the same from the other side', () => {
  keysCheck([
    ['a\n\n|{C}\n', ['Backspace'], 'a|[C]\n', 'a\n{C}\n'],
    ['{C}\n\n|b\n', ['Backspace'], '[C]|b\n', '{C}\nb\n'],
    ['{C}\n\n|{C}\n', ['Backspace'], '[C]|[C]\n', '{C}\n{C}\n'],
    ['a\n\n\n|{C}\n', ['Backspace'], 'a\n|[C]\n', 'a\n\n{C}\n'],
    ['- a\n\n  |{C}\n', ['Backspace'], '- a|[C]\n', '- a\n  {C}\n'],
    ['- a\n|{C}\n', ['Backspace'], '- a|[C]\n', '- a\n  {C}\n'],
    ['- a\n\n|{C}\n', ['Backspace'], '- a|[C]\n', '- a\n  {C}\n'],
    ['# H\n|{C}\n', ['Backspace'], '# H|\n[C]\n', '# H\n{C}\n'],
    ['|{C}\n', ['Backspace'], '|[C]\n', '{C}\n'],
    ['{C}|', ['Enter', 'x', 'Backspace', 'Backspace'], '[C]|', '{C}'],
    ['a|\n\n{C}\n', ['Delete'], 'a|[C]\n', 'a\n{C}\n'],
    ['{C}|\n\nb\n', ['Delete'], '[C]|b\n', '{C}\nb\n'],
    ['{C}|\n# H\n', ['Delete'], '[C]|\n# H\n', '{C}\n# H\n'],
  ]);
});

test('in-line-7: Backspace after it, Delete before it: it goes whole, what stood beside it is one line', () => {
  keysCheck([
    ['a\n{C}\n|b\n', ['Backspace'], 'a|b\n', 'ab\n'],
    ['a|\n{C}\nb\n', ['Delete'], 'a|b\n', 'ab\n'],
    ['- a\n  {C}|\n- b\n', ['Backspace'], '- a|\n- b\n', '- a\n- b\n'],
    ['- {C}\n  |b\n', ['Backspace'], '- |b\n', '- b\n'],
    ['{C}\n{C}\n|b\n', ['Backspace'], '[C]|b\n', '{C}\nb\n'],
    ['{C}|\n{C}\n', ['Backspace'], '|[C]\n', '{C}\n'],
    ['a\n\n{C}|\n\nb\n', ['Backspace'], 'a|\nb\n', 'a\nb\n'],
    ['{C}|\n\nb\n', ['Backspace'], '|b\n', 'b\n'],
  ]);
  // selected whole
  const state = stateOf('a\n{C}\nb\n|');
  const [place] = liveInLineListGet(state);
  const selected = state.update({ selection: { anchor: place.from, head: place.to } }).state;
  assert.equal(textOf(testKeyPress(selected, 'Backspace')), 'ab\n');
});

test('in-line-8: what is typed on a row beside it stays a row', () => {
  keysCheck([
    ['{C}\n|\n', ['x'], '[C]\nx|\n', '{C}\n\nx\n'],
    ['|\n{C}\n', ['x'], 'x|\n[C]\n', 'x\n\n{C}\n'],
    ['a\n|\n\n{C}\n', ['x'], 'a\nx|\n[C]\n'],
    ['{C}\n\n|\n\nb\n', ['x'], '[C]\nx|\n\nb\n'],
    ['- a\n  {C}|\n- b\n', ['Shift-Enter', 'x'], '- a[C]\n  x|\n- b\n', '- a\n  {C}\n\n  x\n- b\n'],
  ]);
});

test('in-line-9: shown as a label from now on, it stays on its row; in full and back, it comes back to its line', () => {
  const infoSet = (state, from, to) => {
    const at = state.doc.toString().indexOf(from);
    return blankKept(state.update({ changes: { from: at, to: at + from.length, insert: to }, userEvent: 'input.code', filter: false })).state;
  };
  const card = testEditorStateBuild('a\n```js\nx\n```\nb\n');
  const label = infoSet(card, '```js', '```js view=label');
  assert.equal(rowsOf(label), '|a\n[C]\nb\n');
  assert.equal(textOf(label), 'a\n\n{C}\n\nb\n');
  assert.equal(textOf(infoSet(label, '```js view=label', '```js')), 'a\n```js\nx\n```\nb\n', 'in full again: the rows as they are, the empty lines gone');
  const joined = stateOf('a\n{C}\nb\n|');
  const full = infoSet(joined, '```js view=label', '```js');
  assert.equal(full.doc.toString(), 'a\n```js\nx\n```\nb\n');
  assert.equal(rowsOf(infoSet(full, '```js', '```js view=label')), 'a[C]b\n|');
});

test('in-line-10: dragged by its grip, a row with it is one thing; dragged itself, it goes into the line it is let go in', () => {
  const state = stateOf('a\n{C}\nb\n\nc\n|');
  const source = dragSourceAt(state, 0);
  assert.equal(textOf({ doc: { toString: () => state.doc.sliceString(source.lineFrom, source.lineTo) } }), 'a\n{C}\nb');
  assert.deepEqual(dragSourceAt(state, state.doc.toString().indexOf('b')), source, 'from any place in it');
  const placeList = dropPlaceListGet(state, dragSourceAt(state, state.doc.toString().indexOf('\nc') + 1));
  assert.ok(!placeList.some((place) => place.aboveTo > source.lineFrom && place.aboveTo < source.lineTo), 'no place in the middle of it');
  // a row let go right above it, right under it: rows still
  const rowState = stateOf('{C}\n\nb\n\n# H\nc\n|');
  const dragged = dragSourceAt(rowState, rowState.doc.toString().indexOf('c'));
  const places = dropPlaceListGet(rowState, dragged);
  const spec = dropSpecGet(rowState, dragged, places[0], 0);
  assert.equal(rowsOf(blankKept(rowState.update({ ...spec, userEvent: 'move.drop', filter: false })).state).replace('|', ''), 'c\n[C]\nb\n\n# H\n');
  // itself, into a line, beside another, onto an empty row
  const move = (text, needle, offset = 0) => {
    const from = stateOf(text);
    const { text: piece, take } = inLineTakeGet(from, liveInLineListGet(from)[0]);
    const pos = from.doc.toString().lastIndexOf(needle) + offset;
    const changes = changesJoin(from, take, inLinePutGet(from, pos, piece));
    return rowsOf(blankKept(from.update({ changes, userEvent: 'move.drop', filter: false })).state).replace('|', '');
  };
  assert.equal(move('a\n{C}\nb\n\ncd\n|', 'cd', 1), 'ab\n\nc[C]d\n');
  assert.equal(move('a \n{C}\n b\n\n- cd\n|', 'cd', 2), 'a b\n\n- cd[C]\n');
  assert.equal(move('- {C}\n- cd\n|', 'cd'), '- [C]cd\n');
  assert.equal(move('a\n{C}\n\nb\n\n\nc\n|', '\n\nc', 1), 'a\nb\n\n[C]\nc\n');
});

test('in-line-12: a fenced block pasted into a line: its lines stand where a fence needs them; a label stands in that line', () => {
  const FENCED = '```js view=label\nx\n```';
  const paste = (text, pasted) => {
    const state = stateOf(text);
    const { head } = state.selection.main;
    const next = blankKept(state.update({ changes: { from: head, insert: pasted }, selection: { anchor: head + pasted.length }, userEvent: 'input.paste' })).state;
    return [rowsOf(next), textOf(next)];
  };
  assert.deepEqual(paste('ab|cd\n', FENCED), ['ab[C]|cd\n', 'ab\n{C}\ncd\n']);
  // as it is copied out of a line, and out of an item
  assert.deepEqual(paste('ab|cd\n', `\n${FENCED}\n`), ['ab[C]|cd\n', 'ab\n{C}\ncd\n']);
  assert.deepEqual(paste('- ab|cd\n', '\n    ```js view=label\n    x\n    ```\n    '), ['- ab[C]|cd\n', '- ab\n  {C}\n  cd\n']);
  assert.deepEqual(paste('- |cd\n', FENCED), ['- [C]|cd\n', '- {C}\n  cd\n']);
  assert.deepEqual(paste('a\n{C}|\n\nb\n', FENCED), ['a[C][C]|\nb\n', 'a\n{C}\n{C}\n\nb\n']);
  assert.deepEqual(paste('a\n|\nb\n', FENCED), ['a\n[C]|\nb\n', 'a\n\n{C}\n\nb\n']);
  assert.equal(paste('ab|cd\n', '```js\ny\n```')[1], 'ab\n```js\ny\n```\ncd\n');
  // what is more than one block, or goes into code, is pasted as it is
  assert.equal(paste('ab|\n', '```js\ny\n```\nand')[1], 'ab```js\ny\n```\nand\n');
});

test('whatever is typed beside such blocks: none is broken or lost, the caret never in one, a letter changes one row', () => {
  let seed = 5;
  const random = (count) => {
    seed = (seed + 0x6D2B79F5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) % count;
  };
  const textMake = () => Array.from({ length: 1 + random(4) }, () => {
    const isItem = random(2) === 0;
    return Array.from({ length: 1 + random(4) }, (unused, index) => {
      const words = ['{C}', 'ab', '{C}', 'cd ef'][random(4)];
      return isItem ? `${index === 0 ? '- ' : '  '}${words}` : words;
    }).join('\n') + (random(2) ? '\n' : '');
  }).join('\n');
  const countOf = (state) => state.doc.toString().split('```js').length;
  const plain = (rows) => rows.replace(/\u00a0/g, ' ').replace(/\\(?=[-#>`*+])/g, '').replace(/\n +/g, '\n').replace(/\[C\] +/g, '[C]');
  for (let round = 0; round < 700; round += 1) {
    let state = stateOf(textMake());
    const placeList = liveInLineListGet(state);
    const pos = random(state.doc.length + 1);
    if (placeList.some((place) => pos > place.from && pos < place.to) || state.field(liveBlockField).seamList.some((seam) => pos >= seam.from && pos <= seam.to)) continue;
    state = state.update({ selection: { anchor: pos } }).state;
    const said = [JSON.stringify(rowsOf(state))];
    for (let step = 0; step < 5; step += 1) {
      const key = ['x', 'x', 'Enter', 'Backspace', 'Backspace', 'Delete', 'Shift-Enter', ' '][random(8)];
      const before = rowsOf(state);
      const next = testKeyPress(state, key);
      const after = rowsOf(next);
      said.push(`${key}: ${JSON.stringify(after)}`);
      const what = said.join('\n');
      assert.ok(!after.includes('<caret inside>'), what);
      assert.ok(!/[^\s]```js|```[^\s`j]/.test(after.replace('|', '')), `a fence broken\n${what}`);
      const isTaken = (key === 'Backspace' && /\[C\]\|/.test(before)) || (key === 'Delete' && /\|\[C\]/.test(before));
      assert.equal(countOf(next), countOf(state) - (isTaken ? 1 : 0), `a block lost\n${what}`);
      const isBeside = /(?:\[C\]|\|)[^\n]*(?:\|[^\n]*\[C\]|$)|\[C\][^\n]*\|/.test(before.split('\n').find((row) => row.includes('|')));
      if (key === 'x' && isBeside && before.includes('[C]')) assert.equal(plain(after), plain(before.replace('|', 'x|')), `a letter changes one row\n${what}`);
      state = next;
    }
  }
});
