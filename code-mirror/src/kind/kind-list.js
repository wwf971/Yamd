// The kind of a list item. Design: code-mirror/doc/list.md
//
// An item is drawn by depth, not by columns: the indentation and the marker
// of its lines are in the text and hidden, and every line of the item
// stands at a left edge worked out of how deep the item is. So whatever an
// item holds (text, a code block, a table, a component, another list) is
// drawn at the text of the item, as Markdown reads it: a line belongs to
// the item when it is indented to the item's text column.
//
//   - fruit                 line of depth 1: [bullet] fruit
//     ```js                 line of depth 1, its two spaces hidden
//     const a = 1;
//     ```
//     - apple               line of depth 2: [4 spaces hidden][bullet] apple

import { kindDefine, part, KIND_LAYER_BLOCK } from '../core/kind.js';
import { blankAfterPartGet, lineListGet, placeStyleGet } from './kind-util.js';

// what a ListItem node says about its item:
//   markFrom, markTo, markText    its marker ("-", "12.")
//   contentFrom                   where its text starts on its first line
//   textCol                       the text column: how far its lines are indented
//   isOrdered, isTask
//   nestedList                    the lists inside it, each { from, to }
export function listItemRead(item, context) {
  const mark = item.getChild('ListMark');
  if (!mark) return undefined;
  const { doc } = context;
  const line = doc.lineAt(item.from);
  // a marker with nothing after it, not even a space, is not drawn as an item
  // yet: "-" typed on its way to "---" does not become a bullet for a moment
  if (mark.to === line.to && item.to === mark.to) return undefined;
  let contentFrom = mark.to;
  while (contentFrom < line.to && /[ \t]/.test(doc.sliceString(contentFrom, contentFrom + 1))) contentFrom += 1;
  // an item with no text yet: its text column is one space after the marker
  const textCol = (contentFrom === line.to ? mark.to + 1 : contentFrom) - line.from;
  const nestedList = [];
  for (let child = item.firstChild; child; child = child.nextSibling) {
    if (child.name === 'BulletList' || child.name === 'OrderedList') nestedList.push({ from: child.from, to: child.to });
  }
  return {
    markFrom: mark.from,
    markTo: mark.to,
    markText: doc.sliceString(mark.from, mark.to),
    contentFrom,
    textCol,
    isOrdered: item.parent?.name === 'OrderedList',
    isTask: Boolean(item.getChild('Task')),
    nestedList,
  };
}

const kindListItem = kindDefine({
  name: 'listItem',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['ListItem'],
  read: (node, context) => listItemRead(node.node, context),
  draw(thing, context) {
    const { markFrom, markText, contentFrom, textCol, isOrdered, isTask, nestedList } = thing.data;
    const { doc } = context;
    // an item of an ordered list takes the room of the longest number of its list
    const style = placeStyleGet(thing.place, { digitCount: isOrdered ? thing.place?.liListDigit || 1 : 0 });
    const partList = [];
    const lineFirst = doc.lineAt(thing.from);
    for (const line of lineListGet(doc, thing.from, thing.to, nestedList)) {
      if (line.from === lineFirst.from) {
        partList.push(part.line(line.from, line.from, { class: 'lv-li-line lv-li-first', attributes: { style } }));
        // the bullet stands in the margin: the caret is kept after it, never before it
        if (markFrom > line.from) partList.push(part.hide(line.from, markFrom, { caret: 'after' }));
        partList.push(part.widget(markFrom, contentFrom, markWidgetGet(markText, isOrdered, isTask), { caret: 'after' }));
        continue;
      }
      partList.push(part.line(line.from, line.from, { class: 'lv-li-line', attributes: { style } }));
      let indent = 0;
      while (indent < textCol && indent < line.text.length && (line.text[indent] === ' ' || line.text[indent] === '\t')) indent += 1;
      if (indent > 0) partList.push(part.hide(line.from, line.from + indent, { caret: 'after', isIndent: true }));
    }
    return partList;
  },
});

// the marker of an item as drawn: a dot, or the number as written; the box
// of a task stands after it, at the text of the item
function markWidgetGet(markText, isOrdered, isTask) {
  const look = isOrdered ? 'number' : 'dot';
  return {
    type: 'listMark',
    key: `${look}/${isTask ? 'task' : ''}/${isOrdered ? markText : ''}`,
    className: `lv-li-mark is-${look}${isTask ? ' is-task' : ''}`,
    isEventOwn: false,
    domBuild(el) {
      el.textContent = isOrdered ? markText : '';
    },
  };
}

// a list: the blank line that ends it is no line on the page (kind-util.js),
// unless another list follows it
const kindList = kindDefine({
  name: 'list',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['BulletList', 'OrderedList'],
  draw(thing, context) {
    const blank = blankAfterPartGet(context.state, thing.to, (line) => /^\s*(?:[-+*]|\d{1,9}[.)])(?:\s|$)/.test(line.text));
    return blank ? [blank] : [];
  },
});

export const kindListList = [kindListItem, kindList];
