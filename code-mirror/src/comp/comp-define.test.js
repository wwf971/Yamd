import test from 'node:test';
import assert from 'node:assert/strict';
import { compDefine, compEditModeOwnList, compPropRead, compSourceIsOffered, compViewGet } from './comp-define.js';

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

// ---- views and properties ----

test('a component declares the ways it is displayed, the first its default', () => {
  const picture = compDefine(Comp, { viewList: [{ name: 'full', label: 'Full' }, { name: 'icon' }] });
  assert.deepEqual(picture.viewList.map((view) => [view.name, view.label]), [['full', 'Full'], ['icon', 'icon']]);
  // the view of an instance is what its source says, when that is one of them
  assert.equal(compViewGet(picture, {}), 'full');
  assert.equal(compViewGet(picture, { view: 'icon' }), 'icon');
  assert.equal(compViewGet(picture, { view: 'poster' }), 'full');
  // a component with one way of being displayed declares none
  assert.deepEqual(compDefine(Comp).viewList, []);
  assert.equal(compViewGet(compDefine(Comp), { view: 'icon' }), '');
  assert.throws(() => compDefine(Comp, { viewList: [{ name: 'a' }, { name: 'a' }] }));
  assert.throws(() => compDefine(Comp, { viewList: [{ name: 'two words' }] }));
});

test('a component declares its properties; an instance is read by them', () => {
  const callout = compDefine(Comp, {
    propDefineList: [
      { name: 'kind', type: 'choice', label: 'Kind', default: 'info', choiceList: ['info', { value: 'warning', label: 'Warning' }] },
      { name: 'title', type: 'text', default: '' },
      { name: 'count', type: 'number', default: 1 },
      { name: 'isOpen', type: 'boolean', default: true },
      { name: 'src', type: 'address' },
      { name: 'odd', type: 'no such type' },
    ],
  });
  assert.deepEqual(callout.propDefineList.map((define) => define.type), ['choice', 'text', 'number', 'boolean', 'address', 'text']);
  assert.deepEqual(callout.propDefineList[0].choiceList, [{ value: 'info', label: 'info' }, { value: 'warning', label: 'Warning' }]);
  // nothing written: its defaults
  assert.deepEqual(compPropRead(callout, {}), { kind: 'info', title: '', count: 1, isOpen: true, src: undefined, odd: undefined });
  // written as a tag writes them, and as a marker writes them (texts)
  assert.deepEqual(compPropRead(callout, { kind: 'warning', title: 'T', count: 3, isOpen: false, src: 'a.png' }), { kind: 'warning', title: 'T', count: 3, isOpen: false, src: 'a.png', odd: undefined });
  assert.deepEqual(compPropRead(callout, { kind: 'warning', count: '3', isOpen: 'false' }), { kind: 'warning', title: '', count: 3, isOpen: false, src: undefined, odd: undefined });
  // what is not of its type is its default; an expression of the source is no value
  assert.deepEqual(compPropRead(callout, { kind: 'other', count: 'many', isOpen: 'maybe', title: { expression: 'x' } }), { kind: 'info', title: '', count: 1, isOpen: true, src: undefined, odd: undefined });
  // a name alone on a tag is true
  assert.equal(compPropRead(callout, { isOpen: true }).isOpen, true);
  assert.throws(() => compDefine(Comp, { propDefineList: [{ name: 'view' }] }));
  assert.throws(() => compDefine(Comp, { propDefineList: [{ name: 'a' }, { name: 'a' }] }));
  assert.throws(() => compDefine(Comp, { propDefineList: [{ name: 'kind', type: 'choice' }] }));
});
