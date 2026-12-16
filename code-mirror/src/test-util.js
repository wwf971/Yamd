// What the node tests share: a state of the editor without a view, with the
// config, the language of a format and the block layer.

import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { liveConfigFacet } from './core/config.js';
import { docPropField, liveFocusField, liveFocusSet } from './core/doc-prop.js';
import { liveBlockField } from './core/draw.js';
import { liveLanguageBuild } from './core/extension.js';
import { liveSourceField } from './core/source.js';
import { compProtectExtension } from './comp/comp-protect.js';
import { frameExtension } from './core/frame.js';
import { unitExtension } from './core/unit.js';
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
      lazyLineExtension,
      stylePendingField,
    ],
  });
  if (isFocused) state = state.update({ effects: liveFocusSet.of(true) }).state;
  return state;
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
