import test from 'node:test';
import assert from 'node:assert/strict';
import { compDefine, compEditModeOwnList, compSourceIsOffered } from './comp-define.js';

const Comp = () => null;

test('the edit modes of a component: its source by default, its own when it edits itself', () => {
  const callout = compDefine(Comp);
  assert.deepEqual(callout.editModeList.map((mode) => mode.name), ['source']);
  assert.equal(compSourceIsOffered(callout), true);
  assert.deepEqual(compEditModeOwnList(callout), []);
  const formula = compDefine(Comp, { isEditOwn: true });
  assert.deepEqual(formula.editModeList.map((mode) => mode.name), ['edit']);
  assert.equal(compSourceIsOffered(formula), false);
});

test('a component declares its edit modes, the first its default; a mode needs a name of its own', () => {
  const table = compDefine(Comp, { editModeList: [{ name: 'cells', label: 'Cells' }, { name: 'grid' }] });
  assert.deepEqual(table.editModeList.map((mode) => [mode.name, mode.label]), [['cells', 'Cells'], ['grid', 'grid']]);
  assert.equal(compSourceIsOffered(table), false);
  assert.throws(() => compDefine(Comp, { editModeList: [{ name: 'a' }, { name: 'a' }] }));
  assert.throws(() => compDefine(Comp, { editModeList: [{ label: 'no name' }] }));
});
