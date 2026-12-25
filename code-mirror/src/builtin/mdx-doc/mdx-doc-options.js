// What an MDX block is, without how it is drawn (MdxDocComp.jsx): a document
// of its own inside the document. Kept apart from React so that it loads in
// node. Design: ./mdx-doc.md
//
//   ```mdx doc title="Notes"      a fenced block whose info says "doc" after its
//   ## A document                 language (mdx, md): its lines are the document.
//   ```                           without that word it is a code block

import { VIEW_DEF, VIEW_ICON } from '../../comp/compact-view.js';
import { fenceInfoWrite, fenceRead } from '../../kind/kind-util.js';
import { slashActionDefine, slashEffect } from '../../slash/slash-grammar.js';
import { jsxTagWrite } from '../../syntax/jsx-scan.js';

export const MDX_DOC = 'MdxDoc';
// the same block written in one line, as a tag (below)
export const MDX_BLOCK = 'MdxBlock';
export const MDX_DOC_VIEW_FULL = 'full';
// the edit that puts the caret into it: opened by the slash menu only
export const MDX_DOC_EDIT_TEXT = 'text';

// the word after the language that makes a fenced block a document
const DOC_WORD = 'doc';
const FORMAT_BY_LANG = { mdx: 'mdx', md: 'md', markdown: 'md' };

export const mdxDocPropDefineList = Object.freeze([
  { name: 'title', type: 'text', label: 'Title', default: '', description: 'what it is called: a line over it, its name as a label' },
  { name: 'format', type: 'choice', label: 'Format', default: 'mdx', choiceList: [{ value: 'mdx', label: 'MDX' }, { value: 'md', label: 'Markdown' }], description: 'what its text is read as' },
]);

// a fence longer than any run of back ticks a line of the text starts with:
// whatever is typed in it, its own code blocks too, it stays inside
function fenceGet(raw) {
  let length = 3;
  for (const line of raw.split('\n')) length = Math.max(length, (/^\s*(`+)/.exec(line)?.[1].length || 0) + 1);
  return '`'.repeat(length);
}

export const mdxDocForm = Object.freeze({
  nodeList: ['FencedCode'],
  read(node, context) {
    const fence = fenceRead(node, context);
    const format = fence ? FORMAT_BY_LANG[fence.lang.toLowerCase()] : undefined;
    // one never closed would take the rest of the text: a code block shows that
    if (!format || !fence.isClosed || fence.optionByName[DOC_WORD] !== true) return undefined;
    const { [DOC_WORD]: word, ...props } = fence.optionByName;
    return { raw: fence.raw, props: { ...props, ...(format === 'mdx' ? {} : { format }) } };
  },
  // a back tick in its title would end the info of the fence: an apostrophe
  write({ raw, props }) {
    const text = String(raw ?? '');
    const { format, ...option } = props || {};
    const fence = fenceGet(text);
    return `${fence}${fenceInfoWrite({ lang: format === 'md' ? 'md' : 'mdx', optionByName: { [DOC_WORD]: true, ...option, title: option.title ? String(option.title).replace(/`/g, '\'') : undefined } })}\n${text}\n${fence}`;
  },
});

export const mdxDocOptions = Object.freeze({
  label: 'MDX block',
  description: 'a document of its own in this one: headings, lists, components, typed in place',
  layout: 'block',
  form: mdxDocForm,
  viewList: [{ name: MDX_DOC_VIEW_FULL, label: 'Full', description: 'the document, where it stands' }, VIEW_DEF.label, VIEW_DEF.icon],
  propDefineList: mdxDocPropDefineList,
  // always typed in place: nothing to open in its bar
  editModeList: [{ name: MDX_DOC_EDIT_TEXT, label: 'Text', isInBar: false }],
  slashName: 'mdx',
  slashAliasList: ['doc', 'document', 'mdx-block', 'embed'],
  isNewEdited: true,
  sourceDefaultCreate: () => ({ text: mdxDocForm.write({ raw: '', props: {} }) }),
});

// ---- the block written in one line ----
//
//   <MdxBlock title="Notes" text={"## Decisions\n\n- ship the **editor**"} />
//
// WHERE A FENCED BLOCK CANNOT STAND, because what holds it is written in one line (a cell of a grid, a value of
// a table), the same document is written as a tag: its text is one prop, a string of JSON, its line breaks \n.
// Whatever is typed in the document stays in that string, as it stays in a fence: a tag, a brace, back ticks are
// letters of it. It is shown as a label, or as an icon where it has a box to itself; a press opens the document
// in a panel, typed there. Design: ./mdx-doc.md#written-in-one-line

// what its tag says, with the text given
export const mdxBlockTextBuild = ({ title = '', format, text = '', view } = {}) => jsxTagWrite(MDX_BLOCK, {
  title: title || undefined, format: format === 'md' ? 'md' : undefined, view: view || undefined,
  // always as an expression: a string of JSON, whatever it holds
  text: { expression: JSON.stringify(String(text ?? '')) },
});

// the text of its document, by what its tag says ('' for a tag that says none, or says no text)
export const mdxBlockTextRead = (props) => (typeof props?.text === 'string' ? props.text : '');

export const mdxBlockOptions = Object.freeze({
  label: 'MDX block',
  description: 'a document of its own, written in one line: its title in the line, a press opens it',
  layout: 'inline',
  viewList: [VIEW_DEF.label, VIEW_DEF.icon],
  // a cell of a grid: its tile fills the cell
  viewInBox: VIEW_ICON,
  // typed in its panel where it stands: what holds its box writes what it changes
  isLiveInBox: true,
  propDefineList: mdxDocPropDefineList,
  // no source to open: its text is typed in its panel, never as a string of JSON
  editModeList: [{ name: MDX_DOC_EDIT_TEXT, label: 'Text', isInBar: false }],
  isNewEdited: true,
});

// /mdx: the block where the caret is. In a document, the fenced block on lines of its own, the caret in it; in a
// field of one line (a cell of a grid, of a table), where a fence cannot stand, the block written in one line, its
// panel open. ONE ACTION FOR BOTH: an action of a config takes the place of a component's of the same name
// (slash/slash-state.js), so this one says what /mdx is everywhere
export const mdxBlockSlashAction = slashActionDefine({
  name: mdxDocOptions.slashName,
  aliasList: mdxDocOptions.slashAliasList,
  label: mdxDocOptions.label,
  description: mdxDocOptions.description,
  // offered in a field of one line too: there it puts what stands in a line
  isInLine: true,
  isOffered: (context) => (context.isOneLine === true
    ? context.format === 'mdx' && Boolean(context.config?.compByName?.[MDX_BLOCK])
    : Boolean(context.config?.compByName?.[MDX_DOC])),
  run: (context) => (context.isOneLine === true
    ? slashEffect.replace(mdxBlockTextBuild({}), { compEdited: MDX_BLOCK })
    : slashEffect.block(mdxDocOptions.sourceDefaultCreate({ docFormat: context.format }).text, { isEditOpened: mdxDocOptions.isNewEdited })),
});
