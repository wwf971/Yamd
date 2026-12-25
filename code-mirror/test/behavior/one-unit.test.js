// The rules of a document that is one thing (code-mirror/doc/behavior/one-unit.md; core/one-unit.js).
// What is drawn: code-mirror/test/ui/one-unit.ui.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { ensureSyntaxTree } from '@codemirror/language';
import { testStateBuild } from '../../src/test-util.js';
import { compDefine } from '../../src/comp/comp-define.js';
import { liveConfigBuild } from '../../src/live-config.js';
import { liveExtensionBuild } from '../../src/core/extension.js';
import { liveFocusSet } from '../../src/core/doc-prop.js';
import { liveOneUnitExtension, liveOneUnitFacet, oneUnitRangeGet, oneUnitSideGet, oneUnitTextRangeGet } from '../../src/core/one-unit.js';
import { tableForm } from '../../src/builtin/table/table-form.js';
import { MDX_BLOCK, mdxBlockOptions } from '../../src/builtin/mdx-doc/mdx-doc-options.js';

const config = liveConfigBuild({ compByName: {
  Table: compDefine(() => null, { label: 'Table', layout: 'block', form: tableForm, editModeList: [{ name: 'cells' }] }),
  Callout: compDefine(() => null, { label: 'Callout', layout: 'block' }),
  [MDX_BLOCK]: compDefine(() => null, mdxBlockOptions),
} });
const stateBuild = (text, holder = {}) => {
  const state = EditorState.create({ doc: text, extensions: [liveExtensionBuild({ config, docProp: { format: 'mdx', mode: 'edit' } }), liveOneUnitExtension(holder)] });
  ensureSyntaxTree(state, state.doc.length, 10000);
  return state.update({ effects: liveFocusSet.of(true) }).state;
};

test('one-unit-1: the one thing a document is: a table, a code block, a block of a component, a component written in one line; none when it is more, or no thing', () => {
  for (const [text, range] of [
    ['| a |\n| --- |\n| 1 |', { from: 0, to: 19 }], ['| a |\n| --- |\n| 1 |\n\n', { from: 0, to: 19 }], ['```js\nx\n```', { from: 0, to: 11 }],
    ['<Callout type="info">\ninside\n</Callout>', { from: 0, to: 39 }], ['<MdxBlock title="T" text={"x"} />', { from: 0, to: 33 }],
    ['```js\nx\n```\n\ntext', null], ['words', null], ['', null],
  ]) assert.deepEqual(oneUnitRangeGet(testStateBuild(text, { format: 'mdx', config })), range, JSON.stringify(text));
  assert.deepEqual([oneUnitSideGet({ from: 2, to: 9 }, 2), oneUnitSideGet({ from: 2, to: 9 }, 5), oneUnitSideGet({ from: 2, to: 9 }, 9), oneUnitSideGet({ from: 2, to: 9 }, 11)], ['before', '', 'after', 'after']);
});

test('one-unit-1: what would make it more than its thing, or none, is not made; what is typed in the thing is taken; what the editor writes itself is never held back', () => {
  const code = stateBuild('```js\nx\n```');
  const typed = (state, spec) => state.update({ ...spec, userEvent: 'input.type' }).state.doc.toString();
  // typed in its code: taken
  assert.equal(typed(code, { changes: { from: 7, insert: 'y' } }), '```js\nxy\n```');
  // a word after it, the whole of it taken away: not made
  assert.equal(typed(code, { changes: { from: 11, insert: '\n\nwords' } }), '```js\nx\n```');
  assert.equal(typed(code, { changes: { from: 0, to: 11, insert: '' } }), '```js\nx\n```');
  assert.equal(typed(code, { changes: { from: 0, to: 11, insert: 'plain' } }), '```js\nx\n```');
  // what the editor writes itself (a component writing its data, the text of the host)
  assert.equal(code.update({ changes: { from: 0, to: 11, insert: 'plain' }, filter: false }).state.doc.toString(), 'plain');
  // a document that is not one thing to begin with is typed as any document
  assert.equal(typed(stateBuild('words'), { changes: { from: 5, insert: ' more' } }), 'words more');
});

test('the holder says what it wants of itself, and whoever is about such a document reads it from the state: any key of its own', () => {
  const holder = { onLeave() {}, onAsked: () => 'answered', why: 'because' };
  const state = stateBuild('```js\nx\n```', holder);
  assert.equal(state.facet(liveOneUnitFacet), holder);
  assert.equal(state.facet(liveOneUnitFacet).onAsked(), 'answered');
  assert.deepEqual(oneUnitTextRangeGet(state.doc), { from: 0, to: 11 });
  // a document as any other: no holder
  assert.equal(testStateBuild('words', { format: 'mdx', config }).facet(liveOneUnitFacet), null);
});
