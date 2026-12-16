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
//   - an item is written like the list it joins (its marker, its numbers).

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { ChangeSet } from '@codemirror/state';
import { listItemRead } from '../kind/kind-list.js';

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

const leadingCount = (text) => /^[ \t]*/.exec(text)[0].length;

// every line of an item moved by delta columns
function itemShiftSpecList(state, item, delta) {
  const { doc } = state;
  const specList = [];
  if (delta === 0) return specList;
  const numberLast = doc.lineAt(item.to).number;
  for (let number = doc.lineAt(item.from).number; number <= numberLast; number += 1) {
    const line = doc.line(number);
    if (line.text.trim() === '') continue;
    if (delta > 0) specList.push({ from: line.from, insert: ' '.repeat(delta) });
    else {
      const cut = Math.min(leadingCount(line.text), -delta);
      if (cut > 0) specList.push({ from: line.from, to: line.from + cut });
    }
  }
  return specList;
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
  for (let number = doc.lineAt(item.from).number + 1; number <= numberLast; number += 1) {
    const line = doc.line(number);
    if (line.text.trim() === '') continue;
    // a line left of the text column is not held by the item: it is text
    // running on from its last paragraph, and stays where it is
    if (leadingCount(line.text) < data.textCol) continue;
    if (delta > 0) specList.push({ from: line.from, insert: ' '.repeat(delta) });
    else {
      const cut = Math.min(leadingCount(line.text), -delta);
      if (cut > 0) specList.push({ from: line.from, to: line.from + cut });
    }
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
    && lineColGet(state, node.from) === lineColGet(state, list.from)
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

function lineColGet(state, pos) {
  return pos - state.doc.lineAt(pos).from;
}

// the item of a position moved a level in (direction 1) or out (-1), as one
// change of the text: { changes } | { isNone: true } when it is an item that
// cannot move that way | undefined when the position is in no item
export function listLevelChangeGet(state, pos, direction) {
  const tree = treeGet(state);
  const item = listItemNodeAt(state, pos, tree);
  if (!item) return undefined;
  const data = listItemRead(item, contextOf(state));
  if (!data) return undefined;
  const colOwn = lineColGet(state, data.markFrom);
  let colNew;
  if (direction > 0) {
    const before = item.prevSibling;
    if (!before || before.name !== 'ListItem') return { isNone: true };
    colNew = listItemRead(before, contextOf(state)).textCol;
  } else {
    const holder = item.parent?.parent;
    if (!holder || holder.name !== 'ListItem') return { isNone: true };
    colNew = lineColGet(state, listItemRead(holder, contextOf(state)).markFrom);
  }
  const changes = stepsRun(state, pos, [
    once((stateNow, treeNow, posNow) => {
      const itemNow = listItemNodeAt(stateNow, posNow, treeNow);
      return itemNow ? itemShiftSpecList(stateNow, itemNow, colNew - colOwn) : undefined;
    }),
    once(itemJoinSpecListGet),
    (stateNow, treeNow, posNow) => {
      const range = listTopRangeAt(stateNow, posNow, treeNow);
      return range ? renumberSpecListGet(stateNow, treeNow, range.from, range.to) : undefined;
    },
  ]);
  return { changes };
}

function listLevelRun(view, direction) {
  const { state } = view;
  if (state.readOnly) return false;
  const result = listLevelChangeGet(state, state.selection.main.head, direction);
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

// Enter on an item with no text ends it: an item inside another goes a
// level out; one at the top becomes the end of the list, the caret on a
// line of its own after a blank line (a line right under the list would be
// read as text of its last item)
function listItemEmptyEnter(view) {
  const { state } = view;
  const range = state.selection.main;
  if (state.readOnly || !range.empty) return false;
  const item = listItemNodeAt(state, range.head);
  if (!item) return false;
  const line = state.doc.lineAt(range.head);
  const data = listItemRead(item, contextOf(state));
  if (!data || state.doc.lineAt(item.from).number !== line.number) return false;
  // the box of a task alone is no text either
  if (state.doc.sliceString(data.markTo, item.to).replace(/^\s*\[[ xX]\]/, '').trim() !== '' || line.to > item.to + 1) return false;
  if (item.parent?.parent?.name === 'ListItem') return listLevelRun(view, -1);
  const isLineBeforeBlank = line.number === 1 || state.doc.line(line.number - 1).text.trim() === '';
  const insert = isLineBeforeBlank ? '' : '\n';
  view.dispatch({ changes: { from: line.from, to: line.to, insert }, selection: { anchor: line.from + insert.length }, userEvent: 'input', scrollIntoView: true });
  return true;
}

export const listKeymap = [
  { key: 'Enter', run: listItemEmptyEnter },
  { key: 'Tab', run: (view) => listLevelRun(view, 1) || tabInsert(view), shift: (view) => listLevelRun(view, -1) || !view.state.readOnly },
];

// a block put where the caret is, in place of the text from `from` to `to`
// (the slash text that asked for it): its source on lines of its own, as
// the place asks.
//   in a list item    every line at the text column of the item, no blank
//                     line (a blank line would make the list loose); the
//                     text before it stays the text of the item, the text
//                     after it goes on under it
//   elsewhere         a blank line before and after it
// answers { changes, selection }. caretOffset: where in the source the
// caret goes; absent, the line after the block.
export function blockInsertGet(state, from, to, source, caretOffset) {
  const { doc } = state;
  const line = doc.lineAt(from);
  const item = listItemNodeAt(state, from);
  const itemData = item ? listItemRead(item, contextOf(state)) : undefined;
  const textCol = itemData ? itemData.textCol : 0;
  const pad = ' '.repeat(textCol);
  let contentFrom = line.from + Math.min(leadingCount(line.text), itemData ? textCol : line.text.length);
  if (itemData && doc.lineAt(item.from).number === line.number) contentFrom = itemData.contentFrom;
  contentFrom = Math.min(contentFrom, from);
  const before = doc.sliceString(contentFrom, from);
  const after = doc.sliceString(to, line.to);
  const gap = itemData ? '\n' : '\n\n';
  let insert = before.trim() === '' ? '' : `${before.trimEnd()}${gap}${pad}`;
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
    // the caret goes to a line of its own under the block, apart from it, so
    // the block is drawn at once: the blank line already there, or a new one.
    // a caret the block keeps (a code block, typed in at once) needs none
    const lineNext = line.number < doc.lines ? doc.line(line.number + 1) : undefined;
    if (caret !== undefined) {
      // nothing more
    } else if (lineNext && lineNext.text.trim() === '') {
      if (caret === undefined) caret = insert.length + 1 + lineNext.text.length;
    } else {
      insert += `\n${pad}`;
      if (caret === undefined) caret = insert.length;
    }
  }
  return {
    changes: { from: contentFrom, to: line.to, insert },
    selection: { anchor: contentFrom + Math.max(blockStart, caret) },
  };
}
