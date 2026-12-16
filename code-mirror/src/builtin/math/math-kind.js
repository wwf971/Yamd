// The plain kinds of math: $a^2$ in a line and $$ … $$ on lines of its own,
// drawn by KaTeX, their source opened in the room they took by a press.
// They draw math where the config has no math components: the components
// (./math-comp.js) are asked first, and edit a formula in a field below it.
// Design: ./math.md

import { kindDefine, part, KIND_LAYER_BLOCK, KIND_LAYER_INLINE, REVEAL_SOURCE } from '../../core/kind.js';
import { blockPartBuild, unitSourceOpen, CLASS_SYNTAX } from '../../kind/kind-util.js';
import { katexLoad } from './katex-load.js';

// a press on a formula opens its source, in the room the formula took
function mathWidgetGet(tex, isRow) {
  return {
    type: isRow ? 'mathBlock' : 'mathInline',
    key: tex,
    className: isRow ? 'lv-math lv-math-block' : 'lv-math',
    domBuild(el, view) {
      // the source until KaTeX is there, so a formula is never an empty place
      el.textContent = tex;
      katexLoad().then((katex) => {
        try {
          katex.render(tex, el, { displayMode: isRow, throwOnError: false });
        } catch (error) {
          el.textContent = tex;
          el.title = String(error?.rawMessage || error?.message || error);
        }
      });
      el.addEventListener('mousedown', (event) => {
        if (view.state.readOnly) return;
        event.preventDefault();
        unitSourceOpen(view, el, [isRow ? 'BlockMath' : 'InlineMath'], (found) => found.from + (isRow ? 2 : 1));
      });
    },
  };
}

const kindMathInline = kindDefine({
  name: 'mathInline',
  layer: KIND_LAYER_INLINE,
  nodeList: ['InlineMath'],
  reveal: REVEAL_SOURCE,
  read(node, context) {
    const markList = node.node.getChildren('InlineMathMark');
    if (markList.length < 2) return undefined;
    return { tex: context.textGet(markList[0].to, markList[1].from) };
  },
  draw: (thing, context) => (context.isRevealed
    ? [part.mark(thing.from, thing.to, { class: `${CLASS_SYNTAX} lv-math-source` })]
    : { partList: [part.widget(thing.from, thing.to, mathWidgetGet(thing.data.tex, false))], isChildSkipped: true }),
});

// a formula on lines of its own
const kindMathBlock = kindDefine({
  name: 'mathBlock',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['BlockMath'],
  reveal: REVEAL_SOURCE,
  read(node, context) {
    const markList = node.node.getChildren('BlockMathMark');
    const from = markList[0] ? markList[0].to : node.from;
    const to = markList.length > 1 ? markList[markList.length - 1].from : node.to;
    return { tex: context.textGet(from, to).trim(), isClosed: markList.length > 1 };
  },
  draw(thing, context) {
    if (context.isRevealed || !thing.data.isClosed) {
      return { partList: [part.line(thing.from, thing.to, { class: 'lv-math-source-line' })], isChildSkipped: true };
    }
    return { partList: [blockPartBuild(context, thing.from, thing.to, mathWidgetGet(thing.data.tex, true)).part], isChildSkipped: true };
  },
});

export const kindListMath = [kindMathInline, kindMathBlock];
