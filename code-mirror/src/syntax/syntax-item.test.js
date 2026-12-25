import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { testStateBuild } from '../test-util.js';

// (parsed to its end: on a busy machine the parser may give up a step before it, and is asked again)
const treeOf = (state) => {
  const list = [];
  let tree = null;
  for (let round = 0; round < 20 && !tree; round += 1) tree = ensureSyntaxTree(state, state.doc.length, 5000);
  assert.ok(tree, 'parsed to its end');
  tree.iterate({ enter: (node) => { list.push(`${node.name} ${node.from}-${node.to}`); } });
  return list;
};
const freshOf = (state, format) => treeOf(testStateBuild(state.doc.toString(), { format }));

test('an item whose first line is empty holds its code block whole, and its list, whatever empty lines are in them', () => {
  const code = '- \n  ```js\n  a\n\n  b\n\n      c\n  ```\n- last\n';
  for (const format of ['md', 'mdx']) {
    const list = treeOf(testStateBuild(code, { format }));
    assert.ok(list.includes(`FencedCode 5-${code.lastIndexOf('```') + 3}`), list.join(', '));
    assert.equal(list.filter((one) => one.startsWith('ListItem')).length, 2);
  }
  const nested = treeOf(testStateBuild('1. \n   - a\n\n     more of a\n\n   - b\n2. last\n'));
  assert.deepEqual(nested.filter((one) => /^(?:BulletList|OrderedList)/.test(one)).map((one) => one.split(' ')[0]), ['OrderedList', 'BulletList']);
  // one that holds nothing yet ends at an empty line, as ever
  const empty = treeOf(testStateBuild('- \n\n  text\n'));
  assert.ok(!empty.some((one) => one.startsWith('ListItem') && one.endsWith('-11')), empty.join(', '));
});

// what the parser keeps of a text while it is edited must be what it reads of it anew
test('a text edited step by step is read as the same text opened anew', () => {
  // the same every run
  let seed = 7;
  const random = (count) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return Math.floor((((value ^ (value >>> 14)) >>> 0) / 4294967296) * count);
  };
  const pick = (list) => list[random(list.length)];
  const START = [
    '- z\n- ```js\n  a = 1\n\n  b = 2\n      c = 3\n\n          d = 4\n  ```\n- last\n',
    '- \n  - a\n\n    ```\n    x\n\n    y\n    ```\n\n  - b\n\ntext\n\n> quote\n> - in it\n>\n>   more\n\nend\n',
    '1. one\n\n   | a | b |\n   | --- | --- |\n   | 1 | 2 |\n\n   $$\n   x\n\n   y\n   $$\n2. two\n\n---\n\nafter\n',
  ];
  const INSERT = ['x', ' ', '\n', '\n\n', '- ', '  ', '\n  ', '\n- ', '```', '```js\n', '解', '> ', '1. ', '$$', '\n```\n', '    '];
  for (const format of ['md', 'mdx']) {
    for (const start of START) {
      for (let run = 0; run < 40; run += 1) {
        let state = testStateBuild(start, { format });
        for (let step = 0; step < 14; step += 1) {
          const { length } = state.doc;
          const line = state.doc.line(1 + random(state.doc.lines));
          let change;
          if (random(3) === 0) {
            // what an author does with a line: its text taken away, or a word written at its start
            const lead = /^\s*(?:(?:[-+*]|\d+[.)])\s+)?/.exec(line.text)[0].length;
            change = random(2) === 0 ? { from: line.from + lead, to: line.to, insert: '' } : { from: line.from + lead, to: line.from + lead, insert: pick(['x', '解']) };
          } else {
            // at the edges of lines more often than not: where what a line is changes
            const from = pick([line.from, line.to, Math.min(length, line.from + random(5)), random(length + 1)]);
            const to = random(3) === 0 ? Math.min(length, from + 1 + random(6)) : from;
            change = { from, to, insert: to > from && random(2) === 0 ? '' : pick(INSERT) };
          }
          const before = state.doc.toString();
          state = state.update({ changes: change, filter: false }).state;
          assert.deepEqual(treeOf(state), freshOf(state, format), `${format}: ${JSON.stringify(change)} in ${JSON.stringify(before)}`);
        }
      }
    }
  }
});
