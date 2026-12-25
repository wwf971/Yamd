// Editing lists as text: an item moved a level in or out with everything
// it holds, numbers counted again, a block put into an item.
// Design: code-mirror/doc/list.md#editing
//
// The rules are those of the text itself. An item holds what is indented
// to its text column, so:
//   - an item goes a level in by standing at the text column of the item
//     above it, a level out by standing at the marker column of the item
//     holding it; every line of the item moves by the same number of
//     columns, so what it holds stays what it holds;
//   - a marker that gets wider or narrower (9. to 10.) moves the lines
//     under it the same way;
//   - an item is written like the list it joins (its marker, its numbers,
//     its tabs).
// Columns are counted, never characters: a tab is up to four (kind/column.js).

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { ChangeSet, Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { leadColumnGet, leadLengthUntil, leadLengthGet as leadingCount, lineShiftGet, TAB_SIZE } from '../kind/column.js';
import { itemMarkColGet, listItemRead } from '../kind/kind-list.js';
import { blankLineIs } from '../kind/kind-util.js';
import { liveBlockField } from '../core/draw.js';
import { liveConfigGet } from '../core/config.js';

const STEP_COUNT_MAX = 400;


function treeGet(state) {
  return ensureSyntaxTree(state, state.doc.length, 200) || syntaxTree(state);
}

const contextOf = (state) => ({ doc: state.doc });

// the innermost list item holding a position, or undefined
export function listItemNodeAt(state, pos, tree = treeGet(state)) {
  const line = state.doc.lineAt(pos);
  // the first character of the line's text is inside the item, whatever the
  // caret is beside
  const posText = line.from + (/^\s*/.exec(line.text)?.[0].length || 0);
  for (const [at, side] of [[pos, -1], [posText, 1], [pos, 1]]) {
    for (let node = tree.resolveInner(Math.min(at, state.doc.length), side); node; node = node.parent) {
      if (node.name === 'ListItem') return node;
    }
  }
  return undefined;
}

// every line of an item moved by delta columns
//   nestedCol   the lists inside it do not move along (Tab with the config's
//               listIndentMode 'item'): their items go to this column, the one
//               the item comes to, so that they stand beside it
//   isTab       its lines are written with tabs, as its list is
function itemShiftSpecList(state, item, delta, { nestedCol, isTab = false } = {}) {
  const { doc } = state;
  const specList = [];
  const numberLast = doc.lineAt(item.to).number;
  const nestedList = nestedCol === undefined ? [] : (listItemRead(item, contextOf(state))?.nestedList || []);
  for (let number = doc.lineAt(item.from).number; number <= numberLast; number += 1) {
    const line = doc.line(number);
    if (line.text.trim() === '') continue;
    const nested = nestedList.find((list) => line.from >= doc.lineAt(list.from).from && line.from <= list.to);
    const spec = lineShiftGet(line, nested ? nestedCol - nested.col : delta, { isTab });
    if (spec) specList.push(spec);
  }
  return specList;
}

// the items after an item going a level out, which it holds from then on: put
// beside the last items of its own, where they stand further in than those
// (a list indented by four), or they would become items of the last of them
//   delta   the columns the item moves by
function itemFollowShiftSpecList(state, item, delta) {
  const nestedLast = listItemRead(item, contextOf(state))?.nestedList.at(-1);
  if (!nestedLast) return [];
  const col = nestedLast.col + delta;
  const specList = [];
  for (let next = item.nextSibling; next; next = next.nextSibling) {
    if (next.name !== 'ListItem') continue;
    const colNext = itemMarkColGet(next, state.doc);
    if (colNext > col) specList.push(...itemShiftSpecList(state, next, col - colNext));
  }
  return specList;
}

// whether a list is indented with tabs: an item of it going a level in is too.
// One of both is written with spaces
function listTabIs(state, pos, tree) {
  const range = listTopRangeAt(state, pos, tree);
  if (!range) return false;
  const leadList = state.doc.sliceString(state.doc.lineAt(range.from).from, range.to).split('\n').filter((text) => /^[ \t]+\S/.test(text));
  return leadList.length > 0 && leadList.every((text) => text.startsWith('\t'));
}

// the marker of an item written anew; the lines under it follow its width
function itemMarkerSpecList(state, item, markTextNew) {
  const { doc } = state;
  const data = listItemRead(item, contextOf(state));
  if (!data || data.markText === markTextNew) return [];
  const specList = [{ from: data.markFrom, to: data.markTo, insert: markTextNew }];
  const delta = markTextNew.length - data.markText.length;
  if (delta === 0) return specList;
  const numberLast = doc.lineAt(item.to).number;
  const lineList = [];
  for (let number = doc.lineAt(item.from).number + 1; number <= numberLast; number += 1) {
    const line = doc.line(number);
    // a line left of the text column is not held by the item: it is text
    // running on from its last paragraph, and stays where it is
    if (line.text.trim() !== '' && leadColumnGet(line.text) >= data.textCol) lineList.push(line);
  }
  // lines indented with tabs stay where the new text column still holds them,
  // else go on by a tab: never a space beside a tab
  const isTab = lineList.some((line) => line.text.slice(0, leadingCount(line.text)).includes('\t'));
  const colLeast = Math.min(...lineList.map((line) => leadColumnGet(line.text)));
  const deltaLine = !isTab ? delta : colLeast >= data.textCol + delta ? 0 : TAB_SIZE;
  for (const line of lineList) {
    const spec = lineShiftGet(line, deltaLine);
    if (spec) specList.push(spec);
  }
  return specList;
}

const markNumberRead = (markText) => /^(\d+)([.)])$/.exec(markText);

// the first marker of a numbered list of the range that is not what its
// place says, as a change; undefined when every list counts right. a list
// numbered all the same (1. 1. 1.) is left so.
function renumberSpecListGet(state, tree, from, to) {
  let specList;
  tree.iterate({
    from,
    to,
    enter(node) {
      if (specList) return false;
      if (node.name !== 'OrderedList') return undefined;
      const itemList = node.node.getChildren('ListItem');
      const markList = itemList.map((item) => markNumberRead(listItemRead(item, contextOf(state))?.markText || ''));
      if (markList.some((mark) => !mark)) return undefined;
      const numberFirst = Number(markList[0][1]);
      if (itemList.length > 1 && markList.every((mark) => Number(mark[1]) === numberFirst)) return undefined;
      for (let index = 0; index < itemList.length; index += 1) {
        const expected = `${numberFirst + index}${markList[0][2]}`;
        if (markList[index][0] !== expected) {
          specList = itemMarkerSpecList(state, itemList[index], expected);
          return false;
        }
      }
      return undefined;
    },
  });
  return specList;
}

// the outermost list holding a position: { from, to }, or undefined
function listTopRangeAt(state, pos, tree) {
  let range;
  for (let node = listItemNodeAt(state, pos, tree); node; node = node.parent) {
    if (node.name === 'BulletList' || node.name === 'OrderedList') range = { from: node.from, to: node.to };
  }
  return range;
}

// steps applied one after another, each read from the text the one before
// left, joined into one change of the starting text
//   stepGet(state, tree, posNow) -> specList | undefined
function stepsRun(stateStart, pos, stepGetList) {
  let state = stateStart;
  let changes = ChangeSet.empty(stateStart.doc.length);
  let posNow = pos;
  let count = 0;
  for (const stepGet of stepGetList) {
    for (;;) {
      count += 1;
      if (count > STEP_COUNT_MAX) return changes;
      const specList = stepGet(state, treeGet(state), posNow);
      if (!specList || specList.length === 0) break;
      const stepChanges = state.changes(specList);
      // the editor moves whole lines here, frames of blocks with them
      state = state.update({ changes: stepChanges, filter: false }).state;
      changes = changes.compose(stepChanges);
      posNow = stepChanges.mapPos(posNow, 1);
      if (stepGet.isOnce) break;
    }
  }
  return changes;
}

const once = (stepGet) => Object.assign(stepGet, { isOnce: true });

// the numbered lists around a position counted again: a change of the state, empty when none is needed
export function listRenumberChangesGet(state, pos) {
  return stepsRun(state, pos, [(stateNow, treeNow, posNow) => {
    const range = listTopRangeAt(stateNow, posNow, treeNow);
    return range ? renumberSpecListGet(stateNow, treeNow, range.from, range.to) : undefined;
  }]);
}

// the item of a position written like the list it stands in now: the marker
// of the item before it, or after it
function itemJoinSpecListGet(state, tree, pos) {
  const item = listItemNodeAt(state, pos, tree);
  if (!item) return undefined;
  const data = listItemRead(item, contextOf(state));
  const list = item.parent;
  // a list of one item whose neighbour list starts where it ends is the
  // same list in the author's eyes, split by the parser over the marker
  const neighbour = [list.prevSibling, list.nextSibling].find((node) => (
    node && (node.name === 'BulletList' || node.name === 'OrderedList')
    && itemMarkColGet(node.firstChild, state.doc) === itemMarkColGet(list.firstChild, state.doc)
  ));
  const siblingItem = item.prevSibling?.name === 'ListItem' ? item.prevSibling
    : item.nextSibling?.name === 'ListItem' ? item.nextSibling
      : neighbour ? (neighbour === list.prevSibling ? neighbour.lastChild : neighbour.firstChild) : undefined;
  if (!siblingItem || siblingItem.name !== 'ListItem') {
    // the first item of a list of its own: a numbered one starts at 1
    const numberAlone = data ? markNumberRead(data.markText) : null;
    return numberAlone && numberAlone[1] !== '1' ? itemMarkerSpecList(state, item, `1${numberAlone[2]}`) : undefined;
  }
  const sibling = listItemRead(siblingItem, contextOf(state));
  if (!sibling || !data) return undefined;
  const numberSibling = markNumberRead(sibling.markText);
  const numberOwn = markNumberRead(data.markText);
  if (numberSibling) {
    if (numberOwn && numberOwn[2] === numberSibling[2]) return undefined;
    return itemMarkerSpecList(state, item, `${numberSibling[1]}${numberSibling[2]}`);
  }
  if (!numberOwn && data.markText === sibling.markText) return undefined;
  return itemMarkerSpecList(state, item, sibling.markText);
}



// the item of a position moved a level in (direction 1) or out (-1), as one
// change of the text: { changes } | { isNone: true } when it is an item that
// cannot move that way | undefined when the position is in no item
// how Tab moves an item a level in (the config's listIndentMode)
export const LIST_INDENT_ITEM = 'item';
export const LIST_INDENT_SUBTREE = 'subtree';

export function listLevelChangeGet(state, pos, direction) {
  const tree = treeGet(state);
  const item = listItemNodeAt(state, pos, tree);
  if (!item) return undefined;
  const data = listItemRead(item, contextOf(state));
  if (!data) return undefined;
  const colOwn = data.markCol;
  // a level in: the item alone (its own lists stay, items beside it under the
  // same item), or with all it holds, as the config says (listIndentMode:
  // 'item', the default, or 'subtree'). A level out: always with all it
  // holds (left behind, its lists would stand two levels under it)
  const isOwnOnly = direction > 0 && (liveConfigGet(state).listIndentMode || LIST_INDENT_ITEM) === LIST_INDENT_ITEM;
  const isTab = listTabIs(state, pos, tree);
  let colNew;
  if (direction > 0) {
    const before = item.prevSibling;
    if (!before || before.name !== 'ListItem') return { isNone: true };
    const { textCol, nestedList } = listItemRead(before, contextOf(state));
    // beside the items already there (those of the item above, then its own),
    // at the column they stand at: a list may be indented by more than it needs
    const beside = nestedList.at(-1) || (isOwnOnly ? data.nestedList[0] : undefined);
    const colBeside = beside ? beside.col : -1;
    if (colBeside >= textCol && colBeside < textCol + TAB_SIZE) colNew = colBeside;
    else colNew = isTab ? Math.ceil(textCol / TAB_SIZE) * TAB_SIZE : textCol;
  } else {
    const holder = item.parent?.parent;
    if (!holder || holder.name !== 'ListItem') return { isNone: true };
    colNew = listItemRead(holder, contextOf(state)).markCol;
  }
  // the item alone going in among its own items (they stay, now beside it):
  // it takes the first number of their list, which it now starts
  const ownFirst = isOwnOnly && data.isOrdered && data.nestedList.length > 0
    ? (() => {
      const list = tree.resolveInner(data.nestedList[0].from, 1);
      for (let node = list; node; node = node.parent) {
        if (node.name === 'OrderedList') return node.firstChild?.name === 'ListItem' ? listItemRead(node.firstChild, contextOf(state)) : null;
      }
      return null;
    })()
    : null;
  const changes = stepsRun(state, pos, [
    once((stateNow, treeNow, posNow) => {
      const itemNow = listItemNodeAt(stateNow, posNow, treeNow);
      return itemNow && ownFirst ? itemMarkerSpecList(stateNow, itemNow, ownFirst.markText) : undefined;
    }),
    once((stateNow, treeNow, posNow) => {
      const itemNow = listItemNodeAt(stateNow, posNow, treeNow);
      if (!itemNow) return undefined;
      return [
        ...itemShiftSpecList(stateNow, itemNow, colNew - colOwn, { nestedCol: isOwnOnly ? colNew : undefined, isTab }),
        ...(direction < 0 ? itemFollowShiftSpecList(stateNow, itemNow, colNew - colOwn) : []),
      ];
    }),
    once(itemJoinSpecListGet),
    (stateNow, treeNow, posNow) => {
      const range = listTopRangeAt(stateNow, posNow, treeNow);
      return range ? renumberSpecListGet(stateNow, treeNow, range.from, range.to) : undefined;
    },
  ]);
  return { changes };
}

// the items a selection over several lines takes in, in their order: the
// item its start is in, and every item whose first line it reaches. With
// isHolderOnly, an item whose holder is among them is left out (it goes
// with its holder). [{ from }]: where each item's text starts
function itemSelectedListGet(state, from, to, isHolderOnly) {
  const { doc } = state;
  const tree = treeGet(state);
  const lineFrom = doc.lineAt(from);
  const lineTo = doc.lineAt(to);
  const nodeList = [];
  const first = listItemNodeAt(state, from, tree);
  if (first) nodeList.push(first);
  tree.iterate({
    from: lineFrom.from,
    to: lineTo.to,
    enter(node) {
      if (node.name !== 'ListItem') return undefined;
      const number = doc.lineAt(node.from).number;
      if (number > lineFrom.number && number <= lineTo.number && !nodeList.some((one) => one.from === node.from)) nodeList.push(node.node);
      return undefined;
    },
  });
  const isHeld = (node) => {
    for (let up = node.parent; up; up = up.parent) if (up.name === 'ListItem' && nodeList.some((one) => one.from === up.from)) return true;
    return false;
  };
  return nodeList
    .filter((node) => !isHolderOnly || !isHeld(node))
    .map((node) => listItemRead(node, contextOf(state)))
    .filter(Boolean)
    .map((data) => ({ from: data.contentFrom }))
    .sort((a, b) => a.from - b.from);
}

// the items of a selection over several lines, a level in or out, each as
// the caret's item would go, from the first down: the item alone (Tab, the
// config's listIndentMode 'item') leaves its items to be moved after it, so
// one under another stays under it; an item moving with all it holds takes
// its selected items along. When the first of them cannot go (no item above
// it to go under, or the top already), none goes: they keep their shape
export function listLevelManyChangeGet(state, from, to, direction) {
  const isHolderOnly = direction < 0 || (liveConfigGet(state).listIndentMode || LIST_INDENT_ITEM) !== LIST_INDENT_ITEM;
  const itemList = itemSelectedListGet(state, from, to, isHolderOnly);
  if (itemList.length === 0) return undefined;
  let changes = state.changes([]);
  let stateNow = state;
  for (const [index, item] of itemList.entries()) {
    const result = listLevelChangeGet(stateNow, changes.mapPos(item.from, 1), direction);
    if (!result || result.isNone || result.changes.empty) {
      if (index === 0) return { isNone: true };
      continue;
    }
    changes = changes.compose(result.changes);
    stateNow = stateNow.update({ changes: result.changes, filter: false }).state;
  }
  return { changes };
}

function listLevelRun(view, direction) {
  const { state } = view;
  if (state.readOnly) return false;
  const range = state.selection.main;
  // a selection over several lines: every item it takes in
  const isMany = !range.empty && state.doc.lineAt(range.from).number !== state.doc.lineAt(range.to).number;
  const result = isMany ? listLevelManyChangeGet(state, range.from, range.to, direction) : listLevelChangeGet(state, range.head, direction);
  if (!result) return false;
  if (result.isNone || result.changes.empty) return true;
  // every line of the item moves, the lines of the tags of a component among them
  view.dispatch({ changes: result.changes, selection: state.selection.map(result.changes, 1), userEvent: direction > 0 ? 'input.indent' : 'delete.dedent', scrollIntoView: true, filter: false });
  return true;
}

// Tab outside a list: two spaces inside code, nothing elsewhere (the key
// stays the editor's, so the focus does not leave it)
function tabInsert(view) {
  const { state } = view;
  if (state.readOnly) return false;
  const { head } = state.selection.main;
  for (let node = syntaxTree(state).resolveInner(head, -1); node; node = node.parent) {
    if (node.name === 'FencedCode' || node.name === 'CodeBlock') {
      view.dispatch(state.replaceSelection('  '), { userEvent: 'input' });
      return true;
    }
  }
  return true;
}

// the item of the caret when it has no text (the box of a task alone is no
// text either), the caret on its line: { item, data, line }, or null
function itemEmptyAt(state) {
  const range = state.selection.main;
  if (state.readOnly || !range.empty) return null;
  const item = listItemNodeAt(state, range.head);
  if (!item) return null;
  const line = state.doc.lineAt(range.head);
  const data = listItemRead(item, contextOf(state));
  if (!data || state.doc.lineAt(item.from).number !== line.number) return null;
  if (state.doc.sliceString(data.markTo, item.to).replace(/^\s*\[[ xX]\]/, '').trim() !== '' || line.to > item.to + 1) return null;
  return { item, data, line };
}

// Enter on an item with no text: another empty item under it, of the same
// list, as Enter makes the next item anywhere (a task: an empty task; a
// number: the next one, the numbers after it counted again). Leaving the list
// is Backspace's (listItemEmptyLeave)
function listItemEmptyEnter(view) {
  const { state } = view;
  const at = itemEmptyAt(state);
  if (!at) return false;
  const { data, line } = at;
  const number = /^(\d+)([.)])$/.exec(data.markText);
  const marker = number ? `${Number(number[1]) + 1}${number[2]}` : data.markText;
  const box = data.isTask ? '[ ] ' : '';
  const insert = `\n${line.text.slice(0, data.markFrom - line.from)}${marker} ${box}`;
  let changes = state.changes({ from: line.to, insert });
  let anchor = line.to + insert.length;
  const stateNext = state.update({ changes, filter: false }).state;
  const renumber = listRenumberChangesGet(stateNext, anchor);
  if (!renumber.empty) {
    changes = changes.compose(renumber);
    anchor = renumber.mapPos(anchor, 1);
  }
  view.dispatch({ changes, selection: { anchor }, userEvent: 'input', scrollIntoView: true, filter: false });
  return true;
}

// the items after one of the top that goes out of the list: at the column it
// stood at, or at the left edge where what it held goes to the top. Further in
// they would be read as items of what is above them from then on
function itemAfterShiftSpecList(state, item, col) {
  const specList = [];
  for (let next = item.nextSibling; next; next = next.nextSibling) {
    if (next.name !== 'ListItem') continue;
    const colNext = itemMarkColGet(next, state.doc);
    if (colNext > col) specList.push(...itemShiftSpecList(state, next, col - colNext));
  }
  return specList;
}

// an item with no text left: an item inside another goes a level out; one at
// the top becomes the end of the list, the caret on a line of its own after a
// blank line (a line right under the list would be read as text of its last
// item; the blank line is no line on the page)
function listItemEmptyLeave(view) {
  const { state } = view;
  const at = itemEmptyAt(state);
  if (!at) return false;
  const { item, line, data } = at;
  if (item.parent?.parent?.name === 'ListItem') return listLevelRun(view, -1);
  // in a quote the line stays a line of the quote
  const before = line.text.slice(0, data.markFrom - line.from);
  const isInQuote = before.trim() !== '' && blankLineIs(before);
  const lead = isInQuote ? before.replace(/[ \t]+$/, ' ') : before.trim() === '' ? '' : before;
  // an empty line between, only where the line above is text that a line
  // right under it would run on (lazily, Markdown's rule): not after an item
  // with nothing in it, nor after a closed code block. Where it is written,
  // it is no line on the page (the end of a list); where it is not, there is
  // none to show, also when more items of the list follow after empty lines
  const lineBefore = line.number > 1 ? state.doc.line(line.number - 1) : null;
  let isAfterText = false;
  if (lineBefore && lineBefore.text.trim() !== '') {
    for (let node = syntaxTree(state).resolveInner(lineBefore.to, -1); node; node = node.parent) {
      if (node.name === 'Paragraph' || (node.name === 'Task' && /\]\s*\S/.test(state.doc.sliceString(node.from, node.to)))) isAfterText = true;
      if (node.name === 'FencedCode' || node.name === 'ListItem' || node.name === 'Document') break;
    }
  }
  const insert = isAfterText && (lead === '' || isInQuote) ? `${lead.trimEnd()}\n${lead}` : lead;
  const changes = [{ from: line.from, to: line.to, insert }, ...(isInQuote ? [] : itemAfterShiftSpecList(state, item, data.markCol))];
  view.dispatch({ changes, selection: { anchor: line.from + insert.length }, userEvent: 'input', scrollIntoView: true });
  return true;
}

// Backspace on an item with no text, the caret right after its marker: the
// way out of a list. At the top the item goes and the list ends, the caret on a
// line of the top right under it; inside another item, a level out. (Without
// this the marker alone would go, its indentation left: a line of the item
// above, the caret at its text.) The box of a task goes first, on its own
// (task-input.js)
function listItemEmptyBackspace(view) {
  const { state } = view;
  const range = state.selection.main;
  if (state.readOnly || !range.empty) return false;
  const line = state.doc.lineAt(range.head);
  if (range.head !== line.to) return false;
  const item = listItemNodeAt(state, range.head);
  const data = item ? listItemRead(item, contextOf(state)) : null;
  if (!data || /\[[ xX]\]/.test(state.doc.sliceString(data.markTo, line.to))) return false;
  return listItemEmptyLeave(view);
}

// Backspace at the start of the line right under a list or a quote, the
// empty line between them hidden (no line on the page, kind-util.js
// blankAfterPartGet): that empty line goes too, so the line is joined to the
// end of the last line of the list, as it looks (an empty line: the caret
// right at the end of the item's text, where Enter makes the next item).
// Taking only the line break would leave the caret on the hidden line, drawn
// at the end of the item but standing after it
export function listBlankAfterBackspaceGet(state) {
  const range = state.selection.main;
  if (state.readOnly || !range.empty || state.selection.ranges.length > 1) return null;
  const line = state.doc.lineAt(range.head);
  // the start of the line; in a quote, after its marks
  const lead = /^(?:[ \t]*>)* ?/.exec(line.text)[0];
  const isInQuote = lead.trim() !== '';
  if (range.head !== (isInQuote ? line.from + lead.length : line.from) || line.number < 3) return null;
  const lineBlank = state.doc.line(line.number - 1);
  const lineAbove = state.doc.line(line.number - 2);
  if (!blankLineIs(lineBlank.text) || lineAbove.text.trim() === '') return null;
  const isHidden = (state.field(liveBlockField, false)?.seamList || []).some((seam) => seam.from === lineAbove.to && seam.to === lineBlank.to);
  if (!isHidden) return null;
  let isInBlock = false;
  for (let node = syntaxTree(state).resolveInner(lineAbove.to, -1); node; node = node.parent) {
    if (node.name === 'ListItem' || (node.name === 'Blockquote' && !isInQuote)) isInBlock = true;
  }
  if (!isInBlock) return null;
  return { changes: { from: lineAbove.to, to: range.head }, selection: { anchor: lineAbove.to } };
}

function listBlankAfterBackspace(view) {
  const spec = listBlankAfterBackspaceGet(view.state);
  if (!spec) return false;
  view.dispatch({ ...spec, userEvent: 'delete.backward', scrollIntoView: true });
  return true;
}

// Backspace right after the marker of an item with something in it (its
// text, its box, a block beside its bullet, items under it): an item of the
// top gives what it holds to the top, its marker gone and its lines out of its
// indentation (the lists in it to the left edge, however far in they stood), an
// empty line before it where the list goes on above it (a line right under
// an item would be read as more of it), and one after it where the next item
// of a numbered list would otherwise be read as its text. One with no text of
// its own, only items under it, leaves its row empty: that is the empty line,
// and one more would be a row too many. An item inside
// another goes a level out. An item with nothing in it: listItemEmptyBackspace
export function listItemLiftGet(state) {
  const range = state.selection.main;
  if (state.readOnly || !range.empty || state.selection.ranges.length > 1) return null;
  const pos = range.head;
  const item = listItemNodeAt(state, pos);
  const data = item ? listItemRead(item, contextOf(state)) : null;
  if (!data || pos !== data.contentFrom) return null;
  const { doc } = state;
  const line = doc.lineAt(pos);
  if (doc.lineAt(item.from).number !== line.number || doc.sliceString(pos, item.to).trim() === '') return null;
  // what stands before its marker is its indentation only (not the marks of a quote)
  if (doc.sliceString(line.from, data.markFrom).trim() !== '') return null;
  if (item.parent?.parent?.name === 'ListItem') return { isLevelOut: true };
  const changeList = [{ from: line.from, to: data.contentFrom }];
  const lineLast = doc.lineAt(item.to);
  for (let number = line.number + 1; number <= lineLast.number; number += 1) {
    const next = doc.line(number);
    const nested = data.nestedList.find((list) => next.from >= doc.lineAt(list.from).from && next.from <= list.to);
    const spec = lineShiftGet(next, -(nested ? nested.col : data.textCol));
    if (spec) changeList.push(spec);
  }
  changeList.push(...itemAfterShiftSpecList(state, item, 0));
  const isRowEmpty = doc.sliceString(data.contentFrom, line.to).trim() === '';
  const isAfterText = !isRowEmpty && line.number > 1 && doc.line(line.number - 1).text.trim() !== '';
  if (isAfterText) changeList.push({ from: line.from, insert: '\n' });
  const lineAfter = lineLast.number < doc.lines ? doc.line(lineLast.number + 1) : null;
  if (lineAfter && data.isOrdered && /^\s*\d{1,9}[.)]\s/.test(lineAfter.text)) changeList.push({ from: lineLast.to, insert: '\n' });
  const changes = state.changes(changeList);
  return { changes, selection: { anchor: changes.mapPos(data.contentFrom, 1) } };
}

function listItemLift(view) {
  const spec = listItemLiftGet(view.state);
  if (!spec) return false;
  if (spec.isLevelOut) return listLevelRun(view, -1);
  view.dispatch({ ...spec, userEvent: 'delete.backward', filter: false, scrollIntoView: true });
  return true;
}

// before the keys of what stands beside the bullet (a block's own Backspace,
// the keys of hidden text), which would not see the item
export const listLiftExtension = Prec.highest(keymap.of([{ key: 'Backspace', run: listItemLift }]));

export const listKeymap = [
  { key: 'Enter', run: listItemEmptyEnter },
  { key: 'Backspace', run: listItemEmptyBackspace },
  { key: 'Backspace', run: listBlankAfterBackspace },
  { key: 'Tab', run: (view) => listLevelRun(view, 1) || tabInsert(view), shift: (view) => listLevelRun(view, -1) || !view.state.readOnly },
];

// Whether a block put on a line, that Markdown reads the line under it as more
// of (a table), must bring the empty line that ends it. It is drawn with that
// line, so an empty row of the author's under it is not used up for it. None
// where one is there that is no row on the page, or where a block starts that
// ends it as well (the next item: an empty line would make the list loose)
const BLOCK_START = /^\s*(?:[-*+]\s|\d+[.)]\s|#{1,6}\s|>|```|~~~|<\/?[A-Za-z]|(?:[-*_]\s*){3,}$)/;
function blankAfterNeededIs(state, line) {
  if (line.number === state.doc.lines) return true;
  const next = state.doc.line(line.number + 1);
  if (!blankLineIs(next.text)) return !BLOCK_START.test(next.text);
  return !(state.field(liveBlockField, false)?.seamList || []).some((seam) => seam.isBlankLine && seam.to >= next.from && seam.to <= next.to);
}

// a block put where the caret is, in place of the text from `from` to `to`
// (the slash text that asked for it): its source on lines of its own, as
// the place asks.
//   in a list item    every line at the text column of the item, no blank
//                     line (a blank line would make the list loose); the
//                     text before it stays the text of the item, the text
//                     after it goes on under it
//   in a quote        on an empty line of it, in place of that line: under the quote
//                     (between the two it makes)
//   elsewhere         a blank line between it and the text it is cut out of
// answers { changes, selection }. caretOffset: where in the source the
// caret goes; absent, the line after the block.
//   isLineAfterTaken   Markdown reads the line under it as more of it (a table): it
//                      brings the empty line that ends it, no line on the page, where
//                      it needs one
export function blockInsertGet(state, from, to, source, caretOffset, { isLineAfterTaken = false } = {}) {
  const { doc } = state;
  const line = doc.lineAt(from);
  const item = listItemNodeAt(state, from);
  const itemData = item ? listItemRead(item, contextOf(state)) : undefined;
  const textCol = itemData ? itemData.textCol : 0;
  const pad = ' '.repeat(textCol);
  let contentFrom = line.from + (itemData ? leadLengthUntil(line.text, textCol) : leadingCount(line.text));
  if (itemData && doc.lineAt(item.from).number === line.number) contentFrom = itemData.contentFrom;
  contentFrom = Math.min(contentFrom, from);
  // nothing before it but the marks of a quote: they go too (a quote draws no
  // block in it), and the empty line that ends the quote comes, no line on the page
  let quoteEnd = '';
  let changeFrom = contentFrom;
  if (!itemData && /^[ \t]*(?:>[ \t]?)+$/.test(doc.sliceString(line.from, from))) {
    contentFrom = from;
    changeFrom = line.from;
    if (line.number > 1 && !/^[ \t>]*$/.test(doc.line(line.number - 1).text)) quoteEnd = '\n';
  }
  const before = doc.sliceString(contentFrom, from);
  const after = doc.sliceString(to, line.to);
  const gap = itemData ? '\n' : '\n\n';
  let insert = before.trim() === '' ? quoteEnd : `${before.trimEnd()}${gap}${pad}`;
  const blockStart = insert.length;
  let caret;
  const lineList = String(source).split('\n');
  let offsetSource = 0;
  lineList.forEach((lineText, index) => {
    const isCaretLine = caretOffset !== undefined && caret === undefined && caretOffset <= offsetSource + lineText.length;
    // an empty line takes no indentation, but the one the caret goes to does:
    // what is typed there is still the item's (a line of code of a block in it)
    const lead = index === 0 || (lineText === '' && !isCaretLine) ? '' : pad;
    if (index > 0) insert += '\n';
    if (isCaretLine) {
      caret = insert.length + lead.length + (caretOffset - offsetSource);
    }
    insert += lead + lineText;
    offsetSource += lineText.length + 1;
  });
  if (after.trim() !== '') {
    insert += `${gap}${pad}`;
    if (caret === undefined) caret = insert.length;
    insert += after.trimStart();
  } else {
    // it takes the line it is put on, and no other: the rows under it stay as
    // they are, and the caret stands right after it, where what is typed goes
    // to a line of its own
    if (isLineAfterTaken && blankAfterNeededIs(state, line)) insert += '\n';
    if (caret === undefined) caret = insert.length;
  }
  return {
    changes: { from: changeFrom, to: line.to, insert },
    selection: { anchor: changeFrom + Math.max(blockStart, caret) },
  };
}
