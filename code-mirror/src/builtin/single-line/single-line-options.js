// What a single line is, without how it is drawn (SingleLineComp.jsx): one line of text kept as a thing of its own.
// Kept apart from React so that it loads in node. Design: ./single-line.md
//
//   <SingleLine>buy **milk**, $x^2$ times</SingleLine>
//
// Its source is one line whatever is typed in it: a line break typed or pasted is a space. What stands between its
// tags is one line of Markdown (core/text-place.js), so "- a" and "# a" are words, and what may be put in it by the
// slash menu is what is as small as a word (core/one-line.js liveLineWordsExtension): a formula, a label, a link.

import { lineTextSafe } from '../../comp/line-element.js';
import { slashActionDefine, slashEffect } from '../../slash/slash-grammar.js';

export const SINGLE_LINE = 'SingleLine';
// typed where it stands: the one way it is edited
export const SINGLE_LINE_EDIT_TEXT = 'text';

// one written, with the text given: its line breaks spaces, what is not closed in it made safe
export const singleLineTextBuild = (text = '') => `<${SINGLE_LINE}>${singleLineSafe(text)}</${SINGLE_LINE}>`;
export const singleLineSafe = (text) => lineTextSafe(String(text ?? '').replace(/\s*\r?\n\s*/g, ' '));

// the text it holds
export const singleLineTextRead = (data) => String(data?.children ?? '');

export const singleLineOptions = Object.freeze({
  label: 'Single line',
  description: 'one line of text as a thing of its own: styles, links, formulas, small components',
  layout: 'inline',
  // it has its row to itself, as wide as the text it stands in
  isWideGet: () => true,
  // written in a line, it reads as a block of its own: moved, kept, removed as one
  isBlockLike: true,
  editModeList: [{ name: SINGLE_LINE_EDIT_TEXT, label: 'Text', isInBar: false }],
  isNewEdited: true,
});

// /line: a single line where the caret is, the caret in it. (never inside another line)
export const singleLineSlashAction = slashActionDefine({
  name: 'line',
  aliasList: ['single-line', 'one-line'],
  label: singleLineOptions.label,
  description: singleLineOptions.description,
  // an element of JSX: in an .mdx document, where the config has it
  isOffered: (context) => context.format === 'mdx' && Boolean(context.config?.compByName?.[SINGLE_LINE]),
  run: () => slashEffect.replace(singleLineTextBuild(), { compEdited: SINGLE_LINE }),
});
