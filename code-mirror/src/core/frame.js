// What of a thing is its frame: the marks of bold text, the brackets and
// the address of a link, the box of a task, the # of a heading. The frame is
// not shown, so it is not typed either: a thing is added and taken away
// whole, and only what it holds is typed.
// Design: code-mirror/doc/kind.md#the-frame-of-a-thing
//
// A kind says what the frame of its thing is (kindDefine({ frame })):
//
//   frame(thing, context) -> { partList: [[from, to], …], contentFrom, contentTo, isEmptyKept, isLineLead }
//
// 1. A change that would touch the frame is made without that part (the
//    rest of what was selected is still deleted). A change that takes the
//    whole thing is free; so is a frame that leads a line (isLineLead: the #
//    of a heading) for a change that comes into the line from before it.
// 2. A change that leaves what a thing holds empty takes its frame too
//    (deleting the last letter of bold text deletes its marks), unless the
//    kind keeps it (isEmptyKept: an empty heading stays a heading).
//
// What the editor writes itself (a style toggled, a link set, the text of the
// host, undo) says filter: false and is not held back.

import { syntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState, Transaction } from '@codemirror/state';
import { liveConfigGet } from './config.js';
import { docPropGet } from './doc-prop.js';
import { unitInsertSpecGet } from './unit.js';
import { KIND_LAYER_BLOCK, KIND_LAYER_INLINE } from './kind.js';

function frameContextGet(state) {
  const config = liveConfigGet(state);
  const { doc } = state;
  const prop = docPropGet(state);
  return {
    state, doc, config, format: prop.format, mode: prop.mode, modeDef: config.modeByName[prop.mode],
    textGet: (from, to) => doc.sliceString(from, to),
    compGet: (name) => config.compByName[name],
  };
}

// the things with a frame that a range of a state touches:
// [{ kind, from, to, partList, contentFrom, contentTo, isEmptyKept }]
export function frameThingListGet(state, from, to) {
  const context = frameContextGet(state);
  if (!context.modeDef || context.modeDef.isDrawn === false) return [];
  const { kindByNode } = context.config;
  const thingList = [];
  syntaxTree(state).iterate({
    from: Math.max(0, from - 1),
    to: Math.min(state.doc.length, to + 1),
    enter(node) {
      const kindList = [...(kindByNode[KIND_LAYER_INLINE][node.name] || []), ...(kindByNode[KIND_LAYER_BLOCK][node.name] || [])];
      for (const kind of kindList) {
        if (!kind.frame) continue;
        let data;
        try {
          data = kind.read ? kind.read(node, context) : {};
        } catch (error) {
          data = undefined;
        }
        if (!data) continue;
        const thing = { kind, name: kind.name, from: data.from ?? node.from, to: data.to ?? node.to, data };
        const frame = kind.frame(thing, context);
        if (!frame || !Array.isArray(frame.partList) || frame.partList.length === 0) continue;
        thingList.push({ ...thing, ...frame });
        break;
      }
    },
  });
  return thingList;
}

function changeListGet(changes) {
  const changeList = [];
  changes.iterChanges((fromA, toA, fromB, toB, inserted) => changeList.push({ from: fromA, to: toA, text: inserted.toString() }));
  return changeList;
}

// whether a change alters a part: deletes some of it, or puts text inside it
export const partTouchIs = (part, change) => (change.to > change.from
  ? change.from < part[1] && change.to > part[0]
  : change.from > part[0] && change.from < part[1]);

// rule 1: the frame of a thing is left out of a change that does not take the thing whole
const frameFilter = EditorState.changeFilter.of((transaction) => {
  if (!transaction.docChanged) return true;
  const changeList = changeListGet(transaction.changes);
  // text put right beside a unit (pasted after a code block, where its frame ends) goes to
  // a line of its own: no change of the frame (core/unit.js unitInsertFilter)
  if (changeList.length === 1 && changeList[0].from === changeList[0].to && unitInsertSpecGet(transaction.startState, changeList[0].from, changeList[0].text)) return true;
  const rangeList = [];
  const seenSet = new Set();
  for (const change of changeList) {
    for (const thing of frameThingListGet(transaction.startState, change.from, change.to)) {
      const key = `${thing.name}:${thing.from}`;
      if (seenSet.has(key)) continue;
      seenSet.add(key);
      if (changeList.some((one) => one.from <= thing.from && one.to >= thing.to)) continue;
      // what leads a line goes with a change coming into the line from before
      // it (two paragraphs joined: the second takes the style of the first)
      if (thing.isLineLead) {
        const lineFrom = transaction.startState.doc.lineAt(thing.from).from;
        if (changeList.some((one) => one.from < lineFrom && one.to > lineFrom)) continue;
      }
      // only the parts a change would alter: text put right against a part
      // alters nothing of it, and a part held back there would join the part
      // of another thing that meets it (the end of a tag, the marks of bold
      // text after it), and hold back what is typed between them
      for (const part of thing.partList) if (part[1] > part[0] && changeList.some((change) => partTouchIs(part, change))) rangeList.push(part);
    }
  }
  if (rangeList.length === 0) return true;
  rangeList.sort((a, b) => a[0] - b[0]);
  // two parts that only meet stay two: text may be put between them
  const flat = [];
  for (const [from, to] of rangeList) {
    if (flat.length > 0 && from < flat[flat.length - 1]) flat[flat.length - 1] = Math.max(flat[flat.length - 1], to);
    else flat.push(from, to);
  }
  return flat;
});

// rule 2: a thing left empty goes with its frame
const emptyFilter = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged) return transaction;
  const changeList = changeListGet(transaction.changes);
  if (changeList.every((change) => change.to === change.from)) return transaction;
  const state = transaction.startState;
  // the ranges deleted: those of the change, and the frames of the things
  // it leaves empty, which may leave the thing around them empty in turn
  // (deleting the letter of "***b***" takes the marks of both styles)
  const deletedList = changeList.filter((change) => change.to > change.from).map((change) => [change.from, change.to]);
  const deletedIs = (from, to) => {
    for (const change of changeList) {
      if (change.text !== '' && change.from >= from && change.from <= to && !(change.from === from && change.to === from) && !(change.from === to)) return false;
    }
    let pos = from;
    for (let round = 0; round < deletedList.length + 1 && pos < to; round += 1) {
      for (const [a, b] of deletedList) if (a <= pos && b > pos) pos = b;
    }
    return pos >= to;
  };
  const thingList = [];
  const seenSet = new Set();
  for (const change of changeList) {
    if (change.to === change.from) continue;
    for (const thing of frameThingListGet(state, change.from, change.to)) {
      const key = `${thing.name}:${thing.from}`;
      if (seenSet.has(key)) continue;
      seenSet.add(key);
      if (thing.isEmptyKept || thing.contentFrom === undefined || thing.contentTo <= thing.contentFrom) continue;
      if (changeList.some((one) => one.from <= thing.from && one.to >= thing.to)) continue;
      thingList.push(thing);
    }
  }
  // the innermost first
  thingList.sort((a, b) => (a.to - a.from) - (b.to - b.from));
  const additionList = [];
  for (const thing of thingList) {
    if (!deletedIs(thing.contentFrom, thing.contentTo)) continue;
    for (const [from, to] of thing.partList) {
      if (to <= from || deletedList.some(([a, b]) => a <= from && b >= to)) continue;
      additionList.push({ from, to });
      deletedList.push([from, to]);
    }
  }
  if (additionList.length === 0) return transaction;
  const specList = [...changeList.map((change) => ({ from: change.from, to: change.to, insert: change.text })), ...additionList];
  const changes = state.changes(specListDisjoin(specList));
  return {
    changes,
    selection: EditorSelection.cursor(changes.mapPos(transaction.startState.selection.main.head, -1)),
    userEvent: transaction.annotation(Transaction.userEvent),
    scrollIntoView: transaction.scrollIntoView,
    filter: false,
  };
});

// changes sorted, those that meet or overlap joined
function specListDisjoin(specList) {
  const sorted = [...specList].sort((a, b) => a.from - b.from || a.to - b.to);
  const result = [];
  for (const spec of sorted) {
    const last = result[result.length - 1];
    if (last && spec.from < last.to) {
      last.to = Math.max(last.to, spec.to);
      last.insert = (last.insert || '') + (spec.insert || '');
    } else {
      result.push({ ...spec });
    }
  }
  return result;
}

export const frameExtension = [frameFilter, emptyFilter];
