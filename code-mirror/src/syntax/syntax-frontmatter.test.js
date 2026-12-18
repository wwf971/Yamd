import test from 'node:test';
import assert from 'node:assert/strict';
import { liveConfigBuild, syntaxFrontmatter } from '../live-config.js';
import { liveBlockThingListGet, liveUnitListGet } from '../core/draw.js';
import { frameThingListGet } from '../core/frame.js';
import { frontmatterTypedChangeGet } from '../kind/kind-frontmatter.js';
import { nodeNameListGet, testStateBuild } from '../test-util.js';
import { frontmatterDataRead, frontmatterDocIs, frontmatterRead } from './syntax-frontmatter.js';

const config = liveConfigBuild({ syntaxList: [syntaxFrontmatter] });
const DOC = '---\ntitle: Maxwell\ntags: [a, b]\n---\n\n# Heading\n\ntext\n';

test('a block of properties is read from the start of a text', () => {
  const found = frontmatterRead(DOC);
  assert.equal(found.from, 0);
  assert.equal(found.to, 35);
  assert.equal(found.raw, 'title: Maxwell\ntags: [a, b]');
  assert.deepEqual(found.data, { title: 'Maxwell', tags: ['a', 'b'] });
  assert.equal(DOC.slice(found.contentFrom, found.contentTo), found.raw);
  assert.equal(DOC.slice(found.closeFrom, found.to), '---');
});

test('it is one only at the very start, and only with its closing line', () => {
  assert.equal(frontmatterRead('\n---\na: 1\n---'), undefined);
  assert.equal(frontmatterRead('---\na: 1\n'), undefined);
  assert.equal(frontmatterRead('--- x\na: 1\n---'), undefined);
  assert.equal(frontmatterRead('text\n---\na: 1\n---'), undefined);
  // three dots close it too; no line between is a block with nothing in it
  assert.deepEqual(frontmatterRead('---\na: 1\n...\nrest').data, { a: 1 });
  assert.deepEqual(frontmatterRead('---\n---\nrest').data, {});
  assert.equal(frontmatterRead('---\n---\nrest').raw, '');
});

test('the YAML of properties: texts, numbers, lists, texts of lines, properties in a property', () => {
  assert.deepEqual(frontmatterDataRead([
    'title: "Maxwell: the equations"',
    "alias: 'it''s'",
    'count: 12',
    'ratio: -0.5',
    'done: true',
    'nothing:',
    'tags: [physics, "field, theory"]',
    'aliases:',
    '  - Max',
    '  - 12',
    'flat:',
    '- a',
    '- b',
    'note: |',
    '  first',
    '  second',
    'folded: >',
    '  one',
    '  two',
    'source:',
    '  url: https://example.org/x  # where it came from',
    '  page: 3',
    '# a note of the author',
  ].join('\n')), {
    title: 'Maxwell: the equations',
    alias: "it's",
    count: 12,
    ratio: -0.5,
    done: true,
    nothing: null,
    tags: ['physics', 'field, theory'],
    aliases: ['Max', 12],
    flat: ['a', 'b'],
    note: 'first\nsecond',
    folded: 'one two',
    source: { url: 'https://example.org/x', page: 3 },
  });
  // what this reader does not know answers undefined, never a wrong reading
  assert.equal(frontmatterDataRead('a: &anchor 1'), undefined);
  assert.equal(frontmatterDataRead('just a line'), undefined);
  assert.equal(frontmatterDataRead('list:\n  - a: 1\n    b: 2'), undefined);
});

test('with the syntax on, the block is one node: no rule, no heading of its last line', () => {
  const nameList = nodeNameListGet(testStateBuild(DOC, { config }));
  assert.deepEqual(nameList.slice(0, 5), ['Document', 'Frontmatter', 'FrontmatterMark', 'FrontmatterContent', 'FrontmatterMark']);
  assert.ok(nameList.includes('ATXHeading1'));
  assert.ok(!nameList.includes('HorizontalRule') && !nameList.includes('SetextHeading2'));
  // without its closing line it is what Markdown reads
  assert.ok(nodeNameListGet(testStateBuild('---\ntitle: x\n\ntext', { config })).includes('HorizontalRule'));
  // without the syntax, the same text is a rule and a heading
  assert.ok(nodeNameListGet(testStateBuild(DOC)).includes('SetextHeading2'));
});

test('it is a thing of whole lines, its two lines of hyphens its frame', () => {
  const state = testStateBuild(DOC, { config });
  const thing = liveBlockThingListGet(state).find((one) => one.name === 'frontmatter');
  assert.equal(thing.from, 0);
  assert.equal(thing.data.hasContent, true);
  assert.equal(state.doc.sliceString(thing.data.contentFrom, thing.data.contentTo), 'title: Maxwell\ntags: [a, b]');
  const frame = frameThingListGet(state, 0, state.doc.length).find((one) => one.name === 'frontmatter');
  assert.deepEqual(frame.partList.map(([from, to]) => state.doc.sliceString(from, to)), ['---\n', '\n---\n']);
  // a change into the frame is made without it: the hyphens stay on their line
  const next = state.update({ changes: { from: 2, to: 10 }, userEvent: 'delete' }).state;
  assert.equal(next.doc.toString(), '---\n Maxwell\ntags: [a, b]\n---\n\n# Heading\n\ntext\n');
});

test('a document knows whether it starts with one, line by line', () => {
  assert.equal(frontmatterDocIs(testStateBuild(DOC, { config }).doc), true);
  assert.equal(frontmatterDocIs(testStateBuild('---\na: 1\n', { config }).doc), false);
  assert.equal(frontmatterDocIs(testStateBuild('text\n---\n', { config }).doc), false);
});

test('Enter after three hyphens on the first line makes the block whole', () => {
  const state = testStateBuild('---\n# Heading', { config, anchor: 3 });
  const change = frontmatterTypedChangeGet(state);
  const next = state.update(change).state;
  assert.equal(next.doc.toString(), '---\n\n---\n# Heading');
  assert.equal(next.selection.main.head, 4);
  assert.equal(frontmatterDocIs(next.doc), true);
  // not where it is one already, nor elsewhere, nor without the syntax
  assert.equal(frontmatterTypedChangeGet(testStateBuild(DOC, { config, anchor: 3 })), null);
  assert.equal(frontmatterTypedChangeGet(testStateBuild('a\n---', { config, anchor: 5 })), null);
  assert.equal(frontmatterTypedChangeGet(testStateBuild('---', { anchor: 3 })), null);
});

test('where the document is only read it is drawn, or not there when the host says so', () => {
  const unitOf = (options) => liveUnitListGet(testStateBuild(DOC, options)).map((unit) => unit.type);
  assert.deepEqual(unitOf({ config }), ['frontmatter']);
  assert.deepEqual(unitOf({ config, mode: 'view' }), ['frontmatter']);
  const hidden = liveConfigBuild({ syntaxList: [syntaxFrontmatter], frontmatterView: 'hidden' });
  // edited, it is still there to be typed in; read, nothing of it is shown
  assert.deepEqual(unitOf({ config: hidden }), ['frontmatter']);
  assert.deepEqual(unitOf({ config: hidden, mode: 'view' }), ['hidden']);
});
