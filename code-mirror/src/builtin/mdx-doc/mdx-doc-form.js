// What an MDX block is written as: its names, its properties, the fenced block it is read from and
// written to. Kept apart from what the component is (mdx-doc-options.js), so that what works on its
// text (mdx-doc-list.js: a list element turned into one) reads it without the rest.
// Design: ./mdx-doc.md

import { fenceInfoRead, fenceInfoWrite, fenceRead } from '../../kind/kind-util.js';

export const MDX_DOC = 'MdxDoc';
// the same block written in one line, as a tag (below)
export const MDX_BLOCK = 'MdxBlock';
export const MDX_DOC_VIEW_FULL = 'full';
// the edit that puts the caret into it: opened by the slash menu only
export const MDX_DOC_EDIT_TEXT = 'text';

// the word after the language that makes a fenced block a document
const DOC_WORD = 'doc';
const FORMAT_BY_LANG = { mdx: 'mdx', md: 'md', markdown: 'md' };

// THE TITLE LINE is there where the block says a title, also one with no words yet (title=""), and is not where it says
// none, or says untitled beside it: the words are kept then (they name it as a label), and are there when the line is
// shown again
const UNTITLED = 'untitled';
export const mdxDocTitleShownIs = (props) => typeof props?.title === 'string' && props[UNTITLED] !== true;
// what is written for the title line shown or not, by what the block says now
export const mdxDocTitleShownProps = (props, isShown) => (isShown
  ? { title: typeof props?.title === 'string' ? props.title : '', [UNTITLED]: undefined }
  : { title: props?.title || undefined, [UNTITLED]: props?.title ? true : undefined });

export const mdxBlockPropDefineList = Object.freeze([
  { name: 'title', type: 'text', label: 'Title', default: '', description: 'what it is called: a line over it, its name as a label' },
  { name: 'format', type: 'choice', label: 'Format', default: 'mdx', choiceList: [{ value: 'mdx', label: 'MDX' }, { value: 'md', label: 'Markdown' }], description: 'what its text is read as' },
]);
export const mdxDocPropDefineList = Object.freeze([
  mdxBlockPropDefineList[0],
  { name: UNTITLED, type: 'boolean', label: 'No title line', default: false, description: 'its title names it, and does not stand over it' },
  ...mdxBlockPropDefineList.slice(1),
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
    return `${fence}${fenceInfoWrite({ lang: format === 'md' ? 'md' : 'mdx', optionByName: { [DOC_WORD]: true, ...option, title: typeof option.title === 'string' ? option.title.replace(/`/g, '\'') : undefined } })}\n${text}\n${fence}`;
  },
});

// ---- a text that is one such block, for who has no editor of it ----

// { props, raw } of a text that is one block alone, or null
export function mdxDocTextRead(text) {
  const lineList = String(text ?? '').trim().split('\n');
  const open = /^(`{3,})([^`]*)$/.exec(lineList[0]);
  if (!open || lineList.length < 2 || !/^`+$/.test(lineList[lineList.length - 1]) || lineList[lineList.length - 1].length < open[1].length) return null;
  const { lang, optionByName } = fenceInfoRead(open[2]);
  const format = FORMAT_BY_LANG[lang.toLowerCase()];
  if (!format || optionByName[DOC_WORD] !== true) return null;
  const { [DOC_WORD]: word, ...props } = optionByName;
  return { raw: lineList.slice(1, -1).join('\n'), props: { ...props, ...(format === 'mdx' ? {} : { format }) } };
}
// the same text with its title line shown or not; a text that is no such block is answered as it is
export function mdxDocTextTitleShown(text, isShown) {
  const block = mdxDocTextRead(text);
  return block ? mdxDocForm.write({ raw: block.raw, props: { ...block.props, ...mdxDocTitleShownProps(block.props, isShown) } }) : text;
}
