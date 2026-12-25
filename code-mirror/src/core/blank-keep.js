// Typing moves no line but the one typed. Some empty lines are needed in the
// text and are no line on the page: the one that ends a list or a quote, the
// one before a "-" right under a paragraph (kind/kind-util.js). Whether one
// is hidden follows from the text around it, so a letter typed beside it
// could show it, or hide one the author sees: the page would jump by a row.
// Design: code-mirror/doc/kind.md#an-empty-line-that-is-no-line-on-the-page
//
//   para            para                 para
//                   - a          and not                 the "-" needed the empty line,
//   -  |  a                              - a             "- a" does not: it goes
//
// So after each change of the author's the empty lines around it are looked
// at, as drawn before and after:
//   hidden, and now shown    it goes (where the text means the same without it)
//   a row that was seen,     one more is written before it: what is seen stays,
//   and is hidden now        also the line of a bullet taken away
// In the same change: one step of undo takes all of it back. The text may so
// get an empty line more or less than typed; the page never does.
//
// Undo, and a text the host gives, are taken as they are. While an input
// method composes the text is not touched under it: the lines are held as they
// look (blank-hold.js), and the text is put right once the word is there.

import { syntaxTree } from '@codemirror/language';
import { MapMode } from '@codemirror/state';
import { ViewPlugin } from '@codemirror/view';
import { part, KIND_LAYER_BLOCK } from './kind.js';
import { blankHoldAdd, blankHoldClear, blankHoldField, blankHoldGet, blankHoldIs } from './blank-hold.js';
import { liveBlockField, liveDrawDependFacet, liveExtraPartFacet, liveInLineListGet } from './draw.js';
import { inLinePosGet, inLineTextIs } from './in-line-edit.js';
import { blankLineIs, dashLineIs, itemStartIs } from '../kind/kind-util.js';
import { inLineKept } from './in-line-keep.js';
import { drawnIs, underlineGuardListGet } from './lazy-line.js';

// how far above a change, and under the lines it reaches, an empty line may depend on it
const LINE_ABOVE_COUNT = 4;
const LINE_BELOW_COUNT = 400;

const QUOTE_LINE = /^\s*>/;

// the user event of an empty line taken away by itself (list/line-remove.js)
export const EVENT_BLANK_REMOVE = 'delete.blank';

const hiddenListGet = (state) => (state.field(liveBlockField, false)?.seamList || []).filter((seam) => seam.isBlankLine);

// the part of the new text where an empty line may have changed its look:
// from a few lines above the change to the empty lines ending the block it is in
function regionGet(doc, changes) {
  let from = doc.length;
  let to = 0;
  changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    from = Math.min(from, fromB);
    to = Math.max(to, toB);
  });
  const lineTo = doc.lineAt(to).number;
  let number = lineTo;
  const numberMax = Math.min(doc.lines, lineTo + LINE_BELOW_COUNT);
  while (number < numberMax && (number === lineTo || doc.line(number).text.trim() !== '')) number += 1;
  return { from: doc.line(Math.max(1, doc.lineAt(from).number - LINE_ABOVE_COUNT)).from, to: doc.line(Math.min(doc.lines, number + 2)).to };
}

// where a line is in the other text of a change ({ from, line }, from: the
// end of the line above it), or null when it is not there. it is the same one
// when both its line breaks are: a line break written after it makes it
// another line, what stood on it moved down
function lineFollow(doc, changes, { from, to }) {
  const fromNow = changes.mapPos(from, 1, MapMode.TrackAfter);
  const toNow = changes.mapPos(to, 1, MapMode.TrackAfter);
  if (fromNow === null || toNow === null) return null;
  const lineAbove = doc.lineAt(fromNow);
  if (lineAbove.to !== fromNow || lineAbove.number >= doc.lines) return null;
  const line = doc.line(lineAbove.number + 1);
  return line.to === toNow ? { from: fromNow, line } : null;
}

// how many empty lines that were seen a change took away whole: a command
// that takes a thing away takes an empty line with it where two would meet,
// and has so made up for one that is hidden no more
function shownBlankTakenCount(doc, changes, hiddenFromSet) {
  let count = 0;
  changes.iterChangedRanges((from, to) => {
    if (to <= from) return;
    const last = doc.lineAt(to).number;
    for (let number = doc.lineAt(from).number; number <= last; number += 1) {
      const line = doc.line(number);
      if (!blankLineIs(line.text) || line.from === 0 || hiddenFromSet.has(line.from - 1)) continue;
      if (line.from >= from && line.to < to) count += 1;
    }
  });
  return count;
}

// whether a hidden empty line now shown may go: the lines around it stay
// apart without it, or stand together as they did on the page
function removableIs(doc, number, seam) {
  if (number >= doc.lines) return false;
  const above = doc.line(number - 1).text;
  const below = doc.line(number + 1).text;
  // another empty line stays beside it (in a quote: one of that quote)
  const own = doc.line(number).text.trimEnd();
  const isSame = (text) => (own === '' ? text : text.trimEnd()) === own;
  if (isSame(above) || isSame(below)) return true;
  // before a "-" that has become something: it needs no empty line any more
  if (seam.isBeforeDash) return !dashLineIs(below);
  // the line right under a quote made a quote, the one right under a list an
  // item: they stood together, and are one
  return QUOTE_LINE.test(above) && own === '' ? QUOTE_LINE.test(below) : itemStartIs(below);
}

// what is to be changed beside a transaction, in the text it makes: a list
// of changes, or null when every empty line looks as it did
export function blankKeepChangesGet(transaction) {
  const { startState, state, changes } = transaction;
  const { doc } = state;
  const region = regionGet(doc, changes);
  // what was not parsed yet is not drawn: nothing is concluded from it
  if (syntaxTree(state).length < Math.min(doc.length, region.to)) return null;
  const isNear = (pos) => pos >= region.from && pos <= region.to;
  const hiddenOld = hiddenListGet(startState);
  const hiddenNew = hiddenListGet(state);
  const changeList = [];
  const newByFrom = new Set(hiddenNew.map((seam) => seam.from));
  const oldByFrom = new Set(hiddenOld.map((seam) => seam.from));
  // (an empty line the author takes away by itself is to go with its row: nothing makes up for it)
  let takenCount = transaction.isUserEvent(EVENT_BLANK_REMOVE) ? 0 : shownBlankTakenCount(startState.doc, changes, oldByFrom);
  for (const seam of hiddenOld) {
    const now = lineFollow(doc, changes, seam);
    if (!now || !blankLineIs(now.line.text) || !isNear(now.from) || newByFrom.has(now.from)) continue;
    if (takenCount > 0) {
      takenCount -= 1;
      continue;
    }
    // (after the text beside a block drawn in the line, a paragraph or on its way to one)
    const isInLine = now.line.number < doc.lines && (liveInLineListGet(state).some((place) => place.lineTo === now.from)
      || (inLineTextIs(startState, startState.doc.lineAt(seam.from)) && !dashLineIs(doc.line(now.line.number + 1).text)));
    if (isInLine || removableIs(doc, now.line.number, seam)) changeList.push({ from: now.from, to: now.line.to });
  }
  const back = changes.invertedDesc;
  // the caret is never left on a hidden line by what is typed (Enter after a
  // "-" alone: the line it makes is the one the text needs)
  const { main } = state.selection;
  const lineCaret = transaction.isUserEvent('input') && main.empty ? doc.lineAt(main.head).number : 0;
  for (const seam of hiddenNew) {
    if (!isNear(seam.from)) continue;
    // a line that was there before, and was seen: one written by the change
    // itself, or hidden before too, changes nothing on the page. written before
    // it: a caret on it stays on the line that is seen
    const before = lineFollow(startState.doc, back, seam);
    const line = doc.lineAt(seam.to);
    // (one that was no row of its own, the text beside a block drawn in the line, was seen as none)
    if ((before && !oldByFrom.has(before.from) && !inLineTextIs(startState, before.line)) || line.number === lineCaret) changeList.push({ from: seam.from, insert: `\n${line.text.trimEnd()}` });
  }
  return changeList.length > 0 ? changeList : null;
}

// a transaction of the author's, with what keeps the empty lines around it as
// they look; any other (undo, the text of the host) as it is. every
// transaction of an editor goes through here (LiveEditor.jsx), those of the
// commands that pass the filters by too
export function blankKept(transactionGiven) {
  if (!transactionGiven.docChanged || !['input', 'delete', 'move'].some((event) => transactionGiven.isUserEvent(event))) return transactionGiven;
  const { startState } = transactionGiven;
  // in its source the text is written as it is meant
  if (!drawnIs(startState)) return transactionGiven;
  // no line of text made a heading by the dashes under it (core/lazy-line.js), then the
  // rows around a block drawn in the line (core/in-line-keep.js)
  const underlineList = transactionGiven.isUserEvent(EVENT_BLANK_REMOVE) ? [] : underlineGuardListGet(transactionGiven);
  const transaction = inLineKept(underlineList.length > 0 ? startState.update(transactionGiven, { changes: underlineList, sequential: true, filter: false }) : transactionGiven);
  const changeList = blankKeepChangesGet(transaction);
  if (!changeList) return caretKept(transaction);
  if (transaction.isUserEvent('input.type.compose')) {
    const hold = { hidden: changeList.filter((change) => !change.insert).map((change) => change.from), shown: changeList.filter((change) => change.insert).map((change) => change.from) };
    return startState.update(transaction, { effects: blankHoldAdd.of(hold), filter: false });
  }
  return caretKept(startState.update(transaction, { changes: changeList, sequential: true, filter: false }));
}

// the caret never inside what a block drawn in the line takes the place of, its
// lines in the text: at its edge. nor left on an empty line that is no line on the
// page by what is taken away: at the end of the row it is drawn at
function caretKept(transaction) {
  const { state } = transaction;
  const { main, ranges } = state.selection;
  if (ranges.length > 1 || transaction.isUserEvent('input.type.compose')) return transaction;
  if (transaction.isUserEvent('delete') && main.empty) {
    const seam = hiddenListGet(state).find((one) => main.head > one.from && main.head <= one.to);
    if (seam) return transaction.startState.update(transaction, { selection: { anchor: inLinePosGet(state, seam.from) }, sequential: true, filter: false });
  }
  const isWithin = (pos) => liveInLineListGet(state).some((place) => pos > place.from && pos < place.to);
  if (!isWithin(main.head) && !isWithin(main.anchor)) return transaction;
  return transaction.startState.update(transaction, { selection: { anchor: inLinePosGet(state, main.anchor), head: inLinePosGet(state, main.head) }, sequential: true, filter: false });
}

// ---- the lines held while an input method composes ----

// how long after the end of a word the editor has read it from the page
const COMPOSE_END_MS = 80;

// the text put right once nothing is composed any more: what is held and
// would look otherwise by itself. null: nothing is held
export function blankHoldEndSpecGet(state) {
  if (!blankHoldIs(state)) return null;
  const { hidden, shown } = blankHoldGet(state);
  const { doc } = state;
  // as the lines look by themselves
  const alone = new Map(hiddenListGet(state.update({ effects: blankHoldClear.of(null), filter: false }).state).map((seam) => [seam.from, seam]));
  const changeList = [];
  for (const from of hidden) {
    const lineAbove = doc.lineAt(from);
    if (alone.has(from) || lineAbove.to !== from || lineAbove.number >= doc.lines) continue;
    const line = doc.line(lineAbove.number + 1);
    if (blankLineIs(line.text) && removableIs(doc, line.number, { isBeforeDash: true })) changeList.push({ from, to: line.to });
  }
  for (const from of shown) if (alone.has(from)) changeList.push({ from, insert: `\n${doc.lineAt(alone.get(from).to).text.trimEnd()}` });
  return { changes: changeList, effects: blankHoldClear.of(null), userEvent: 'input.type', filter: false };
}

const blankHoldPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.isAsked = false;
    // the end of a word may come with no update after it
    this.onEnd = () => setTimeout(() => { if (this.view && !this.view.composing) this.ask(); }, COMPOSE_END_MS);
    view.contentDOM.addEventListener('compositionend', this.onEnd);
  }

  // an update may not change the text: right after it
  update(update) {
    if (!update.view.composing) this.ask();
  }

  ask() {
    if (this.isAsked || !blankHoldIs(this.view.state)) return;
    this.isAsked = true;
    queueMicrotask(() => {
      this.isAsked = false;
      const { view } = this;
      if (!view || view.composing) return;
      const spec = blankHoldEndSpecGet(view.state);
      if (spec) view.dispatch(spec);
    });
  }

  destroy() {
    this.view.contentDOM.removeEventListener('compositionend', this.onEnd);
    this.view = null;
  }
});

export const blankHoldExtension = [
  blankHoldField,
  // what is held is drawn, and drawn no more once it is let go, with no change of the text
  liveDrawDependFacet.of(blankHoldGet),
  blankHoldPlugin,
  liveExtraPartFacet.of((context, layer) => {
    if (layer !== KIND_LAYER_BLOCK) return [];
    const { doc } = context;
    return blankHoldGet(context.state).hidden.flatMap((from) => {
      const lineAbove = doc.lineAt(Math.min(from, doc.length));
      if (lineAbove.to !== from || lineAbove.number >= doc.lines) return [];
      const line = doc.line(lineAbove.number + 1);
      return blankLineIs(line.text) ? [part.hide(from, line.to, { isBlankLine: true, isBeforeDash: true })] : [];
    });
  }),
];
