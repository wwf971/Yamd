// A feature of the test page (core/feature.js): the smallest thing a host adds to the editor
// through the places every feature has. It marks things: a code block by a line it writes at its
// top, a document in a cell of a grid by its title. It means nothing; it is there so that the
// places are tried in a page (test/ui/feature.ui.mjs).
//
//   the bar of a block       the switch Marked, on the label of a code block (comp/comp-tool.js)
//   a thing alone in a box   the button Mark it, on a document in a cell (comp/box-tool.js); it
//                            answers a moment later, as one that asks a host does. And a button that
//                            is a choice among a few, on a link in a cell: how its words are written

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

// a button that is a choice among a few, on a link alone in a cell: how its words are written. The one it is at
// is read from the text; one of them is never to be chosen, and says why
const CASE_LIST = [
  { name: 'typed', label: 'As typed', description: 'its words as they are' },
  { name: 'capitals', label: 'In capitals', description: 'its words in capital letters' },
  { name: 'mirror', label: 'Mirrored', description: 'its words from right to left', whyDisabled: 'Nobody reads that.' },
];
const linkWordsOf = (text) => /^\[((?:[^\[\]\\]|\\.)+)\]/.exec(String(text ?? '').trim())?.[1] ?? '';
const caseBoxTool = {
  name: 'case',
  get: (liveConfig, thing) => (thing.link ? {
    label: 'How its words are written',
    icon: 'M4 18 9 6l5 12M6 14h6M16 18v-6a2.5 2.5 0 0 1 5 0v6M16 15h5',
    choiceList: CASE_LIST,
    choice: /[a-z]/.test(thing.link.words) ? 'typed' : 'capitals',
  } : null),
  async run({ text, choice }) {
    const words = linkWordsOf(text);
    return { code: 0, message: '', data: { text: String(text).replace(`[${words}]`, `[${choice === 'capitals' ? words.toUpperCase() : words.toLowerCase()}]`) } };
  },
};

// a thing a box may hold that only this page has: a marked line, typed for the person in the box opened
const markBoxMode = { name: 'marked', label: 'Marked words', description: 'words that begin with a mark of this page', typeText: '[marked] ' };

export const testFeature = featureDefine({ name: TEST_FEATURE, editorExtension: compToolFacet.of(markTool), boxToolList: [markBoxTool, caseBoxTool], boxModeList: [markBoxMode] });
