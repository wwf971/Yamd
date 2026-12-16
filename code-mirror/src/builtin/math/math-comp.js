// The math components: a formula in the line and on a row, written in the
// Markdown forms of math ($…$, $$…$$), drawn by KaTeX, edited in a field
// below them. Design: ./math.md

import { compDefine } from '../../comp/comp-define.js';
import { MathFormula } from './MathFormula.jsx';
import { mathBlockForm, mathInlineForm, MATH_BLOCK, MATH_INLINE } from './math-form.js';
import './math.css';

export const mathCompByName = {
  [MATH_INLINE]: compDefine(MathFormula, {
    label: 'Formula',
    description: 'a formula in LaTeX, in the line',
    layout: 'inline',
    form: mathInlineForm,
    isEditOwn: true,
  }),
  [MATH_BLOCK]: compDefine(MathFormula, {
    label: 'Formula on a row',
    description: 'a formula in LaTeX, on lines of its own',
    layout: 'block',
    form: mathBlockForm,
    isEditOwn: true,
  }),
};
