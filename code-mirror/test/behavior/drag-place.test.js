// The rules of where a thing is dropped and what a drop changes (code-mirror/doc/behavior/list.md,
// list-41 to list-44), held for every thing of many texts, dropped at every place, at every depth
// it may go there. What is drawn while it is dragged: code-mirror/test/ui/list.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureSyntaxTree } from '@codemirror/language';
import { testEditorStateBuild } from '../../src/test-util.js';
import { blankKept } from '../../src/core/blank-keep.js';
import { liveBlockField } from '../../src/core/draw.js';
import { dragSourceAt, dropPlaceListGet, dropSpecGet } from '../../src/list/block-drag.js';

const PARA = ['one', 'two\nmore of two', 'three'];
const TEXT_LIST = [
  // a title, a list right under it, or after an empty line (a thing in its first item)
  '# Title\n\n- first\n- [ ] click\n- [ ] press\n',
  '# Title\n- first\n- click\n',
  '# Title\nkv\n- [ ] click\n- press\n',
  // things apart, things right under each other
  `${PARA.join('\n\n')}\n`,
  '# Title\npara\n## Under\n> quote\n\n```js\ncode\n```\n- item\n\nlast\n',
  'one\n\n\n\ntwo\n\n```js\ncode\n```\n\nend',
  // lists at depths, numbered, loose, two beside each other, with more than text in an item
  'one\n\ntwo\n\n- aaa\n  - bbb\n  - ddd\n- ccc\n\nlast\n',
  '- a\n  - b\n    - c\n- d\n',
  '1. uno\n2. due\n   - sub\n3. tre\n\nafter\n',
  '- a\n\n- b\n\n- c\n\nafter\n',
  '- a\n- b\n\n\n1. uno\n2. due\n',
  '- a\n  ```js\n  code\n  ```\n  - b\n- c\n\n  para of c\n- d\n',
  '- [ ] task\n  - under it\n- \n- z\n\n---\n\nend\n',
  '- only\n\npara\n',
  'para\n\n- only\n',
];

// the page: its rows (an empty line that is no line on the page left out)
function rowListGet(state) {
  const hiddenSet = new Set(state.field(liveBlockField).seamList.filter((seam) => seam.isBlankLine).map((seam) => state.doc.lineAt(seam.to).number));
  return Array.from({ length: state.doc.lines }, (_, index) => state.doc.line(index + 1)).filter((line) => !hiddenSet.has(line.number));
}
const wordsOf = (text) => text.trim().replace(/^(?:(?:[-*+]|\d+[.)])(?:\s+|$))+/, '').replace(/^(?:> ?)+/, '');

// every line with text, by its words: the words of the items it stands in, outermost
// first, how many they are with its own, and the block it is
function holderByWords(state) {
  const tree = ensureSyntaxTree(state, state.doc.length, 5000);
  const result = new Map();
  for (let number = 1; number <= state.doc.lines; number += 1) {
    const line = state.doc.line(number);
    const words = wordsOf(line.text);
    if (words === '') continue;
    const holderList = [];
    let block = '';
    let depth = 0;
    for (let node = tree.resolveInner(line.to, -1); node; node = node.parent) {
      if (node.name === 'ListItem') {
        depth += 1;
        const own = wordsOf(state.doc.lineAt(node.from).text);
        if (own !== words) holderList.unshift(own);
      } else if (['FencedCode', 'Blockquote', 'ATXHeading1', 'ATXHeading2', 'HorizontalRule', 'SetextHeading2'].includes(node.name)) block = node.name;
    }
    // of two lines with the same words (the fences of two code blocks) both are kept
    const key = result.has(words) ? `${words} (again)` : words;
    result.set(key, { holder: holderList.join(' > '), block, depth });
  }
  return result;
}

// each thing of a text once: a position in it
function sourceListGet(state) {
  const list = [];
  const seenSet = new Set();
  for (let number = 1; number <= state.doc.lines; number += 1) {
    const line = state.doc.line(number);
    if (line.text.trim() === '') continue;
    const source = dragSourceAt(state, line.from + /^[ \t]*/.exec(line.text)[0].length);
    if (!source || seenSet.has(`${source.lineFrom}/${source.lineTo}`)) continue;
    seenSet.add(`${source.lineFrom}/${source.lineTo}`);
    list.push(source);
  }
  return list;
}

function eachDrop(check) {
  let count = 0;
  const problemList = [];
  for (const text of TEXT_LIST) {
    const state = testEditorStateBuild(text, { anchor: 0 });
    for (const source of sourceListGet(state)) {
      for (const place of dropPlaceListGet(state, source)) {
        for (const level of place.levelList) {
          const spec = dropSpecGet(state, source, place, level);
          const next = spec ? blankKept(state.update({ ...spec, userEvent: 'move.drop', filter: false })).state : state;
          count += 1;
          const problem = check({ text, state, source, place, level, spec, next });
          if (problem) {
            const line = state.doc.line(place.edge.line);
            problemList.push(`${JSON.stringify(text)}: ${JSON.stringify(state.sliceDoc(source.lineFrom, source.lineTo))} ${place.edge.isBottom ? 'under' : 'over'} ${JSON.stringify(line.text)} (line ${line.number}), level ${level}: ${problem}: ${JSON.stringify(next.doc.toString())}`);
          }
        }
      }
    }
  }
  return { count, problemList };
}
const held = ({ count, problemList }) => {
  assert.ok(count > 500, `${count} drops`);
  assert.deepEqual(problemList, [], `${problemList.length} of ${count} drops`);
};

test('list-17: a row is one thing\'s from its left edge to its end: pointed at anywhere, the same is picked up', () => {
  let count = 0;
  for (const text of TEXT_LIST) {
    const state = testEditorStateBuild(text, { anchor: 0 });
    for (let number = 1; number <= state.doc.lines; number += 1) {
      const line = state.doc.line(number);
      if (line.text.trim() === '') continue;
      const keyAt = (pos) => { const source = dragSourceAt(state, pos); return source && `${source.kind} ${source.lineFrom}-${source.lineTo}`; };
      for (let pos = line.from; pos <= line.to; pos += 1) {
        assert.equal(keyAt(pos), keyAt(line.to), `${JSON.stringify(text)}: ${JSON.stringify(line.text)} at ${pos - line.from}`);
        count += 1;
      }
    }
  }
  assert.ok(count > 300, `${count} places`);
});

test('list-42: let go where it stands, nothing changes', () => {
  held(eachDrop(({ source, place, level, spec }) => (place.isOwn && level === source.level && spec ? 'changed' : null)));
});

test('list-43: a move changes nothing else: every other thing keeps its words, its kind and what it is under; the thing goes whole, to the depth asked', () => {
  held(eachDrop(({ state, source, level, spec, next }) => {
    if (!spec) return null;
    const before = holderByWords(state);
    const after = holderByWords(next);
    const ownList = state.sliceDoc(source.lineFrom, source.lineTo).split('\n').map(wordsOf).filter(Boolean);
    const isOwn = (words) => ownList.includes(words.replace(/ \(again\)$/, ''));
    for (const [words, { holder, block }] of before) {
      const now = after.get(words);
      if (!now) return `lost: ${words}`;
      if (!isOwn(words) && (now.holder !== holder || now.block !== block)) return `"${words}" was ${block} in "${holder}", is ${now.block} in "${now.holder}"`;
    }
    if (after.size !== before.size) return `${before.size} lines with text, now ${after.size}`;
    const first = after.get(ownList[0]);
    if (!first) return null;
    return first.depth === level ? null : `at depth ${first.depth}`;
  }));
});

test('list-44: a move makes no empty line, but where two texts would run together without one', () => {
  const blankListGet = (state) => rowListGet(state).filter((line) => line.text.trim() === '');
  // what the text reads as: every block and what is in it, its empty lines apart
  const readGet = (state) => {
    const list = [];
    ensureSyntaxTree(state, state.doc.length, 5000).iterate({ enter: ({ name, from, to }) => { if (name !== 'Document') list.push(`${name}: ${state.sliceDoc(from, to).split(/\s+/).join(' ')}`); } });
    return list.join('\n');
  };
  // the empty rows without which the text reads as something else
  const neededCount = (state) => {
    const read = readGet(state);
    return blankListGet(state).filter((line) => line.number < state.doc.lines
      && readGet(state.update({ changes: { from: line.from, to: line.to + 1 }, filter: false }).state) !== read).length;
  };
  held(eachDrop(({ state, spec, next }) => {
    if (!spec) return null;
    const more = blankListGet(next).length - blankListGet(state).length;
    return more <= 0 || more <= neededCount(next) - neededCount(state) ? null : `${more} empty lines more`;
  }));
});

test('list-41: the thing stands where the line is drawn', () => {
  held(eachDrop(({ state, source, place, spec, next }) => {
    if (!spec) return null;
    const srcFirst = state.doc.lineAt(source.lineFrom).number;
    const srcLast = state.doc.lineAt(source.lineTo).number;
    // the words over the line drawn, and those the thing stands under now
    const edge = place.edge.line + (place.edge.isBottom ? 1 : 0);
    const over = [];
    for (let number = 1; number < edge; number += 1) if (number < srcFirst || number > srcLast) over.push(wordsOf(state.doc.line(number).text));
    const overWords = over.filter(Boolean);
    const own = wordsOf(state.doc.line(srcFirst).text);
    const now = rowListGet(next).map((line) => wordsOf(line.text));
    const at = own === '' ? -1 : now.indexOf(own);
    if (at < 0) return null;
    const nowOver = now.slice(0, at).filter(Boolean);
    if (nowOver.join('/') !== overWords.join('/')) return `under ${JSON.stringify(nowOver)}, the line was drawn under ${JSON.stringify(overWords)}`;
    // the empty rows over it: as many as over the line, one more where it is needed
    const blankOver = over.length - overWords.length;
    const blankNow = at - nowOver.length;
    return blankNow - blankOver <= 1 ? null : `${blankNow} empty rows over it, ${blankOver} over the line`;
  }));
});

test('list-41: a thing in a list may go to the top, right under a title: no list element any more', () => {
  const drop = (text, words, edgeText, level) => {
    const state = testEditorStateBuild(text, { anchor: 0 });
    const source = dragSourceAt(state, text.indexOf(words));
    const place = dropPlaceListGet(state, source).find((one) => state.doc.line(one.edge.line).text === edgeText && one.edge.isBottom && one.levelList.includes(level));
    assert.ok(place, `a place under ${edgeText} at ${level}`);
    return blankKept(state.update({ ...dropSpecGet(state, source, place, level), userEvent: 'move.drop', filter: false })).state.doc.toString();
  };
  assert.equal(drop('# Title\n\n- thing\n- [ ] click\n', 'thing', '# Title', 0), '# Title\nthing\n\n- [ ] click\n');
  // with all it holds: its list stays a list under it; a box stays a box
  assert.equal(drop('# Title\n\n- x\n- [ ] thing\n  - under\n- y\n', 'thing', '# Title', 0), '# Title\n[ ] thing\n- under\n\n- x\n- y\n');
  // in the middle of a list, where it stands or further on: the list is cut there, the
  // empty line that ends its first half no line on the page (a numbered one keeps its numbers)
  assert.equal(drop('- x\n- thing\n- y\n', 'thing', '- thing', 0), '- x\n\nthing\n- y\n');
  assert.equal(drop('1. x\n2. thing\n3. y\n4. z\n', 'thing', '3. y', 0), '1. x\n2. y\n\nthing\n\n4. z\n');
  // between two texts, where nothing may run together
  assert.equal(drop('one\n\ntwo\n\n- thing\n- b\n', 'thing', 'one', 0), 'one\n\nthing\n\ntwo\n\n- b\n');
});
