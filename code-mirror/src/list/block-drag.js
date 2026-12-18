// Things moved by dragging: a list item (with all it holds), or a block on
// lines of its own (a code block, a table, a component, a formula on a row).
// Design: code-mirror/doc/list.md#moving-by-dragging
//
//   a grip       shown beside the thing the pointer is over (left of the bullet
//                of an item, left of a block); pressed and moved, it drags the thing
//   where        between items of a list, at a depth the pointer chooses by going
//                right or left (a sibling, a child of the item above, an item of
//                a list further out); between blocks outside lists
//   what it      a list item stays an item: of the list it is dropped in, or of
//   becomes      a new list of its own between blocks. a block dropped in a list
//                becomes an item of it (the block beside the bullet); dropped
//                between blocks it stays a block
//
// The move is one change of the text (one step of undo): the thing taken
// out, written where it is dropped at the indentation of its place, its
// marker the list's own (numbers counted again), blank lines kept where
// Markdown needs them.

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { ViewPlugin } from '@codemirror/view';
import { listItemRead } from '../kind/kind-list.js';
import { listItemNodeAt, listRenumberChangesGet } from './list-command.js';
import { liveUnitListGet } from '../core/draw.js';
import { unitBoxGet } from '../core/unit.js';
import { liveConfigGet } from '../core/config.js';
import { docPropGet } from '../core/doc-prop.js';

const treeGet = (state) => ensureSyntaxTree(state, state.doc.length, 200) || syntaxTree(state);
const leadGet = (text) => /^[ \t]*/.exec(text)[0].length;
const blankIs = (line) => line.text.trim() === '';


// what an item says of itself, for moving it and for what is put beside it
function itemDataGet(state, node) {
  const data = listItemRead(node, { doc: state.doc });
  if (!data) return null;
  const lineFrom = state.doc.lineAt(node.from).from;
  return { ...data, from: node.from, to: node.to, lineFrom, markCol: data.markFrom - lineFrom };
}

// the last line with text of a range
function lineLastGet(doc, from, to) {
  let line = doc.lineAt(to);
  const first = doc.lineAt(from).number;
  while (line.number > first && blankIs(line)) line = doc.line(line.number - 1);
  return line;
}

// ---- what is dragged ----

// the thing dragged from a position: a block on lines of its own holding it,
// else the innermost item holding it, else null.
//   { kind: 'item' | 'block', lineFrom, lineTo, item }   lineTo: the end of its last line with text
export function dragSourceAt(state, pos) {
  const { doc } = state;
  for (const unit of liveUnitListGet(state)) {
    if (pos < unit.from || pos > unit.to) continue;
    const line = doc.lineAt(unit.from);
    // a block beside a bullet is the text of its item: the item is dragged
    if (doc.sliceString(line.from, unit.from).trim() !== '') break;
    return { kind: 'block', lineFrom: line.from, lineTo: lineLastGet(doc, unit.from, unit.to).to, item: null };
  }
  // the innermost item of the line (its end too, and its bullet)
  const node = listItemNodeAt(state, pos) || null;
  const item = node ? itemDataGet(state, node) : null;
  if (!item) return null;
  return { kind: 'item', lineFrom: item.lineFrom, lineTo: lineLastGet(doc, node.from, node.to).to, item };
}

// ---- where it may go ----

// the places a thing may be dropped: [{ aboveTo, belowFrom, chain, itemBelow,
// levelMin, levelMax }]. a place lies between the line with text above it
// (aboveTo: its end, null at the start) and the one below (belowFrom: its
// start, null at the end), the lines of the thing left out. chain: the items
// holding the line above, outermost first; a level is a depth of items: 1 an
// item of a list of the top, 2 a child of the item of level 1 above, … and 0
// a block outside lists
export function dropGapListGet(state, source) {
  const { doc } = state;
  const tree = treeGet(state);
  const srcFirst = doc.lineAt(source.lineFrom).number;
  const srcLast = doc.lineAt(source.lineTo).number;
  const isSourceLine = (line) => line.number >= srcFirst && line.number <= srcLast;
  // where blocks start and end: items, the blocks of the top, units
  const posSet = new Set([0, doc.length]);
  const edgeAdd = (from, to) => {
    posSet.add(doc.lineAt(from).from);
    const last = lineLastGet(doc, from, to);
    posSet.add(Math.min(doc.length, last.to + 1));
  };
  tree.iterate({
    enter(node) {
      if (node.name === 'Document' || node.name === 'BulletList' || node.name === 'OrderedList') return undefined;
      if (node.name === 'ListItem') {
        edgeAdd(node.from, node.to);
        return undefined;
      }
      if (node.node.parent?.name === 'Document') edgeAdd(node.from, node.to);
      return false;
    },
  });
  // no place inside a block drawn as one (a component's tags, a code block's lines)
  const unitList = liveUnitListGet(state).map((unit) => ({ from: doc.lineAt(unit.from).from, to: lineLastGet(doc, unit.from, unit.to).to }));
  for (const unit of unitList) posSet.add(unit.from);
  const gapList = [];
  const seenSet = new Set();
  for (const pos of [...posSet].sort((a, b) => a - b)) {
    if (unitList.some((unit) => pos > unit.from && pos <= unit.to)) continue;
    // inside the thing itself, or right after it (the same place as before it)
    if (pos > source.lineFrom && pos <= Math.min(doc.length, source.lineTo + 1)) continue;
    let above = null;
    for (let number = doc.lineAt(Math.max(0, pos - 1)).number; number >= 1 && pos > 0; number -= 1) {
      const line = doc.line(number);
      if (line.from >= pos) continue;
      if (!blankIs(line) && !isSourceLine(line)) {
        above = line;
        break;
      }
    }
    let below = null;
    for (let number = pos >= doc.length ? doc.lines + 1 : doc.lineAt(pos).number; number <= doc.lines; number += 1) {
      const line = doc.line(number);
      if (!blankIs(line) && !isSourceLine(line)) {
        below = line;
        break;
      }
    }
    const key = `${above ? above.number : 0}/${below ? below.number : 0}`;
    if (seenSet.has(key)) continue;
    seenSet.add(key);
    // the items holding the line above, outermost first
    const chain = [];
    if (above) {
      for (let node = tree.resolveInner(above.to, -1); node; node = node.parent) {
        if (node.name !== 'ListItem') continue;
        const data = itemDataGet(state, node);
        if (data) chain.unshift(data);
      }
    }
    let itemBelow = null;
    if (below) {
      for (let node = tree.resolveInner(below.from + leadGet(below.text), 1); node; node = node.parent) {
        if (node.name !== 'ListItem') continue;
        if (doc.lineAt(node.from).number === below.number) {
          let level = 0;
          for (let up = node; up; up = up.parent) if (up.name === 'ListItem') level += 1;
          itemBelow = { ...itemDataGet(state, node), level };
        }
        break;
      }
    }
    // a block may stay a block where it splits no list
    const levelMin = source.kind === 'item' || (chain.length > 0 && itemBelow) ? 1 : 0;
    gapList.push({ aboveTo: above ? above.to : null, belowFrom: below ? below.from : null, chain, itemBelow, levelMin, levelMax: chain.length + 1 });
  }
  return gapList;
}

// ---- the move ----

const numberRead = (markText) => /^(\d+)([.)])$/.exec(markText);

// the column and the marker of an item put at a level of a place
function markAtGet(gap, level, source) {
  const { chain, itemBelow } = gap;
  if (level <= chain.length) {
    const sibling = chain[level - 1];
    const number = numberRead(sibling.markText);
    return { markCol: sibling.markCol, marker: number ? `${Number(number[1]) + 1}${number[2]}` : sibling.markText };
  }
  const markCol = chain.length > 0 ? chain[chain.length - 1].textCol : 0;
  if (itemBelow && itemBelow.level === level) return { markCol, marker: itemBelow.markText };
  if (source.item) {
    const number = numberRead(source.item.markText);
    return { markCol, marker: number ? `1${number[2]}` : source.item.markText };
  }
  return { markCol, marker: '-' };
}

// the text of the thing as it is written at a level of a place, and where
// its text starts in it
function textAtGet(state, source, gap, level) {
  const { doc } = state;
  const lineList = [];
  for (let number = doc.lineAt(source.lineFrom).number; number <= doc.lineAt(source.lineTo).number; number += 1) lineList.push(doc.line(number).text);
  const baseCol = source.item ? source.item.markCol : leadGet(lineList[0]);
  const norm = lineList.map((text) => text.slice(Math.min(leadGet(text), baseCol)));
  if (level === 0) return { text: norm.join('\n'), contentOffset: 0 };
  const { markCol, marker } = markAtGet(gap, level, source);
  // the text column of the thing, from its marker (an item), or none (a block)
  const relOld = source.item ? source.item.textCol - source.item.markCol : 0;
  const relNew = marker.length + 1;
  const first = source.item ? norm[0].slice(relOld) : norm[0];
  const rest = norm.slice(1).map((text) => {
    if (text.trim() === '') return '';
    const body = source.item ? (leadGet(text) >= relOld ? text.slice(relOld) : text.trimStart()) : text;
    return ' '.repeat(markCol + relNew) + body;
  });
  return { text: [`${' '.repeat(markCol)}${marker} ${first}`, ...rest].join('\n'), contentOffset: markCol + relNew };
}

// the thing taken out: its lines, and a blank line it leaves double
function removalGet(state, source) {
  const { doc } = state;
  const first = doc.lineAt(source.lineFrom);
  const last = doc.lineAt(source.lineTo);
  if (last.to >= doc.length) return { from: Math.max(0, first.from - 1), to: last.to };
  let to = last.to + 1;
  let from = first.from;
  const lineAfter = doc.line(last.number + 1);
  const lineBefore = first.number > 1 ? doc.line(first.number - 1) : null;
  if (blankIs(lineAfter) && (!lineBefore || blankIs(lineBefore))) {
    // the last thing of the text: the blank line before it goes, the text ends as it did
    if (lineAfter.number === doc.lines) from = lineBefore ? lineBefore.from : from;
    else to = lineAfter.to + 1;
  }
  return { from, to };
}

// the change that moves a thing to a place at a level: { changes, selection },
// or null when it would stay as it is
export function dropSpecGet(state, source, gap, level) {
  const { text, contentOffset } = textAtGet(state, source, gap, level);
  let removal = state.changes(removalGet(state, source));
  let state1 = state.update({ changes: removal, filter: false }).state;
  // the item of a numbered list that takes its place takes its number: the
  // list still starts where it did
  const numberOld = source.item ? numberRead(source.item.markText) : null;
  if (numberOld) {
    const lineNext = state1.doc.lineAt(Math.min(removal.mapPos(source.lineFrom, 1), state1.doc.length));
    const next = lineNext.text.slice(source.item.markCol);
    const numberNext = /^(\d+)[.)]/.exec(next);
    if (leadGet(lineNext.text) === source.item.markCol && numberNext && numberNext[1] !== numberOld[1]) {
      const from = lineNext.from + source.item.markCol;
      const renumber = state1.changes({ from, to: from + numberNext[1].length, insert: numberOld[1] });
      removal = removal.compose(renumber);
      state1 = state1.update({ changes: renumber, filter: false }).state;
    }
  }
  const doc1 = state1.doc;
  const aboveTo = gap.aboveTo === null ? null : removal.mapPos(gap.aboveTo, -1);
  const belowFrom = gap.belowFrom === null ? null : removal.mapPos(gap.belowFrom, 1);
  // as an item next to an item: no blank line (the list stays tight); else
  // apart from what is around it by blank lines
  const isItem = level > 0;
  let insertAt;
  let insert;
  let textFrom;
  if (isItem && gap.chain.length > 0) {
    if (aboveTo >= doc1.length) {
      insertAt = doc1.length;
      insert = `\n${text}`;
      textFrom = insertAt + 1;
    } else {
      insertAt = aboveTo + 1;
      insert = `${text}\n`;
      textFrom = insertAt;
    }
  } else if (isItem && gap.itemBelow && gap.itemBelow.level === 1 && belowFrom !== null) {
    insertAt = belowFrom;
    insert = `${text}\n`;
    textFrom = insertAt;
  } else if (aboveTo === null) {
    insertAt = 0;
    const isBlankAt = doc1.lines > 0 && doc1.line(1).text.trim() === '';
    insert = `${text}\n${isBlankAt || doc1.length === 0 ? '' : '\n'}`;
    textFrom = 0;
  } else if (aboveTo >= doc1.length) {
    insertAt = doc1.length;
    insert = `\n\n${text}`;
    textFrom = insertAt + 2;
  } else {
    insertAt = aboveTo + 1;
    const lineAt = doc1.lineAt(insertAt);
    insert = `\n${text}\n${blankIs(lineAt) ? '' : '\n'}`;
    textFrom = insertAt + 1;
  }
  const insertChanges = state1.changes({ from: insertAt, insert });
  const state2 = state1.update({ changes: insertChanges, filter: false }).state;
  let changes = removal.compose(insertChanges);
  // the numbers of the lists it left and went into, counted again
  let anchor = textFrom + contentOffset;
  let stateNow = state2;
  for (const pos of [anchor, insertChanges.mapPos(removal.mapPos(source.lineFrom, -1), -1)]) {
    const renumber = listRenumberChangesGet(stateNow, Math.min(pos, stateNow.doc.length));
    if (renumber.empty) continue;
    changes = changes.compose(renumber);
    anchor = renumber.mapPos(anchor, 1);
    stateNow = stateNow.update({ changes: renumber, filter: false }).state;
  }
  if (stateNow.doc.eq(state.doc)) return null;
  return { changes, selection: { anchor: Math.min(anchor, stateNow.doc.length) } };
}

// ---- the grip, and dragging ----

const GRIP_SIZE = 18;

// the box of a thing on the screen, and where its text starts: { left, top, bottom, textLeft }
function sourceBoxGet(view, source) {
  const { state } = view;
  const top = view.lineBlockAt(source.lineFrom).top + view.documentTop;
  const bottom = view.lineBlockAt(source.lineTo).bottom + view.documentTop;
  if (source.kind === 'block') {
    const unit = liveUnitListGet(state).find((one) => state.doc.lineAt(one.from).from === source.lineFrom);
    const box = unit ? unitBoxGet(view, unit) : null;
    if (box) return { left: box.left, top: box.top, bottom: box.bottom, textLeft: box.left, lineHeight: 24 };
    return null;
  }
  const lineEl = lineElGet(view, source.lineFrom);
  const markEl = lineEl?.querySelector('.lv-li-mark');
  if (!lineEl || !markEl) return null;
  const markRect = markEl.getBoundingClientRect();
  return { left: markRect.left, top, bottom, textLeft: markRect.right, lineHeight: markRect.height || 24, markTop: markRect.top };
}

// the element of the line starting at a position, when it is drawn
function lineElGet(view, lineFrom) {
  for (const el of view.contentDOM.children) {
    if (!el.classList.contains('cm-line')) continue;
    try {
      if (view.posAtDOM(el) === lineFrom) return el;
    } catch {
      // an element about to be taken away
    }
  }
  return null;
}

function scrollParentGet(el) {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) return node;
  }
  return document.scrollingElement || document.documentElement;
}

const blockDragPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.source = null;
    this.drag = null;
    this.grip = document.createElement('div');
    this.grip.className = 'lv-drag-grip';
    this.grip.title = 'Drag to move';
    this.grip.setAttribute('aria-hidden', 'true');
    this.indicator = document.createElement('div');
    this.indicator.className = 'lv-drag-line';
    this.shade = document.createElement('div');
    this.shade.className = 'lv-drag-shade';
    this.onMove = (event) => this.hover(event);
    this.onLeave = (event) => {
      if (event.relatedTarget === this.grip || this.drag) return;
      this.gripHide();
    };
    this.onGripLeave = (event) => {
      if (this.drag || (event.relatedTarget instanceof Node && view.dom.contains(event.relatedTarget))) return;
      this.gripHide();
    };
    this.onDown = (event) => this.dragStart(event);
    this.onDragMove = (event) => this.dragMove(event);
    this.onUp = (event) => this.dragEnd(event, true);
    this.onCancel = (event) => this.dragEnd(event, false);
    this.onKey = (event) => {
      if (event.key === 'Escape' && this.drag) this.dragEnd(event, false);
    };
    view.dom.addEventListener('mousemove', this.onMove);
    view.dom.addEventListener('mouseleave', this.onLeave);
    this.grip.addEventListener('mouseleave', this.onGripLeave);
    this.grip.addEventListener('pointerdown', this.onDown);
  }

  rootGet() {
    const root = this.view.dom.closest('.lv-root') || this.view.dom.parentElement;
    for (const el of [this.grip, this.indicator, this.shade]) if (el.parentElement !== root) root.appendChild(el);
    return root;
  }

  isEditable() {
    const { state } = this.view;
    if (state.readOnly) return false;
    const modeDef = liveConfigGet(state).modeByName?.[docPropGet(state).mode];
    return !modeDef || modeDef.isDrawn !== false;
  }

  hover(event) {
    if (this.drag) return;
    if (event.buttons !== 0 || !this.isEditable()) {
      this.gripHide();
      return;
    }
    const pos = this.view.posAtCoords({ x: event.clientX, y: event.clientY }, false);
    const source = pos === null ? null : dragSourceAt(this.view.state, pos);
    if (!source) {
      this.gripHide();
      return;
    }
    const box = sourceBoxGet(this.view, source);
    if (!box) {
      this.gripHide();
      return;
    }
    this.source = source;
    const rootRect = this.rootGet().getBoundingClientRect();
    const centerY = source.kind === 'block' ? box.top + 12 : (box.markTop ?? box.top) + box.lineHeight / 2;
    this.grip.style.left = `${box.left - GRIP_SIZE - 4 - rootRect.left}px`;
    this.grip.style.top = `${centerY - GRIP_SIZE / 2 - rootRect.top}px`;
    this.grip.classList.add('is-shown');
  }

  gripHide() {
    this.grip.classList.remove('is-shown');
    if (!this.drag) this.source = null;
  }

  // the x of where the text of things at each level starts
  levelX(gap, level) {
    const { view } = this;
    const contentRect = view.contentDOM.getBoundingClientRect();
    const style = getComputedStyle(view.contentDOM);
    const x0 = contentRect.left + (parseFloat(style.paddingLeft) || 0);
    const step = parseFloat(style.getPropertyValue('--lv-li-step')) || 16;
    if (level === 0) return { marker: x0, text: x0 };
    if (level === 1) return { marker: x0, text: x0 + step };
    const parent = gap.chain[level - 2];
    const lineEl = parent ? lineElGet(view, parent.lineFrom) : null;
    const parentText = lineEl
      ? lineEl.getBoundingClientRect().left + (parseFloat(getComputedStyle(lineEl).getPropertyValue('--lv-edge')) || 0)
      : x0 + (level - 1) * step;
    return { marker: parentText, text: parentText + step };
  }

  // where a place is on the screen: right above the line below it (what is
  // dropped stands before it), or under the last line
  gapY(gap) {
    const { view } = this;
    if (gap.belowFrom !== null) return view.lineBlockAt(gap.belowFrom).top + view.documentTop;
    return view.lineBlockAt(gap.aboveTo ?? 0).bottom + view.documentTop;
  }

  dragStart(event) {
    if (event.button !== 0 || !this.source || !this.isEditable()) return;
    event.preventDefault();
    event.stopPropagation();
    const box = sourceBoxGet(this.view, this.source);
    if (!box) return;
    this.grip.setPointerCapture(event.pointerId);
    this.drag = {
      source: this.source,
      gapList: dropGapListGet(this.view.state, this.source),
      startX: event.clientX,
      textLeft: box.textLeft,
      target: null,
    };
    this.grip.addEventListener('pointermove', this.onDragMove);
    this.grip.addEventListener('pointerup', this.onUp);
    this.grip.addEventListener('pointercancel', this.onCancel);
    window.addEventListener('keydown', this.onKey, true);
    document.body.classList.add('lv-dragging');
    const root = this.rootGet();
    const rootRect = root.getBoundingClientRect();
    const contentRect = this.view.contentDOM.getBoundingClientRect();
    this.shade.style.left = `${contentRect.left - rootRect.left}px`;
    this.shade.style.width = `${contentRect.width}px`;
    this.shade.style.top = `${box.top - rootRect.top}px`;
    this.shade.style.height = `${Math.max(8, box.bottom - box.top)}px`;
    this.shade.classList.add('is-shown');
    this.dragMove(event);
  }

  dragMove(event) {
    const { drag } = this;
    if (!drag) return;
    // the page scrolled near its edges
    const scroller = scrollParentGet(this.view.dom);
    const scrollRect = scroller === document.scrollingElement || scroller === document.documentElement
      ? { top: 0, bottom: window.innerHeight }
      : scroller.getBoundingClientRect();
    if (event.clientY < scrollRect.top + 40) scroller.scrollTop -= 14;
    else if (event.clientY > scrollRect.bottom - 40) scroller.scrollTop += 14;
    // the place nearest the pointer, and the level its text start points at
    let best = null;
    for (const gap of drag.gapList) {
      const y = this.gapY(gap);
      const distance = Math.abs(event.clientY - y);
      if (!best || distance < best.distance) best = { gap, y, distance };
    }
    if (!best) return;
    const textX = drag.textLeft + (event.clientX - drag.startX);
    let level = best.gap.levelMin;
    let distanceBest = Infinity;
    for (let candidate = best.gap.levelMin; candidate <= best.gap.levelMax; candidate += 1) {
      const distance = Math.abs(textX - this.levelX(best.gap, candidate).text);
      if (distance < distanceBest) {
        distanceBest = distance;
        level = candidate;
      }
    }
    drag.target = { gap: best.gap, level };
    const root = this.rootGet();
    const rootRect = root.getBoundingClientRect();
    const contentRect = this.view.contentDOM.getBoundingClientRect();
    const markerX = this.levelX(best.gap, level).marker;
    this.indicator.style.left = `${markerX - rootRect.left}px`;
    this.indicator.style.width = `${Math.max(24, contentRect.right - markerX)}px`;
    this.indicator.style.top = `${best.y - rootRect.top - 1}px`;
    this.indicator.classList.add('is-shown');
  }

  dragEnd(event, isDropped) {
    const { drag, view } = this;
    if (!drag) return;
    this.drag = null;
    if (this.grip.hasPointerCapture?.(event.pointerId)) this.grip.releasePointerCapture(event.pointerId);
    this.grip.removeEventListener('pointermove', this.onDragMove);
    this.grip.removeEventListener('pointerup', this.onUp);
    this.grip.removeEventListener('pointercancel', this.onCancel);
    window.removeEventListener('keydown', this.onKey, true);
    document.body.classList.remove('lv-dragging');
    this.indicator.classList.remove('is-shown');
    this.shade.classList.remove('is-shown');
    this.gripHide();
    if (!isDropped || !drag.target) return;
    const spec = dropSpecGet(view.state, drag.source, drag.target.gap, drag.target.level);
    if (!spec) return;
    view.dispatch({ ...spec, userEvent: 'move.drop', scrollIntoView: true, filter: false });
    view.focus();
  }

  destroy() {
    const { view } = this;
    view.dom.removeEventListener('mousemove', this.onMove);
    view.dom.removeEventListener('mouseleave', this.onLeave);
    window.removeEventListener('keydown', this.onKey, true);
    for (const el of [this.grip, this.indicator, this.shade]) el.remove();
  }
});

export const blockDragExtension = [blockDragPlugin];
