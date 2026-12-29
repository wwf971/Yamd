// Where the caret stands, among text that is not shown.
// Design: code-mirror/doc/kind.md#the-caret-among-hidden-text
//
// The marks of bold text are hidden and take no room; so does the
// indentation of an item, and its bullet stands in the margin. The caret at
// either end of such a range (a seam) stands at one place on the screen,
// and pressing an arrow key must always move it on the screen. A run of
// seams that touch is one place (a chain), and the caret is kept at one
// position of it (its canonical position):
//
//   **bold** text       the caret after "d" is before the closing marks, so what is
//                       typed there is bold; before "b" it is before the opening marks,
//                       so what is typed there is not: what is typed is like what is
//                       left of it (a seam of caret 'before')
//   `code` text         code is drawn with an edge, so inside it and beside it are two places at
//                       either end: the arrow keys stop at both (isEndStop, stopList), and a press
//                       lands on the side of the edge it was on. Home, End, Up and Down as above
//   - [ ] item          the caret is never before the bullet, the box, the # of a
//                       heading: it stands after what leads a line (caret 'after')
//
// The arrow keys step over a chain to the next place on the screen; a press,
// Up, Down, Home and End put the caret at the canonical position of the
// place they land on; Backspace and Delete take the character on the screen,
// or a seam marked removable whole (the box of a task, the # of a heading).
// Typing leaves the caret where it typed: after typing the closing marks of
// bold text the caret is after them, and what is typed next is not bold.

import { deleteCharBackward } from '@codemirror/commands';
import { deleteMarkupBackward } from '@codemirror/lang-markdown';
import { EditorSelection, findClusterBreak, Prec } from '@codemirror/state';
import { EditorView, keymap, layer, RectangleMarker, ViewPlugin } from '@codemirror/view';
import { liveInlineUnitListGet, liveSeamListGet, liveUnitListGet } from './draw.js';

// the seams of a view joined into chains: [{ from, to, seamList }]
export function seamChainListBuild(seamList) {
  const chainList = [];
  for (const seam of seamList) {
    if (seam.to <= seam.from) continue;
    const chain = chainList[chainList.length - 1];
    if (chain && seam.from <= chain.to) {
      chain.to = Math.max(chain.to, seam.to);
      chain.seamList.push(seam);
    } else {
      chainList.push({ from: seam.from, to: seam.to, seamList: [seam] });
    }
  }
  return chainList;
}

// the chain holding a position, its ends included, or undefined
export function seamChainAt(chainList, pos) {
  let low = 0;
  let high = chainList.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const chain = chainList[middle];
    if (pos < chain.from) high = middle - 1;
    else if (pos > chain.to) low = middle + 1;
    else return chain;
  }
  return undefined;
}

// the position the caret is kept at for a position: after the last seam of
// its chain that the caret stands after, else at the start of the chain.
// the start of a selection is kept at the end of its chain instead: a
// selection holds what it shows, not the marks before it (a word of bold
// text selected is bold text, its marks outside)
//   isSelectionStart   pos is the start of a selection that is not empty
//   isEndStopKept      a stop of the chain is a place of its own: the end of
//                      a seam that is an end stop (after a code block), a
//                      position a seam names (stopList: before a code block).
//                      the arrow keys stop there; a press, Up, Down, Home, End do not
export function caretCanonicalGet(chainList, pos, isSelectionStart = false, isEndStopKept = false) {
  const chain = seamChainAt(chainList, pos);
  if (!chain) return pos;
  if (isEndStopKept && chain.seamList.some((seam) => (seam.isEndStop && seam.to === pos) || (seam.stopList || []).includes(pos))) return pos;
  if (isSelectionStart) return chain.to;
  let canonical = chain.from;
  for (const seam of chain.seamList) {
    if (seam.caret === 'after') canonical = Math.max(canonical, seam.to);
  }
  return canonical;
}

// what is put at the caret from outside the text (files a host hands over, words it inserts): a caret
// among the marks that begin a line (before the bullet of an item, the > of a quote; where an editor
// that never had the focus keeps it, at the start of the text) is first moved where the text of the
// line starts, as a press would put it, so what is put there never stands before the marks. -> its place
export function caretTextPlaceSet(view) {
  const { main, ranges } = view.state.selection;
  if (ranges.length > 1 || !main.empty) return main.head;
  const pos = caretCanonicalGet(seamChainListBuild(liveSeamListGet(view)), main.head);
  if (pos !== main.head) view.dispatch({ selection: { anchor: pos } });
  return pos;
}

// a position moved out of the atomic ranges of a view, in a direction
function atomicSkip(view, pos, direction) {
  const setList = view.state.facet(EditorView.atomicRanges).map((get) => get(view));
  let posNow = pos;
  for (let round = 0; round < 8; round += 1) {
    let posNext = posNow;
    for (const set of setList) {
      set.between(posNow, posNow, (from, to) => {
        if (from < posNow && posNow < to) posNext = direction > 0 ? to : from;
      });
    }
    if (posNext === posNow) break;
    posNow = posNext;
  }
  return posNow;
}

// the arrow keys Left and Right: one place on the screen
function caretMove(view, isForward, isExtended) {
  const chainList = seamChainListBuild(liveSeamListGet(view));
  if (chainList.length === 0) return false;
  // a selection has no stops: the marks hold nothing that is shown, so a key that grew it by them
  // alone would stand still
  const canonical = (pos) => caretCanonicalGet(chainList, pos, false, !isExtended);
  const selection = EditorSelection.create(view.state.selection.ranges.map((range) => {
    if (!range.empty && !isExtended) return EditorSelection.cursor(canonical(isForward ? range.to : range.from));
    let pos = range.head;
    const start = canonical(pos);
    for (let round = 0; round < 24; round += 1) {
      const moved = atomicSkip(view, view.moveByChar(EditorSelection.cursor(pos), isForward).head, isForward ? 1 : -1);
      if (moved === pos) break;
      pos = moved;
      // a place on the screen in the way the key goes: a chain may keep the
      // caret past where the key went (the code after the bullet of an item,
      // Left from before the block): the key goes on past it
      const place = canonical(pos);
      if (place !== start && (isForward ? place > range.head : place < range.head)) break;
    }
    if (!isExtended || pos === range.anchor) {
      // a stop of the chain landed in, between where the caret was and where
      // the chain keeps it, comes first (the place before a code block beside
      // a bullet, entered from the line above)
      const place = canonical(pos);
      const chain = seamChainAt(chainList, pos);
      const stopList = chain ? chain.seamList.flatMap((seam) => [...(seam.stopList || []), ...(seam.isEndStop ? [seam.to] : [])]) : [];
      const between = stopList.filter((stop) => (isForward ? stop > range.head && stop < place : stop < range.head && stop > place));
      if (between.length > 0) return EditorSelection.cursor(isForward ? Math.min(...between) : Math.max(...between));
      return EditorSelection.cursor(place);
    }
    const isHeadStart = pos < range.anchor;
    return EditorSelection.range(
      caretCanonicalGet(chainList, range.anchor, !isHeadStart),
      caretCanonicalGet(chainList, pos, isHeadStart),
    );
  }), view.state.selection.mainIndex);
  // already where it is kept: not moved again by the plugin below
  view.dispatch({ selection, scrollIntoView: true, userEvent: 'select.canonical' });
  return true;
}

// Backspace with the caret after hidden text: a seam marked removable goes
// whole; after the marks of a style, the character before them goes. after
// what leads a line (the bullet of an item), the command of the list decides
function seamBackspace(view) {
  const { state } = view;
  const range = state.selection.main;
  if (!range.empty || state.readOnly || state.selection.ranges.length > 1) return false;
  const pos = range.head;
  const chain = seamChainAt(seamChainListBuild(liveSeamListGet(view)), pos);
  if (!chain || pos <= chain.from) return false;
  const seamBeforeList = chain.seamList.filter((seam) => seam.to <= pos);
  const seamBefore = seamBeforeList[seamBeforeList.length - 1];
  if (!seamBefore) return false;
  if (seamBefore.isRemovable) {
    view.dispatch({
      changes: { from: seamBefore.from, to: seamBefore.to },
      selection: { anchor: seamBefore.from },
      userEvent: 'delete.backward',
      filter: false,
      scrollIntoView: true,
    });
    return true;
  }
  // the start of a line of an item that is not its first: joined to the line
  // above, the indentation with it. taking only the indentation would take
  // the line out of the item
  const line = state.doc.lineAt(pos);
  if (line.from > 0 && chain.from === line.from && seamBeforeList.every((seam) => seam.isIndent)) {
    view.dispatch({ changes: { from: line.from - 1, to: pos }, selection: { anchor: line.from - 1 }, userEvent: 'delete.backward', scrollIntoView: true });
    return true;
  }
  if (seamBeforeList.some((seam) => seam.caret === 'after')) {
    // the start of the text of a line: the commands of the line decide, from
    // where the caret is kept (after the bullet, not after marks following it)
    const canonical = caretCanonicalGet([chain], pos);
    if (canonical === pos) return false;
    view.dispatch({ selection: { anchor: canonical }, userEvent: 'select.canonical' });
    return deleteMarkupBackward(view) || deleteCharBackward(view);
  }
  if (chain.from === 0) return true;
  const charFrom = findClusterBreak(state.doc.sliceString(0, chain.from), chain.from, false);
  view.dispatch({ changes: { from: charFrom, to: chain.from }, selection: { anchor: charFrom }, userEvent: 'delete.backward', scrollIntoView: true });
  return true;
}

// Delete with the caret before hidden text: the character after it goes
function seamDelete(view) {
  const { state } = view;
  const range = state.selection.main;
  if (!range.empty || state.readOnly || state.selection.ranges.length > 1) return false;
  const pos = range.head;
  const chain = seamChainAt(seamChainListBuild(liveSeamListGet(view)), pos);
  if (!chain || pos >= chain.to || chain.to >= state.doc.length) return false;
  const line = state.doc.lineAt(chain.to);
  const charTo = chain.to === line.to ? chain.to + 1 : line.from + findClusterBreak(line.text, chain.to - line.from, true);
  view.dispatch({ changes: { from: chain.to, to: charTo }, selection: { anchor: pos }, userEvent: 'delete.forward', scrollIntoView: true });
  return true;
}

// a range of a selection as it is kept: each of its ends at the kept position of its place
// (null: it is kept as it is).
// A range whose two ends are in one chain holds nothing that is shown: it is a caret, at the kept
// position of that place. A press reads its place more than once, and where two positions are one
// place on the screen (the end of the code of a block, the place after its hidden closing fence) the
// readings may differ: the selection made of them held the fence alone, the next letter was typed
// over the fence, which stays, and the letter was lost
export function rangeCanonicalGet(chainList, range) {
  const isEmpty = range.empty;
  if (!isEmpty) {
    const chain = seamChainAt(chainList, range.from);
    if (chain && range.to <= chain.to) {
      const pos = caretCanonicalGet(chainList, range.head);
      return EditorSelection.cursor(pos, pos === chain.from ? -1 : 1);
    }
  }
  const anchor = caretCanonicalGet(chainList, range.anchor, !isEmpty && range.anchor < range.head);
  const head = caretCanonicalGet(chainList, range.head, !isEmpty && range.head < range.anchor);
  if (anchor === range.anchor && head === range.head) return null;
  if (isEmpty || anchor === head) return EditorSelection.cursor(head, range.assoc, range.bidiLevel ?? undefined, range.goalColumn);
  return EditorSelection.range(anchor, head, range.goalColumn);
}

// a press, Up, Down, Home, End: the caret put at the canonical position of
// the place it landed on, once the view has drawn (the seams of the inline
// layer are those it drew). what puts the caret where it is kept itself says
// 'select.canonical' (the arrow keys above, a press beside a unit)
const caretCanonicalPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.isPending = false;
    // where the last press was: which side of an edge (edgePressGet)
    this.pressX = null;
    this.onPress = (event) => { this.pressX = event.clientX; };
    view.contentDOM.addEventListener('mousedown', this.onPress, true);
  }

  destroy() {
    this.view.contentDOM.removeEventListener('mousedown', this.onPress, true);
  }

  update(update) {
    if (!update.selectionSet || update.docChanged || this.isPending) return;
    if (!update.transactions.some((transaction) => transaction.isUserEvent('select') && !transaction.isUserEvent('select.canonical'))) return;
    this.isPending = true;
    const pressX = update.transactions.some((transaction) => transaction.isUserEvent('select.pointer')) ? this.pressX : null;
    queueMicrotask(() => {
      this.isPending = false;
      const { view } = this;
      if (!view.dom.isConnected) return;
      const chainList = seamChainListBuild(liveSeamListGet(view));
      if (chainList.length === 0) return;
      const { selection } = view.state;
      let isChanged = false;
      const rangeList = selection.ranges.map((range) => {
        const pressed = pressX === null ? null : edgePressGet(view, chainList, range, pressX);
        if (pressed !== null) {
          if (range.empty && pressed === range.head) return range;
          isChanged = true;
          return EditorSelection.cursor(pressed);
        }
        const kept = rangeCanonicalGet(chainList, range);
        if (!kept) return range;
        isChanged = true;
        return kept;
      });
      if (isChanged) view.dispatch({ selection: EditorSelection.create(rangeList, selection.mainIndex), userEvent: 'select.canonical' });
    });
  }
});

// A line with no text left to show (the marker of an empty item, a box, the marks of
// a quote or of an empty heading: all of it drawn in place of its text, or hidden; an
// empty line showing what may be typed there).
// A browser has no letter there to stand its caret beside, and stands it where it
// sees fit: Firefox above the line. There the editor draws the caret itself, where
// the text of the line starts, as tall as the line (beside a unit: core/unit.js; the
// browser's own caret is not shown while one is drawn, LiveEditor.css)
export function caretMarksOnlyGet(view) {
  const { state } = view;
  const { main, ranges } = state.selection;
  if (ranges.length > 1 || !main.empty || !view.hasFocus || view.composing) return null;
  const line = state.doc.lineAt(main.head);
  if (main.head !== line.to) return null;
  // an empty line showing what may be typed (a placeholder): the same
  if (line.text === '') return placeholderLineIs(view, line) ? caretPlaceGet(view, main.head) : null;
  if (line.text.trim() === '') return null;
  // beside a unit (the end of a code block, whose closing fence is hidden) the unit draws it
  if ([...liveUnitListGet(state), ...liveInlineUnitListGet(view)].some((unit) => unit.from === main.head || unit.to === main.head)) return null;
  const chain = seamChainAt(seamChainListBuild(liveSeamListGet(view)), main.head);
  if (!chain || chain.from > line.from || chain.to < line.to) return null;
  return caretPlaceGet(view, main.head);
}

function caretPlaceGet(view, pos) {
  const coords = view.coordsAtPos(pos, 1) || view.coordsAtPos(pos, -1);
  return coords ? { left: coords.left, top: coords.top, height: coords.bottom - coords.top } : null;
}

// The caret at either end of a thing in a line drawn with an edge (the ground of code), inside it and
// beside it: two places (the marks there are stops) that a browser draws as one, at the edge. So the
// editor draws it there itself: inside, at the words; beside it, past the edge.

// the mark of such an edge at a position: { seam, isStart (the opening one), inside, beside }, or null.
// (a mark on its own line, the fences of a code block, is no such edge: the unit draws that one)
function edgeSeamAt(state, seamList, pos) {
  const line = state.doc.lineAt(pos);
  for (const seam of seamList) {
    if (seam.caret !== 'before' || seam.to <= seam.from || pos < seam.from || pos > seam.to || seam.from < line.from || seam.to > line.to) continue;
    if (seam.isEndStop && seam.from > line.from) return { seam, isStart: false, inside: seam.from, beside: seam.to };
    if (seam.stopList?.includes(seam.to)) return { seam, isStart: true, inside: seam.to, beside: seam.from };
  }
  return null;
}

// -> { left, top, height }, or null anywhere else
export function caretEdgeGet(view) {
  const { state } = view;
  const { main, ranges } = state.selection;
  if (ranges.length > 1 || !main.empty || !view.hasFocus || view.composing) return null;
  const pos = main.head;
  // (beside it, the caret may be kept past more marks that touch it: those of bold text around the code)
  const chain = seamChainAt(seamChainListBuild(liveSeamListGet(view)), pos);
  const at = chain?.seamList.map((seam) => edgeSeamAt(state, [seam], seam.to)).find((one) => one && (pos === one.inside || (one.isStart ? pos <= one.beside : pos >= one.beside)));
  if (!at || pos < state.doc.lineAt(at.seam.from).from || pos > state.doc.lineAt(at.seam.to).to) return null;
  // beside a unit in the line (a picture, a component): that one's caret (core/unit.js)
  if (liveInlineUnitListGet(view).some((unit) => unit.from === pos || unit.to === pos)) return null;
  const words = view.coordsAtPos(at.inside, at.isStart ? 1 : -1);
  const edge = view.coordsAtPos(at.seam.to, -1);
  if (!words || !edge) return null;
  const left = at.isStart ? (pos === at.inside ? words.left - 2 : edge.left - 2) : (pos === at.inside ? words.right + 1 : edge.right + 2);
  return { left, top: edge.top, height: edge.bottom - edge.top };
}

// where a press beside or inside such an edge puts the caret: the side of the edge it was on. null: no edge
// there, or it selected something (a range that holds the marks alone is a press: rangeCanonicalGet)
function edgePressGet(view, chainList, range, x) {
  const chain = seamChainAt(chainList, range.from);
  if (!chain || range.to > chain.to) return null;
  for (const seam of chain.seamList) {
    const at = edgeSeamAt(view.state, [seam], seam.to);
    const edge = at ? view.coordsAtPos(seam.to, -1) : null;
    if (edge) return (at.isStart ? x >= edge.left : x <= edge.right) ? at.inside : at.beside;
  }
  return null;
}

// Firefox: the caret of the browser kept on the side of a hidden mark the caret of the text is on.
// CodeMirror moves it off what is not editable (bugzilla 1612076) into the nearest text, and the drawing
// of a hidden mark is that: at the end of bold text into the words after it, after code into the code.
// The browser then says that the caret moved there, and what is typed goes there. So it is put back:
// to the end of the text left of the caret, or, right after a mark, between the two drawings
const isGecko = typeof navigator !== 'undefined' && /gecko\/\d/i.test(navigator.userAgent);

// the mark in a line that the caret stands right before, or right after
function seamInLineAt(view, pos) {
  const line = view.state.doc.lineAt(pos);
  if (liveInlineUnitListGet(view).some((unit) => unit.from === pos || unit.to === pos)) return undefined;
  return liveSeamListGet(view).find((one) => one.caret === 'before' && (one.from === pos || one.to === pos) && one.from >= line.from && one.to <= line.to && one.to > one.from);
}

// between two drawings Firefox may show no caret: it is drawn there (right after the closing marks of
// bold text, at the start of a line that starts with them). -> { left, top, height }, or null
function caretBetweenGet(view) {
  const { main, ranges } = view.state.selection;
  if (!isGecko || ranges.length > 1 || !main.empty || !view.hasFocus || view.composing) return null;
  if (!seamInLineAt(view, main.head) || view.domAtPos(main.head, -1).node.nodeType === 3) return null;
  const coords = view.coordsAtPos(main.head, -1) || view.coordsAtPos(main.head, 1);
  return coords ? { left: coords.right, top: coords.top, height: coords.bottom - coords.top } : null;
}

function caretDomKeep(view) {
  const { main, ranges } = view.state.selection;
  if (ranges.length > 1 || !main.empty || !view.hasFocus || view.composing || !view.dom.isConnected) return;
  if (!seamInLineAt(view, main.head)) return;
  const place = view.domAtPos(main.head, -1);
  const selection = view.root.getSelection?.() ?? document.getSelection();
  if (!selection || (selection.focusNode === place.node && selection.focusOffset === place.offset)) return;
  selection.collapse(place.node, place.offset);
}

const caretDomPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.isPending = false;
  }

  update(update) {
    if (this.isPending || !(update.selectionSet || update.docChanged || update.focusChanged || update.geometryChanged)) return;
    this.isPending = true;
    // (once the editor has put it where it puts it, and before the browser says where it is)
    queueMicrotask(() => {
      this.isPending = false;
      caretDomKeep(this.view);
    });
  }
});

function placeholderLineIs(view, line) {
  const { node } = view.domAtPos(line.from);
  const lineEl = (node.nodeType === 1 ? node : node.parentElement)?.closest('.cm-line');
  return Boolean(lineEl?.querySelector(':scope > .cm-placeholder'));
}

const caretDrawnLayer = layer({
  above: true,
  class: 'lv-unit-caret-layer',
  update: (update) => update.docChanged || update.selectionSet || update.focusChanged || update.viewportChanged || update.geometryChanged,
  markers(view) {
    const atMark = caretMarksOnlyGet(view);
    const at = atMark || caretEdgeGet(view) || caretBetweenGet(view);
    if (!at) return [];
    const scrollRect = view.scrollDOM.getBoundingClientRect();
    const baseLeft = scrollRect.left - view.scrollDOM.scrollLeft * view.scaleX;
    const baseTop = scrollRect.top - view.scrollDOM.scrollTop * view.scaleY;
    return [new RectangleMarker(atMark ? 'lv-unit-caret' : 'lv-unit-caret is-in-text', at.left - baseLeft, at.top - baseTop, null, at.height)];
  },
});

export const caretExtension = [
  caretCanonicalPlugin,
  ...(isGecko ? [caretDomPlugin] : []),
  caretDrawnLayer,
  // before the keys of the lists and the editor's own
  Prec.high(keymap.of([
    { key: 'ArrowLeft', run: (view) => caretMove(view, false, false), shift: (view) => caretMove(view, false, true) },
    { key: 'ArrowRight', run: (view) => caretMove(view, true, false), shift: (view) => caretMove(view, true, true) },
    { key: 'Backspace', run: seamBackspace },
    { key: 'Delete', run: seamDelete },
  ])),
];
