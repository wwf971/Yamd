// The Markdown forms of a formula, and the slash action that puts one at
// the caret: what the math components are written as, without the
// components themselves (so the forms are tested and used without React).
// Design: ./math.md
//
//   $a^2$          a formula in the line: the component MathInline
//   $$             a formula on a row: the component MathBlock
//   a^2
//   $$

import { slashActionDefine, slashEffect, slashItemMatchList } from '../../slash/slash-grammar.js';

export const MATH_INLINE = 'MathInline';
export const MATH_BLOCK = 'MathBlock';

// "$…$" (or "$$…$$" written in a line): its marks, the LaTeX between them
export const mathInlineForm = {
  nodeList: ['InlineMath'],
  read(node, context) {
    const markList = node.getChildren('InlineMathMark');
    if (markList.length < 2) return undefined;
    const mark = context.textGet(markList[0].from, markList[0].to);
    return { raw: context.textGet(markList[0].to, markList[1].from), props: { mark } };
  },
  // a formula of a line is one line, and starts and ends on a character
  write({ raw, props }) {
    const mark = props?.mark === '$$' ? '$$' : '$';
    return `${mark}${String(raw).replace(/\s*\n\s*/g, ' ').trim()}${mark}`;
  },
};

// "$$" on a line, the LaTeX on the lines after it, "$$" closing it
export const mathBlockForm = {
  nodeList: ['BlockMath'],
  read(node, context) {
    const markList = node.getChildren('BlockMathMark');
    if (markList.length < 2) return undefined;
    return { raw: context.textGet(markList[0].to, markList[markList.length - 1].from).replace(/^\s*\n|\n\s*$/g, '').trim() };
  },
  write: ({ raw }) => `$$\n${String(raw).trim()}\n$$`,
};

// /math: a new formula at the caret, its field open. where it stands is an
// optional parameter: in the line (the default, Enter), on a row (Tab, then
// choose; or a press on its chip)
export const mathSlashAction = slashActionDefine({
  name: 'math',
  aliasList: ['latex', 'tex', 'formula'],
  label: 'Formula',
  description: 'a formula in LaTeX, typed in a field below it',
  isOffered: (context) => Boolean(context.config?.compByName?.[MATH_INLINE]),
  // a formula in the line is offered in a document of one line too (a cell of a table)
  isInLine: true,
  run: () => slashEffect.compEdit(MATH_INLINE),
  param: {
    placeholder: 'where it stands',
    emptyText: 'In the line, or on a row',
    itemListGet: (param, context) => slashItemMatchList([
      { id: 'inline', label: 'In the line', detail: 'a formula among words (default)' },
      ...(context?.isOneLine ? [] : [{ id: 'block', label: 'On a row', detail: 'a formula on lines of its own, centered' }]),
    ], param),
    itemChoose: (item, param, context) => {
      const compName = item.id === 'block' ? MATH_BLOCK : MATH_INLINE;
      return context.config?.compByName?.[compName] ? slashEffect.compEdit(compName) : slashEffect.cancel();
    },
  },
});
