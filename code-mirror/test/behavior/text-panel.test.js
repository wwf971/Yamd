// The rules of text panels (code-mirror/doc/behavior/text-panel.md): how one
// is read, what a new one is. What is drawn where: code-mirror/test/ui/text-panel.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureSyntaxTree } from '@codemirror/language';
import { testStateBuild } from '../../src/test-util.js';
import { liveConfigBuild } from '../../src/live-config.js';
import { compDefine } from '../../src/comp/comp-define.js';
import { slashActionListOfCompGet } from '../../src/slash/slash-comp.js';
import {
  LABEL_VIEW_EXPANDED, LABEL_VIEW_LABEL, TEXT_PANEL, textPanelOptions, textPanelTextGet,
} from '../../src/builtin/label/label-options.js';
import { liveOneLineBreakExtension } from '../../src/core/one-line.js';
import { EditorState } from '@codemirror/state';

const config = liveConfigBuild({ compByName: { [TEXT_PANEL]: compDefine(() => null, textPanelOptions) } });

// the names of the nodes of the first paragraph of a text
function paragraphNodeList(text) {
  const state = testStateBuild(text, { format: 'mdx', config });
  const nameList = [];
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({
    enter(node) {
      if (node.name !== 'Document') nameList.push(node.name);
      return undefined;
    },
  });
  return nameList;
}

test('text-panel-1: a text panel stands in a line, in the paragraph; shown as a label by default', () => {
  const nameList = paragraphNodeList('See <TextPanel title="Notes">first **point**</TextPanel> here.\n');
  assert.equal(nameList[0], 'Paragraph');
  assert.ok(nameList.includes('JsxOpenTag') && nameList.includes('JsxCloseTag'), nameList.join(' '));
  assert.ok(!nameList.includes('JsxBlock'), 'not a block');
  assert.equal(textPanelOptions.layout, 'inline');
  assert.deepEqual(textPanelOptions.viewList.map((view) => view.name), [LABEL_VIEW_LABEL, LABEL_VIEW_EXPANDED]);
  assert.equal(textPanelTextGet({ form: 'jsx', children: 'first **point**' }), 'first **point**');
  assert.equal(textPanelTextGet({ form: 'comment', raw: 'a<br />b' }), 'a<br />b');
});

test('text-panel-6: Enter in its text writes <br />: the text stays one line', () => {
  const state = EditorState.create({ doc: 'first', selection: { anchor: 5 }, extensions: [liveOneLineBreakExtension] });
  const next = state.update({ changes: { from: 5, insert: '\n' }, selection: { anchor: 6 }, userEvent: 'input' }).state;
  assert.equal(next.doc.toString(), 'first<br />');
  assert.equal(next.doc.lines, 1);
  assert.equal(next.selection.main.head, next.doc.length);
});

test('text-panel-12: /panel puts one in the line in MDX; a Markdown document does not offer it', () => {
  const source = textPanelOptions.sourceDefaultCreate({ compName: TEXT_PANEL, docFormat: 'mdx' });
  assert.match(source.text, /^<TextPanel title="[^"]*">[^\n]*<\/TextPanel>$/);
  assert.equal(textPanelOptions.sourceDefaultCreate({ compName: TEXT_PANEL, docFormat: 'md' }), undefined);
  const [action] = slashActionListOfCompGet(config.compByName).filter((one) => one.name === 'panel');
  assert.ok(action && action.isInLine, 'offered in a line, and in a field of one line');
  assert.equal(action.isOffered({ format: 'mdx' }), true);
  assert.equal(action.isOffered({ format: 'md' }), false);
});
