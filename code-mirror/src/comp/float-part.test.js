import test from 'node:test';
import assert from 'node:assert/strict';
import { floatPanelAnchorSet, floatPanelIsFrom } from './float-part.js';

// an element of a page, as far as the question goes: which panel it stands in
const elementIn = (panel) => ({ closest: () => panel });

test('a panel opened from within another is from it, at any depth; never the other way round', () => {
  const page = null;
  const panelCode = { name: 'the code of a label' };
  const panelMenu = { name: 'the menu of its bar' };
  const panelDeep = { name: 'a panel opened from the menu' };
  const panelOther = { name: 'another panel of the page' };
  floatPanelAnchorSet(panelCode, elementIn(page));
  floatPanelAnchorSet(panelMenu, elementIn(panelCode));
  floatPanelAnchorSet(panelDeep, elementIn(panelMenu));
  floatPanelAnchorSet(panelOther, elementIn(page));
  assert.equal(floatPanelIsFrom(panelMenu, panelCode), true);
  assert.equal(floatPanelIsFrom(panelDeep, panelCode), true);
  assert.equal(floatPanelIsFrom(panelDeep, panelMenu), true);
  assert.equal(floatPanelIsFrom(panelCode, panelMenu), false);
  assert.equal(floatPanelIsFrom(panelMenu, panelOther), false);
  assert.equal(floatPanelIsFrom(panelCode, panelCode), false);
  // a panel closed is from nothing
  floatPanelAnchorSet(panelMenu, null);
  assert.equal(floatPanelIsFrom(panelMenu, panelCode), false);
  assert.equal(floatPanelIsFrom(panelDeep, panelCode), false);
});
