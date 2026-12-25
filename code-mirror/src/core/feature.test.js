// Features: parts of the editor a host adds whole by its config (feature.js, doc/README.md#features).
// The editor names none: what a feature means is its host's.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EditorState, Facet } from '@codemirror/state';
import { featureDataGet, featureDefine } from './feature.js';
import { liveExtensionBuild } from './extension.js';
import { editorExtensionOf } from './config.js';
import { kindDefine } from './kind.js';
import { liveConfigBuild } from '../live-config.js';
import { compDefine } from '../comp/comp-define.js';
import { boxToolListGet } from '../comp/box-tool.js';
import { slashActionDefine } from '../slash/slash-grammar.js';

const srcDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test('a feature is a name with what it brings: its components, slash actions, what it adds to the editor, its buttons for a box, what it keeps for itself', () => {
  assert.throws(() => featureDefine({}), /needs a name/);
  const feature = featureDefine({ name: 'note' });
  assert.deepEqual([feature.name, feature.compByName, feature.slashActionList, feature.editorExtension, feature.boxToolList, feature.data], ['note', {}, [], [], [], null]);
  assert.ok(Object.isFrozen(feature));
});

test('a button of a feature on a thing alone in a box: pressed, what the feature answers is for the box; the box read again when the answer has come; one that fails says so, never thrown', async () => {
  const Stamp = compDefine(() => null, { label: 'Stamp', layout: 'inline' });
  const tool = {
    name: 'stamp',
    get: () => ({ label: 'Stamp it' }),
    run: async ({ thing, text, textNowGet }) => {
      if (text === 'fail') throw new Error('no ink');
      if (text === 'odd') return 'not an answer';
      const now = textNowGet();
      return now === null ? { code: -3, message: 'gone' } : { code: 0, message: '', data: { text: `${now} (stamped ${thing.compName})` } };
    },
  };
  const config = liveConfigBuild({ featureList: [featureDefine({ name: 'stamp', boxToolList: [tool] })] });
  const [button] = boxToolListGet(config, { compName: 'Stamp', comp: Stamp });
  assert.deepEqual(await button.run({ text: 'a', textNowGet: () => 'ab' }), { code: 0, message: '', data: { text: 'ab (stamped Stamp)' } });
  assert.deepEqual(await button.run({ text: 'a', textNowGet: () => null }), { code: -3, message: 'gone' });
  assert.deepEqual(await button.run({ text: 'fail', textNowGet: () => 'fail' }), { code: -1, message: 'no ink' });
  assert.equal((await button.run({ text: 'odd', textNowGet: () => 'odd' })).code, -1);
});

test('a config takes what its features bring; one given again under a name replaces the earlier; what the host gives under the same name replaces a feature\'s', () => {
  const markFacet = Facet.define();
  const Stamp = compDefine(() => null, { label: 'Stamp of the feature', layout: 'inline' });
  const StampHost = compDefine(() => null, { label: 'Stamp of the host', layout: 'inline' });
  const action = slashActionDefine({ name: 'stamp', label: 'Stamp', run: () => null });
  const actionHost = slashActionDefine({ name: 'stamp', label: 'Stamp of the host', run: () => null });
  const tool = { name: 'stamp', get: (config, thing) => (thing.compName === 'Stamp' ? { label: 'Stamp it', icon: 'M0 0', pendingClassName: 'is-stamping', pendingWords: 'Stamping…', busyWords: 'Another is stamped' } : null), run: async () => ({ code: 0, message: '', data: { text: 'stamped' } }) };
  const feature = featureDefine({ name: 'stamp', compByName: { Stamp }, slashActionList: [action], editorExtension: markFacet.of('here'), boxToolList: [tool], data: { ink: 'blue' } });

  const config = liveConfigBuild({ featureList: [featureDefine({ name: 'stamp', data: { ink: 'old' } }), feature] });
  assert.deepEqual(config.featureList.map((one) => one.name), ['stamp']);
  assert.equal(config.compByName.Stamp, Stamp);
  assert.ok(config.slashActionList.includes(action));
  assert.deepEqual(featureDataGet(config, 'stamp'), { ink: 'blue' });
  assert.equal(featureDataGet(config, 'none'), null);
  // what it adds to the editor is in the editor
  const state = EditorState.create({ doc: '', extensions: liveExtensionBuild({ config, docProp: { format: 'mdx', mode: 'edit' } }) });
  assert.deepEqual(state.facet(markFacet), ['here']);
  // its button for a thing alone in a box, asked by what holds the box
  const [button] = boxToolListGet(config, { compName: 'Stamp', comp: Stamp });
  assert.deepEqual([button.name, button.label, button.icon, button.whyDisabled, button.pendingClassName, button.pendingWords, button.busyWords], ['stamp', 'Stamp it', 'M0 0', '', 'is-stamping', 'Stamping…', 'Another is stamped']);
  assert.deepEqual(boxToolListGet(config, { compName: 'Other' }), []);
  assert.deepEqual(boxToolListGet(config, null), []);

  // the host's own under the same name
  const configHost = liveConfigBuild({ featureList: [feature], compByName: { Stamp: StampHost }, slashActionList: [actionHost] });
  assert.equal(configHost.compByName.Stamp, StampHost);
  assert.deepEqual(configHost.slashActionList.filter((one) => one.name === 'stamp'), [actionHost]);

  // a config with no feature: none of it
  const plain = liveConfigBuild({});
  assert.deepEqual([plain.featureList, plain.boxToolList, plain.compByName.Stamp], [[], [], undefined]);
  assert.deepEqual(EditorState.create({ doc: '', extensions: liveExtensionBuild({ config: plain, docProp: { format: 'mdx', mode: 'edit' } }) }).facet(markFacet), []);
});

test('the core imports no built-in thing: the editor is put together from its config (what a kind, a component, a feature of a host adds to it)', () => {
  const found = [];
  for (const name of readdirSync(path.join(srcDir, 'core'))) {
    if (!/\.(js|jsx)$/.test(name) || /\.test\.js$/.test(name)) continue;
    const text = readFileSync(path.join(srcDir, 'core', name), 'utf8');
    for (const match of text.matchAll(/(?:from|import)\s+'([^']*\/(?:builtin)\/[^']*)'/g)) found.push(`core/${name} imports ${match[1]}`);
  }
  assert.deepEqual(found, []);
});

test('what a kind and a component add to the editor is in the editor where they are in its config, and nowhere else', () => {
  const kindFacet = Facet.define();
  const compFacet = Facet.define();
  const stateOf = (config) => EditorState.create({ doc: '', extensions: liveExtensionBuild({ config, docProp: { format: 'mdx', mode: 'edit' } }) });
  const kind = kindDefine({ name: 'stampKind', nodeList: ['Emphasis'], editorExtension: () => kindFacet.of('kind') });
  const Stamp = compDefine(() => null, { label: 'Stamp', layout: 'inline', editorExtension: compFacet.of('comp') });
  const withBoth = stateOf(liveConfigBuild({ kindList: [kind], compByName: { Stamp } }));
  assert.deepEqual([withBoth.facet(kindFacet), withBoth.facet(compFacet)], [['kind'], ['comp']]);
  const without = stateOf(liveConfigBuild({}));
  assert.deepEqual([without.facet(kindFacet), without.facet(compFacet)], [[], []]);
  assert.deepEqual([editorExtensionOf(null), editorExtensionOf({}), editorExtensionOf({ editorExtension: () => 'x' })], [[], [], 'x']);
});

// every source file of the editor: not its tests, not its test page
function sourceFileListGet(dir, list = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!(dir === srcDir && entry.name === 'test')) sourceFileListGet(file, list);
    } else if (/\.(js|jsx)$/.test(entry.name) && !/\.test\.js$/.test(entry.name)) list.push(file);
  }
  return list;
}

test('nothing of the editor asks for a feature by its name: a feature is only ever taken as "the features of the config" (doc/boundary.md)', () => {
  // (where features are defined and put into the config, and what the package exports)
  const allowed = new Set(['core/feature.js', 'core/config.js', 'index.js', 'index-base.js']);
  const found = [];
  for (const file of sourceFileListGet(srcDir)) {
    const name = path.relative(srcDir, file);
    if (allowed.has(name)) continue;
    const text = readFileSync(file, 'utf8').replace(/\/\/[^\n]*/g, '');
    if (/featureDataGet\s*\(|featureByName/.test(text)) found.push(`${name} asks for a feature by its name`);
  }
  assert.deepEqual(found, []);
});
