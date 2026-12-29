// The slash menu: its text grammar and its effects, as pure functions.
// Design: code-mirror/doc/slash.md
//
// A slash text is what was typed from a "/" to the caret, on one line. Which
// mode it is in follows from the text alone, so typing, deleting, pasting
// and undoing all lead to the right state:
//
//   /            action mode, query ''          every action is listed
//   /ca          action mode, query 'ca'        the actions matching 'ca'
//   /callout␣    param mode of 'callout'        (a space after a known name)
//   /callout␣wa  param mode, param 'wa'
//   /cal␣x       ended: no action is named 'cal'
//   /link␣a␣b    still param mode: one space is part of a parameter
//   /link␣a␣␣    ended: two spaces in a row
// (␣ stands for a space)
//
// A host may also name direct triggers: a text that, typed, enters the param
// mode of one action at once, without "/" and a name. The trigger text then
// stands where "/name␣" stands:
//
//   [[           param mode of the trigger's action, param ''
//   [[max        the parameter is 'max'
//   [[max]       ended: a character of the trigger's endList, two spaces in a
//                row, a line break

export const SLASH_MODE_ACTION = 'action';
export const SLASH_MODE_PARAM = 'param';
export const SLASH_MODE_END = 'end';

// a longer word after "/" is text, not the name of an action
const SLASH_QUERY_LENGTH_MAX = 40;

// what an action answers with: what happens to the slash text and to the
// menu. the menu applies it; an action never touches the editor itself.
//   replace(text, { caretOffset })   the slash text is replaced by text. compEdited:
//                                    the name of the component the text starts with,
//                                    whose default edit opens at once
//   paramSet(text)                   the parameter is rewritten, the menu stays
//                                    (a folder chosen: going on inside it)
//   actionSet(name, param)           the param mode of another action goes on
//   cancel()                         the menu closes, the text stays as typed
//   compEdit(compName)               a component that edits itself put at the caret
//                                    with its edit open and no data: written only when
//                                    its edit ends with data (compDefine({ isEditOwn }))
//   block(source, { caretOffset })   a block at the caret: its source on lines
//                                    of its own, written as the place asks (in
//                                    a list item, at the item's text column).
//                                    caretOffset: where in the source the caret
//                                    goes; absent, after the block. isEditOpened:
//                                    the component the block is drawn as (a
//                                    table) opens its default edit at once.
//                                    isLineAfterTaken: Markdown reads the line
//                                    under it as more of it (a table)
export const SLASH_EFFECT_REPLACE = 'replace';
export const SLASH_EFFECT_PARAM_SET = 'paramSet';
export const SLASH_EFFECT_ACTION_SET = 'actionSet';
export const SLASH_EFFECT_CANCEL = 'cancel';
export const SLASH_EFFECT_BLOCK = 'block';
export const SLASH_EFFECT_COMP_EDIT = 'compEdit';

export const slashEffect = Object.freeze({
  replace: (text, { caretOffset, compEdited = '' } = {}) => ({ type: SLASH_EFFECT_REPLACE, text: String(text ?? ''), caretOffset, compEdited }),
  paramSet: (text) => ({ type: SLASH_EFFECT_PARAM_SET, text: String(text ?? '') }),
  actionSet: (actionName, text = '') => ({ type: SLASH_EFFECT_ACTION_SET, actionName: String(actionName ?? ''), text: String(text ?? '') }),
  cancel: () => ({ type: SLASH_EFFECT_CANCEL }),
  block: (source, { caretOffset, isEditOpened = false, isLineAfterTaken = false } = {}) => ({ type: SLASH_EFFECT_BLOCK, source: String(source ?? ''), caretOffset, isEditOpened, isLineAfterTaken }),
  compEdit: (compName) => ({ type: SLASH_EFFECT_COMP_EDIT, compName: String(compName ?? '') }),
});

// an action of the slash menu:
//   name, aliasList          typed after "/": one word each
//   label, description, icon how the menu shows it
//   isInLine                 what it puts stands in a line (a formula in the
//                            line, an inline component): offered in a document
//                            of one line too (core/one-line.js); default false
//   isBlockLike              written in a line, what it puts is as large as a block
//                            (a grid): not offered in a line that holds words alone
//                            (core/one-line.js liveLineWordsExtension); default false
//   run(context) -> effect   chosen with no parameter
//   param: {                 chosen with a parameter typed after its name
//     placeholder, emptyText,
//     itemListGet(param, context) -> [{ id, label, detail? }]
//                              or a Promise of that list, for items asked of
//                              somewhere else (a search): the menu says it is
//                              searching and keeps the list it had; an answer
//                              that arrives after the parameter changed is
//                              dropped. context.signal is aborted then
//     itemChoose(item, param, context) -> effect
//   }
// an action with both runs on Enter and takes its parameter after Tab.
// context = { format, mode, place, config, isOneLine, isLineOfWords, signal }
//                                     the document, where the caret is
//                                     (place: undefined, or 'inListItem'), the
//                                     config of the editor (its languages of code, …),
//                                     whether the document is one line, whether that line
//                                     holds words alone, and, for
//                                     itemListGet, an AbortSignal: aborted when its
//                                     answer is no longer waited for
export function slashActionDefine(options) {
  const name = String(options?.name || '').trim();
  if (!/^[\w-]+$/.test(name)) throw new Error(`slashActionDefine: "${name}" is not a name (letters, digits, "_" and "-")`);
  const param = options.param && typeof options.param.itemListGet === 'function' && typeof options.param.itemChoose === 'function'
    ? options.param
    : undefined;
  if (!param && typeof options.run !== 'function') throw new Error(`slashActionDefine: the action "${name}" neither runs nor takes a parameter`);
  return Object.freeze({
    name,
    aliasList: (options.aliasList || []).map(String).filter((alias) => /^[\w-]+$/.test(alias)),
    label: options.label || name,
    description: options.description || '',
    icon: options.icon,
    run: typeof options.run === 'function' ? options.run : undefined,
    param,
    isOffered: typeof options.isOffered === 'function' ? options.isOffered : undefined,
    isInLine: options.isInLine === true,
    isBlockLike: options.isBlockLike === true,
  });
}

// a "/" just typed opens the menu when no word goes on after it:
//   lineBefore   the line up to the caret, the "/" included
//   charAfter    the character after the caret, '' at the end of the line
export function slashTriggerIs(lineBefore, charAfter = '') {
  if (!String(lineBefore ?? '').endsWith('/')) return false;
  return charAfter === '' || /^\s/.test(charAfter);
}

// the direct triggers of a config brought into the form the grammar reads:
// each with its action (given by its name, or as the action itself), the
// longest text first. one whose action is not there, or takes no parameter,
// is left out
//   triggerList   [{ text, action, endList? }]
//   actionByName  (name) -> action | undefined
export function slashTriggerListBuild(triggerList, actionByName) {
  return (Array.isArray(triggerList) ? triggerList : [])
    .map((trigger) => ({
      text: typeof trigger?.text === 'string' ? trigger.text : '',
      action: typeof trigger?.action === 'string' ? actionByName(trigger.action) : trigger?.action,
      endList: Array.isArray(trigger?.endList) ? trigger.endList.map(String).filter((end) => end !== '') : [],
    }))
    .filter((trigger) => trigger.text !== '' && !trigger.text.startsWith('/') && !/\s/.test(trigger.text) && trigger.action?.param)
    .sort((a, b) => b.text.length - a.text.length);
}

// the direct trigger just typed: the line up to the caret ends with its
// text (the longest wins), or undefined
//   triggerList   of slashTriggerListBuild
export function slashTriggerMatch(lineBefore, triggerList) {
  const text = String(lineBefore ?? '');
  return (triggerList || []).find((trigger) => text.endsWith(trigger.text));
}

// the mode a slash text is in
//   text           from the "/" (or the first character of a direct trigger) to the caret
//   actionByName   (name) -> action | undefined   (names and aliases)
//   triggerList    the direct triggers (slashTriggerListBuild): a text starting
//                  with one is the param mode of its action, what follows the
//                  trigger text its parameter
// answers { mode: 'action', query } | { mode: 'param', action, name, param, trigger? } | { mode: 'end' }
export function slashTextParse(text, actionByName, triggerList = []) {
  const value = String(text ?? '');
  if (!value.startsWith('/')) {
    const trigger = triggerList.find((one) => value.startsWith(one.text));
    if (!trigger) return { mode: SLASH_MODE_END };
    const param = value.slice(trigger.text.length);
    if (param.includes('\n') || param.includes('  ') || trigger.endList.some((end) => param.includes(end))) return { mode: SLASH_MODE_END };
    return { mode: SLASH_MODE_PARAM, action: trigger.action, name: trigger.action.name, param, trigger };
  }
  if (value.includes('\n') || value.includes('  ')) return { mode: SLASH_MODE_END };
  const indexSpace = value.indexOf(' ');
  if (indexSpace < 0) {
    const query = value.slice(1);
    if (query.length > SLASH_QUERY_LENGTH_MAX || query.includes('/')) return { mode: SLASH_MODE_END };
    return { mode: SLASH_MODE_ACTION, query };
  }
  const name = value.slice(1, indexSpace);
  const action = actionByName(name);
  if (!action || !action.param) return { mode: SLASH_MODE_END };
  return { mode: SLASH_MODE_PARAM, action, name, param: value.slice(indexSpace + 1) };
}

// the actions a query lists, the best match first: a name starting with it,
// an alias starting with it, a name or alias holding it, a label holding it
export function slashActionMatchList(actionList, query) {
  const text = String(query ?? '').toLowerCase();
  if (text === '') return [...actionList];
  const rankOf = (action) => {
    const nameList = [action.name, ...action.aliasList].map((name) => name.toLowerCase());
    if (nameList[0].startsWith(text)) return 0;
    if (nameList.some((name) => name.startsWith(text))) return 1;
    if (nameList.some((name) => name.includes(text))) return 2;
    if (String(action.label).toLowerCase().includes(text)) return 3;
    return -1;
  };
  return actionList
    .map((action, index) => ({ action, index, rank: rankOf(action) }))
    .filter((item) => item.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((item) => item.action);
}

// the actions of a list by every name they answer to; of two of one name,
// the later wins
export function slashActionByNameBuild(actionList) {
  const actionByName = new Map();
  for (const action of actionList) {
    actionByName.set(action.name, action);
    for (const alias of action.aliasList) if (!actionByName.has(alias)) actionByName.set(alias, action);
  }
  return actionByName;
}

// the items of a parameter a text lists: every word typed, in any order, in
// the label or the detail of the item
export function slashItemMatchList(itemList, param) {
  const wordList = String(param ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (wordList.length === 0) return [...itemList];
  return itemList.filter((item) => {
    const text = `${item.label || ''} ${item.detail || ''} ${item.id || ''}`.toLowerCase();
    return wordList.every((word) => text.includes(word));
  });
}
