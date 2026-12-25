// Drawing: the things of the document read from its syntax tree, and their
// parts turned into decorations of the editor.
// Design: code-mirror/doc/kind.md#how-a-document-is-drawn
//
// Two layers, by what a kind draws:
//
//   block layer    kinds of whole lines (a heading, a list item, a code block,
//                  a component). read over the whole document and kept in the
//                  state (liveBlockField): only the state may give decorations
//                  that change which lines exist (a widget in place of lines).
//   inline layer   kinds inside a line (bold, a link, a formula). read only
//                  where the document is on screen (liveInlinePlugin), so a
//                  long document costs what its visible part costs.
//
// Both ask each kind the same way: read the node, decide whether the thing
// shows its source now (reveal), draw. A selection change draws again only
// when it changes which things are revealed.

import { syntaxTree } from '@codemirror/language';
import { Facet, StateField } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view';
import { liveConfigFacet } from './config.js';
import { inLineHoldField } from './in-line.js';
import { docPropField, liveFocusField } from './doc-prop.js';
import { KIND_LAYER_BLOCK, KIND_LAYER_INLINE, REVEAL_ALWAYS, REVEAL_LINE, REVEAL_NEVER, REVEAL_SOURCE } from './kind.js';
import { liveSourceField, liveSourceIs } from './source.js';
import { compEditField } from '../comp/comp-edit.js';
import { LiveWidget } from './widget.js';

const layerEmpty = Object.freeze({
  deco: Decoration.none, atomic: Decoration.none, coverList: [], unitList: [], unitInlineList: [], inLineList: [], seamList: [], revealList: [], revealKey: '', thingList: [],
});

// parts drawn that no node of the tree stands for (a component put at the
// caret and not written yet): functions (context, layer) -> parts, asked
// by each layer after it has read the tree
export const liveExtraPartFacet = Facet.define();

function extraPartListGet(context, layer) {
  const partList = [];
  for (const get of context.state.facet(liveExtraPartFacet)) {
    try {
      partList.push(...(get(context, layer) || []));
    } catch (error) {
      console.warn('[live-editor] a part drawn beside the tree failed', error);
    }
  }
  return partList;
}

// What a kind draws by, beyond the text, the mode and the selection: a state
// of its own (the block whose language field is open). A function (state) ->
// value for each; when the value of one changes, both layers draw again.
export const liveDrawDependFacet = Facet.define();

function drawDependChangedIs(state, startState) {
  return state.facet(liveDrawDependFacet).some((get) => get(state) !== get(startState));
}

// ---- the block layer ----

export const liveBlockField = StateField.define({
  create: (state) => blockLayerBuild(state),
  update(value, transaction) {
    const { state, startState } = transaction;
    if (
      transaction.docChanged
      || syntaxTree(state) !== syntaxTree(startState)
      || state.field(docPropField) !== startState.field(docPropField)
      || state.facet(liveConfigFacet) !== startState.facet(liveConfigFacet)
      || state.field(compEditField, false) !== startState.field(compEditField, false)
      || state.field(inLineHoldField, false) !== startState.field(inLineHoldField, false)
      || drawDependChangedIs(state, startState)
    ) {
      return blockLayerBuild(state);
    }
    const isRevealChanged = transaction.selection
      || state.field(liveFocusField, false) !== startState.field(liveFocusField, false)
      || state.field(liveSourceField, false) !== startState.field(liveSourceField, false);
    if (isRevealChanged && revealKeyGet(value.revealList, state) !== value.revealKey) return blockLayerBuild(state);
    return value;
  },
  provide: (field) => [
    EditorView.decorations.from(field, (value) => value.deco),
    EditorView.atomicRanges.of((view) => view.state.field(field).atomic),
  ],
});

// the things of whole lines of a state: [{ name, from, to, data, isRevealed }]
export function liveBlockThingListGet(state) {
  return state.field(liveBlockField, false)?.thingList || [];
}

// the ranges of a view that take no room or lead a line, in order:
// [{ from, to, caret: 'before' | 'after', isRemovable }] (core/caret.js)
export function liveSeamListGet(view) {
  const seamBlockList = view.state.field(liveBlockField, false)?.seamList || [];
  const seamInlineList = view.plugin(liveInlinePlugin)?.layer.seamList || [];
  return [...seamBlockList, ...seamInlineList].sort((a, b) => a.from - b.from || a.to - b.to);
}

// the texts drawn as one unit on a row of their own (a table, a component): [{ from, to }]
// where a thing stands in lists and quotes (kind-util.js placeStyleGet turns
// it into its left edge):
//   liDepth       how many items it is in
//   liNum         how many of them are items of ordered lists
//   liDigit       the digits of those lists' numbers, all added: an item of an
//                 ordered list is as wide as the longest number of its list
//   liListDigit   the digits of the list it stands right in (0: not ordered)
//   quoteDepth    how many quotes it is in
export const placeEmptyGet = () => ({ liDepth: 0, liNum: 0, liDigit: 0, liListDigit: 0, quoteDepth: 0 });

// the digits of the longest number of an ordered list ("10." → 2)
export function listDigitCountGet(listNode, doc) {
  let count = 1;
  for (let item = listNode.firstChild; item; item = item.nextSibling) {
    const mark = item.name === 'ListItem' ? item.getChild('ListMark') : null;
    if (mark) count = Math.max(count, mark.to - mark.from - 1);
  }
  return count;
}

function placeItemEnter(place) {
  place.liDepth += 1;
  if (place.liListDigit > 0) {
    place.liNum += 1;
    place.liDigit += place.liListDigit;
  }
}

function placeItemLeave(place) {
  place.liDepth -= 1;
  if (place.liListDigit > 0) {
    place.liNum -= 1;
    place.liDigit -= place.liListDigit;
  }
}

// the place of a position, read from its ancestors in the tree
export function placeAtGet(state, pos) {
  const place = placeEmptyGet();
  const nodeList = [];
  for (let node = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) nodeList.unshift(node);
  for (const node of nodeList) {
    if (node.name === 'BulletList' || node.name === 'OrderedList') place.liListDigit = node.name === 'OrderedList' ? listDigitCountGet(node, state.doc) : 0;
    else if (node.name === 'ListItem') placeItemEnter(place);
    else if (node.name === 'Blockquote') place.quoteDepth += 1;
  }
  return place;
}

export function liveUnitListGet(state) {
  return state.field(liveBlockField, false)?.unitList || [];
}

// the units drawn in a line, of what is on screen (a picture, a component; one
// alone on its line is read as a block): [{ from, to, type }]
export function liveInlineUnitListGet(view) {
  const inBlockList = view.state.field(liveBlockField, false)?.unitInlineList || [];
  const inLineList = view.plugin(liveInlinePlugin)?.layer.unitInlineList || [];
  return inBlockList.length === 0 ? inLineList : [...inLineList, ...inBlockList];
}

// the blocks drawn in the line, in order: their places (core/in-line.js), each with its type
export function liveInLineListGet(state) {
  return state.field(liveBlockField, false)?.inLineList || [];
}

function blockLayerBuild(state) {
  const context = contextBuild(state);
  if (!context.modeDef || context.modeDef.isDrawn === false) return layerEmpty;
  const { config } = context;
  const kindByNode = config.kindByNode[KIND_LAYER_BLOCK];
  const partList = [];
  const thingList = [];
  const revealList = [];
  const place = placeEmptyGet();
  context.place = place;
  // the number of digits of each ordered list entered, outermost first
  const listDigitStack = [];
  // the nodes after a thing that the thing took with it (the block a marker
  // comment marks, the closing tag of an element): not read again
  let skipFrom = -1;
  let skipTo = -1;
  syntaxTree(state).iterate({
    enter(node) {
      if (node.from >= skipFrom && node.from < skipTo) return false;
      const { name } = node;
      let isDescended = config.compositeNodeSet.has(name);
      const kindList = kindByNode[name];
      if (kindList) {
        const thing = thingRead(kindList, node, context);
        if (thing) {
          const drawn = thingDraw(thing, context, revealList);
          for (const item of drawn.partList) partList.push(item);
          thingList.push(thing);
          if (thing.to > node.to && drawn.isSiblingSkipped) {
            skipFrom = node.to;
            skipTo = thing.to;
          }
          if (drawn.isChildSkipped) isDescended = false;
        }
      }
      if (!isDescended) return false;
      if (name === 'BulletList' || name === 'OrderedList') {
        listDigitStack.push(place.liListDigit);
        place.liListDigit = name === 'OrderedList' ? listDigitCountGet(node.node, state.doc) : 0;
      } else if (name === 'ListItem') placeItemEnter(place);
      else if (name === 'Blockquote') place.quoteDepth += 1;
      return undefined;
    },
    leave(node) {
      const { name } = node;
      if (name === 'BulletList' || name === 'OrderedList') place.liListDigit = listDigitStack.pop();
      else if (name === 'ListItem') placeItemLeave(place);
      else if (name === 'Blockquote') place.quoteDepth -= 1;
    },
  });
  context.place = undefined;
  partList.push(...extraPartListGet(context, KIND_LAYER_BLOCK));
  return { ...decoBuild(partList, state, false), revealList, revealKey: revealKeyGet(revealList, state), thingList };
}

// ---- the inline layer ----

export const liveInlinePlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.layer = inlineLayerBuild(view);
  }

  update(update) {
    const { state, startState } = update;
    const isChanged = update.docChanged
      || update.viewportChanged
      || syntaxTree(state) !== syntaxTree(startState)
      || state.field(docPropField) !== startState.field(docPropField)
      || state.field(liveBlockField) !== startState.field(liveBlockField)
      || state.field(compEditField, false) !== startState.field(compEditField, false)
      || drawDependChangedIs(state, startState)
      || state.facet(liveConfigFacet) !== startState.facet(liveConfigFacet);
    const isRevealChanged = update.selectionSet
      || state.field(liveFocusField, false) !== startState.field(liveFocusField, false)
      || state.field(liveSourceField, false) !== startState.field(liveSourceField, false);
    if (isChanged || (isRevealChanged && revealKeyGet(this.layer.revealList, state) !== this.layer.revealKey)) {
      this.layer = inlineLayerBuild(update.view);
    }
  }
}, {
  decorations: (plugin) => plugin.layer.deco,
  provide: (plugin) => EditorView.atomicRanges.of((view) => view.plugin(plugin)?.layer.atomic || Decoration.none),
});

function inlineLayerBuild(view) {
  const { state } = view;
  const context = contextBuild(state);
  if (!context.modeDef || context.modeDef.isDrawn === false) return layerEmpty;
  const kindByNode = context.config.kindByNode[KIND_LAYER_INLINE];
  // what the block layer drew as widgets: nothing inside is drawn
  const { coverList } = state.field(liveBlockField);
  const partList = [];
  const revealList = [];
  const tree = syntaxTree(state);
  for (const range of view.visibleRanges) {
    let skipFrom = -1;
    let skipTo = -1;
    tree.iterate({
      from: range.from,
      to: range.to,
      enter(node) {
        if (node.from >= skipFrom && node.from < skipTo) return false;
        const kindList = kindByNode[node.name];
        if (!kindList) return undefined;
        if (coverIs(coverList, node.from, node.to)) return false;
        const thing = thingRead(kindList, node, context);
        if (!thing) return undefined;
        const drawn = thingDraw(thing, context, revealList);
        for (const item of drawn.partList) partList.push(item);
        if (thing.to > node.to && drawn.isSiblingSkipped) {
          skipFrom = node.to;
          skipTo = thing.to;
        }
        return drawn.isChildSkipped ? false : undefined;
      },
    });
  }
  partList.push(...extraPartListGet(context, KIND_LAYER_INLINE));
  return { ...decoBuild(partList, state, true), revealList, revealKey: revealKeyGet(revealList, state), thingList: [] };
}

// ---- a thing: read, revealed, drawn ----

// what a kind is given beside the node or the thing
function contextBuild(state) {
  const config = state.facet(liveConfigFacet);
  const prop = state.field(docPropField);
  const { doc } = state;
  return {
    state,
    doc,
    config,
    format: prop.format,
    mode: prop.mode,
    modeDef: config.modeByName[prop.mode],
    place: undefined,
    isRevealed: false,
    textGet: (from, to) => doc.sliceString(from, to),
    compGet: (name) => config.compByName[name],
  };
}

const kindProblemSet = new Set();

// a kind that throws draws nothing, and is named once: it never takes the editor with it
function kindProblemReport(kind, step, error) {
  const key = `${kind.name}/${step}`;
  if (kindProblemSet.has(key)) return;
  kindProblemSet.add(key);
  console.warn(`[live-editor] the kind "${kind.name}" failed to ${step}`, error);
}

// the first kind of the node that says the node is a thing of it
function thingRead(kindList, node, context) {
  for (const kind of kindList) {
    let data;
    try {
      data = kind.read ? kind.read(node, context) : {};
    } catch (error) {
      kindProblemReport(kind, 'read', error);
      continue;
    }
    if (!data) continue;
    return {
      kind,
      name: kind.name,
      from: data.from ?? node.from,
      to: data.to ?? node.to,
      data,
      place: context.place ? { ...context.place } : undefined,
      isRevealed: false,
    };
  }
  return undefined;
}

function thingDraw(thing, context, revealList) {
  const { kind } = thing;
  const policy = context.modeDef.revealForce || kind.revealByMode[context.mode] || kind.reveal;
  if (policy !== REVEAL_NEVER && policy !== REVEAL_ALWAYS) {
    revealList.push({ policy, isAtomic: kind.isAtomic, from: thing.from, to: thing.to });
  }
  thing.isRevealed = revealIs(policy, kind.isAtomic, thing.from, thing.to, context.state);
  const draw = kind.drawByMode[context.mode] || kind.draw;
  if (!draw) return { partList: [], isChildSkipped: false, isSiblingSkipped: true };
  let result;
  try {
    result = draw(thing, { ...context, place: thing.place, isRevealed: thing.isRevealed });
  } catch (error) {
    kindProblemReport(kind, 'draw', error);
    return { partList: [], isChildSkipped: false, isSiblingSkipped: false };
  }
  // a drawing answers its parts, or { partList, isChildSkipped, isSiblingSkipped }:
  //   isChildSkipped     the nodes inside the thing are not read (it drew them itself)
  //   isSiblingSkipped   default true: the nodes after its node that it reaches over
  //                      (thing.to beyond the node) are not read either
  if (Array.isArray(result)) return { partList: result, isChildSkipped: false, isSiblingSkipped: true };
  return {
    partList: result?.partList || [],
    isChildSkipped: result?.isChildSkipped === true,
    isSiblingSkipped: result?.isSiblingSkipped !== false,
  };
}

// whether a thing shows its source: the editor has the focus and the
// selection touches the thing (or its lines). a selection that covers all
// of an atomic thing leaves it drawn, so selecting a whole document does
// not open every block of it.
function revealIs(policy, isAtomic, from, to, state) {
  if (policy === REVEAL_ALWAYS) return true;
  if (policy === REVEAL_NEVER) return false;
  // a thing drawn as one unit shows its source when it was opened, never
  // because the selection passes over it
  if (policy === REVEAL_SOURCE) return liveSourceIs(state, from, to);
  if (state.field(liveFocusField, false) === false) return false;
  let fromTest = from;
  let toTest = to;
  if (policy === REVEAL_LINE) {
    fromTest = state.doc.lineAt(from).from;
    toTest = state.doc.lineAt(to).to;
  }
  for (const range of state.selection.ranges) {
    if (range.to < fromTest || range.from > toTest) continue;
    if (isAtomic && !range.empty && range.from <= fromTest && range.to >= toTest) continue;
    return true;
  }
  return false;
}

function revealKeyGet(revealList, state) {
  let key = '';
  for (let index = 0; index < revealList.length; index += 1) {
    const item = revealList[index];
    if (revealIs(item.policy, item.isAtomic, item.from, item.to, state)) key += `${index},`;
  }
  return key;
}

// ---- parts to decorations ----

function decoBuild(partListRaw, state, isInlineLayer) {
  const { doc } = state;
  const { partList, coverList } = partListClean(partListRaw);
  const decoList = [];
  const atomicList = [];
  const atomicMark = Decoration.mark({});
  // the ranges the caret treats as one place (core/caret.js)
  const seamList = [];
  for (const item of partList) {
    const { from, to } = item;
    if (item.type === 'mark') {
      if (to > from) decoList.push(Decoration.mark(markSpecGet(item.spec)).range(from, to));
    } else if (item.type === 'line') {
      const spec = markSpecGet(item.spec);
      for (let pos = from; pos <= to;) {
        const line = doc.lineAt(pos);
        decoList.push(Decoration.line(spec).range(line.from));
        pos = line.to + 1;
      }
    } else if (item.type === 'atom') {
      if (to > from) atomicList.push(atomicMark.range(from, to));
    } else if (item.type === 'hide') {
      if (to <= from) continue;
      // a plugin may not hide a line break: only the block layer may
      if (isInlineLayer && doc.lineAt(from).to < to) continue;
      decoList.push(Decoration.replace({}).range(from, to));
      atomicList.push(atomicMark.range(from, to));
      seamList.push({ from, to, caret: item.caret === 'after' ? 'after' : 'before', isRemovable: item.isRemovable === true, isIndent: item.isIndent === true, isEndStop: item.isEndStop === true, isBlankLine: item.isBlankLine === true, isBeforeDash: item.isBeforeDash === true, stopList: item.stopList || [] });
    } else if (item.type === 'widget') {
      const widget = new LiveWidget(item.widget);
      if (to > from) {
        if (isInlineLayer && doc.lineAt(from).to < to) continue;
        decoList.push(Decoration.replace({ widget }).range(from, to));
        atomicList.push(atomicMark.range(from, to));
        if (item.caret) seamList.push({ from, to, caret: item.caret === 'after' ? 'after' : 'before', isRemovable: item.isRemovable === true });
      } else {
        decoList.push(Decoration.widget({ widget, side: item.side }).range(from));
      }
    } else if (item.type === 'block') {
      if (isInlineLayer) continue;
      const fromLine = doc.lineAt(from).from;
      const toLine = doc.lineAt(to).to;
      decoList.push(Decoration.replace({ widget: new LiveWidget({ ...item.widget, isRow: true }), block: true }).range(fromLine, toLine));
      if (toLine > fromLine) atomicList.push(atomicMark.range(fromLine, toLine));
    } else if (item.type === 'blockInsert') {
      if (isInlineLayer) continue;
      const line = doc.lineAt(from);
      const pos = item.side < 0 ? line.from : line.to;
      decoList.push(Decoration.widget({ widget: new LiveWidget({ ...item.widget, isRow: true }), block: true, side: item.side < 0 ? -1 : 1 }).range(pos));
    }
  }
  return {
    deco: Decoration.set(decoList, true),
    atomic: Decoration.set(atomicList, true),
    coverList: coverList.map((item) => ({ from: item.from, to: item.to })),
    seamList,
    // what is edited as one: a widget on a row of its own, or a unit drawn as
    // lines (isLines: its box is the box of its lines)
    unitList: partList
      .filter((item) => item.type === 'block' || item.type === 'unit' || (item.type === 'widget' && item.to > item.from && item.widget.isRow === true))
      .map((item) => {
        if (item.type === 'unit') return { from: item.from, to: item.to, type: item.unitType, isLines: true };
        // isLineAfterTaken: Markdown reads the line under it as more of it (a table)
        const isLineAfterTaken = item.widget?.isLineAfterTaken === true;
        if (item.type === 'block') return { from: doc.lineAt(item.from).from, to: doc.lineAt(item.to).to, type: item.widget?.type || '', isLineAfterTaken };
        return { from: item.from, to: item.to, type: item.widget?.type || '', isLineAfterTaken };
      }),
    // what is edited as one in a line (a picture): the caret stands before it or
    // after it, drawn as tall as it (core/unit.js)
    unitInlineList: partList
      .filter((item) => item.type === 'widget' && item.to > item.from && item.widget.isUnitInline === true)
      .map((item) => ({ from: item.from, to: item.to, type: item.widget.type || '' })),
    // blocks of lines of their own, drawn in the line of what they stand against
    inLineList: partList
      .filter((item) => item.type === 'widget' && item.widget.inLine)
      .map((item) => ({ ...item.widget.inLine, type: item.widget.type || '' })),
  };
}

function markSpecGet(spec) {
  const result = {};
  if (spec.class) result.class = spec.class;
  if (spec.attributes) result.attributes = spec.attributes;
  if (spec.tagName) result.tagName = spec.tagName;
  return result;
}

function coverPartIs(item) {
  return item.to > item.from && (item.type === 'block' || item.type === 'hide' || item.type === 'widget');
}

// one text is drawn by one widget: of the parts that take text away (hidden
// text, widgets in place of text), the outermost stay, and what lies inside
// one of them is left out. a list item hides the indentation of its lines,
// a component in the item takes the same lines whole: the component stays.
function partListClean(partList) {
  const coverCandidateList = partList.filter(coverPartIs).sort((a, b) => a.from - b.from || b.to - a.to);
  const coverList = [];
  const droppedSet = new Set();
  let end = -1;
  for (const item of coverCandidateList) {
    if (item.from < end) {
      droppedSet.add(item);
      continue;
    }
    coverList.push(item);
    end = item.to;
  }
  const result = [];
  for (const item of partList) {
    if (droppedSet.has(item)) continue;
    if (!coverPartIs(item) && item.type !== 'line') {
      const cover = coverFind(coverList, item.from);
      if (cover && cover !== item) {
        const isInside = item.to > item.from
          ? item.from >= cover.from && item.to <= cover.to
          : item.from > cover.from && item.from < cover.to;
        if (isInside) continue;
      }
    }
    result.push(item);
  }
  return { partList: result, coverList };
}

// the cover holding a position (covers are in order and apart), or undefined
function coverFind(coverList, pos) {
  let low = 0;
  let high = coverList.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const cover = coverList[middle];
    if (pos < cover.from) high = middle - 1;
    else if (pos > cover.to) low = middle + 1;
    else return cover;
  }
  return undefined;
}

function coverIs(coverList, from, to) {
  const cover = coverFind(coverList, from);
  return Boolean(cover) && from >= cover.from && to <= cover.to;
}

export const liveDrawExtension = [liveBlockField, liveInlinePlugin];
