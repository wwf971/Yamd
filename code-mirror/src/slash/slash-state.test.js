import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { liveConfigFacet } from '../core/config.js';
import { docPropField } from '../core/doc-prop.js';
import { liveLanguageBuild } from '../core/extension.js';
import { stylePendingField } from '../style/style-command.js';
import { liveConfigBuild, syntaxWikiLink } from '../live-config.js';
import { taskTypedChangeGet } from '../list/task-input.js';
import { slashActionDefine, slashEffect } from './slash-grammar.js';
import { slashExtension, slashField, slashListSet, slashViewGet } from './slash-state.js';

// The slash menu as the state of the editor keeps it, without a view: what
// opens it, what it lists, and a list that arrives later.

const noteList = [
  { id: 'n1', label: 'Maxwell', detail: 'physics' },
  { id: 'n2', label: 'Maxim', detail: 'words' },
  { id: 'n3', label: 'Newton', detail: 'physics' },
];

// asked of somewhere else: each ask answers a Promise the test settles
function askSourceBuild() {
  const askList = [];
  const action = slashActionDefine({
    name: 'link',
    label: 'Link to a note',
    isInLine: true,
    param: {
      itemListGet(param, context) {
        let settle;
        const promise = new Promise((resolve) => { settle = resolve; });
        askList.push({ param, signal: context.signal, settle });
        return promise;
      },
      itemChoose: (item) => slashEffect.replace(`[[${item.label}]]`),
    },
  });
  return { action, askList };
}

function stateBuild(text, { slashActionList, slashTriggerList, format = 'md', anchor = text.length }) {
  const config = liveConfigBuild({ syntaxList: [syntaxWikiLink], slashActionList, slashTriggerList });
  return EditorState.create({
    doc: text,
    selection: { anchor },
    extensions: [liveConfigFacet.of(config), docPropField.init(() => ({ format, mode: 'edit' })), liveLanguageBuild(config, format), stylePendingField, slashExtension],
  });
}

// a text typed at the caret, as the author types it
function type(state, text) {
  let stateNext = state;
  for (const char of text) {
    const { head } = stateNext.selection.main;
    stateNext = stateNext.update({ changes: { from: head, insert: char }, selection: { anchor: head + 1 }, userEvent: 'input.type' }).state;
  }
  return stateNext;
}

const TRIGGER_LIST = [{ text: '[[', action: 'link', endList: [']'] }];

test('a direct trigger typed opens the param mode of its action', () => {
  const { action } = askSourceBuild();
  let state = stateBuild('see ', { slashActionList: [action], slashTriggerList: TRIGGER_LIST });
  state = type(state, '[');
  assert.equal(state.field(slashField), null);
  state = type(state, '[');
  const view = slashViewGet(state);
  assert.equal(view.mode, 'param');
  assert.equal(view.action, action);
  assert.equal(view.param, '');
  assert.equal(view.pos, 4);
  assert.equal(view.trigger.text, '[[');
  state = type(state, 'max');
  assert.equal(slashViewGet(state).param, 'max');
  // a character of its endList ends it, the text kept as typed
  state = type(state, ']');
  assert.equal(slashViewGet(state), undefined);
  assert.equal(state.doc.toString(), 'see [[max]');
});

test('a direct trigger opens at the start of a line too, where "[]" would be a task', () => {
  const { action } = askSourceBuild();
  let state = stateBuild('', { slashActionList: [action], slashTriggerList: TRIGGER_LIST });
  state = type(state, '[[');
  assert.equal(slashViewGet(state).mode, 'param');
  // "]" after "[[" makes no task box: the rule of tasks reads one bracket alone
  assert.equal(taskTypedChangeGet(state, state.selection.main.head), null);
  state = stateBuild('- ', { slashActionList: [action], slashTriggerList: TRIGGER_LIST });
  state = type(state, '[[');
  assert.equal(slashViewGet(state).mode, 'param');
  assert.equal(taskTypedChangeGet(state, state.selection.main.head), null);
});

test('a direct trigger opens nothing in code, nor where the config has none', () => {
  const { action } = askSourceBuild();
  // the caret inside inline code
  let state = stateBuild('`a `', { slashActionList: [action], slashTriggerList: TRIGGER_LIST, anchor: 3 });
  state = type(state, '[[');
  assert.equal(state.doc.toString(), '`a [[`');
  assert.equal(state.field(slashField), null);
  state = stateBuild('see ', { slashActionList: [action] });
  state = type(state, '[[');
  assert.equal(state.field(slashField), null);
});

test('a list asked of somewhere else: searching, then the list; the list before stays meanwhile', () => {
  const { action, askList } = askSourceBuild();
  let state = stateBuild('see ', { slashActionList: [action], slashTriggerList: TRIGGER_LIST });
  // the editor reads the menu after every change
  state = type(state, '[[');
  slashViewGet(state);
  state = type(state, 'm');
  let view = slashViewGet(state);
  assert.equal(view.isLoading, true);
  assert.deepEqual(view.itemList, []);
  assert.equal(askList.length, 2);
  // asked once for a parameter, however often the state is read
  slashViewGet(state);
  state = state.update({ selection: { anchor: state.selection.main.head } }).state;
  slashViewGet(state);
  assert.equal(askList.length, 2);
  // the answer of the parameter before is no longer waited for
  assert.equal(askList[0].signal.aborted, true);
  assert.equal(askList[1].signal.aborted, false);
  // it arrives (what the plugin of the view does with the answer)
  state = state.update({ effects: slashListSet.of({ key: 'link\nm', actionName: 'link', itemList: noteList.slice(0, 2).map((item) => ({ ...item, item })), isFailed: false }) }).state;
  view = slashViewGet(state);
  assert.equal(view.isLoading, false);
  assert.deepEqual(view.itemList.map((item) => item.label), ['Maxwell', 'Maxim']);
  // typed on: searching again, the list it had kept
  state = type(state, 'a');
  view = slashViewGet(state);
  assert.equal(view.isLoading, true);
  assert.deepEqual(view.itemList.map((item) => item.label), ['Maxwell', 'Maxim']);
  assert.equal(askList.length, 3);
  assert.equal(askList[2].param, 'ma');
});

test('an answer of another parameter is not the list of this one', () => {
  const { action } = askSourceBuild();
  let state = stateBuild('', { slashActionList: [action], slashTriggerList: TRIGGER_LIST });
  state = type(state, '[[ne');
  state = state.update({ effects: slashListSet.of({ key: 'link\nn', actionName: 'link', itemList: [], isFailed: false }) }).state;
  // the list that arrived is of "n": "ne" is still waited for
  assert.equal(slashViewGet(state).isLoading, true);
});

test('a list answered at once needs no waiting, by "/" or by a trigger', () => {
  const action = slashActionDefine({
    name: 'link',
    param: {
      itemListGet: (param) => noteList.filter((item) => item.label.toLowerCase().includes(param.toLowerCase())),
      itemChoose: (item) => slashEffect.replace(`[[${item.label}]]`),
    },
  });
  let state = stateBuild('see ', { slashActionList: [action], slashTriggerList: TRIGGER_LIST });
  state = type(state, '[[max');
  let view = slashViewGet(state);
  assert.equal(view.isLoading, false);
  assert.deepEqual(view.itemList.map((item) => item.id), ['n1', 'n2']);
  state = stateBuild('see ', { slashActionList: [action], slashTriggerList: TRIGGER_LIST });
  state = type(state, '/link new');
  view = slashViewGet(state);
  assert.equal(view.trigger, undefined);
  assert.deepEqual(view.itemList.map((item) => item.id), ['n3']);
});
