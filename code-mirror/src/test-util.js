// What the node tests share: a state of the editor without a view, with the
// config, the language of a format and the block layer.

import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { blankKept } from './core/blank-keep.js';
import { liveConfigFacet } from './core/config.js';
import { docPropField, liveFocusField, liveFocusSet } from './core/doc-prop.js';
import { liveBlockField } from './core/draw.js';
import { liveExtensionBuild, liveLanguageBuild } from './core/extension.js';
import { liveSourceField } from './core/source.js';
import { compProtectExtension } from './comp/comp-protect.js';
import { frameExtension } from './core/frame.js';
import { unitExtension, unitInsertSpecGet } from './core/unit.js';
import { inLineExtension } from './core/in-line-keep.js';
import { lazyLineExtension } from './core/lazy-line.js';
import { stylePendingField } from './style/style-command.js';
import { liveConfigBuild } from './live-config.js';

export function testStateBuild(text, { format = 'md', mode = 'edit', config = liveConfigBuild(), anchor, isFocused = true } = {}) {
  let state = EditorState.create({
    doc: text,
    selection: anchor === undefined ? undefined : { anchor },
    extensions: [
      liveConfigFacet.of(config),
      docPropField.init(() => ({ format, mode })),
      liveFocusField,
      liveLanguageBuild(config, format),
      liveSourceField,
      liveBlockField,
      frameExtension,
      compProtectExtension,
      unitExtension,
      inLineExtension,
      lazyLineExtension,
      stylePendingField,
    ],
  });
  // parsed to its end, however busy the machine is: a state made gives its
  // parser a few milliseconds only, and takes what it parsed since with the
  // next transaction
  ensureSyntaxTree(state, state.doc.length, 10000);
  return state.update(isFocused ? { effects: liveFocusSet.of(true) } : {}).state;
}

// a state with all the editor has, its keys too, to be typed in (testKeyPress).
// built once: thousands of states are made of it
let extensionWhole = null;
export function testEditorStateBuild(text, { anchor = 0 } = {}) {
  extensionWhole ||= liveExtensionBuild({ config: liveConfigBuild(), docProp: { format: 'md', mode: 'edit' } });
  const state = EditorState.create({ doc: text, selection: { anchor }, extensions: extensionWhole });
  ensureSyntaxTree(state, state.doc.length, 10000);
  return state.update({ effects: liveFocusSet.of(true) }).state;
}

// a key pressed in such a state, as the editor takes it: the commands bound to
// it, in their order, the first that takes it; a letter is typed. Every change
// goes the way of the editor's (LiveEditor.jsx, dispatchTransactions)
//   key   a letter, or 'Enter', 'Shift-Enter', 'Backspace'
export function testKeyPress(state, key) { return clockHeld(() => keyPress(state, key)); }

function keyPress(state, key) {
  const { head } = state.selection.main;
  if (key.length === 1) {
    // at an edge of a unit, where the editor puts it (core/unit.js unitTypedWrite)
    const spec = unitInsertSpecGet(state, head, key);
    if (spec) return blankKept(state.update({ ...spec, userEvent: 'input.type', filter: false })).state;
    return blankKept(state.update({ changes: { from: head, insert: key }, selection: { anchor: head + 1 }, userEvent: 'input.type' })).state;
  }
  const view = {
    state,
    composing: false,
    plugin: () => null,
    dispatch(...specList) { view.state = blankKept(specList[0].startState ? specList[0] : view.state.update(...specList)).state; },
  };
  for (const binding of state.facet(keymap).flat()) {
    const run = binding.key === key ? binding.run : key === `Shift-${binding.key}` ? binding.shift : null;
    if (run?.(view)) return view.state;
  }
  // the editor's own deletion, where no command takes the key
  if (key !== 'Backspace' || head === 0) return state;
  return blankKept(state.update({ changes: { from: head - 1, to: head }, selection: { anchor: head - 1 }, userEvent: 'delete.backward' })).state;
}

// WHAT IS PARSED DOES NOT DEPEND ON HOW BUSY THE MACHINE IS: the language parses a change for a few milliseconds of the
// clock, and what it did not reach comes with a later change. On a page that is a moment nobody sees; here the state is
// looked at right after a key. So the clock stands still while one is pressed: its time never runs out.
function clockHeld(run) {
  const { now } = Date;
  const at = now();
  Date.now = () => at;
  try {
    return run();
  } finally {
    Date.now = now;
  }
}

// the syntax tree of a state as lines: "  NodeName from-to"
export function treeTextGet(state) {
  const lineList = [];
  let depth = 0;
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({
    enter(node) {
      lineList.push(`${'  '.repeat(depth)}${node.name} ${node.from}-${node.to}`);
      depth += 1;
    },
    leave() {
      depth -= 1;
    },
  });
  return lineList.join('\n');
}

// the names of the nodes of a state, in order, without the positions
export function nodeNameListGet(state) {
  const nameList = [];
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({ enter(node) { nameList.push(node.name); } });
  return nameList;
}
