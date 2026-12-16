import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../test-util.js';
import { compDefine } from '../comp/comp-define.js';
import { liveBlockThingListGet } from '../core/draw.js';
import { liveConfigBuild } from '../live-config.js';
import { liveSourceGet, liveSourceOpen } from '../core/source.js';

const Comp = () => null;
const config = liveConfigBuild({
  compByName: {
    Callout: compDefine(Comp),
    Counter: compDefine(Comp),
    StockTable: compDefine(Comp),
    Note: compDefine(Comp),
  },
});

const thingListGet = (text, option = {}) => liveBlockThingListGet(testStateBuild(text, { config, format: 'mdx', ...option }));
const compListGet = (text, option) => thingListGet(text, option).filter((thing) => thing.name === 'comp');

test('the marker form: the comment and its block are one component', () => {
  const text = '<!--renderComp=StockTable,layout=compact-->\n```yaml\n- a\n- b\n```\n';
  const [comp] = compListGet(text, { format: 'md' });
  assert.equal(comp.from, 0);
  assert.equal(comp.to, text.length - 1);
  assert.deepEqual(comp.data.props, { layout: 'compact' });
  assert.equal(comp.data.raw, '- a\n- b');
  assert.equal(comp.data.lang, 'yaml');
  // the block is not read a second time, as a code block
  assert.equal(thingListGet(text, { format: 'md' }).filter((thing) => thing.name === 'code').length, 0);
});

test('a marker naming no component of the config leaves a comment and a code block', () => {
  const nameList = thingListGet('<!--renderComp=Unknown-->\n```yaml\na: 1\n```\n', { format: 'md' }).map((thing) => thing.name);
  assert.deepEqual(nameList, ['commentBlock', 'code']);
});

test('components as elements of list items: where they stand, what they hold', () => {
  const text = [
    '- a block under text<!--renderComp=StockTable-->',
    '  ```yaml',
    '  rows: 1',
    '    deeper: 2',
    '  ```',
    '  text after',
    '  - <!--renderComp=StockTable-->',
    '    ```yaml',
    '    rows: 2',
    '    ```',
    '    - <Counter count={3} />',
    '      <Callout type="info">',
    '      some **text**',
    '      </Callout>',
    '',
  ].join('\n');
  const compList = compListGet(text);
  assert.deepEqual(compList.map((comp) => [comp.data.compName, comp.place.liDepth]), [['StockTable', 1], ['StockTable', 2], ['Counter', 3], ['Callout', 3]]);
  // the indentation of the item is taken off the lines of the block, what is beyond it kept
  assert.equal(compList[0].data.raw, 'rows: 1\n  deeper: 2');
  assert.equal(compList[1].data.raw, 'rows: 2');
  assert.deepEqual(compList[2].data.props, { count: 3 });
  assert.equal(compList[3].data.children, 'some **text**');
  // the marker at the end of a line of text: the component starts at the comment, the text stays
  assert.equal(text.slice(compList[0].from, compList[0].from + 4), '<!--');
});

test('a paragraph that is one element is a block of its component', () => {
  const [comp] = compListGet('<Note>a short text</Note>\n');
  assert.equal(comp.data.children, 'a short text');
});

test('a component shows its source when it is opened, never because the selection is on it', () => {
  const text = 'before\n\n<Counter count={1} />\n\nafter\n';
  const from = text.indexOf('<Counter');
  const to = from + '<Counter count={1} />'.length;
  const compOf = (state) => liveBlockThingListGet(state).find((thing) => thing.name === 'comp');
  // the caret in it, a selection across it: still drawn
  assert.equal(compOf(testStateBuild(text, { config, format: 'mdx', anchor: from + 5 })).isRevealed, false);
  let state = testStateBuild(text, { config, format: 'mdx' });
  state = state.update({ selection: { anchor: 0, head: text.length } }).state;
  assert.equal(compOf(state).isRevealed, false);
  // opened: its source shows, and follows what is typed in it
  state = state.update({ selection: { anchor: from + 8 }, effects: liveSourceOpen.of({ from, to, height: 40 }) }).state;
  assert.equal(compOf(state).isRevealed, true);
  state = state.update({ changes: { from: text.indexOf('1}'), to: text.indexOf('1}') + 1, insert: '25' } }).state;
  assert.equal(compOf(state).isRevealed, true);
  assert.deepEqual(compOf(state).data.props, { count: 25 });
  assert.equal(liveSourceGet(state).to, to + 1);
  // the caret leaves it: closed, drawn again
  state = state.update({ selection: { anchor: 0 } }).state;
  assert.equal(liveSourceGet(state), null);
  assert.equal(compOf(state).isRevealed, false);
});

test('an element stays open while the source of something among its children is', () => {
  const text = '<Callout>\n<Counter count={1} />\n</Callout>\n';
  const from = text.indexOf('<Counter');
  let state = testStateBuild(text, { config, format: 'mdx' });
  state = state.update({ selection: { anchor: from + 8 }, effects: liveSourceOpen.of({ from, to: from + 21, height: 30 }) }).state;
  const compList = liveBlockThingListGet(state).filter((thing) => thing.name === 'comp');
  assert.deepEqual(compList.map((comp) => [comp.data.compName, comp.isRevealed]), [['Callout', true], ['Counter', true]]);
});

test('nothing is opened where the document is only read', () => {
  const text = '<Counter count={1} />\n';
  assert.equal(compListGet(text, { mode: 'view' })[0].isRevealed, false);
});

test('an element that is not closed yet is left as source', () => {
  const [comp] = compListGet('<Callout>\nstill typing\n');
  assert.equal(comp.data.isBroken, true);
});

test('the mode source draws nothing', () => {
  assert.deepEqual(thingListGet('# a\n\n<Counter />\n', { mode: 'source' }), []);
});
