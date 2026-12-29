// What an MDX block is, without how it is drawn (MdxDocComp.jsx): a document
// of its own inside the document. Kept apart from React so that it loads in
// node. Design: ./mdx-doc.md
//
//   ```mdx doc title="Notes"      a fenced block whose info says "doc" after its
//   ## A document                 language (mdx, md): its lines are the document.
//   ```                           without that word it is a code block

import { VIEW_DEF, VIEW_ICON } from '../../comp/compact-view.js';
import { slashActionDefine, slashEffect } from '../../slash/slash-grammar.js';
import { jsxTagWrite } from '../../syntax/jsx-scan.js';
import {
  MDX_BLOCK, MDX_DOC, MDX_DOC_EDIT_TEXT, MDX_DOC_VIEW_FULL, mdxBlockPropDefineList, mdxDocForm, mdxDocPropDefineList, mdxDocTextRead, mdxDocTextTitleShown, mdxDocTitleShownIs,
  mdxDocTitleShownProps,
} from './mdx-doc-form.js';
import { mdxDocListExtension } from './mdx-doc-list.js';

// how it is written (mdx-doc-form.js), under the names this file has always given them
export { MDX_BLOCK, MDX_DOC, MDX_DOC_EDIT_TEXT, MDX_DOC_VIEW_FULL, mdxDocForm, mdxDocPropDefineList, mdxDocTextRead, mdxDocTextTitleShown, mdxDocTitleShownIs, mdxDocTitleShownProps };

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
  // its entry of the right-click menu of a list element: turned into a panel, and back (mdx-doc-list.js).
  // In the editor where this component is in its config
  editorExtension: mdxDocListExtension,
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
  // a document of its own: written in a line, it reads as a block of its own
  isBlockLike: true,
  propDefineList: mdxBlockPropDefineList,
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
  isBlockLike: true,
  isOffered: (context) => (context.isOneLine === true
    ? context.format === 'mdx' && Boolean(context.config?.compByName?.[MDX_BLOCK])
    : Boolean(context.config?.compByName?.[MDX_DOC])),
  run: (context) => (context.isOneLine === true
    ? slashEffect.replace(mdxBlockTextBuild({}), { compEdited: MDX_BLOCK })
    : slashEffect.block(mdxDocOptions.sourceDefaultCreate({ docFormat: context.format }).text, { isEditOpened: mdxDocOptions.isNewEdited })),
});
