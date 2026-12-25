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
import { columnGet, leadLengthUntil } from './column.js';
import { blankAfterPartGet, blankBeforePartGet, blankLineIs, dashLineIs, itemEmptyIs, itemStartIs, lineListGet, listToGet, placeStyleGet, quoteDepthGet, quoteLeadLengthGet } from './kind-util.js';

// what a ListItem node says about its item:
//   markFrom, markTo, markText    its marker ("-", "12.")
//   markCol                       the column its marker stands at
//   contentFrom                   where its text starts on its first line
//   textCol                       the text column: how far its lines are indented (a column,
//                                 not a count of characters: column.js)
//   isOrdered, isTask
//   nestedList                    the lists inside it, each { from, to, col }: the column its first
//                                 marker stands at (the node of a list, and of an item, starts at
//                                 the text column of what holds it, not at the marker)
//   endChildTextCol               the text column of the item of its own that
//                                 ends with it (the last of a list inside it
//                                 that ends its text), or Infinity: a line
//                                 being written under both is that one's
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
  const textCol = textColumnGet(line, mark.to, contentFrom);
  const nestedList = [];
  let endChildTextCol = Infinity;
  for (let child = item.firstChild; child; child = child.nextSibling) {
    if (child.name !== 'BulletList' && child.name !== 'OrderedList') continue;
    nestedList.push({ from: child.from, to: child.to, col: itemMarkColGet(child.firstChild, doc) });
    const lastItem = child.lastChild;
    if (lastItem?.name === 'ListItem' && doc.lineAt(child.to).number === doc.lineAt(item.to).number) {
      const lastMark = lastItem.getChild('ListMark');
      if (lastMark) {
        const lastLine = doc.lineAt(lastItem.from);
        let col = lastMark.to;
        while (col < lastLine.to && /[ \t]/.test(doc.sliceString(col, col + 1))) col += 1;
        endChildTextCol = textColumnGet(lastLine, lastMark.to, col);
      }
    }
  }
  return {
    markFrom: mark.from,
    markTo: mark.to,
    markText: doc.sliceString(mark.from, mark.to),
    markCol: columnGet(line.text, mark.from - line.from),
    contentFrom,
    textCol,
    isOrdered: item.parent?.name === 'OrderedList',
    isTask: Boolean(item.getChild('Task')),
    nestedList,
    endChildTextCol,
  };
}

// the column the marker of an item stands at
export function itemMarkColGet(item, doc) {
  const pos = item.getChild('ListMark')?.from ?? item.from;
  const line = doc.lineAt(pos);
  return columnGet(line.text, pos - line.from);
}

// the text column of an item: where its text starts, or one space after the marker
const textColumnGet = (line, markTo, contentFrom) => (contentFrom === line.to ? columnGet(line.text, markTo - line.from) + 1 : columnGet(line.text, contentFrom - line.from));

// the lines being written under an item: lines of only spaces right after
// it, as deep as its text (Shift + Enter at the end of its text writes one).
// Markdown reads such a line as blank, out of the item; the author is writing
// the next line of the item. A line as deep as an item of its own ending with
// it is that item's. In a quote the marks of the quote stand before the spaces
// (">   "). [line]
export function itemPendingLineListGet(doc, itemTo, textCol, endChildTextCol = Infinity) {
  const lineList = [];
  for (let number = doc.lineAt(itemTo).number + 1; number <= doc.lines; number += 1) {
    const line = doc.line(number);
    const lead = columnGet(line.text);
    if (!blankLineIs(line.text) || lead < textCol || lead >= endChildTextCol || !/[ \t]$/.test(line.text)) break;
    lineList.push(line);
  }
  return lineList;
}

const kindListItem = kindDefine({
  name: 'listItem',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['ListItem'],
  read(node, context) {
    const data = listItemRead(node.node, context);
    return data && { ...data, isLastOfList: !node.node.nextSibling };
  },
  draw(thing, context) {
    const { markFrom, markText, contentFrom, textCol, isOrdered, isTask, nestedList, endChildTextCol, isLastOfList } = thing.data;
    const { doc } = context;
    const to = listToGet(doc, thing.from, thing.to);
    // an item of an ordered list takes the room of the longest number of its list
    const style = placeStyleGet(thing.place, { digitCount: isOrdered ? thing.place?.liListDigit || 1 : 0 });
    const partList = [];
    const lineFirst = doc.lineAt(thing.from);
    for (const line of lineListGet(doc, thing.from, to, nestedList)) {
      if (line.from === lineFirst.from) {
        partList.push(part.line(line.from, line.from, { class: 'lv-li-line lv-li-first', attributes: { style } }));
        // the bullet stands in the margin: the caret is kept after it, never before it
        if (markFrom > line.from) partList.push(part.hide(line.from, markFrom, { caret: 'after' }));
        partList.push(part.widget(markFrom, contentFrom, markWidgetGet(markText, isOrdered, isTask), { caret: 'after' }));
        continue;
      }
      partList.push(part.line(line.from, line.from, { class: 'lv-li-line', attributes: { style } }));
      // its indentation; in a quote, after the marks of the quote
      const leadLength = quoteLeadLengthGet(line.text, thing.place?.quoteDepth || 0);
      const indent = leadLengthUntil(line.text, textCol, leadLength);
      if (indent > leadLength) partList.push(part.hide(line.from + leadLength, line.from + indent, { caret: 'after', isIndent: true }));
    }
    // the lines being written under it: its lines, the caret at its text
    const lineWrittenList = itemPendingLineListGet(doc, to, textCol, endChildTextCol);
    for (const line of lineWrittenList) {
      partList.push(part.line(line.from, line.from, { class: 'lv-li-line', attributes: { style } }));
      partList.push(part.hide(line.from, line.from + Math.max(quoteLeadLengthGet(line.text, thing.place?.quoteDepth || 0), leadLengthUntil(line.text, textCol, quoteLeadLengthGet(line.text, thing.place?.quoteDepth || 0))), { caret: 'after', isIndent: true }));
    }
    // an empty line right after its text, another empty line after it (a
    // line of the top being written in the middle of the list: Backspace on
    // an empty item there): the empty line the source needs is no line on the
    // page, as the one that ends a list. One between two items (a loose list)
    // shows. The last item's is the list's own (kindList), as is one after a
    // list of its own ending with it
    if (!isLastOfList && endChildTextCol === Infinity) {
      const isWritten = lineWrittenList.length > 0;
      const toLast = isWritten ? lineWrittenList[lineWrittenList.length - 1].to : to;
      const blank = blankAfterPartGet(context.state, toLast, (line) => !blankLineIs(line.text) && !itemEmptyIs(line.text), { emptyIs: isWritten ? () => true : itemEmptyIs, quoteDepth: thing.place?.quoteDepth || 0 });
      if (blank) partList.push(blank);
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
  // the least text column of the items ending with it (its last, and the
  // items it stands in): a line of spaces as deep after it is a line being
  // written in one of them, not the blank line that ends the list
  read(node, context) {
    const last = node.node.lastChild;
    const data = last?.name === 'ListItem' ? listItemRead(last, context) : undefined;
    let lastTextCol = data ? data.textCol : Infinity;
    for (let up = node.node.parent; up; up = up.parent) {
      if (up.name !== 'ListItem') continue;
      const upData = listItemRead(up, context);
      if (upData) lastTextCol = Math.min(lastTextCol, upData.textCol);
    }
    return { lastTextCol };
  },
  draw(thing, context) {
    const partList = [];
    const to = listToGet(context.doc, thing.from, thing.to);
    // the lines being written under its last item are its last lines
    const lineWrittenList = itemPendingLineListGet(context.doc, to, thing.data.lastTextCol);
    const isWritten = lineWrittenList.length > 0;
    // items that go on after the blank line: of the same quote, or of none
    const quoteDepth = thing.place?.quoteDepth || 0;
    const isSameKindNext = (line) => itemStartIs(line.text) && quoteDepthGet(line.text) === quoteDepth;
    const toLast = isWritten ? lineWrittenList[lineWrittenList.length - 1].to : to;
    const blank = blankAfterPartGet(context.state, toLast, isSameKindNext, { emptyIs: isWritten ? () => true : itemEmptyIs, quoteDepth });
    if (blank) partList.push(blank);
    // a "-" alone on its way to a rule, right under a paragraph: the blank
    // line written before it is no line on the page (kind-block.js dashLine)
    if (dashLineIs(context.doc.lineAt(thing.from).text)) {
      const before = blankBeforePartGet(context.state, thing.from);
      if (before) partList.push(before);
    }
    return partList;
  },
});

export const kindListList = [kindListItem, kindList];
