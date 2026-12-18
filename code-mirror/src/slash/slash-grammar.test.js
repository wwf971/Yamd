import test from 'node:test';
import assert from 'node:assert/strict';
import {
  slashActionByNameBuild, slashActionDefine, slashActionMatchList, slashEffect, slashItemMatchList, slashTextParse, slashTriggerIs,
  slashTriggerListBuild, slashTriggerMatch,
  SLASH_MODE_ACTION, SLASH_MODE_END, SLASH_MODE_PARAM,
} from './slash-grammar.js';

const callout = slashActionDefine({ name: 'callout', aliasList: ['note'], label: 'Callout', run: () => slashEffect.block('<Callout />') });
const link = slashActionDefine({
  name: 'link',
  label: 'Link',
  param: { itemListGet: () => [], itemChoose: () => slashEffect.cancel() },
});
const actionByName = slashActionByNameBuild([callout, link]);
const parse = (text) => slashTextParse(text, (name) => actionByName.get(name));

test('a "/" opens the menu where no word goes on after it', () => {
  assert.equal(slashTriggerIs('see /', ''), true);
  assert.equal(slashTriggerIs('aaa/', ''), true);
  assert.equal(slashTriggerIs('see /', ' '), true);
  assert.equal(slashTriggerIs('and/', 'o'), false);
  assert.equal(slashTriggerIs('see', ''), false);
});

test('the mode follows from the text', () => {
  assert.deepEqual(parse('/'), { mode: SLASH_MODE_ACTION, query: '' });
  assert.deepEqual(parse('/ca'), { mode: SLASH_MODE_ACTION, query: 'ca' });
  assert.equal(parse('/link ').mode, SLASH_MODE_PARAM);
  assert.equal(parse('/link a b').param, 'a b');
  assert.equal(parse('/link a  ').mode, SLASH_MODE_END);
  assert.equal(parse('/lin x').mode, SLASH_MODE_END);
  // an action without a parameter takes none: a space after its name is text
  assert.equal(parse('/callout ').mode, SLASH_MODE_END);
  assert.equal(parse('//').mode, SLASH_MODE_END);
  assert.equal(parse('no slash').mode, SLASH_MODE_END);
});

test('actions are matched by name, alias and label, the best first', () => {
  assert.deepEqual(slashActionMatchList([link, callout], '').map((action) => action.name), ['link', 'callout']);
  assert.deepEqual(slashActionMatchList([link, callout], 'no').map((action) => action.name), ['callout']);
  assert.deepEqual(slashActionMatchList([link, callout], 'l').map((action) => action.name), ['link', 'callout']);
  assert.deepEqual(slashActionMatchList([link, callout], 'zzz'), []);
});

test('an alias names its action; of two actions of one name the later wins', () => {
  assert.equal(actionByName.get('note'), callout);
  const other = slashActionDefine({ name: 'callout', run: () => slashEffect.cancel() });
  assert.equal(slashActionByNameBuild([callout, other]).get('callout'), other);
});

test('items are matched by every word typed', () => {
  const itemList = [{ id: 'a', label: 'Getting started', detail: 'guide/start.md' }, { id: 'b', label: 'Setup', detail: 'guide/setup.md' }];
  assert.deepEqual(slashItemMatchList(itemList, 'guide set').map((item) => item.id), ['b']);
  assert.equal(slashItemMatchList(itemList, '').length, 2);
});

test('an action needs a name and something to do', () => {
  assert.throws(() => slashActionDefine({ name: 'two words', run: () => slashEffect.cancel() }));
  assert.throws(() => slashActionDefine({ name: 'empty' }));
});

// ---- direct triggers ----

const actionGet = (name) => actionByName.get(name);
const triggerList = slashTriggerListBuild([
  { text: '[[', action: 'link', endList: [']'] },
  { text: '[[#', action: link },
  // left out: an action that is not there, one that takes no parameter, a text with a space, one starting with "/"
  { text: '{{', action: 'nothing' },
  { text: '((', action: 'callout' },
  { text: '[ [', action: 'link' },
  { text: '/x', action: 'link' },
], actionGet);
const parseTrigger = (text) => slashTextParse(text, actionGet, triggerList);

test('the direct triggers of a config: their action by its name or itself, the longest first', () => {
  assert.deepEqual(triggerList.map((trigger) => trigger.text), ['[[#', '[[']);
  assert.equal(triggerList[1].action, link);
  assert.deepEqual(triggerList[1].endList, [']']);
});

test('a direct trigger is matched at the end of what was typed, the longest winning', () => {
  assert.equal(slashTriggerMatch('see [[', triggerList).text, '[[');
  assert.equal(slashTriggerMatch('[[#', triggerList).text, '[[#');
  assert.equal(slashTriggerMatch('see [', triggerList), undefined);
  assert.equal(slashTriggerMatch('[[ ', triggerList), undefined);
});

test('a text starting with a direct trigger is the param mode of its action', () => {
  const empty = parseTrigger('[[');
  assert.equal(empty.mode, SLASH_MODE_PARAM);
  assert.equal(empty.action, link);
  assert.equal(empty.param, '');
  assert.equal(empty.trigger.text, '[[');
  assert.equal(parseTrigger('[[max well').param, 'max well');
  // the longer trigger takes over
  assert.equal(parseTrigger('[[#head').trigger.text, '[[#');
  assert.equal(parseTrigger('[[#head').param, 'head');
});

test('a direct trigger is ended by a character of its endList, two spaces, a line break', () => {
  assert.equal(parseTrigger('[[max]').mode, SLASH_MODE_END);
  assert.equal(parseTrigger('[[max  ').mode, SLASH_MODE_END);
  assert.equal(parseTrigger('[[max\nwell').mode, SLASH_MODE_END);
  // without the triggers the text is no slash text at all
  assert.equal(parse('[[max').mode, SLASH_MODE_END);
  // what stands before the trigger is not part of the slash text: a single bracket is none
  assert.equal(parseTrigger('[max').mode, SLASH_MODE_END);
});
