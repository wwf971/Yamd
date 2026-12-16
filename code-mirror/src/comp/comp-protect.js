// What may not be typed: the frame of a component, and the row of a unit.
// Design: code-mirror/doc/mdx.md#a-component-is-added-and-removed-as-a-whole
//
// 1. The frame of an element of a component: "<Name", the ">" (or "/>") of
//    its tag, its closing tag, and for an element on lines of its own the
//    line breaks that keep its tags on lines of their own. A change that
//    would touch the frame is made without that part (the rest of what was
//    selected is still deleted); a change that takes the whole element is
//    free. So the props and what stands between the tags are typed, and a
//    component is put into a document and taken out of it as a whole.
//
// 2. At the two ends of an element whose source is open, text typed would
//    join its tags; it goes to a line of its own instead. (The same for a
//    unit drawn on a row of its own is core/unit.js.)
//
// What the editor writes itself (a component asking for its tag anew, the
// text of the host, undo) is not filtered: such a change says filter: false.

import { partTouchIs } from '../core/frame.js';
import { syntaxTree } from '@codemirror/language';
import { EditorState, Transaction } from '@codemirror/state';
import { liveConfigGet } from '../core/config.js';
import { compInlineRead, compJsxBlockRead, jsxTagFixedListGet } from '../kind/kind-comp.js';

const TAG_NODE_SET = new Set(['JsxOpenTag', 'JsxSelfTag', 'JsxCloseTag']);

function contextOfState(state) {
  const config = liveConfigGet(state);
  const { doc } = state;
  return { state, doc, config, textGet: (from, to) => doc.sliceString(from, to), compGet: (name) => config.compByName[name] };
}

// the element of a component a tag node belongs to:
//   { from, to, isBlock, isSelf, nameEnd, tagFrom, tagTo, closeTo, fixedList: [[from, to], …] }
// or undefined (a tag naming no component of the config)
function elementOfTagGet(node, context) {
  let data;
  let isBlock = false;
  if (node.name === 'JsxCloseTag') {
    if (node.prevSibling?.name === 'JsxBlock') {
      data = compJsxBlockRead(node.prevSibling, context);
      isBlock = true;
    } else {
      for (let sibling = node.prevSibling; sibling && !data; sibling = sibling.prevSibling) {
        if (sibling.name !== 'JsxOpenTag') continue;
        const read = compInlineRead(sibling, context);
        if (read && read.closeFrom === node.from) data = read;
      }
    }
    if (data && data.closeFrom !== node.from) data = undefined;
  } else if (node.parent?.name === 'JsxBlock') {
    data = compJsxBlockRead(node.parent, context);
    isBlock = true;
  } else {
    data = compInlineRead(node, context);
  }
  if (!data || data.form !== 'jsx') return undefined;
  // a component as wide as it draws stands in its line, also when it is written
  // alone on it: text typed beside it goes on in the line
  if (data.comp && data.comp.layout === 'inline') isBlock = false;
  const { doc } = context;
  const fixedList = jsxTagFixedListGet(context.textGet(data.tagFrom, data.tagTo), data.tagFrom);
  if (fixedList.length === 0) return undefined;
  if (isBlock && !data.isSelf && doc.sliceString(data.tagTo, data.tagTo + 1) === '\n') {
    // the line break after the opening tag: what follows stays on lines of its own
    fixedList[fixedList.length - 1][1] = data.tagTo + 1;
  }
  if (data.closeFrom !== undefined) {
    let closeFrom = data.closeFrom;
    const line = doc.lineAt(closeFrom);
    // … and the line break and the indentation before the closing tag
    if (isBlock && line.from > 0 && doc.sliceString(line.from, closeFrom).trim() === '') closeFrom = line.from - 1;
    fixedList.push([closeFrom, data.closeTo]);
  }
  return {
    from: data.from,
    to: data.to,
    isBlock,
    isSelf: data.isSelf,
    nameEnd: data.tagFrom + 1 + data.compName.length,
    tagFrom: data.tagFrom,
    tagTo: data.tagTo,
    closeTo: data.closeTo,
    fixedList,
  };
}

// the elements of components with a tag in or beside a range of the text
function elementListNear(state, from, to, elementByFrom = new Map()) {
  const context = contextOfState(state);
  syntaxTree(state).iterate({
    from: Math.max(0, from - 1),
    to: Math.min(state.doc.length, to + 1),
    enter(node) {
      if (!TAG_NODE_SET.has(node.name)) return;
      const element = elementOfTagGet(node.node, context);
      if (element) elementByFrom.set(element.from, element);
    },
  });
  return elementByFrom;
}

// rule 1: the frame of an element is left out of a change
const frameFilter = EditorState.changeFilter.of((transaction) => {
  if (!transaction.docChanged) return true;
  const state = transaction.startState;
  const changeList = [];
  transaction.changes.iterChangedRanges((from, to) => changeList.push({ from, to }), true);
  const elementByFrom = new Map();
  for (const change of changeList) elementListNear(state, change.from, change.to, elementByFrom);
  const rangeList = [];
  for (const element of elementByFrom.values()) {
    // taken whole: free
    if (changeList.some((change) => change.from <= element.from && change.to >= element.to)) continue;
    // only the parts a change would alter (core/frame.js partTouchIs)
    for (const range of element.fixedList) if (changeList.some((change) => partTouchIs(range, change))) rangeList.push(range);
  }
  if (rangeList.length === 0) return true;
  rangeList.sort((a, b) => a[0] - b[0]);
  const flat = [];
  // two parts that only meet stay two: text may be put between them (the
  // props of a tag that has none yet, between its name and its ">")
  for (const [from, to] of rangeList) {
    if (flat.length > 0 && from < flat[flat.length - 1]) flat[flat.length - 1] = Math.max(flat[flat.length - 1], to);
    else flat.push(from, to);
  }
  return flat;
});

const leadingText = (text) => /^[ \t]*/.exec(text)[0];

// text typed at an end of a row goes to a line of its own
//   isBefore   it was typed before the row (else after it)
//   pad        the indentation of the row
function lineOfOwnSpec(transaction, pos, text, pad, isBefore) {
  const insert = isBefore ? `${text}\n${pad}` : `\n${pad}${text}`;
  return [{
    changes: { from: pos, insert },
    selection: { anchor: pos + (isBefore ? text.length : insert.length) },
    userEvent: transaction.annotation(Transaction.userEvent),
    scrollIntoView: true,
    filter: false,
  }];
}

// rule 2, and what rule 1 cannot say by ranges: where a plain insertion may go
const insertFilter = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged) return transaction;
  let change;
  let count = 0;
  transaction.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    count += 1;
    change = { from: fromA, to: toA, text: inserted.toString() };
  });
  if (count !== 1 || change.from !== change.to || change.text === '') return transaction;
  const state = transaction.startState;
  const { doc } = state;
  const { from: pos, text } = change;
  const isLineStarted = text.startsWith('\n');
  const isLineEnded = /\n[ \t]*$/.test(text);

  // an element whose source is open
  for (const element of elementListNear(state, pos, pos).values()) {
    // right after the name only a space starts the props
    if (pos === element.nameEnd && !/^\s/.test(text)) return [];
    if (!element.isBlock) continue;
    const pad = leadingText(doc.lineAt(element.tagFrom).text);
    const padTag = ' '.repeat(element.tagFrom - doc.lineAt(element.tagFrom).from);
    if (pos === element.tagTo && !isLineStarted) return lineOfOwnSpec(transaction, pos, text, element.tagFrom > doc.lineAt(element.tagFrom).from + pad.length ? padTag : pad, false);
    if (element.closeTo !== undefined && pos === element.closeTo && !isLineStarted) {
      return lineOfOwnSpec(transaction, pos, text, leadingText(doc.lineAt(element.closeTo).text), false);
    }
    if (pos === element.tagFrom && !isLineEnded) return lineOfOwnSpec(transaction, pos, text, padTag, true);
  }
  return transaction;
});

export const compProtectExtension = [frameFilter, insertFilter];
