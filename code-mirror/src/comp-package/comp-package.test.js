import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compDefine } from '../comp/comp-define.js';
import { slashActionDefine, slashEffect } from '../slash/slash-grammar.js';
import { COMP_API_NAME_LIST, COMP_HOST_API_VERSION, COMP_HOST_KEY } from './comp-api-name.js';
import { compListDescribe, compManifestBuild, compManifestProblemList } from './comp-manifest.js';
import { compPackageLinkedGet, compPackageListMerge, compPackageLoad, sha256HexGet } from './comp-package-load.js';
import { hostOfNodeInstall, packageBuild } from '../../mdx-comp-packages/script/package-build.mjs';
import { hostShimTextGet, packageDeclarationRead, packageNameListGet, DIR_PACKAGES } from '../../mdx-comp-packages/script/package-lib.mjs';

const DIR_SELF = path.dirname(fileURLToPath(import.meta.url));
const dirOut = fs.mkdtempSync(path.join(os.tmpdir(), 'comp-package-test-'));
test.after(() => fs.rmSync(dirOut, { recursive: true, force: true }));

const Noop = () => null;
const HASH = 'a'.repeat(64);
const manifestOk = () => ({
  formatVersion: 1, name: 'demo', version: '1.2.0', label: 'Demo', says: '', hostApiVersion: 1,
  compList: [{ name: 'Demo' }],
  fileList: [{ name: 'index.js', role: 'module', size: 10, hash: HASH }, { name: 'index.css', role: 'style', size: 4, hash: HASH }],
});

test('a manifest that can be loaded has no problem; what is wrong with one is said', () => {
  assert.deepEqual(compManifestProblemList(manifestOk()), []);
  const problemOf = (change) => compManifestProblemList({ ...manifestOk(), ...change }).join(' | ');
  assert.match(problemOf({ formatVersion: 2 }), /format is version 2/);
  assert.match(problemOf({ name: 'Two Words' }), /no name of a package/);
  assert.match(problemOf({ version: 'latest' }), /no version/);
  assert.match(problemOf({ hostApiVersion: 99 }), /built against version 99/);
  assert.match(problemOf({ compList: [] }), /lists no component/);
  assert.match(problemOf({ compList: [{ name: 'demo' }] }), /no name of a component/);
  assert.match(problemOf({ fileList: [{ name: 'index.css', role: 'style', size: 4, hash: HASH }] }), /0 modules/);
  assert.match(problemOf({ fileList: [{ name: 'index.js', role: 'module', size: 10, hash: 'short' }] }), /no sha256/);
  assert.match(problemOf({ fileList: [{ name: '../x.js', role: 'module', size: 10, hash: HASH }] }), /no name of a file/);
  assert.deepEqual(compManifestProblemList(null), ['it is no manifest']);
});

test('a manifest says of a component what its definition says', () => {
  const demo = compDefine(Noop, {
    label: 'Demo', description: 'a demo', layout: 'inline', slashName: 'demo',
    viewList: [{ name: 'full', label: 'Full' }, { name: 'icon', label: 'Icon' }],
    propDefineList: [{ name: 'kind', type: 'choice', choiceList: ['a', 'b'], default: 'a' }, { name: 'count', type: 'number' }],
  });
  const [described] = compListDescribe({ Demo: demo });
  assert.equal(described.name, 'Demo');
  assert.equal(described.layout, 'inline');
  assert.deepEqual(described.viewList.map((view) => view.name), ['full', 'icon']);
  assert.deepEqual(described.propDefineList[0], { name: 'kind', type: 'choice', label: 'kind', description: '', default: 'a', choiceList: [{ value: 'a', label: 'a' }, { value: 'b', label: 'b' }] });
  assert.deepEqual(described.propDefineList[1], { name: 'count', type: 'number', label: 'count', description: '' });
  // it is plain data: what a registry keeps
  assert.deepEqual(JSON.parse(JSON.stringify(described)), described);
  const manifest = compManifestBuild({ declaration: { name: 'demo', version: '1.0.0' }, compByName: { Demo: demo }, fileList: [{ name: 'index.js', role: 'module', size: 1, hash: HASH }] });
  assert.equal(manifest.hostApiVersion, COMP_HOST_API_VERSION);
  assert.deepEqual(compManifestProblemList(manifest), []);
});

test('the api for components is one list of names: what a package imports, what the bridge offers', () => {
  // comp-api.js exports exactly the names of the list
  const text = fs.readFileSync(path.join(DIR_SELF, 'comp-api.js'), 'utf-8');
  const exportedList = [...text.matchAll(/^export \{([^}]+)\}/gm)].flatMap((match) => match[1].split(',').map((name) => name.trim()).filter(Boolean));
  assert.deepEqual([...exportedList].sort(), [...COMP_API_NAME_LIST].sort());
  // the module a published package gets in its place exports the same names, read from the bridge
  const shim = hostShimTextGet('comp-api');
  for (const name of COMP_API_NAME_LIST) assert.ok(shim.includes(`export const ${name} = host.api.${name};`), name);
  assert.match(hostShimTextGet('react'), /export default React;/);
  assert.match(hostShimTextGet('react'), /export const useState = React\.useState;/);
  assert.match(hostShimTextGet('react/jsx-runtime'), /export const jsx = host\.jsxRuntime\.jsx;/);
  assert.match(hostShimTextGet('react-dom'), /export const createPortal = ReactDOM\.createPortal;/);
});

test('the packages of this folder declare themselves', () => {
  const nameList = packageNameListGet();
  assert.ok(nameList.includes('callout') && nameList.includes('media'));
  for (const name of nameList) {
    const declaration = packageDeclarationRead(path.join(DIR_PACKAGES, name));
    assert.equal(declaration.name, name);
    assert.ok(fs.existsSync(path.join(DIR_PACKAGES, name, 'doc', 'README.md')), `${name} has its document`);
  }
});

test('a package is built into one module that carries neither React nor the editor, and its manifest', async () => {
  const { manifest, dirTarget } = await packageBuild('callout', { dirOut });
  assert.equal(manifest.name, 'callout');
  assert.deepEqual(manifest.compList.map((comp) => comp.name), ['Callout']);
  assert.deepEqual(manifest.compList[0].viewList.map((view) => view.name), ['full', 'compact']);
  assert.deepEqual(manifest.compList[0].propDefineList.map((define) => define.name), ['kind', 'title', 'fold']);
  assert.deepEqual(manifest.fileList.map((file) => `${file.name}:${file.role}`), ['index.js:module', 'index.css:style']);
  const moduleText = fs.readFileSync(path.join(dirTarget, 'index.js'), 'utf-8');
  assert.ok(moduleText.length < 20000, 'no library is bundled into it');
  assert.ok(moduleText.includes('live-editor.comp-host'));
  assert.ok(!/from\s*["']react/.test(moduleText), 'it imports nothing by name');
  for (const file of manifest.fileList) {
    assert.equal(await sha256HexGet(fs.readFileSync(path.join(dirTarget, file.name))), file.hash);
    assert.equal(fs.statSync(path.join(dirTarget, file.name)).size, file.size);
  }
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dirTarget, 'manifest.json'), 'utf-8')), manifest);
});

test('a published package is loaded from its files, each compared with the manifest first', async () => {
  const { manifest, dirTarget } = await packageBuild('media', { dirOut });
  const fileGet = async (name) => fs.readFileSync(path.join(dirTarget, name), 'utf-8');
  // without the bridge of a page nothing is loaded
  const held = globalThis[COMP_HOST_KEY];
  delete globalThis[COMP_HOST_KEY];
  await assert.rejects(() => compPackageLoad({ manifest, fileGet }), /compHostInstall/);
  globalThis[COMP_HOST_KEY] = held;
  await hostOfNodeInstall();
  const loaded = await compPackageLoad({ manifest, fileGet });
  assert.equal(loaded.name, 'media');
  assert.equal(loaded.version, manifest.version);
  assert.deepEqual(Object.keys(loaded.compByName).sort(), ['Audio', 'FileCard', 'Picture', 'Video']);
  assert.equal(loaded.compByName.Picture.layout, 'block');
  assert.equal(loaded.compByName.FileCard.layout, 'inline');
  assert.deepEqual(loaded.compByName.Picture.viewList.map((view) => view.name), ['full', 'icon']);
  assert.ok(loaded.styleText.includes('.lvp-media-picture'));
  // its bytes are read as well as its text
  const loadedBytes = await compPackageLoad({ manifest, fileGet: async (name) => new Uint8Array(fs.readFileSync(path.join(dirTarget, name))) });
  assert.deepEqual(Object.keys(loadedBytes.compByName).sort(), Object.keys(loaded.compByName).sort());
  // a file that is not the one published is not run
  let isImported = false;
  await assert.rejects(() => compPackageLoad({
    manifest,
    fileGet: async (name) => (name === 'index.js' ? `${await fileGet(name)}\n// changed` : fileGet(name)),
    moduleImport: async () => { isImported = true; return {}; },
  }), /not the one that was published/);
  assert.equal(isImported, false);
  // a manifest of a newer bridge is refused before a file is asked for
  let isAsked = false;
  await assert.rejects(() => compPackageLoad({ manifest: { ...manifest, hostApiVersion: 99 }, fileGet: async () => { isAsked = true; return ''; } }), /built against version 99/);
  assert.equal(isAsked, false);
  // a component the manifest does not list is not taken
  const narrowed = await compPackageLoad({ manifest: { ...manifest, compList: manifest.compList.filter((comp) => comp.name === 'Picture') }, fileGet });
  assert.deepEqual(Object.keys(narrowed.compByName), ['Picture']);
});

test('packages are merged into the options of a config: the host wins, then the later package', () => {
  const one = compDefine(Noop, { label: 'one' });
  const two = compDefine(Noop, { label: 'two' });
  const own = compDefine(Noop, { label: 'own' });
  const action = slashActionDefine({ name: 'x', run: () => slashEffect.cancel() });
  const linked = compPackageLinkedGet({ default: { name: 'a', compByName: { Box: one, Chip: one }, slashActionList: [action] } });
  assert.equal(linked.name, 'a');
  assert.equal(linked.styleText, '');
  const merged = compPackageListMerge([linked, { compByName: { Chip: two, Card: two }, slashActionList: [] }, null], { compByName: { Card: own }, isSlashEnabled: false });
  assert.equal(merged.compByName.Box, one);
  assert.equal(merged.compByName.Chip, two);
  assert.equal(merged.compByName.Card, own);
  assert.deepEqual(merged.slashActionList, [action]);
  assert.equal(merged.isSlashEnabled, false);
  // what is no package says so
  assert.throws(() => compPackageLinkedGet({ default: {} }), /answers no components/);
  assert.throws(() => compPackageLinkedGet({ default: { compByName: { Box: {} } } }), /is no definition/);
});
