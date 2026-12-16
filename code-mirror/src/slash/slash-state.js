// The slash menu in the editor: when it opens, what it lists, its keys, and
// what choosing does to the text. Design: code-mirror/doc/slash.md
//
// The state keeps only where the "/" was typed. After every change of the
// text or the selection, the text from the "/" to the caret is read again
// and decides the mode (slash-grammar.js), so nothing is tracked key by key.

import { syntaxTree } from '@codemirror/language';
import { Prec, StateEffect, StateField } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { liveConfigGet } from '../core/config.js';
import { docPropGet } from '../core/doc-prop.js';
import { blockInsertGet, listItemNodeAt } from '../list/list-command.js';
import { compEditOpen } from '../comp/comp-edit.js';
import { compEditModeOwnList } from '../comp/comp-define.js';
import { liveBlockThingListGet } from '../core/draw.js';
import { liveOneLineIs } from '../core/one-line.js';
import { runCloseChainAt } from '../style/style-command.js';
import { slashActionListOfCompGet } from './slash-comp.js';
import {
  slashActionByNameBuild, slashActionMatchList, slashEffect, slashTextParse, slashTriggerIs,
  SLASH_EFFECT_ACTION_SET, SLASH_EFFECT_BLOCK, SLASH_EFFECT_CANCEL, SLASH_EFFECT_COMP_EDIT, SLASH_EFFECT_PARAM_SET, SLASH_EFFECT_REPLACE,
  SLASH_MODE_ACTION, SLASH_MODE_END, SLASH_MODE_PARAM,
} from './slash-grammar.js';

export const slashEnd = StateEffect.define();
const slashIndexSet = StateEffect.define();

// where a "/" must not open the menu: it is content there
const NODE_NO_SLASH_SET = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'CodeText', 'URL', 'JsxOpenTag', 'JsxSelfTag', 'MdxExpression', 'MdxFlowExpression', 'MdxEsm', 'InlineMath', 'BlockMath', 'HTMLBlock', 'HTMLTag', 'Comment', 'CommentBlock']);

// the open slash menu: { pos, index } (pos: of the "/"; index: the item marked), or null
export const slashField = StateField.define({
  create: () => null,
  update(value, transaction) {
    const { state } = transaction;
    let valueNext = value;
    for (const effect of transaction.effects) if (effect.is(slashEnd)) return null;
    if (valueNext) {
      if (transaction.docChanged) valueNext = { pos: transaction.changes.mapPos(valueNext.pos, 1), index: 0 };
      for (const effect of transaction.effects) if (effect.is(slashIndexSet)) valueNext = { ...valueNext, index: effect.value };
      if (!slashRead(state, valueNext.pos)) valueNext = null;
    }
    if (!valueNext && transaction.docChanged && transaction.isUserEvent('input.type')) {
      const pos = slashStartPosGet(state);
      if (pos >= 0) valueNext = { pos, index: 0 };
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
  };
}

// the position of a "/" just typed that opens the menu, or -1
function slashStartPosGet(state) {
  const config = liveConfigGet(state);
  if (config.isSlashEnabled === false || state.readOnly) return -1;
  if (config.slashFormatList && !config.slashFormatList.includes(docPropGet(state).format)) return -1;
  const range = state.selection.main;
  if (!range.empty || range.head === 0) return -1;
  const line = state.doc.lineAt(range.head);
  const lineBefore = state.doc.sliceString(line.from, range.head);
  if (!lineBefore.endsWith('/')) return -1;
  // what follows on the screen: the closing marks of styled text are not
  // shown, so a "/" typed at the end of bold text has nothing after it
  const afterFrom = runCloseChainAt(state, range.head).to;
  if (!slashTriggerIs(lineBefore, state.doc.sliceString(afterFrom, Math.min(line.to, afterFrom + 1)))) return -1;
  for (let node = syntaxTree(state).resolveInner(range.head, -1); node; node = node.parent) {
    if (NODE_NO_SLASH_SET.has(node.name)) return -1;
  }
  return range.head - 1;
}

// the slash text of an open menu read: { pos, head, text, parsed, context,
// actionList }, or undefined when the caret has left it or the text ended it
function slashRead(state, pos) {
  const range = state.selection.main;
  if (!range.empty || range.head <= pos) return undefined;
  if (state.doc.sliceString(pos, pos + 1) !== '/') return undefined;
  if (state.doc.lineAt(pos).to < range.head) return undefined;
  const context = slashContextGet(state, pos);
  // a document of one line offers only what stands in a line
  const actionList = slashActionListGet(liveConfigGet(state))
    .filter((action) => (!context.isOneLine || action.isInLine) && (!action.isOffered || action.isOffered(context)));
  const actionByName = slashActionByNameBuild(actionList);
  const text = state.doc.sliceString(pos, range.head);
  const parsed = slashTextParse(text, (name) => actionByName.get(name));
  if (parsed.mode === SLASH_MODE_END) return undefined;
  return { pos, head: range.head, text, parsed, context, actionList };
}

const slashViewByState = new WeakMap();

// what the menu shows for a state, or undefined when it is closed:
//   { pos, head, mode, query | action + param, itemList, index, context }
// itemList: [{ id, label, detail, action? , item? }]
export function slashViewGet(state) {
  const value = state.field(slashField, false);
  if (!value) return undefined;
  if (slashViewByState.has(state)) return slashViewByState.get(state);
  const read = slashRead(state, value.pos);
  let view;
  if (read) {
    const { parsed, context } = read;
    let itemList = [];
    if (parsed.mode === SLASH_MODE_ACTION) {
      itemList = slashActionMatchList(read.actionList, parsed.query)
        .map((action) => ({ id: action.name, label: action.label, detail: action.description, action }));
    } else {
      try {
        itemList = (parsed.action.param.itemListGet(parsed.param, context) || [])
          .map((item) => ({ id: String(item.id), label: item.label ?? String(item.id), detail: item.detail || '', item }));
      } catch (error) {
        console.warn(`[live-editor] the slash action "${parsed.action.name}" failed to list`, error);
      }
    }
    view = {
      pos: read.pos,
      head: read.head,
      mode: parsed.mode,
      query: parsed.query,
      action: parsed.action,
      param: parsed.param,
      itemList,
      index: itemList.length === 0 ? 0 : Math.min(value.index, itemList.length - 1),
      context,
    };
  }
  slashViewByState.set(state, view);
  return view;
}

// an item of the menu chosen: by Enter or a press (isTab false), or by Tab
export function slashChoose(view, itemIndex, { isTab = false } = {}) {
  const slashView = slashViewGet(view.state);
  const item = slashView?.itemList[itemIndex];
  if (!item) return false;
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
    view.dispatch({
      changes: { from: pos, to: head, insert: text },
      selection: { anchor: pos + Math.min(effect.caretOffset ?? text.length, text.length) },
      effects: slashEnd.of(null),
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
    const insert = blockInsertGet(state, pos, head, effect.source, effect.caretOffset);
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

// the keys of the menu come before every other key of the editor, and only
// while the menu lists something; Escape closes the menu alone
const slashKeymap = Prec.highest(keymap.of([
  { key: 'ArrowDown', run: (view) => slashIndexMove(view, 1) },
  { key: 'ArrowUp', run: (view) => slashIndexMove(view, -1) },
  {
    key: 'Enter',
    run(view) {
      const slashView = slashViewGet(view.state);
      return slashView && slashView.itemList.length > 0 ? slashChoose(view, slashView.index) : false;
    },
  },
  {
    key: 'Tab',
    run(view) {
      const slashView = slashViewGet(view.state);
      return slashView && slashView.itemList.length > 0 ? slashChoose(view, slashView.index, { isTab: true }) : false;
    },
  },
  {
    key: 'Escape',
    run(view) {
      if (!view.state.field(slashField, false)) return false;
      view.dispatch({ effects: slashEnd.of(null) });
      return true;
    },
  },
]));

export const slashExtension = [slashField, slashKeymap];
