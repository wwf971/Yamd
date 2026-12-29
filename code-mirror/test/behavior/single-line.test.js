// The rules of single lines (code-mirror/doc/behavior/single-line.md): how one is written and read, what its slash
// menu offers. What is drawn: code-mirror/test/ui/single-line.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { testStateBuild } from '../../src/test-util.js';
import { compDefine, compWideIs } from '../../src/comp/comp-define.js';
import { liveConfigBuild } from '../../src/live-config.js';
import { liveConfigFacet } from '../../src/core/config.js';
import { docPropField } from '../../src/core/doc-prop.js';
import { liveLanguageBuild } from '../../src/core/extension.js';
import { compThingFindAt } from '../../src/kind/kind-comp.js';
import { liveLineWordsExtension, liveOneLineExtension } from '../../src/core/one-line.js';
import { stylePendingField } from '../../src/style/style-command.js';
import { slashExtension, slashViewGet } from '../../src/slash/slash-state.js';
import { GRID, gridOptions, gridSlashAction } from '../../src/builtin/grid/grid-options.js';
import { MDX_BLOCK, mdxBlockOptions, mdxBlockSlashAction } from '../../src/builtin/mdx-doc/mdx-doc-options.js';
import { pictureSlashAction } from '../../src/builtin/picture/picture-slash.js';
import { TEXT_PANEL, textPanelOptions } from '../../src/builtin/label/label-options.js';
import { SINGLE_LINE, singleLineOptions, singleLineSafe, singleLineSlashAction, singleLineTextBuild, singleLineTextRead } from '../../src/builtin/single-line/single-line-options.js';

const compByName = {
  [SINGLE_LINE]: compDefine(() => null, singleLineOptions), [GRID]: compDefine(() => null, gridOptions), [MDX_BLOCK]: compDefine(() => null, mdxBlockOptions), [TEXT_PANEL]: compDefine(() => null, textPanelOptions),
};
const config = liveConfigBuild({ compByName, slashActionList: [gridSlashAction, mdxBlockSlashAction, pictureSlashAction, singleLineSlashAction] });
const read = (text, at = text.indexOf('<')) => {
  const found = compThingFindAt(testStateBuild(text, { format: 'mdx', config }), at);
  return found?.data.compName === SINGLE_LINE ? { text: singleLineTextRead(found.data), to: found.to } : null;
};

test('single-line-1: a tag of one line, at the top or beside a bullet, is one component that takes its row', () => {
  assert.equal(read('<SingleLine>buy **milk**</SingleLine>\n').text, 'buy **milk**');
  assert.equal(read('- <SingleLine># not a heading</SingleLine>\n- b\n').text, '# not a heading');
  const comp = compByName[SINGLE_LINE];
  assert.deepEqual([comp.layout, comp.isBlockLike, compWideIs(comp, {}), comp.isNewEdited], ['inline', true, true, true]);
  // an element of MDX: offered in no Markdown document
  assert.deepEqual([singleLineSlashAction.isOffered({ format: 'mdx', config }), singleLineSlashAction.isOffered({ format: 'md', config })], [true, false]);
});

test('single-line-2, single-line-3: written in one line whatever it is given, and read back as it was; nothing after it is taken into it', () => {
  assert.equal(singleLineTextBuild('a\nb  \n\n c'), '<SingleLine>a b c</SingleLine>');
  for (const text of ['', 'x', 'a **b** `c`', '$x^2$ and [l](note:abcdef)', '<TextPanel title="T">x</TextPanel> after', '日本語']) {
    const source = singleLineTextBuild(text);
    assert.equal(source, `<SingleLine>${text}</SingleLine>`, 'what is closed is written as it is');
    assert.deepEqual(read(`${source} next`), { text, to: source.length }, text);
  }
  for (const text of ['<b', 'a ` lone', '{ open', '</SingleLine>', '<SingleLine>', 'a } b']) {
    const source = singleLineTextBuild(text);
    const found = read(`${source}\n\nnext <SingleLine>two</SingleLine>\n`);
    assert.deepEqual(found, { text: singleLineSafe(text), to: source.length }, `${text} -> ${source}`);
    assert.equal(singleLineSafe(singleLineSafe(text)), singleLineSafe(text), 'made safe once');
  }
});

test('single-line-4: its slash menu offers what is as small as a word, never what is as large as a block, nor another line', () => {
  const offered = (extensionList) => {
    let state = EditorState.create({
      doc: 'a ', selection: { anchor: 2 },
      extensions: [liveConfigFacet.of(config), docPropField.init(() => ({ format: 'mdx', mode: 'edit' })), liveLanguageBuild(config, 'mdx'), stylePendingField, slashExtension, ...extensionList],
    });
    state = state.update({ changes: { from: 2, insert: '/' }, selection: { anchor: 3 }, userEvent: 'input.type' }).state;
    return (slashViewGet(state)?.itemList ?? []).map((item) => item.name ?? item.id ?? item.label);
  };
  const names = (list) => ['panel', 'grid', 'mdx', 'image', 'line'].filter((name) => list.some((one) => String(one).toLowerCase() === name));
  const document = offered([]);
  assert.ok(document.length > 0, 'the menu is open');
  assert.deepEqual(names(document), ['panel', 'grid', 'mdx', 'image', 'line'].filter((name) => name !== 'mdx'), 'in a document (the block of a document needs its component)');
  assert.deepEqual(names(offered([liveOneLineExtension])), ['panel', 'grid', 'mdx', 'image'], 'in one line');
  assert.deepEqual(names(offered([liveOneLineExtension, liveLineWordsExtension])), ['panel'], 'in a line of words');
});
