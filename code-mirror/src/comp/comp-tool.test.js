// A switch a feature of a host offers in the bar of a block (comp-tool.js).
// What is drawn: test/ui/feature.ui.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { ensureSyntaxTree } from '@codemirror/language';
import { liveConfigBuild } from '../live-config.js';
import { liveExtensionBuild } from '../core/extension.js';
import { liveBlockThingListGet } from '../core/draw.js';
import { featureDefine } from '../core/feature.js';
import { compToolFacet, compToolListGet, compToolRun } from './comp-tool.js';

// a switch that is on while the code of a block starts with a line saying so; one that refuses on a word
let pressed = [];
const flagTool = {
  name: 'flag',
  get: (state, thing) => (thing.type === 'code' ? { label: 'Flagged', description: 'a flag on it', isOn: state.doc.sliceString(thing.from, thing.to).includes('flagged'), whyDisabled: state.doc.sliceString(thing.from, thing.to).includes('locked') ? 'It is locked' : '' } : null),
  run: (view, thing) => { pressed.push(thing.type); },
};
const failingTool = { name: 'broken', get: () => { throw new Error('it fails'); }, run() {} };
const stateOf = (text, featureList) => {
  const state = EditorState.create({ doc: text, extensions: liveExtensionBuild({ config: liveConfigBuild({ featureList }), docProp: { format: 'mdx', mode: 'edit' } }) });
  ensureSyntaxTree(state, state.doc.length, 10000);
  return state;
};
const codeOf = (state) => {
  const thing = liveBlockThingListGet(state).find((one) => one.name === 'code');
  return { from: thing.from, to: thing.to, type: 'code' };
};
const feature = featureDefine({ name: 'flag', editorExtension: compToolFacet.of(flagTool) });

test('the switches of a thing: those the features of the config offer for it, as they are drawn; none where no feature offers one', () => {
  const state = stateOf('```js\nx\n```\n\nwords\n', [feature]);
  assert.deepEqual(compToolListGet(state, codeOf(state)), [{ name: 'flag', label: 'Flagged', description: 'a flag on it', isOn: false, whyDisabled: '' }]);
  assert.deepEqual(compToolListGet(state, { from: 0, to: 5, type: 'Table' }), []);
  const on = stateOf('```js\n// flagged\n```\n', [feature]);
  assert.equal(compToolListGet(on, codeOf(on))[0].isOn, true);
  // a config with no feature: no switch
  const plain = stateOf('```js\nx\n```\n', []);
  assert.deepEqual(compToolListGet(plain, codeOf(plain)), []);
});

test('pressed: the feature runs; one that says why not is not run; one not offered here says so; one that fails while it is asked is left out', () => {
  pressed = [];
  const state = stateOf('```js\nx\n```\n', [feature]);
  assert.deepEqual(compToolRun({ state }, codeOf(state), 'flag'), { code: 0 });
  assert.deepEqual(pressed, ['code']);
  const locked = stateOf('```js\nlocked\n```\n', [feature]);
  assert.equal(compToolListGet(locked, codeOf(locked))[0].whyDisabled, 'It is locked');
  assert.equal(compToolRun({ state: locked }, codeOf(locked), 'flag').code, -8);
  assert.equal(compToolRun({ state }, { from: 0, to: 5, type: 'Table' }, 'flag').code, -1);
  assert.equal(compToolRun({ state }, codeOf(state), 'none').code, -1);
  assert.deepEqual(pressed, ['code']);
  // (its failure is said in the console, and the other switches are drawn)
  const error = console.error;
  console.error = () => {};
  try {
    const both = stateOf('```js\nx\n```\n', [feature, featureDefine({ name: 'broken', editorExtension: compToolFacet.of(failingTool) })]);
    assert.deepEqual(compToolListGet(both, codeOf(both)).map((tool) => tool.name), ['flag']);
  } finally {
    console.error = error;
  }
});
