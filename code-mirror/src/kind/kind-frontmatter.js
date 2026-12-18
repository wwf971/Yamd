// The kind of frontmatter: the block of properties a document starts with
// (syntax/syntax-frontmatter.js). Design: code-mirror/doc/kind.md#frontmatter
//
// Drawn as the document's own lines, like a code block: a name and its value
// a line, on a ground of their own, the two lines of hyphens never shown. So
// a property is typed where it stands, and nothing moves when the caret comes.
// The two lines of hyphens are its frame: kept whole, and taken away only
// with the whole block.
//
//   edit      its lines, typed in place; a caption at its top right
//   view      the same, not typed in; or not there at all (the config says
//             frontmatterView: 'hidden': a host that shows the properties of
//             a document in a place of its own)
//   source    the text as written
//
// A block with no line between its two lines of hyphens is drawn as written,
// dimmed: there is no line to type in yet.

import { keymap } from '@codemirror/view';
import { Prec } from '@codemirror/state';
import { kindDefine, part, KIND_LAYER_BLOCK, REVEAL_NEVER } from '../core/kind.js';
import { liveConfigGet } from '../core/config.js';
import { docPropGet } from '../core/doc-prop.js';
import { frontmatterDocIs } from '../syntax/syntax-frontmatter.js';
import { hiddenWidgetGet } from './kind-block.js';
import { blockPartBuild, CLASS_SYNTAX } from './kind-util.js';

export const FRONTMATTER_VIEW_BLOCK = 'block';
export const FRONTMATTER_VIEW_HIDDEN = 'hidden';

const SYNTAX_NAME = 'frontmatter';

// a line of properties read for its drawing: where its name stands
//   "  title: x"  -> { nameFrom: 2, nameTo: 8 }   (the colon with it)
//   "  - item"    -> { dashFrom: 2, dashTo: 3 }
function lineRead(text) {
  const indent = /^[ \t]*/.exec(text)[0].length;
  const rest = text.slice(indent);
  if (rest === '-' || rest.startsWith('- ')) return { dashFrom: indent, dashTo: indent + 1 };
  const match = /^(?:[^\s:#\-][^:]*?|"[^"]*"|'[^']*')[ \t]*:(?=[ \t]|$)/.exec(rest);
  return match ? { nameFrom: indent, nameTo: indent + match[0].length } : {};
}

function captionWidgetGet() {
  return {
    type: 'frontmatterCaption',
    key: '',
    className: 'lv-fm-caption',
    isEventOwn: false,
    domBuild(el) {
      el.textContent = 'Properties';
    },
  };
}

export const kindFrontmatter = kindDefine({
  name: 'frontmatter',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['Frontmatter'],
  reveal: REVEAL_NEVER,
  read(node, context) {
    const { doc } = context;
    const markList = node.node.getChildren('FrontmatterMark');
    if (markList.length < 2) return undefined;
    const lineOpen = doc.lineAt(node.from);
    const lineClose = doc.lineAt(markList[1].from);
    const hasContent = lineClose.number > lineOpen.number + 1;
    return {
      openFrom: lineOpen.from,
      openTo: lineOpen.to,
      closeFrom: lineClose.from,
      closeTo: lineClose.to,
      hasContent,
      // the lines between the two lines of hyphens
      contentFrom: hasContent ? doc.line(lineOpen.number + 1).from : lineOpen.to,
      contentTo: hasContent ? doc.line(lineClose.number - 1).to : lineOpen.to,
    };
  },
  // the two lines of hyphens, each with the line break that sets it apart from the properties
  frame(thing, context) {
    const { data } = thing;
    if (!data.hasContent) return undefined;
    const closeTo = data.closeTo < context.doc.length ? data.closeTo + 1 : data.closeTo;
    return { partList: [[data.openFrom, data.contentFrom], [data.contentTo, closeTo]], contentFrom: data.contentFrom, contentTo: data.contentTo, isEmptyKept: true };
  },
  draw(thing, context) {
    const { data } = thing;
    const { doc } = context;
    if (context.modeDef.isReadOnly && context.config.frontmatterView === FRONTMATTER_VIEW_HIDDEN) {
      return { partList: [blockPartBuild(context, data.openFrom, data.closeTo, hiddenWidgetGet()).part], isChildSkipped: true };
    }
    if (!data.hasContent) {
      return {
        partList: [
          part.line(data.openFrom, data.closeTo, { class: 'lv-fm-line lv-fm-bare' }),
          part.mark(data.openFrom, data.openTo, { class: CLASS_SYNTAX }),
          part.mark(data.closeFrom, data.closeTo, { class: CLASS_SYNTAX }),
        ],
        isChildSkipped: true,
      };
    }
    // the first property is drawn on the line of the opening hyphens, which
    // go with their line break; the closing ones the same way
    const lineFirst = doc.lineAt(data.contentFrom);
    const lineLast = doc.lineAt(data.contentTo);
    const partList = [
      part.line(data.openFrom, data.closeTo, { class: 'lv-fm-line' }),
      part.line(data.openFrom, data.openFrom, { class: 'lv-fm-first' }),
      part.line(lineLast.number === lineFirst.number ? data.openFrom : lineLast.from, lineLast.number === lineFirst.number ? data.openFrom : lineLast.from, { class: 'lv-fm-last' }),
      part.hide(data.openFrom, data.contentFrom, { caret: 'after' }),
      part.hide(data.contentTo, data.closeTo, { isEndStop: true }),
      // a unit drawn as lines: the end of its closing line is the place after it (core/unit.js)
      part.unit(data.openFrom, data.closeTo, { type: 'frontmatter' }),
      part.widget(data.openFrom, data.openFrom, captionWidgetGet(), { side: -1 }),
    ];
    for (let number = lineFirst.number; number <= lineLast.number; number += 1) {
      const line = doc.line(number);
      const read = lineRead(line.text);
      if (read.nameTo !== undefined) partList.push(part.mark(line.from + read.nameFrom, line.from + read.nameTo, { class: 'lv-fm-name' }));
      else if (read.dashTo !== undefined) partList.push(part.mark(line.from + read.dashFrom, line.from + read.dashTo, { class: 'lv-fm-dash' }));
    }
    return { partList, isChildSkipped: true };
  },
});

// Enter at the end of a first line of three hyphens: a block of properties
// made whole at once, the caret on its empty line, as "```" makes a code
// block whole. So the two lines of hyphens are never typed apart, the first
// one read as a rule meanwhile and the last one as a heading of the line
// above it. answers the change, or null
export function frontmatterTypedChangeGet(state) {
  const config = liveConfigGet(state);
  const prop = docPropGet(state);
  if (prop.mode === 'source' || !config.syntaxListOf(prop.format).some((syntax) => syntax.name === SYNTAX_NAME)) return null;
  const range = state.selection.main;
  const { doc } = state;
  const line = doc.line(1);
  if (!range.empty || range.head !== line.to || !/^---[ \t]*$/.test(line.text) || frontmatterDocIs(doc)) return null;
  return { changes: { from: line.to, insert: '\n\n---' }, selection: { anchor: line.to + 1 } };
}

function frontmatterEnter(view) {
  const { state } = view;
  if (state.readOnly || state.selection.ranges.length > 1) return false;
  const result = frontmatterTypedChangeGet(state);
  if (!result) return false;
  view.dispatch({ ...result, userEvent: 'input', scrollIntoView: true, filter: false });
  return true;
}

// what an editor reading frontmatter needs beside its syntax and its kind
export const frontmatterExtension = [Prec.high(keymap.of([{ key: 'Enter', run: frontmatterEnter }]))];
