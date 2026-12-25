// Enter in styled text: a style never goes over a line break of the
// author's. Its marks would stand in two items, two paragraphs, and close
// nothing: the stars would show. So the caret at an end of styled text goes
// out of it first; in the middle, the style closes before the break and opens
// again after it. Links the same. Design: code-mirror/doc/style.md#enter-in-styled-text
//
//   - **two|**        - **two**            - **on|e**      - **on**
//                     - |                                  - |**e**
//
// The line break itself is the one Enter makes there (the next item, the next
// line of a quote): this only says where in the text it is made.

import { insertNewlineAndIndent } from '@codemirror/commands';
import { drawnIs } from '../core/lazy-line.js';
import { listContentEnter, markupContinueEnter } from '../list/list-content.js';
import { inlineRunListGet } from './style-command.js';

// where the break goes, and what closes and opens around it:
// { from, to, close, open }, or null where no style stands around the caret.
// from, to: in the middle of a style, the spaces at the break: they go, a mark
// beside a space is none
export function styleBreakGet(state, pos) {
  const runList = inlineRunListGet(state, pos, pos).filter((run) => run.partList.length > 1 && run.contentTo > run.contentFrom);
  const closingOf = (run) => run.partList[run.partList.length - 1];
  // out of the runs that end at the caret, else of those that start there. a
  // caret among the marks themselves is at that end too
  let at = pos;
  for (let run = runList[0]; run;) {
    run = runList.find((one) => one.contentTo <= at && at < closingOf(one)[1]);
    if (run) [, at] = closingOf(run);
  }
  if (at === pos) {
    for (let run = runList[0]; run;) {
      run = runList.find((one) => one.from < at && at <= one.contentFrom);
      if (run) at = run.from;
    }
  }
  // the runs it stands in the middle of, outermost first
  const aroundList = runList.filter((run) => run.contentFrom < at && at < run.contentTo).sort((a, b) => a.from - b.from || b.to - a.to);
  if (at === pos && aroundList.length === 0) return null;
  const textOf = ([from, to]) => state.doc.sliceString(from, to);
  let from = at;
  let to = at;
  if (aroundList.length > 0) {
    const inner = aroundList[aroundList.length - 1];
    while (from > inner.contentFrom && /[ \t]/.test(textOf([from - 1, from]))) from -= 1;
    while (to < inner.contentTo && /[ \t]/.test(textOf([to, to + 1]))) to += 1;
  }
  return {
    from,
    to,
    close: [...aroundList].reverse().map((run) => textOf(closingOf(run))).join(''),
    open: aroundList.map((run) => textOf(run.partList[0])).join(''),
  };
}

// the change Enter makes in styled text: { changes, selection }, or null
export function styleEnterGet(state, pos) {
  const at = styleBreakGet(state, pos);
  if (!at) return null;
  const changesMarks = state.changes({ from: at.from, to: at.to, insert: at.close + at.open });
  const trial = state.update({ changes: changesMarks, selection: { anchor: at.from + at.close.length }, filter: false }).state;
  let broken = null;
  const view = { state: trial, dispatch(spec) { broken = spec.startState === trial ? spec : trial.update(spec); } };
  if (!(listContentEnter(view) || markupContinueEnter(view) || insertNewlineAndIndent(view)) || !broken) return null;
  return { changes: changesMarks.compose(broken.changes), selection: { anchor: broken.state.selection.main.head } };
}

export function styleEnter(view) {
  const { state } = view;
  const range = state.selection.main;
  if (state.readOnly || !range.empty || state.selection.ranges.length > 1 || !drawnIs(state)) return false;
  const spec = styleEnterGet(state, range.head);
  if (!spec) return false;
  view.dispatch({ ...spec, userEvent: 'input', scrollIntoView: true, filter: false });
  return true;
}
