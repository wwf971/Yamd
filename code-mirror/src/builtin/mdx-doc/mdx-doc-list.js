// A list element turned into an MDX panel, and back, from its right-click menu
// (menu/context-menu.js). Design: ./mdx-doc.md#a-list-element-as-a-panel
//
//   - aaa                  - ```mdx doc title="aaa"
//     - bbb                  - bbb
//       - ccc                  - ccc
//                            ```
//
// The element stays an element of its list; its text is the title of the block
// beside its bullet, all it held is the text of the block. Nothing is lost: what
// a title cannot hold (a link, a picture, a formula) stays in the block, as its
// first line. A task keeps its box and its text, the block under them.

import { ensureSyntaxTree, language, syntaxTree } from '@codemirror/language';
import { EditorSelection } from '@codemirror/state';
import { compEditOpen } from '../../comp/comp-edit.js';
import { lineTextWordsGet } from '../../comp/line-element.js';
import { liveConfigGet } from '../../core/config.js';
import { docPropGet, DOC_FORMAT_MD } from '../../core/doc-prop.js';
import { drawnIs } from '../../core/lazy-line.js';
import { columnGet, leadColumnGet, leadLengthGet } from '../../kind/column.js';
import { listItemRead } from '../../kind/kind-list.js';
import { blankLineIs } from '../../kind/kind-util.js';
import { listItemNodeAt } from '../../list/list-command.js';
import { contextMenuFacet } from '../../menu/context-menu.js';
import { MDX_DOC, MDX_DOC_EDIT_TEXT, mdxDocForm } from './mdx-doc-form.js';

const ICON_PANEL = 'M4 5h16v14H4ZM4 9.5h16M8 14h8';
const ICON_LIST = 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01';
const TITLE_SHOWN_MAX = 36;

// ---- the words of a line, for a title ----

const TEXT_BLOCK = /^(?:Paragraph|Task|ATXHeading\d|SetextHeading\d)$/;
// what a title shows as well as the text did, its styles left
const STYLE_NODE = /^(?:Emphasis|StrongEmphasis|Strikethrough|Highlight|Underline|InlineCode|Escape|HardBreak)$/;

// the words of a range of one line: { text, isWhole }. isWhole: the text says
// no more than its words (styles aside)
function wordsGet(state, tree, from, to) {
  let text = '';
  let isWhole = true;
  let at = from;
  const take = (until) => {
    if (until > at) text += state.sliceDoc(at, Math.min(until, to));
    at = Math.max(at, until);
  };
  tree.iterate({
    from,
    to,
    enter(node) {
      if (node.to <= from || node.from >= to || TEXT_BLOCK.test(node.name) || node.from < at && !STYLE_NODE.test(node.name)) return undefined;
      if (['Document', 'BulletList', 'OrderedList', 'ListItem', 'Blockquote'].includes(node.name)) return undefined;
      // a style going on in the next line has its marks in two lines
      if (node.from < from || node.to > to) isWhole = false;
      if (node.name.endsWith('Mark') || node.name === 'TaskMarker' || node.name === 'HardBreak') {
        take(node.from);
        at = Math.max(at, node.to);
        return false;
      }
      if (node.name === 'Escape') {
        take(node.from);
        at = node.from + 1;
        return false;
      }
      if (STYLE_NODE.test(node.name)) return undefined;
      // a link, a picture, a formula, a component, …: called by its words
      isWhole = false;
      take(node.from);
      text += lineTextWordsGet(state.sliceDoc(node.from, Math.min(node.to, to)));
      at = Math.max(at, node.to);
      return false;
    },
  });
  take(to);
  return { text: titleNormalize(text), isWhole };
}

// a title is one line in the info of a fence, where no back tick may stand
const titleNormalize = (text) => String(text ?? '').replace(/`/g, '\'').replace(/\s+/g, ' ').trim();
// two titles said to be the same: quotes may have been written another way
const titleKey = (text) => titleNormalize(text).replace(/"/g, '\'');

// ---- lines, in and out of an indentation ----


// a line without its first columns of indentation
function dedent(text, column) {
  const length = leadLengthGet(text);
  if (length === text.length) return '';
  return ' '.repeat(Math.max(0, columnGet(text, length) - column)) + text.slice(length);
}

const blankTrim = (lineList) => {
  let from = 0;
  let to = lineList.length;
  while (from < to && lineList[from].trim() === '') from += 1;
  while (to > from && lineList[to - 1].trim() === '') to -= 1;
  return lineList.slice(from, to);
};

// the indentation all lines share goes (four columns more are code)
function shiftLeft(lineList) {
  const shared = Math.min(...lineList.filter((text) => text !== '').map((text) => leadColumnGet(text)), Infinity);
  return shared > 0 && shared < 4 ? lineList.map((text) => dedent(text, shared)) : lineList;
}

const indentedGet = (text, indent) => text.split('\n').map((line, index) => (index === 0 || line === '' ? line : indent + line)).join('\n');

// ---- the element ----

const treeGet = (state) => ensureSyntaxTree(state, state.doc.length, 200) || syntaxTree(state);

// what a list element holds, read for both ways:
//   { item, data, childList, first, from, to, indent, isTask, block }
//   first    its first block when it is text; childList: its blocks
//   to       the end of its last line with something on it
//   indent   what a line of it starts with
//   block    the MDX block it is (beside its bullet, or all that stands under the
//            text of a task): { node, raw, props }
function elementRead(state, item) {
  const { doc } = state;
  const data = listItemRead(item, { doc });
  if (!data) return null;
  const childList = [];
  for (let node = item.firstChild; node; node = node.nextSibling) if (!node.name.endsWith('Mark')) childList.push(node);
  let lineLast = doc.lineAt(item.to);
  const lineFirst = doc.lineAt(item.from);
  while (lineLast.number > lineFirst.number && lineLast.text.trim() === '') lineLast = doc.line(lineLast.number - 1);
  const lead = doc.sliceString(lineFirst.from, data.markFrom);
  const first = childList[0] && TEXT_BLOCK.test(childList[0].name) ? childList[0] : null;
  const isTask = first?.name === 'Task';
  const blockNode = isTask ? (childList.length === 2 ? childList[1] : null) : childList[0];
  const block = blockNode?.name === 'FencedCode' ? mdxDocForm.read(blockNode, { doc, state }) : undefined;
  let isInQuote = false;
  for (let node = item.parent; node; node = node.parent) if (node.name === 'Blockquote') isInQuote = true;
  return {
    item,
    data,
    childList,
    first,
    isTask,
    isInQuote,
    from: lineFirst.from,
    to: lineLast.to,
    indent: lead.replace(/[^ \t]/g, ' ') + ' '.repeat(data.markText.length + 1),
    block: block ? { node: blockNode, ...block } : null,
  };
}

// the element as a panel: { title, raw, isWhole }. raw: the text of the block
export function elementPanelGet(state, element) {
  const { doc } = state;
  const { data, first, isTask } = element;
  const column = data.textCol;
  const linesGet = (pos) => {
    const lineList = [];
    for (let number = doc.lineAt(pos).number + 1; number <= doc.lineAt(element.to).number; number += 1) lineList.push(dedent(doc.line(number).text, column));
    return lineList;
  };
  if (isTask) return { title: '', raw: shiftLeft(blankTrim(linesGet(first.to))).join('\n'), isWhole: true };
  const lineText = doc.lineAt(data.contentFrom);
  const words = first ? wordsGet(state, treeGet(state), data.contentFrom, Math.min(first.to, lineText.to)) : { text: '', isWhole: false };
  const rest = linesGet(data.contentFrom);
  const lineList = words.isWhole ? rest : [doc.sliceString(data.contentFrom, lineText.to), ...rest];
  return { title: words.text, raw: shiftLeft(blankTrim(lineList)).join('\n'), isWhole: words.isWhole };
}

// the change that turns an element into a panel: { changes, selection, blockFrom, raw }
export function elementToPanelGet(state, element) {
  const { title, raw } = elementPanelGet(state, element);
  const format = docPropGet(state).format === DOC_FORMAT_MD ? { format: 'md' } : {};
  const text = indentedGet(mdxDocForm.write({ raw, props: { title: title || undefined, ...format } }), element.indent);
  const from = element.isTask ? element.first.to : element.data.markTo;
  const before = element.isTask ? `\n${element.indent}` : ' ';
  const blockFrom = from + before.length;
  return { changes: { from, to: element.to, insert: before + text }, selection: EditorSelection.cursor(blockFrom + text.length), blockFrom, raw };
}

// ---- and back ----

// a line that starts a block of its own right under a paragraph
const BLOCK_START = /^ {0,3}(?:[-+*][ \t]|1[.)][ \t]|#{1,6}(?:[ \t]|$)|>|`{3}|~{3}|<[A-Za-z])/;

const LIST_START = /^ {0,3}(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)/;

// plain words written so that they are read as plain words
function wordsWrite(state, text) {
  let isPlain = true;
  state.facet(language)?.parser.parse(text).iterate({ enter(node) { if (!['Document', 'Paragraph'].includes(node.name)) isPlain = false; } });
  return isPlain ? text : text.replace(/[\\`*_[\]<>{}$~=|#]/g, '\\$&').replace(/^([-+]|\d+(?=[.)]))/, (mark) => (/\d/.test(mark) ? `${mark}\\` : `\\${mark}`));
}

// the change that turns a panel back into the element it was: its title the
// text, what the block holds under it: { changes, selection }
export function panelToElementGet(state, element) {
  const { block, isTask, indent } = element;
  const title = titleNormalize(block.props.title);
  const raw = blankTrim(block.raw.split('\n')).join('\n');
  const isStart = BLOCK_START.test(raw);
  const gap = raw === '' ? '' : isStart ? '\n' : '\n\n';
  let text;
  if (isTask) text = raw;
  // its text had stayed in it, as the first line
  else if (title !== '' && raw !== '' && !isStart && titleKey(lineTextWordsGet(raw.split('\n')[0])) === titleKey(title)) text = raw;
  else if (title !== '') text = wordsWrite(state, title) + gap + raw;
  // a list right beside the marker would be a list in a list
  else text = LIST_START.test(raw) ? `\n${raw}` : raw;
  const from = isTask ? element.first.to : block.node.from;
  const insert = isTask ? (raw === '' ? '' : `${gap}${text}`) : text;
  // what stands under the block in the element stays apart from the last of it
  const last = element.childList[element.childList.length - 1];
  const after = last.from > block.node.from && !/^\n[ \t]*\n/.test(state.sliceDoc(block.node.to, last.from)) ? '\n' : '';
  const insertText = indentedGet(insert, indent);
  const lengthFirst = isTask ? 0 : insertText.split('\n')[0].length;
  return { changes: { from, to: block.node.to, insert: insertText + after }, selection: EditorSelection.cursor(from + lengthFirst) };
}

// ---- its menu ----

const shownGet = (text) => (text.length > TITLE_SHOWN_MAX ? `${text.slice(0, TITLE_SHOWN_MAX - 1).trimEnd()}…` : text);

function describe({ title, raw, isWhole }, isTask) {
  if (isTask) return raw === '' ? 'An empty panel under it, to be written in' : 'What is under it goes into a panel; the box and the text stay';
  if (title === '') return raw === '' ? 'An empty panel, to be written in' : 'A panel with no title, what it holds inside';
  const titled = `A panel titled “${shownGet(title)}”`;
  if (raw === '') return `${titled}, empty, to be written in`;
  return isWhole ? `${titled}, what is under it inside` : `${titled}; its text as it is, and what is under it, inside`;
}

export function mdxDocItemMenuGet(state, pos) {
  if (state.readOnly || !drawnIs(state) || !liveConfigGet(state).compByName[MDX_DOC]) return null;
  // an empty line between two elements is none of them
  if (blankLineIs(state.doc.lineAt(pos).text)) return null;
  const item = listItemNodeAt(state, pos);
  const element = item ? elementRead(state, item) : null;
  if (!element) return null;
  const { from, to, block } = element;
  const changeRun = (view, { changes, selection }) => {
    view.dispatch({ changes, selection, userEvent: 'input.panel', scrollIntoView: true, filter: false });
    view.focus();
  };
  if (block) {
    return {
      from,
      to,
      entryList: [{
        name: 'mdxPanelBack',
        label: 'Turn back into a list element',
        description: element.isTask ? 'What the panel holds goes under the task' : 'Its title is the text, what it holds goes under it',
        icon: ICON_LIST,
        run: (view) => changeRun(view, panelToElementGet(view.state, element)),
      }],
    };
  }
  return {
    from,
    to,
    entryList: [{
      name: 'mdxPanel',
      label: 'Turn into an MDX panel',
      description: describe(elementPanelGet(state, element), element.isTask),
      whyDisabled: element.isInQuote ? 'Not in a quote: a panel cannot stand in one' : '',
      icon: ICON_PANEL,
      run: (view) => {
        const spec = elementToPanelGet(view.state, element);
        changeRun(view, spec);
        // an empty one is there to be written in
        if (spec.raw === '') view.dispatch({ effects: compEditOpen.of({ from: spec.blockFrom, compName: MDX_DOC, mode: MDX_DOC_EDIT_TEXT, isNew: false, isBlock: true }) });
      },
    }],
  };
}

// the element of a position, read (for the checks)
export function elementAt(state, pos) {
  const item = listItemNodeAt(state, pos);
  return item ? elementRead(state, item) : null;
}

// what the component brings to the editor (mdx-doc-options.js editorExtension): its entry of the menu
export const mdxDocListExtension = contextMenuFacet.of(mdxDocItemMenuGet);
