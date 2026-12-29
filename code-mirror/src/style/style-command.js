// Styles of text given and taken away, links set, headings leveled: what the
// style bar and its keys do to the text. Design: code-mirror/doc/style.md
//
// A style is declared by a kind (kindDefine({ style })): bold, italic,
// struck, marked, code. Its marks are never shown, so they are never typed
// either (core/frame.js): a style is given and taken away by these commands.
//
//   a selection     the style is given to what is selected, or taken away from
//                   it when all of it has the style already (a run of bold text
//                   cut in two where the selection ends inside it)
//   the caret in    the same, for the whole word
//   a word
//   the caret       the style of what is typed next is toggled (pending): typed
//   elsewhere       at the end of bold text, the next letters are bold, or not
//
// A space typed at the end of bold text ("**bold|**") would close nothing:
// Markdown reads "**bold **" as two stars, a word and two stars. So the space
// goes after the closing marks, the style kept for what is typed next; the
// next letter typed takes the marks along ("**bold x**"), and a space alone
// left there is a space after the bold text (runEndSpaceSpecGet, pendingJoinSpecGet).
// Likewise text typed right against marks, outside them, where it would stop
// them being marks ("**2/**" then "2") goes inside the run (markEdgeSpecGet).
//
// Everything is worked out on the text and its syntax tree, and written as
// one change, which says filter: false (it rewrites marks).

import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorSelection, Prec, StateEffect, StateField } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { liveConfigGet } from '../core/config.js';
import { docPropGet } from '../core/doc-prop.js';
import { frameThingListGet } from '../core/frame.js';
import { liveBlockField, liveUnitListGet } from '../core/draw.js';

// the blocks whose text holds styles, and where that text is
const TEXT_BLOCK_NAME_SET = new Set(['Paragraph', 'Task', 'TableCell', 'SetextHeading1', 'SetextHeading2',
  'ATXHeading1', 'ATXHeading2', 'ATXHeading3', 'ATXHeading4', 'ATXHeading5', 'ATXHeading6']);

// the whole tree, or what is parsed of it when the parser runs out of time
function treeGet(state) {
  return ensureSyntaxTree(state, state.doc.length, 200) || syntaxTree(state);
}

// the styles of a config, in the order of its kinds: [style] where style =
// { name, label, mark, key, icon, kind } (mark: a text, or [open, close])
export function styleListGet(config) {
  const styleList = [];
  for (const kind of Object.values(config.kindByName)) {
    if (kind.style && kind.layer === 'inline') styleList.push({ ...kind.style, kind });
  }
  return styleList;
}

// the text blocks a range touches, each with where its text is:
// [{ name, from, to, contentFrom, contentTo }]
export function textBlockListGet(state, from, to) {
  const blockList = [];
  const { doc } = state;
  treeGet(state).iterate({
    from,
    to,
    enter(node) {
      if (!TEXT_BLOCK_NAME_SET.has(node.name)) return undefined;
      let contentFrom = node.from;
      let contentTo = node.to;
      if (node.name.startsWith('ATXHeading')) {
        const markList = node.node.getChildren('HeaderMark');
        if (markList[0]) contentFrom = markList[0].to;
        const markLast = markList[markList.length - 1];
        if (markList.length > 1 && markLast) contentTo = markLast.from;
      } else if (node.name.startsWith('SetextHeading')) {
        contentTo = doc.lineAt(node.from).to;
      } else if (node.name === 'Task') {
        const marker = node.node.getChild('TaskMarker');
        if (marker) contentFrom = marker.to;
      }
      while (contentFrom < contentTo && /\s/.test(doc.sliceString(contentFrom, contentFrom + 1))) contentFrom += 1;
      while (contentTo > contentFrom && /\s/.test(doc.sliceString(contentTo - 1, contentTo))) contentTo -= 1;
      if (contentFrom <= contentTo) blockList.push({ name: node.name, from: node.from, to: node.to, contentFrom, contentTo });
      return false;
    },
  });
  return blockList;
}

// the things in a line with a frame and a content (styles, links, escapes)
// a range touches: [{ name, style, from, to, contentFrom, contentTo, partList, link }]
export function inlineRunListGet(state, from, to) {
  const config = liveConfigGet(state);
  return frameThingListGet(state, from, to)
    .filter((thing) => thing.kind.layer === 'inline' && thing.contentFrom !== undefined && thing.to >= from && thing.from <= to)
    .map((thing) => ({
      name: thing.name,
      style: thing.kind.style ? thing.kind.style.name : '',
      from: thing.from,
      to: thing.to,
      contentFrom: thing.contentFrom,
      contentTo: thing.contentTo,
      partList: thing.partList,
      link: thing.kind.link ? thing.kind.link(thing, { doc: state.doc, config }) : undefined,
    }));
}

const CODE_STYLE_NAME = 'codeInline';

// whether every letter of some ranges lies in a run of a style
function styleCoverIs(state, styleName, rangeList, runList) {
  const intervalList = runList.filter((run) => run.style === styleName).map((run) => [run.contentFrom, run.contentTo]);
  for (const [from, to] of rangeList) {
    const text = state.doc.sliceString(from, to);
    for (let index = 0; index < text.length; index += 1) {
      if (/\s/.test(text[index])) continue;
      const pos = from + index;
      if (!intervalList.some(([a, b]) => a <= pos && pos < b)) return false;
    }
  }
  return rangeList.some(([from, to]) => to > from);
}

// a range grown over the runs it cuts, so that what is written around it nests
function rangeGrow(range, runList) {
  let [from, to] = range;
  for (let round = 0; round < 8; round += 1) {
    let isGrown = false;
    for (const run of runList) {
      const isInside = run.contentFrom <= from && to <= run.contentTo;
      const isHolding = from <= run.from && run.to <= to;
      const isApart = run.to <= from || run.from >= to;
      if (isInside || isHolding || isApart) continue;
      from = Math.min(from, run.from);
      to = Math.max(to, run.to);
      isGrown = true;
    }
    if (!isGrown) break;
  }
  return [from, to];
}

// the marks written around a text in a style
function styleMarkPairGet(style, text) {
  if (Array.isArray(style.mark)) return style.mark;
  if (style.name !== CODE_STYLE_NAME) return [style.mark, style.mark];
  let lengthMax = 0;
  for (const match of text.matchAll(/`+/g)) lengthMax = Math.max(lengthMax, match[0].length);
  const fence = '`'.repeat(lengthMax + 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return [fence + pad, pad + fence];
}

const spaceIs = (state, pos) => /\s/.test(state.doc.sliceString(pos, pos + 1));

// the changes that give a style to some ranges
function styleApplySpecList(state, style, rangeList, runList) {
  const specList = [];
  for (const range of rangeList) {
    // styles do not apply inside code
    if (style.name !== CODE_STYLE_NAME && runList.some((run) => run.style === CODE_STYLE_NAME && run.contentFrom <= range[0] && range[1] <= run.contentTo)) continue;
    let [from, to] = rangeGrow(range, runList);
    while (from < to && spaceIs(state, from)) from += 1;
    while (to > from && spaceIs(state, to - 1)) to -= 1;
    if (to <= from) continue;
    // runs of the same style inside are joined into the new one
    for (const run of runList) {
      if (run.style !== style.name || run.from < from || run.to > to) continue;
      for (const [partFrom, partTo] of run.partList) specList.push({ from: partFrom, to: partTo });
    }
    const [open, close] = styleMarkPairGet(style, state.doc.sliceString(from, to));
    specList.push({ from, insert: open }, { from: to, insert: close });
  }
  return specList;
}

// the changes that take a style away from some ranges: a run of the style
// the range cuts is cut in two, its marks written anew in the style's own
function styleRemoveSpecList(state, style, rangeList, runList) {
  const specList = [];
  for (const run of runList) {
    if (run.style !== style.name) continue;
    for (const [from, to] of rangeList) {
      const cutFrom = Math.max(from, run.contentFrom);
      const cutTo = Math.min(to, run.contentTo);
      if (cutTo < cutFrom || (cutTo === cutFrom && from !== to)) continue;
      const [openPart, closePart] = [run.partList[0], run.partList[run.partList.length - 1]];
      // the marks written at a cut stand on letters, not spaces (a closing
      // "**" after a space closes nothing), and never inside a run nested in
      // this one: the cut takes that run in whole, so the marks still nest
      // ("**a *b* c**" without bold from "a" to inside "b" is "a *b* **c**")
      let markLeft = cutFrom;
      let markRight = cutTo;
      for (let round = 0; round < 8; round += 1) {
        let isMoved = false;
        while (markLeft > run.contentFrom && spaceIs(state, markLeft - 1)) {
          markLeft -= 1;
          isMoved = true;
        }
        while (markRight < run.contentTo && spaceIs(state, markRight)) {
          markRight += 1;
          isMoved = true;
        }
        for (const inner of runList) {
          if (inner === run || inner.from < run.contentFrom || inner.to > run.contentTo) continue;
          if (inner.from < markLeft && markLeft < inner.to) {
            markLeft = inner.from;
            isMoved = true;
          }
          if (inner.from < markRight && markRight < inner.to) {
            markRight = inner.to;
            isMoved = true;
          }
        }
        if (!isMoved) break;
      }
      const isLeftKept = markLeft > run.contentFrom;
      const isRightKept = markRight < run.contentTo;
      // a run cut in two gets marks the two halves agree on: the style's own
      // (an "_" cannot close inside a word), code its own fences
      const [open, close] = style.name === CODE_STYLE_NAME
        ? [state.doc.sliceString(openPart[0], openPart[1]), state.doc.sliceString(closePart[0], closePart[1])]
        : styleMarkPairGet(style, '');
      if (!isLeftKept && !isRightKept) {
        specList.push({ from: openPart[0], to: openPart[1] }, { from: closePart[0], to: closePart[1] });
      } else if (!isLeftKept) {
        specList.push({ from: openPart[0], to: openPart[1] }, { from: markRight, insert: open });
        if (style.name !== CODE_STYLE_NAME) specList.push({ from: closePart[0], to: closePart[1], insert: close });
      } else if (!isRightKept) {
        specList.push({ from: closePart[0], to: closePart[1] }, { from: markLeft, insert: close });
        if (style.name !== CODE_STYLE_NAME) specList.push({ from: openPart[0], to: openPart[1], insert: open });
      } else {
        specList.push({ from: markLeft, insert: close }, { from: markRight, insert: open });
        if (style.name !== CODE_STYLE_NAME) {
          specList.push({ from: openPart[0], to: openPart[1], insert: open }, { from: closePart[0], to: closePart[1], insert: close });
        }
      }
      break;
    }
  }
  return specList;
}

// the text ranges of a range: its parts lying in text blocks
function textRangeListGet(state, from, to) {
  return textBlockListGet(state, from, to)
    .map((block) => [Math.max(from, block.contentFrom), Math.min(to, block.contentTo)])
    .filter(([a, b]) => b >= a);
}

// the change that toggles a style over a range of a state, or null:
// given where any letter lacks it, else taken away
export function styleToggleChangeGet(state, styleName, from, to) {
  const style = styleListGet(liveConfigGet(state)).find((item) => item.name === styleName);
  if (!style) return null;
  const rangeList = textRangeListGet(state, from, to).filter(([a, b]) => b > a);
  if (rangeList.length === 0) return null;
  const runList = inlineRunListGet(state, Math.min(...rangeList.map((range) => range[0])), Math.max(...rangeList.map((range) => range[1])));
  const isCovered = styleCoverIs(state, styleName, rangeList, runList);
  const specList = isCovered
    ? styleRemoveSpecList(state, style, rangeList, runList)
    : styleApplySpecList(state, style, rangeList, runList);
  if (specList.length === 0) return null;
  return state.changes(specList);
}

// ---- what is typed next ----

const pendingToggle = StateEffect.define();
const pendingClear = StateEffect.define();

// the styles toggled for what is typed next at a position: { pos, nameList }
export const stylePendingField = StateField.define({
  create: () => null,
  update(value, transaction) {
    let valueNext = value;
    let isSet = false;
    for (const effect of transaction.effects) {
      if (effect.is(pendingClear)) {
        valueNext = null;
        isSet = true;
      }
      if (effect.is(pendingToggle)) {
        isSet = true;
        const { pos, name } = effect.value;
        const nameList = valueNext && valueNext.pos === pos ? valueNext.nameList : [];
        const nameListNext = nameList.includes(name) ? nameList.filter((item) => item !== name) : [...nameList, name];
        valueNext = nameListNext.length > 0 ? { pos, nameList: nameListNext } : null;
      }
    }
    if (!valueNext) return null;
    if (!isSet && (transaction.docChanged || transaction.newSelection.main.head !== value.pos || !transaction.newSelection.main.empty)) return null;
    return valueNext;
  },
});

// the marks of a style that an edge of a word must hold (a star, an
// underscore, a tilde, an equal sign): a space before a closing one closes nothing
const flankMarkIs = (text) => /^[*_~=]+$/.test(text);

// the runs of styles whose closing marks stand one after the other from a
// position on (the caret at the end of bold text stands before them):
// { runList, to } (to: where the last of those marks ends)
export function runCloseChainAt(state, pos) {
  const runList = inlineRunListGet(state, pos, pos).filter((run) => run.style && run.partList.length > 1);
  const chain = [];
  let at = pos;
  for (let round = 0; round < 8; round += 1) {
    const run = runList.find((one) => !chain.includes(one) && one.contentTo <= at && one.partList[one.partList.length - 1][0] === at);
    if (!run) break;
    chain.push(run);
    at = run.partList[run.partList.length - 1][1];
  }
  return { runList: chain, to: at };
}

// a space typed at the end of styled text: written after its closing marks,
// the styles pending there for what is typed next. { changes, selection,
// nameList }, or null where it is no such place
export function runEndSpaceSpecGet(state, pos, text) {
  if (!/^[ \t]+$/.test(text)) return null;
  const { runList, to } = runCloseChainAt(state, pos);
  if (runList.length === 0) return null;
  const isFlank = runList.every((run) => {
    const [markFrom, markTo] = run.partList[run.partList.length - 1];
    return flankMarkIs(state.doc.sliceString(markFrom, markTo));
  });
  if (!isFlank) return null;
  return { changes: { from: to, insert: text }, selection: { anchor: to + text.length }, nameList: runList.map((run) => run.style) };
}

// text typed where the styles of a run just before it are pending, only spaces
// between: the closing marks of the run go after the text, so the run takes the
// spaces and the text ("**bold** " then "x": "**bold x**"). { changes, selection },
// or null
export function pendingJoinSpecGet(state, pos, text, nameList) {
  const line = state.doc.lineAt(pos);
  let end = pos;
  while (end > line.from && /[ \t]/.test(state.doc.sliceString(end - 1, end))) end -= 1;
  // the runs ending at the end of the spaces, or inside the marks closing there
  const runList = inlineRunListGet(state, Math.max(line.from, end - 16), end).filter((run) => run.style && run.partList.length > 1);
  // the closing marks ending at the end of the spaces, back to the first of them
  const chain = [];
  let at = end;
  for (let round = 0; round < 8; round += 1) {
    const run = runList.find((one) => !chain.includes(one) && one.partList[one.partList.length - 1][1] === at);
    if (!run) break;
    chain.push(run);
    at = run.partList[run.partList.length - 1][0];
  }
  const nameSet = new Set(chain.map((run) => run.style));
  if (chain.length === 0 || nameSet.size !== nameList.length || !nameList.every((name) => nameSet.has(name))) return null;
  const marks = state.doc.sliceString(at, end);
  return {
    changes: [{ from: at, to: end }, { from: pos, insert: text + marks }],
    selection: { anchor: pos - marks.length + text.length },
  };
}

// text typed right against the marks of styles, outside them, that would
// stop them being marks: Markdown reads "**2/**2" as text, since a closing
// "**" after a "/" closes only before a space or a mark, and "x**(a)**" the
// same at the opening. Such text is typed inside the run instead, where the
// marks stay marks ("**2/2**"). { changes, selection }, or null where the
// marks hold
export function markEdgeSpecGet(state, pos, text) {
  if (text === '' || /^\s/.test(text)) return null;
  const line = state.doc.lineAt(pos);
  const runList = inlineRunListGet(state, Math.max(line.from, pos - 16), Math.min(line.to, pos + 16)).filter((run) => run.style && run.partList.length > 1);
  // the closing marks ending at the position, back to the first of them
  const closeList = [];
  let closeAt = pos;
  for (let round = 0; round < 8; round += 1) {
    const run = runList.find((one) => !closeList.includes(one) && one.partList[one.partList.length - 1][1] === closeAt);
    if (!run) break;
    closeList.push(run);
    closeAt = run.partList[run.partList.length - 1][0];
  }
  // the opening marks starting at the position, on to the last of them
  const openList = [];
  let openAt = pos;
  for (let round = 0; round < 8; round += 1) {
    const run = runList.find((one) => !openList.includes(one) && one.partList[0][0] === openAt);
    if (!run) break;
    openList.push(run);
    openAt = run.partList[0][1];
  }
  // a mark typed beside the same mark, as the second "*" closing "**bold**":
  // the same text inside and outside, so it stays where it is typed, the
  // caret after it
  const isSameText = (from, to) => { const marks = state.doc.sliceString(from, to); return marks + text === text + marks; };
  if (closeList.length > 0 && isSameText(closeAt, pos)) return null;
  if (closeList.length === 0 && (openList.length === 0 || isSameText(pos, openAt))) return null;
  const next = state.update({ changes: { from: pos, insert: text }, filter: false }).state;
  const lineNext = next.doc.lineAt(pos);
  const runNextList = inlineRunListGet(next, lineNext.from, lineNext.to);
  // the backquote that closes code begun before them ("`__init__" then "`"): they are words of the code
  // now, as written, and it stays where it was typed
  const codeNext = runNextList.find((one) => one.style === CODE_STYLE_NAME && one.to === pos + text.length);
  if (codeNext && closeList.length > 0 && closeList.every((run) => codeNext.from < run.from)) return null;
  const isKept = (run, shift) => runNextList.some((one) => one.style === run.style && one.contentFrom === run.contentFrom + shift && one.contentTo === run.contentTo + shift);
  if (closeList.length > 0 && !closeList.every((run) => isKept(run, 0))) {
    return { changes: { from: closeAt, insert: text }, selection: { anchor: closeAt + text.length } };
  }
  if (openList.length > 0 && !openList.every((run) => isKept(run, text.length))) {
    return { changes: { from: openAt, insert: text }, selection: { anchor: openAt + text.length } };
  }
  return null;
}

// text typed right against the marks of styles: inside the run, where it
// would stop the marks being marks
const markEdgeHandler = EditorView.inputHandler.of((view, from, to, text) => {
  if (from !== to || view.state.readOnly) return false;
  const pending = view.state.field(stylePendingField, false);
  if (pending && pending.pos === from) return false;
  const spec = markEdgeSpecGet(view.state, from, text);
  if (!spec) return false;
  view.dispatch({ ...spec, userEvent: 'input.type', scrollIntoView: true, filter: false });
  return true;
});

// a space typed at the end of styled text: after its marks, the styles pending
const runEndSpaceHandler = EditorView.inputHandler.of((view, from, to, text) => {
  if (from !== to || view.state.readOnly) return false;
  const pending = view.state.field(stylePendingField, false);
  if (pending && pending.pos === from) return false;
  const spec = runEndSpaceSpecGet(view.state, from, text);
  if (!spec) return false;
  const pos = spec.selection.anchor;
  view.dispatch({
    changes: spec.changes,
    selection: spec.selection,
    effects: spec.nameList.map((name) => pendingToggle.of({ pos, name })),
    userEvent: 'input.type',
    scrollIntoView: true,
    filter: false,
  });
  return true;
});

// text typed where styles are pending: typed, then each pending style toggled over it
const pendingInputHandler = EditorView.inputHandler.of((view, from, to, text) => {
  const pending = view.state.field(stylePendingField, false);
  if (!pending || from !== to || from !== pending.pos || text === '') return false;
  // spaces take no style: they are typed, and the styles wait for the first letter
  if (/^\s+$/.test(text)) {
    const pos = from + text.length;
    view.dispatch({
      changes: { from, insert: text },
      selection: { anchor: pos },
      effects: [pendingClear.of(null), ...pending.nameList.map((name) => pendingToggle.of({ pos, name }))],
      userEvent: 'input.type',
    });
    return true;
  }
  // the styles of the run just before, only spaces between: the run goes on
  const join = pendingJoinSpecGet(view.state, from, text, pending.nameList);
  if (join) {
    view.dispatch({ ...join, effects: pendingClear.of(null), userEvent: 'input.type', scrollIntoView: true, filter: false });
    return true;
  }
  let stateNow = view.state;
  let changesAll = stateNow.changes({ from, insert: text });
  stateNow = stateNow.update({ changes: changesAll, filter: false }).state;
  let range = [from, from + text.length];
  for (const name of pending.nameList) {
    const changes = styleToggleChangeGet(stateNow, name, range[0], range[1]);
    if (!changes) continue;
    stateNow = stateNow.update({ changes, filter: false }).state;
    range = [changes.mapPos(range[0], 1), changes.mapPos(range[1], -1)];
    changesAll = changesAll.compose(changes);
  }
  view.dispatch({
    changes: changesAll,
    selection: { anchor: range[1] },
    effects: pendingClear.of(null),
    userEvent: 'input.type',
    scrollIntoView: true,
    filter: false,
  });
  return true;
});

// ---- the commands ----

// a style toggled where the selection is (see the top of this file)
export function styleToggle(view, styleName) {
  const { state } = view;
  if (state.readOnly) return false;
  const range = state.selection.main;
  let from = range.from;
  let to = range.to;
  if (range.empty) {
    const word = state.wordAt(range.head);
    if (!word || word.from >= range.head || word.to <= range.head) {
      if (textBlockListGet(state, range.head, range.head).length === 0) return false;
      view.dispatch({ effects: pendingToggle.of({ pos: range.head, name: styleName }) });
      return true;
    }
    from = word.from;
    to = word.to;
  }
  // the words of a link take no style of their own
  if (linkOver(state, from, to)) return true;
  const changes = styleToggleChangeGet(state, styleName, from, to);
  if (!changes) return true;
  const isForward = range.anchor <= range.head;
  const anchor = changes.mapPos(range.anchor, isForward ? 1 : -1);
  const head = changes.mapPos(range.head, isForward ? -1 : 1);
  view.dispatch({ changes, selection: EditorSelection.range(anchor, head), userEvent: 'input.style', filter: false, scrollIntoView: true });
  return true;
}

// the link whose text holds a position, or undefined:
// { from, to, contentFrom, contentTo, partList, link: { href, hrefFrom, hrefTo, linkKind } }
export function linkAt(state, pos) {
  return inlineRunListGet(state, pos, pos)
    .filter((run) => run.link && run.contentFrom <= pos && pos <= run.contentTo)
    .sort((a, b) => (a.to - a.from) - (b.to - b.from))[0];
}

// the link that holds a whole range
function linkOver(state, from, to) {
  const run = linkAt(state, from);
  return run && run.contentTo >= to ? run : undefined;
}

function hrefWrite(href) {
  const text = String(href ?? '').trim();
  return /[\s()<>]/.test(text) ? `<${text.replace(/[<>]/g, encodeURIComponent)}>` : text;
}

// the address of the link at the caret set; an empty one takes the link away
export function linkHrefSet(view, href) {
  const { state } = view;
  const run = linkAt(state, state.selection.main.head);
  if (!run || state.readOnly) return false;
  if (String(href ?? '').trim() === '') return linkRemove(view);
  const { hrefFrom, hrefTo, linkKind } = run.link;
  const insert = linkKind === 'link' ? hrefWrite(href) : String(href).trim();
  view.dispatch({ changes: { from: hrefFrom, to: hrefTo, insert }, userEvent: 'input.link', filter: false });
  return true;
}

// the link at the caret taken away; its text stays
export function linkRemove(view) {
  const { state } = view;
  const run = linkAt(state, state.selection.main.head);
  if (!run || state.readOnly) return false;
  const changes = state.changes(run.partList.map(([from, to]) => ({ from, to })));
  view.dispatch({ changes, selection: state.selection.map(changes), userEvent: 'input.link', filter: false });
  return true;
}

// the selection made a link to an address
export function linkApply(view, href) {
  const { state } = view;
  const range = state.selection.main;
  if (range.empty || state.readOnly || String(href ?? '').trim() === '') return false;
  const rangeList = textRangeListGet(state, range.from, range.to).filter(([a, b]) => b > a);
  if (rangeList.length === 0) return false;
  const runList = inlineRunListGet(state, range.from, range.to);
  const specList = [];
  for (const rangeOne of rangeList) {
    let [from, to] = rangeGrow(rangeOne, runList);
    while (from < to && spaceIs(state, from)) from += 1;
    while (to > from && spaceIs(state, to - 1)) to -= 1;
    if (to <= from) continue;
    for (const run of runList) {
      if (!run.link || run.from < from || run.to > to) continue;
      for (const [partFrom, partTo] of run.partList) specList.push({ from: partFrom, to: partTo });
    }
    specList.push({ from, insert: '[' }, { from: to, insert: `](${hrefWrite(href)})` });
  }
  if (specList.length === 0) return false;
  const changes = state.changes(specList);
  view.dispatch({ changes, selection: EditorSelection.range(changes.mapPos(range.from, 1), changes.mapPos(range.to, -1)), userEvent: 'input.link', filter: false });
  return true;
}

// the ATX heading of the line of a position: { level, markFrom, markTo, contentFrom }, or undefined
export function headingAt(state, pos) {
  const line = state.doc.lineAt(pos);
  let found;
  treeGet(state).iterate({
    from: line.from,
    to: line.from,
    enter(node) {
      if (found) return false;
      if (!/^ATXHeading[1-6]$/.test(node.name) || state.doc.lineAt(node.from).number !== line.number) return undefined;
      const mark = node.node.getChild('HeaderMark');
      if (!mark) return false;
      let contentFrom = mark.to;
      while (contentFrom < line.to && state.doc.sliceString(contentFrom, contentFrom + 1) === ' ') contentFrom += 1;
      found = { level: Number(node.name.slice(-1)), markFrom: mark.from, markTo: mark.to, contentFrom };
      return false;
    },
  });
  return found;
}

// Backspace at the start of the text of a heading, an empty line on the page
// right above it: that line goes, and the heading stays a heading (Markdown
// needs no empty line before one). Without one, Backspace there makes the
// heading a paragraph (its marks are removable, kind-block.js). An empty line
// that is no line on the page (the one that ends a list, the one a table
// takes) is left to that
export function headingBackspaceChangeGet(state) {
  const range = state.selection.main;
  if (!range.empty || state.selection.ranges.length > 1 || state.readOnly) return null;
  const heading = headingAt(state, range.head);
  const line = state.doc.lineAt(range.head);
  if (!heading || range.head !== heading.contentFrom || heading.markFrom !== line.from || line.number < 2) return null;
  const lineAbove = state.doc.line(line.number - 1);
  if (lineAbove.text.trim() !== '') return null;
  const block = state.field(liveBlockField, false);
  const isHidden = (block?.seamList || []).some((seam) => seam.from <= Math.max(0, lineAbove.from - 1) && seam.to >= lineAbove.to)
    || liveUnitListGet(state).some((unit) => unit.from < lineAbove.from && unit.to >= lineAbove.to);
  if (isHidden) return null;
  const changes = state.changes({ from: lineAbove.from, to: line.from });
  return { changes, selection: { anchor: changes.mapPos(range.head, 1) } };
}

// Enter at the start of the text of a heading: an empty line above it, the
// heading moved down as it is, the caret still at the start of its text.
// Enter in its text cuts it in two (the part after it a paragraph); at its
// end, a line under it; in an empty heading, as at its end
export function headingEnterChangeGet(state) {
  const range = state.selection.main;
  if (!range.empty || state.selection.ranges.length > 1 || state.readOnly) return null;
  const heading = headingAt(state, range.head);
  const line = state.doc.lineAt(range.head);
  if (!heading || range.head !== heading.contentFrom || heading.markFrom !== line.from || heading.contentFrom >= line.to) return null;
  const changes = state.changes({ from: line.from, insert: '\n' });
  return { changes, selection: { anchor: changes.mapPos(range.head, 1) } };
}

function headingEnter(view) {
  const spec = headingEnterChangeGet(view.state);
  if (!spec) return false;
  view.dispatch({ ...spec, userEvent: 'input', filter: false, scrollIntoView: true });
  return true;
}

function headingBackspace(view) {
  const spec = headingBackspaceChangeGet(view.state);
  if (!spec) return false;
  view.dispatch({ ...spec, userEvent: 'delete.backward', filter: false, scrollIntoView: true });
  return true;
}

// the heading at the caret given another level; 0 makes it a paragraph
export function headingLevelSet(view, level) {
  const { state } = view;
  const heading = headingAt(state, state.selection.main.head);
  if (!heading || state.readOnly) return false;
  const changes = level > 0
    ? state.changes({ from: heading.markFrom, to: heading.markTo, insert: '#'.repeat(Math.min(6, level)) })
    : state.changes({ from: heading.markFrom, to: heading.contentFrom });
  view.dispatch({ changes, selection: state.selection.map(changes, 1), userEvent: 'input.heading', filter: false });
  return true;
}

// ---- the bar ----

const linkEditOpen = StateEffect.define();

// how many times the field of the address was asked for (Mod-k): the bar
// opens its field when the number changes
export const linkEditField = StateField.define({
  create: () => 0,
  update(value, transaction) {
    let valueNext = value;
    for (const effect of transaction.effects) if (effect.is(linkEditOpen)) valueNext += 1;
    return valueNext;
  },
});

export function linkEditAsk(view) {
  const { state } = view;
  if (state.readOnly) return false;
  const range = state.selection.main;
  if (range.empty && !linkAt(state, range.head)) return false;
  view.dispatch({ effects: linkEditOpen.of(null) });
  return true;
}

// what the style bar shows for a state, or null when it shows nothing:
//   { from, to          what it stands over
//     styleList: [{ name, label, key, icon, isOn, isDisabled }]
//     link: { href, linkKind } | null, isLinkable, heading: { level } | null,
//     linkEditCount }
export function styleBarViewGet(state) {
  const config = liveConfigGet(state);
  const modeDef = config.modeByName[docPropGet(state).mode];
  if (state.readOnly || !modeDef || modeDef.isReadOnly || modeDef.isDrawn === false) return null;
  const range = state.selection.main;
  const blockList = textBlockListGet(state, range.from, range.to);
  if (blockList.length === 0) return null;
  const runList = inlineRunListGet(state, range.from, range.to);
  const styleList = styleListGet(config);
  const pending = state.field(stylePendingField, false);
  const heading = headingAt(state, range.head);
  const runCodeAt = (pos) => runList.find((run) => run.style === CODE_STYLE_NAME && run.contentFrom <= pos && pos <= run.contentTo);
  let from;
  let to;
  let link = null;
  let styleViewList;
  if (range.empty) {
    const pos = range.head;
    const runAtList = runList.filter((run) => run.contentFrom <= pos && pos <= run.contentTo && run.contentTo > run.contentFrom);
    const pendingList = pending && pending.pos === pos ? pending.nameList : [];
    if (runAtList.length === 0 && pendingList.length === 0 && !heading) return null;
    const isInCode = Boolean(runCodeAt(pos));
    styleViewList = styleList.map((style) => ({
      name: style.name, label: style.label, key: style.key, icon: style.icon,
      isOn: runAtList.some((run) => run.style === style.name) !== pendingList.includes(style.name),
      isDisabled: isInCode && style.name !== CODE_STYLE_NAME,
    }));
    const runInner = [...runAtList].sort((a, b) => (a.to - a.from) - (b.to - b.from))[0];
    const linkRun = linkAt(state, pos);
    if (linkRun) link = { href: linkRun.link.href, linkKind: linkRun.link.linkKind, from: linkRun.from };
    from = runInner ? runInner.from : heading ? heading.contentFrom : pos;
    to = runInner ? runInner.to : heading ? state.doc.lineAt(pos).to : pos;
  } else {
    const rangeList = textRangeListGet(state, range.from, range.to).filter(([a, b]) => b > a);
    if (rangeList.length === 0) return null;
    const isInCode = rangeList.every(([a, b]) => runList.some((run) => run.style === CODE_STYLE_NAME && run.contentFrom <= a && b <= run.contentTo));
    styleViewList = styleList.map((style) => ({
      name: style.name, label: style.label, key: style.key, icon: style.icon,
      isOn: styleCoverIs(state, style.name, rangeList, runList),
      isDisabled: isInCode && style.name !== CODE_STYLE_NAME,
    }));
    const linkRun = linkAt(state, range.from);
    if (linkRun && linkRun.contentTo >= range.to) link = { href: linkRun.link.href, linkKind: linkRun.link.linkKind, from: linkRun.from };
    from = range.from;
    to = range.to;
  }
  return {
    from,
    to,
    // in a link there is its address alone: its words take no style
    styleList: link ? [] : styleViewList,
    link,
    isLinkable: !link && !range.empty,
    heading: heading && state.doc.lineAt(heading.markFrom).number === state.doc.lineAt(range.from).number ? { level: heading.level } : null,
    linkEditCount: state.field(linkEditField, false) || 0,
  };
}

// the keys of the styles a config declares, and Mod-k for a link. a key the
// editor takes goes no further: a page around it may have the same key (Mod-k
// opens the search of a documentation site), and it would act too
function styleKeymapBuild() {
  return Prec.high(keymap.of([
    { key: 'Mod-k', run: linkEditAsk, stopPropagation: true },
    {
      any(view, event) {
        if (!(event.metaKey || event.ctrlKey) || event.altKey) return false;
        const styleList = styleListGet(liveConfigGet(view.state));
        const keyText = `${event.shiftKey ? 'Shift-' : ''}${event.key.length === 1 ? event.key.toLowerCase() : event.key}`;
        const style = styleList.find((item) => item.key && item.key.replace(/^Mod-/, '') === keyText);
        if (!style) return false;
        event.preventDefault();
        event.stopPropagation();
        return styleToggle(view, style.name);
      },
    },
  ]));
}

// before the keys of hidden text (core/caret.js), which take the marks of
// the heading away, and the editor's own Enter, which would cut them off
const headingKeymap = Prec.highest(keymap.of([
  { key: 'Backspace', run: headingBackspace },
  { key: 'Enter', run: headingEnter },
]));

export const styleExtension = [stylePendingField, linkEditField, pendingInputHandler, runEndSpaceHandler, markEdgeHandler, styleKeymapBuild(), headingKeymap];

