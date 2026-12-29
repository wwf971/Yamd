// The slash menu in the editor: when it opens, what it lists, its keys, and
// what choosing does to the text. Design: code-mirror/doc/slash.md
//
// The state keeps only where the "/" (or the first character of a direct
// trigger) was typed. After every change of the text or the selection, the
// text from there to the caret is read again and decides the mode
// (slash-grammar.js), so nothing is tracked key by key.
//
// The items of a parameter may be asked of somewhere else: itemListGet then
// answers a Promise. The state keeps the last list that arrived, the menu
// shows it while the next one is waited for, and an answer that arrives after
// the parameter changed is dropped.

import { syntaxTree } from '@codemirror/language';
import { Prec, StateEffect, StateField } from '@codemirror/state';
import { keymap, ViewPlugin } from '@codemirror/view';
import { liveConfigGet } from '../core/config.js';
import { docPropGet } from '../core/doc-prop.js';
import { blockInsertGet, listItemNodeAt } from '../list/list-command.js';
import { compEditOpen } from '../comp/comp-edit.js';
import { compEditModeOwnList } from '../comp/comp-define.js';
import { liveBlockThingListGet } from '../core/draw.js';
import { liveLineWordsFacet, liveOneLineIs } from '../core/one-line.js';
import { runCloseChainAt } from '../style/style-command.js';
import { slashActionListOfCompGet } from './slash-comp.js';
import {
  slashActionByNameBuild, slashActionMatchList, slashEffect, slashTextParse, slashTriggerIs, slashTriggerListBuild, slashTriggerMatch,
  SLASH_EFFECT_ACTION_SET, SLASH_EFFECT_BLOCK, SLASH_EFFECT_CANCEL, SLASH_EFFECT_COMP_EDIT, SLASH_EFFECT_PARAM_SET, SLASH_EFFECT_REPLACE,
  SLASH_MODE_ACTION, SLASH_MODE_END, SLASH_MODE_PARAM,
} from './slash-grammar.js';

export const slashEnd = StateEffect.define();
const slashIndexSet = StateEffect.define();
// a list that was asked of somewhere else arrived: { key, actionName, itemList, isFailed }
export const slashListSet = StateEffect.define();

// where a "/" or a direct trigger must not open the menu: it is content there
const NODE_NO_SLASH_SET = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'CodeText', 'URL', 'JsxOpenTag', 'JsxSelfTag', 'MdxExpression', 'MdxFlowExpression', 'MdxEsm', 'InlineMath', 'BlockMath', 'HTMLBlock', 'HTMLTag', 'Comment', 'CommentBlock', 'Frontmatter']);

// what of the slash menu outlives a state of the editor: the list being asked
// of somewhere else. one object for the life of the editor, changed in place
//   ask            { action, param, key, result (a Promise), controller, isWaited } | null
//   choosePending  { isTab } | null: Enter was pressed while the list was waited for
const slashStoreField = StateField.define({
  create: () => ({ ask: null, choosePending: null }),
  update: (value) => value,
});

// the open slash menu, or null:
//   pos     of the "/", or of the first character of the direct trigger
//   index   the item marked
//   list    the last list that arrived from somewhere else:
//           { key, actionName, itemList, isFailed } | null
export const slashField = StateField.define({
  create: () => null,
  update(value, transaction) {
    const { state } = transaction;
    let valueNext = value;
    for (const effect of transaction.effects) if (effect.is(slashEnd)) return null;
    if (valueNext) {
      if (transaction.docChanged) valueNext = { ...valueNext, pos: transaction.changes.mapPos(valueNext.pos, 1), index: 0 };
      for (const effect of transaction.effects) {
        if (effect.is(slashIndexSet)) valueNext = { ...valueNext, index: effect.value };
        else if (effect.is(slashListSet)) valueNext = { ...valueNext, index: 0, list: effect.value };
      }
      if (!slashRead(state, valueNext.pos)) valueNext = null;
    }
    if (!valueNext && transaction.docChanged && transaction.isUserEvent('input.type')) {
      const pos = slashStartPosGet(state);
      if (pos >= 0) valueNext = { pos, index: 0, list: null };
    }
    return valueNext;
  },
});

// the actions of an editor: those of its components, then the config's own
const actionListByConfig = new WeakMap();

function slashActionListGet(config) {
  let actionList = actionListByConfig.get(config);
  if (!actionList) {
    const byName = new Map();
    for (const action of [...slashActionListOfCompGet(config.compByName), ...(config.slashActionList || [])]) byName.set(action.name, action);
    actionList = [...byName.values()];
    actionListByConfig.set(config, actionList);
  }
  return actionList;
}

function slashContextGet(state, pos) {
  const prop = docPropGet(state);
  return {
    format: prop.format,
    mode: prop.mode,
    place: listItemNodeAt(state, pos, syntaxTree(state)) ? 'inListItem' : undefined,
    config: liveConfigGet(state),
    isOneLine: liveOneLineIs(state),
    isLineOfWords: state.facet(liveLineWordsFacet),
  };
}

// the actions offered at a place, by their names, and the direct triggers
// whose action is among them
function slashOfferGet(state, context) {
  const config = liveConfigGet(state);
  // a document of one line offers only what stands in a line
  const actionList = slashActionListGet(config)
    .filter((action) => (!context.isOneLine || action.isInLine) && !(context.isLineOfWords && action.isBlockLike) && (!action.isOffered || action.isOffered(context)));
  const actionByName = slashActionByNameBuild(actionList);
  const actionGet = (name) => actionByName.get(name);
  return { actionList, actionGet, triggerList: slashTriggerListBuild(config.slashTriggerList, actionGet) };
}

// the position of a "/" just typed that opens the menu, or of the first
// character of a direct trigger just typed; -1 when nothing opens
function slashStartPosGet(state) {
  const config = liveConfigGet(state);
  if (config.isSlashEnabled === false || state.readOnly) return -1;
  if (config.slashFormatList && !config.slashFormatList.includes(docPropGet(state).format)) return -1;
  const range = state.selection.main;
  if (!range.empty || range.head === 0) return -1;
  const line = state.doc.lineAt(range.head);
  const lineBefore = state.doc.sliceString(line.from, range.head);
  let pos = -1;
  if (lineBefore.endsWith('/')) {
    // what follows on the screen: the closing marks of styled text are not
    // shown, so a "/" typed at the end of bold text has nothing after it
    const afterFrom = runCloseChainAt(state, range.head).to;
    if (slashTriggerIs(lineBefore, state.doc.sliceString(afterFrom, Math.min(line.to, afterFrom + 1)))) pos = range.head - 1;
  }
  if (pos < 0) {
    if (!Array.isArray(config.slashTriggerList) || config.slashTriggerList.length === 0) return -1;
    const trigger = slashTriggerMatch(lineBefore, slashOfferGet(state, slashContextGet(state, range.head)).triggerList);
    if (!trigger) return -1;
    pos = range.head - trigger.text.length;
  }
  for (let node = syntaxTree(state).resolveInner(range.head, -1); node; node = node.parent) {
    if (NODE_NO_SLASH_SET.has(node.name)) return -1;
  }
  return pos;
}

// the slash text of an open menu read: { pos, head, text, parsed, context,
// actionList }, or undefined when the caret has left it or the text ended it
function slashRead(state, pos) {
  const range = state.selection.main;
  if (!range.empty || range.head <= pos) return undefined;
  if (state.doc.lineAt(pos).to < range.head) return undefined;
  const context = slashContextGet(state, pos);
  const { actionList, actionGet, triggerList } = slashOfferGet(state, context);
  const text = state.doc.sliceString(pos, range.head);
  const parsed = slashTextParse(text, actionGet, triggerList);
  if (parsed.mode === SLASH_MODE_END) return undefined;
  return { pos, head: range.head, text, parsed, context, actionList };
}

const thenableIs = (value) => Boolean(value) && typeof value.then === 'function';

const itemListNormalize = (itemList) => (Array.isArray(itemList) ? itemList : [])
  .filter(Boolean)
  .map((item) => ({ id: String(item.id), label: item.label ?? String(item.id), detail: item.detail || '', item }));

// the items of a parameter: { itemList, isLoading, isFailed }
// a list answered at once is asked again for every state, as cheap as it is;
// one answered as a Promise is asked once for a parameter: while it is waited
// for, the last list that arrived for this action stays
function slashItemListAsk(state, value, parsed, context) {
  const store = state.field(slashStoreField);
  const key = `${parsed.action.name}\n${parsed.param}`;
  let { ask } = store;
  if (!ask || ask.key !== key || ask.action !== parsed.action) {
    // the answer of the parameter before is no longer waited for
    if (ask) ask.controller.abort();
    store.ask = null;
    if (ask) store.choosePending = null;
    const controller = new AbortController();
    let result;
    try {
      result = parsed.action.param.itemListGet(parsed.param, { ...context, signal: controller.signal });
    } catch (error) {
      console.warn(`[live-editor] the slash action "${parsed.action.name}" failed to list`, error);
      result = [];
    }
    if (!thenableIs(result)) return { itemList: itemListNormalize(result), isLoading: false, isFailed: false };
    ask = { action: parsed.action, param: parsed.param, key, result, controller, isWaited: false };
    store.ask = ask;
  }
  const list = value.list && value.list.actionName === parsed.action.name ? value.list : null;
  if (list && list.key === key) return { itemList: list.itemList, isLoading: false, isFailed: list.isFailed === true };
  return { itemList: list ? list.itemList : [], isLoading: true, isFailed: false };
}

const slashViewByState = new WeakMap();

// what the menu shows for a state, or undefined when it is closed:
//   { pos, head, mode, query | action + param, trigger, itemList, index, context,
//     isLoading, isFailed }
// itemList: [{ id, label, detail, action? , item? }]
// isLoading: its list is asked of somewhere else and has not arrived (itemList
// is then the list it had); isFailed: it could not be asked
export function slashViewGet(state) {
  const value = state.field(slashField, false);
  if (!value) return undefined;
  if (slashViewByState.has(state)) return slashViewByState.get(state);
  const read = slashRead(state, value.pos);
  let view;
  if (read) {
    const { parsed, context } = read;
    let listed = { itemList: [], isLoading: false, isFailed: false };
    if (parsed.mode === SLASH_MODE_ACTION) {
      listed.itemList = slashActionMatchList(read.actionList, parsed.query)
        .map((action) => ({ id: action.name, label: action.label, detail: action.description, action }));
    } else {
      listed = slashItemListAsk(state, value, parsed, context);
    }
    const { itemList } = listed;
    view = {
      pos: read.pos,
      head: read.head,
      mode: parsed.mode,
      query: parsed.query,
      action: parsed.action,
      param: parsed.param,
      trigger: parsed.trigger,
      itemList,
      index: itemList.length === 0 ? 0 : Math.min(value.index, itemList.length - 1),
      context,
      isLoading: listed.isLoading,
      isFailed: listed.isFailed,
    };
  }
  slashViewByState.set(state, view);
  return view;
}

// The lists asked of somewhere else, awaited. A list that arrives is put
// into the state (slashListSet) when its parameter is still the one typed;
// else it is dropped. Enter pressed while it was waited for chooses its first
// item when it arrives.
const slashAskPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.isDestroyed = false;
  }

  update(update) {
    const { state } = update;
    const store = state.field(slashStoreField);
    const slashView = slashViewGet(state);
    if (!slashView) {
      if (store.ask) store.ask.controller.abort();
      store.ask = null;
      store.choosePending = null;
      return;
    }
    // back among the actions: no parameter is asked any more
    if (slashView.mode === SLASH_MODE_ACTION && store.ask) {
      store.ask.controller.abort();
      store.ask = null;
      store.choosePending = null;
    }
    const { ask } = store;
    if (!ask || ask.isWaited) return;
    ask.isWaited = true;
    Promise.resolve(ask.result).then(
      (itemList) => this.arrive(ask, itemList, false),
      (error) => {
        if (!ask.controller.signal.aborted) console.warn(`[live-editor] the slash action "${ask.action.name}" failed to list`, error);
        this.arrive(ask, [], true);
      },
    );
  }

  arrive(ask, itemList, isFailed) {
    if (this.isDestroyed) return;
    const { view } = this;
    const store = view.state.field(slashStoreField);
    // the parameter changed, or the menu closed, while it was asked: dropped
    if (store.ask !== ask || !view.state.field(slashField, false)) return;
    view.dispatch({ effects: slashListSet.of({ key: ask.key, actionName: ask.action.name, itemList: itemListNormalize(itemList), isFailed }) });
    const pending = store.choosePending;
    store.choosePending = null;
    if (pending && !isFailed) slashChoose(view, 0, pending);
  }

  destroy() {
    this.isDestroyed = true;
    const store = this.view.state.field(slashStoreField, false);
    if (store?.ask) store.ask.controller.abort();
  }
});

// an item of the menu chosen: by Enter or a press (isTab false), or by Tab
export function slashChoose(view, itemIndex, { isTab = false } = {}) {
  const slashView = slashViewGet(view.state);
  const item = slashView?.itemList[itemIndex];
  if (!item) return false;
  view.state.field(slashStoreField).choosePending = null;
  let effect;
  try {
    if (slashView.mode === SLASH_MODE_ACTION) {
      const { action } = item;
      effect = action.param && (!action.run || isTab) ? slashEffect.actionSet(action.name, '') : action.run(slashView.context);
    } else {
      effect = slashView.action.param.itemChoose(item.item, slashView.param, slashView.context);
    }
  } catch (error) {
    console.warn('[live-editor] a slash action failed', error);
    effect = slashEffect.cancel();
  }
  slashEffectApply(view, slashView, effect || slashEffect.cancel());
  return true;
}

function slashEffectApply(view, slashView, effect) {
  const { state } = view;
  const { pos, head } = slashView;
  if (effect.type === SLASH_EFFECT_REPLACE) {
    // at the end of styled text a space before the closing marks would close
    // nothing ("**a x **"): the text is written there without its last spaces
    const isAtMarks = runCloseChainAt(state, head).runList.length > 0;
    const text = isAtMarks ? effect.text.replace(/\s+$/, '') : effect.text;
    // the component put there with its default edit open (an address to type)
    const comp = effect.compEdited ? liveConfigGet(state).compByName[effect.compEdited] : undefined;
    const mode = comp ? compEditModeOwnList(comp)[0] : undefined;
    view.dispatch({
      changes: { from: pos, to: head, insert: text },
      selection: { anchor: pos + Math.min(effect.caretOffset ?? text.length, text.length) },
      effects: [
        slashEnd.of(null),
        ...(mode ? [compEditOpen.of({ from: pos, compName: effect.compEdited, mode: mode.name, isNew: false, isBlock: false })] : []),
      ],
      userEvent: 'input.slash',
    });
  } else if (effect.type === SLASH_EFFECT_PARAM_SET && slashView.mode === SLASH_MODE_PARAM) {
    const from = head - slashView.param.length;
    view.dispatch({ changes: { from, to: head, insert: effect.text }, selection: { anchor: from + effect.text.length }, userEvent: 'input.slash' });
  } else if (effect.type === SLASH_EFFECT_ACTION_SET) {
    const text = `/${effect.actionName} ${effect.text}`;
    view.dispatch({ changes: { from: pos, to: head, insert: text }, selection: { anchor: pos + text.length }, userEvent: 'input.slash' });
  } else if (effect.type === SLASH_EFFECT_COMP_EDIT) {
    // the slash text goes; the component stands where it was, its edit open
    const comp = liveConfigGet(state).compByName[effect.compName];
    if (!comp) {
      view.dispatch({ effects: slashEnd.of(null) });
    } else {
      view.dispatch({
        changes: { from: pos, to: head },
        selection: { anchor: pos },
        effects: [slashEnd.of(null), compEditOpen.of({ from: pos, compName: effect.compName, isNew: true, isBlock: comp.layout !== 'inline' })],
        userEvent: 'input.slash',
      });
    }
    return;
  } else if (effect.type === SLASH_EFFECT_BLOCK) {
    const insert = blockInsertGet(state, pos, head, effect.source, effect.caretOffset, { isLineAfterTaken: effect.isLineAfterTaken });
    view.dispatch({ ...insert, effects: slashEnd.of(null), userEvent: 'input.slash', scrollIntoView: true, filter: false });
    if (effect.isEditOpened) compEditOpenAfter(view, state.changes(insert.changes).mapPos(pos, -1));
  } else {
    view.dispatch({ effects: slashEnd.of(null) });
  }
  view.focus();
}

// the component first drawn at or after a position (a block just put
// there) with its default edit opened, when it has one of its own
function compEditOpenAfter(view, from) {
  const thing = liveBlockThingListGet(view.state)
    .filter((one) => one.data?.comp && one.from >= from)
    .sort((a, b) => a.from - b.from)[0];
  const mode = thing ? compEditModeOwnList(thing.data.comp)[0] : null;
  if (!mode || mode.name !== thing.data.comp.editModeList[0].name) return;
  view.dispatch({ effects: compEditOpen.of({ from: thing.from, compName: thing.data.compName, mode: mode.name, isNew: false, isBlock: thing.data.comp.layout !== 'inline' }) });
}

function slashIndexMove(view, delta) {
  const slashView = slashViewGet(view.state);
  if (!slashView || slashView.itemList.length === 0) return false;
  const count = slashView.itemList.length;
  view.dispatch({ effects: slashIndexSet.of((slashView.index + delta + count) % count) });
  return true;
}

// Enter or Tab on the menu: the item marked is chosen. while its list is
// waited for, the key is kept and chooses the first item of the list when it
// arrives: what was typed is what is searched
function slashKeyChoose(view, isTab) {
  const slashView = slashViewGet(view.state);
  if (!slashView) return false;
  if (slashView.isLoading) {
    view.state.field(slashStoreField).choosePending = { isTab };
    return true;
  }
  return slashView.itemList.length > 0 ? slashChoose(view, slashView.index, { isTab }) : false;
}

// the keys of the menu come before every other key of the editor, and only
// while the menu lists something (or waits for its list); Escape closes the
// menu alone
const slashKeymap = Prec.highest(keymap.of([
  { key: 'ArrowDown', run: (view) => slashIndexMove(view, 1) },
  { key: 'ArrowUp', run: (view) => slashIndexMove(view, -1) },
  { key: 'Enter', run: (view) => slashKeyChoose(view, false) },
  { key: 'Tab', run: (view) => slashKeyChoose(view, true) },
  {
    key: 'Escape',
    run(view) {
      if (!view.state.field(slashField, false)) return false;
      view.dispatch({ effects: slashEnd.of(null) });
      return true;
    },
  },
]));

export const slashExtension = [slashStoreField, slashField, slashAskPlugin, slashKeymap];
