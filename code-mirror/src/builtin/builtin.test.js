import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../test-util.js';
import { ensureSyntaxTree } from '@codemirror/language';
import { compDefine } from '../comp/comp-define.js';
import { liveBlockThingListGet } from '../core/draw.js';
import { liveConfigBuild } from '../live-config.js';
import { blockInsertGet } from '../list/list-command.js';
import { slashActionByNameBuild, slashTextParse, SLASH_EFFECT_BLOCK, SLASH_EFFECT_COMP_EDIT } from '../slash/slash-grammar.js';
import { codeBlockSourceGet, codeLanguageItemListGet, codeSlashAction } from './code/code-slash.js';
import { mathBlockForm, mathInlineForm, mathSlashAction, MATH_BLOCK, MATH_INLINE } from './math/math-form.js';

const Comp = () => null;
const compByName = {
  [MATH_INLINE]: compDefine(Comp, { layout: 'inline', form: mathInlineForm, isEditOwn: true }),
  [MATH_BLOCK]: compDefine(Comp, { layout: 'block', form: mathBlockForm, isEditOwn: true }),
  Counter: compDefine(Comp, { layout: 'inline' }),
  Callout: compDefine(Comp),
};
const config = liveConfigBuild({ compByName, slashActionList: [mathSlashAction] });
const stateOf = (text, option = {}) => testStateBuild(text, { config, format: 'mdx', ...option });
const contextOf = (state) => ({ textGet: (from, to) => state.doc.sliceString(from, to) });

test('the forms of a formula: read from the tree, written for a data', () => {
  const text = 'a $x^2$ and $$y$$ in a line\n\n$$\n\\int_0^1 f\n$$\n';
  const state = stateOf(text);
  const readList = [];
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({
    enter(node) {
      if (node.name === 'InlineMath') readList.push(mathInlineForm.read(node.node, contextOf(state)));
      if (node.name === 'BlockMath') readList.push(mathBlockForm.read(node.node, contextOf(state)));
    },
  });
  assert.deepEqual(readList, [{ raw: 'x^2', props: { mark: '$' } }, { raw: 'y', props: { mark: '$$' } }, { raw: '\\int_0^1 f' }]);
  // written: a formula of a line is one line, its ends on characters
  assert.equal(mathInlineForm.write({ raw: ' a\n+ b ' }), '$a + b$');
  assert.equal(mathInlineForm.write({ raw: 'y', props: { mark: '$$' } }), '$$y$$');
  assert.equal(mathBlockForm.write({ raw: '\\int_0^1 f' }), '$$\n\\int_0^1 f\n$$');
});

test('a component with a form is drawn for the nodes of its form, in the layer of its layout', () => {
  const text = 'a $x^2$ here\n\n$$\n\\int_0^1 f\n$$\n';
  const state = stateOf(text);
  // the block formula is a thing of the block layer, read by the component's kind
  const block = liveBlockThingListGet(state).find((thing) => thing.name === `comp:${MATH_BLOCK}`);
  assert.ok(block);
  assert.equal(block.data.raw, '\\int_0^1 f');
  assert.equal(block.data.form, 'markdown');
  // the plain kind of math reads nothing the component reads
  assert.equal(liveBlockThingListGet(state).filter((thing) => thing.name === 'mathBlock').length, 0);
  // the kinds are made by the config builder, last
  const kindNameList = config.kindList.map((kind) => kind.name);
  assert.deepEqual(kindNameList.slice(-2), [`comp:${MATH_INLINE}`, `comp:${MATH_BLOCK}`]);
});

test('a component with a form is never named by a tag or a marker', () => {
  const state = stateOf('<MathInline raw="x" />\n\n<Callout>\nx\n</Callout>\n');
  const nameList = liveBlockThingListGet(state).filter((thing) => thing.data?.comp).map((thing) => thing.data.compName);
  assert.deepEqual(nameList, ['Callout']);
});

test('a component of layout inline, alone on a line, is drawn in it', () => {
  const state = stateOf('- <Counter count={1} />\n- <Callout>\n  x\n  </Callout>\n');
  const compList = liveBlockThingListGet(state).filter((thing) => thing.name === 'comp');
  assert.deepEqual(compList.map((thing) => [thing.data.compName, thing.data.comp.layout]), [['Counter', 'inline'], ['Callout', 'block']]);
});

test('/math puts a formula at the caret with its field open; on a row with its parameter', () => {
  const actionByName = slashActionByNameBuild([mathSlashAction]);
  const context = { config };
  assert.equal(mathSlashAction.isOffered(context), true);
  assert.equal(mathSlashAction.isOffered({ config: liveConfigBuild() }), false);
  assert.deepEqual(mathSlashAction.run(context), { type: SLASH_EFFECT_COMP_EDIT, compName: MATH_INLINE });
  const parsed = slashTextParse('/math row', (name) => actionByName.get(name));
  const itemList = parsed.action.param.itemListGet(parsed.param, context);
  assert.deepEqual(itemList.map((item) => item.id), ['block']);
  assert.deepEqual(parsed.action.param.itemChoose(itemList[0], parsed.param, context), { type: SLASH_EFFECT_COMP_EDIT, compName: MATH_BLOCK });
  // the alias
  assert.equal(actionByName.get('latex'), mathSlashAction);
});

test('/code: a block with no language, or one chosen or typed', () => {
  assert.equal(codeSlashAction.run({}).type, SLASH_EFFECT_BLOCK);
  assert.deepEqual(codeBlockSourceGet('py'), { source: '```py\n\n```', caretOffset: 6 });
  const itemList = codeSlashAction.param.itemListGet('pyth', { config: liveConfigBuild() });
  assert.deepEqual(itemList.map((item) => item.id), ['python', 'pyth']);
  // a language of the config: written by its name, or its first alias when the name is not a word
  const languageList = [{ name: 'JavaScript', alias: ['ecmascript', 'js'] }, { name: 'Objective-C++', alias: ['objc++'] }, { name: 'Visual Basic', alias: ['vb'] }];
  assert.deepEqual(codeLanguageItemListGet({ codeLanguageList: languageList }).map((item) => item.id), ['javascript', 'objective-c++', 'vb']);
});

test('a code block put into an item: at the text column, the caret on its empty line, no line after it', () => {
  const text = '- item /x\n  - next\n';
  const state = stateOf(text);
  const from = text.indexOf('/x');
  const { source, caretOffset } = codeBlockSourceGet('js');
  const result = blockInsertGet(state, from, from + 2, source, caretOffset);
  const next = state.update(result).state;
  assert.equal(next.doc.toString(), '- item\n  ```js\n  \n  ```\n  - next\n');
  const caret = next.selection.main.head;
  assert.equal(next.doc.sliceString(next.doc.lineAt(caret).from, caret), '  ');
});

test('the layout of a component', () => {
  assert.equal(compDefine(Comp).layout, 'block');
  assert.equal(compDefine(Comp, { layout: 'inline' }).layout, 'inline');
  // the former word still says it
  assert.equal(compDefine(Comp, { isInline: true }).layout, 'inline');
  assert.throws(() => compDefine(Comp, { form: { nodeList: [] } }));
});
