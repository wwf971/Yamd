// The rules of the properties of a component (code-mirror/doc/behavior/properties.md):
// what a number may be. How it is dragged and typed: test/ui/properties.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { compDefine } from '../../src/comp/comp-define.js';
import { digitCountOf, numFieldClamp } from '../../src/comp/NumField.js';
import { compListDescribe } from '../../src/comp-package/comp-manifest.js';

test('properties-3: the decimals and the bounds of a number', () => {
  assert.deepEqual([digitCountOf(10), digitCountOf(0.05), digitCountOf(undefined)], [0, 2, 0]);
  // no trace of how a machine adds: 1.1 + 0.05
  assert.equal(numFieldClamp(1.1 + 0.05, { digitCount: 2 }), 1.15);
  assert.equal(numFieldClamp('1.333', { digitCount: 2, min: 0.1, max: 10 }), 1.33);
  assert.deepEqual([numFieldClamp(0, { digitCount: 2, min: 0.1 }), numFieldClamp(99, { max: 10 }), numFieldClamp('x')], [0.1, 10, null]);
  assert.equal(numFieldClamp(1.6), 2);
});

test('properties-4: what a number declares of itself; a manifest keeps what is no function', () => {
  const comp = compDefine(() => null, { propDefineList: [
    { name: 'width', type: 'number', group: 'All', min: 1, step: 5, unit: 'px', wordList: [{ value: undefined, label: 'Fit' }, { value: 'full', label: 'Full' }], shownGet: () => 5, whyDisabledGet: () => '' },
    { name: 'title', type: 'text', min: 1, wordList: [] },
  ] });
  const [width, title] = comp.propDefineList;
  assert.equal(width.shownGet(), 5);
  assert.deepEqual([title.min, title.wordList], [undefined, undefined]);
  const [described] = compListDescribe({ Thing: comp });
  assert.deepEqual(JSON.parse(JSON.stringify(described.propDefineList[0])), { name: 'width', type: 'number', label: 'width', description: '', group: 'All', min: 1, step: 5, unit: 'px', wordList: [{ label: 'Fit', description: '' }, { value: 'full', label: 'Full', description: '' }] });
});
