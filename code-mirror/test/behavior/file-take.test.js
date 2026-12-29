// The rules of files given to a document (code-mirror/doc/behavior/file-take.md): what is
// written. What is drawn and done on the page: test/ui/file-take.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { liveConfigFacet } from '../../src/core/config.js';
import { docPropField } from '../../src/core/doc-prop.js';
import { gridSizeOfCount } from '../../src/builtin/grid/grid-model.js';
import { gridOptions } from '../../src/builtin/grid/grid-options.js';
import { compDefine } from '../../src/comp/comp-define.js';
import { liveOneLineExtension } from '../../src/core/one-line.js';
import { pictureGridIs, pictureGridSpecGet } from '../../src/file-take/file-take.js';
import { liveConfigBuild } from '../../src/live-config.js';
import { testStateBuild } from '../../src/test-util.js';

const picture = (name) => ({ name, type: 'image/png' });
const compByName = { Grid: compDefine(() => null, gridOptions) };

test('file-take-10: a grid made for several pictures: one row up to four, then near a square, six columns at most', () => {
  const sizeOf = (count) => { const { colCount, rowCount } = gridSizeOfCount(count); return `${colCount}x${rowCount}`; };
  assert.deepEqual([2, 3, 4, 5, 6, 7, 9, 10, 16, 17, 25, 26, 40].map(sizeOf), ['2x1', '3x1', '4x1', '3x2', '3x2', '3x3', '3x3', '4x3', '4x4', '5x4', '5x5', '6x5', '6x7']);
  // every one has its cell
  for (let count = 1; count <= 80; count += 1) {
    const { colCount, rowCount } = gridSizeOfCount(count);
    assert.ok(colCount * rowCount >= count && colCount * (rowCount - 1) < count, `${count}: ${colCount}x${rowCount}`);
  }
});

test('file-take-10: several pictures at once go into a grid where the config says so (the default) and a grid can stand', () => {
  const two = [picture('a.png'), picture('b.png')];
  const stateOf = (option = {}, configOption = {}) => testStateBuild('before \n', { format: 'mdx', config: liveConfigBuild({ compByName, ...configOption }), anchor: 7, ...option });
  assert.equal(pictureGridIs(stateOf(), two), true);
  assert.equal(pictureGridIs(stateOf({}, { pictureManyMode: 'grid' }), two), true);
  // other files among them go along
  assert.equal(pictureGridIs(stateOf(), [...two, { name: 'c.pdf', type: 'application/pdf' }]), true);
  // one after another, as the config says
  assert.equal(pictureGridIs(stateOf({}, { pictureManyMode: 'line' }), two), false);
  // one picture; files that are no pictures
  assert.equal(pictureGridIs(stateOf(), [picture('a.png')]), false);
  assert.equal(pictureGridIs(stateOf(), [picture('a.png'), { name: 'c.pdf', type: 'application/pdf' }]), false);
  // where no grid can stand: Markdown, a config without it
  assert.equal(pictureGridIs(stateOf({ format: 'md' }), two), false);
  assert.equal(pictureGridIs(stateOf({}, { compByName: {} }), two), false);
});

test('file-take-10: the grid is written at the caret, the caret right after it, and nothing after it but a space where a word follows', () => {
  const state = testStateBuild('before after\n', { format: 'mdx', config: liveConfigBuild({ compByName }), anchor: 7 });
  const spec = pictureGridSpecGet(state, 5);
  assert.equal(spec.text, '<Grid columns={3} rows={2}></Grid>');
  const next = state.update(spec).state;
  assert.equal(next.doc.toString(), 'before <Grid columns={3} rows={2}></Grid> after\n');
  assert.equal(next.selection.main.head, 'before <Grid columns={3} rows={2}></Grid>'.length);
  for (const rest of ['', ' after', ', after', '\nafter']) {
    const alone = testStateBuild(`a ${rest}\n`, { format: 'mdx', config: liveConfigBuild({ compByName }), anchor: 2 });
    assert.equal(alone.update(pictureGridSpecGet(alone, 2)).state.doc.toString(), `a <Grid columns={2} rows={1}></Grid>${rest}\n`, JSON.stringify(rest));
  }
});

test('file-take-10: a field of one line (a cell of a table, a thing of a folder) takes them one after another', () => {
  const config = liveConfigBuild({ compByName });
  const stateOf = (extension) => EditorState.create({ doc: 'a', extensions: [liveConfigFacet.of(config), docPropField.init(() => ({ format: 'mdx', mode: 'edit' })), extension] });
  const two = [picture('a.png'), picture('b.png')];
  assert.equal(pictureGridIs(stateOf([]), two), true);
  assert.equal(pictureGridIs(stateOf(liveOneLineExtension), two), false);
});
