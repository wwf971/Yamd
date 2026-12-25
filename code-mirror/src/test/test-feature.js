// A feature of the test page (core/feature.js): the smallest thing a host adds to the editor
// through the places every feature has. It marks things: a code block by a line it writes at its
// top, a document in a cell of a grid by its title. It means nothing; it is there so that the
// places are tried in a page (test/ui/feature.ui.mjs).
//
//   the bar of a block       the switch Marked, on the label of a code block (comp/comp-tool.js)
//   a thing alone in a box   the button Mark it, on a document in a cell (comp/box-tool.js); it
//                            answers a moment later, as one that asks a host does

import { featureDefine } from '../core/feature.js';
import { compToolFacet } from '../comp/comp-tool.js';

export const TEST_FEATURE = 'mark';
const MARK_LINE = '// marked';
const ICON_MARK = 'M5 12l5 5L20 7';

// the first line of the code of a fenced block: { from, to, text }, or null (a block of no line)
function codeFirstLineGet(doc, thing) {
  const open = doc.lineAt(thing.from);
  if (open.number >= doc.lines) return null;
  const line = doc.line(open.number + 1);
  return line.to <= thing.to ? line : null;
}

const markTool = {
  name: TEST_FEATURE,
  get(state, thing) {
    if (thing.type !== 'code') return null;
    const line = codeFirstLineGet(state.doc, thing);
    if (!line) return null;
    return { label: 'Marked', description: 'A line at the top of its code says that it is marked', isOn: line.text.trim() === MARK_LINE };
  },
  run(view, thing) {
    const line = codeFirstLineGet(view.state.doc, thing);
    if (!line) return;
    const pad = /^[ \t]*/.exec(line.text)[0];
    const changes = line.text.trim() === MARK_LINE
      ? { from: line.from, to: Math.min(line.to + 1, view.state.doc.length), insert: '' }
      : { from: line.from, insert: `${pad}${MARK_LINE}\n` };
    view.dispatch({ changes, userEvent: 'input.mark' });
  },
};

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

const markBoxTool = {
  name: TEST_FEATURE,
  get: (liveConfig, thing) => (thing.compName === 'MdxBlock' ? {
    label: 'Mark it: its title in capitals',
    icon: ICON_MARK,
    pendingClassName: 'cmt-mark-pending',
    pendingWords: 'It is being marked…',
    busyWords: 'Another one is being marked: wait a moment',
  } : null),
  async run({ textNowGet }) {
    await wait(260);
    const text = textNowGet();
    if (text === null) return { code: -3, message: 'the thing is no longer in the box' };
    return { code: 0, message: '', data: { text: text.replace(/title="([^"]*)"/, (whole, title) => `title="${title.toUpperCase()}"`) } };
  },
};

export const testFeature = featureDefine({ name: TEST_FEATURE, editorExtension: compToolFacet.of(markTool), boxToolList: [markBoxTool] });
