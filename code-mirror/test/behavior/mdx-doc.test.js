// The rules of MDX blocks (code-mirror/doc/behavior/mdx-doc.md): how one is
// written and read. What is drawn: code-mirror/test/ui/mdx-doc.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../../src/test-util.js';
import { compDefine } from '../../src/comp/comp-define.js';
import { liveConfigBuild } from '../../src/live-config.js';
import { liveBlockThingListGet } from '../../src/core/draw.js';
import { MDX_BLOCK, MDX_DOC, mdxBlockOptions, mdxBlockSlashAction, mdxBlockTextBuild, mdxBlockTextRead, mdxDocForm, mdxDocOptions, mdxDocTextRead, mdxDocTextTitleShown, mdxDocTitleShownIs } from '../../src/builtin/mdx-doc/mdx-doc-options.js';
import { compViewGet } from '../../src/comp/comp-define.js';
import { lineElementListRead } from '../../src/comp/line-element.js';
import { jsxPropsRead, jsxTagScan, jsxTagWrite } from '../../src/syntax/jsx-scan.js';

const config = liveConfigBuild({ compByName: { [MDX_DOC]: compDefine(() => null, mdxDocOptions) } });
const read = (text, format = 'mdx') => liveBlockThingListGet(testStateBuild(text, { format, config })).filter((thing) => thing.data?.compName === MDX_DOC).map((thing) => ({ raw: thing.data.raw, props: thing.data.props }));

test('mdx-doc-1, mdx-doc-6: a closed fence of mdx or md that says "doc" is a document; anything else a code block', () => {
  assert.deepEqual(read('```mdx doc title="My notes"\n# A\n\n- b\n```\n'), [{ raw: '# A\n\n- b', props: { title: 'My notes' } }]);
  assert.deepEqual(read('```md doc view=label\nx\n```\n', 'md'), [{ raw: 'x', props: { view: 'label', format: 'md' } }]);
  // in an item, its indentation taken off
  assert.deepEqual(read('- a\n  ```mdx doc\n  - b\n    - c\n  ```\n')[0].raw, '- b\n  - c');
  for (const text of ['```mdx\nx\n```\n', '```js doc\nx\n```\n', '```mdx title="doc"\nx\n```\n', '```mdx doc\nnever closed\n']) assert.deepEqual(read(text), [], text);
});

test('mdx-doc-3: written, it is read back as it was, whatever stands in it', () => {
  for (const raw of ['', 'x', '```js\na\n```', '````\n```\n````', '  ```\n  in an item\n  ```', '<MdxDoc>\n</', '~~~\nx\n~~~', 'a\n\n\nb']) {
    const text = `before\n\n${mdxDocForm.write({ raw, props: { title: 'T "q"' } })}\n\nafter\n`;
    const list = read(text);
    assert.equal(list.length, 1, text);
    assert.equal(list[0].raw, raw, text);
  }
  assert.equal(mdxDocForm.write({ raw: 'x', props: {} }), '```mdx doc\nx\n```');
  assert.equal(mdxDocForm.write({ raw: 'x', props: { format: 'md', title: undefined, kept: true } }), '```md doc kept\nx\n```');
});

test('mdx-doc-18: a title line, or none: none where no title is said; one with no words yet is said too; not shown, its words are kept', () => {
  const shown = (text) => mdxDocTitleShownIs(mdxDocTextRead(text).props);
  assert.deepEqual(['```mdx doc\nx\n```', '```mdx doc title=A\nx\n```', '```mdx doc title=""\nx\n```', '```mdx doc title=A untitled\nx\n```'].map(shown), [false, true, true, false]);
  // shown and not shown, by the switch, and back
  const plain = '```mdx doc\n- a\n\n```js\n1\n```\n```';
  const text = '````mdx doc\n- a\n\n```js\n1\n```\n````';
  assert.equal(mdxDocTextTitleShown(text, true), '````mdx doc title=""\n- a\n\n```js\n1\n```\n````');
  assert.equal(mdxDocTextTitleShown(mdxDocTextTitleShown(text, true), false), text);
  const titled = '```md doc title="Meeting 12/19"\nx\n```';
  assert.equal(mdxDocTextTitleShown(titled, false), '```md doc title="Meeting 12/19" untitled\nx\n```');
  assert.equal(mdxDocTextTitleShown(mdxDocTextTitleShown(titled, false), true), titled);
  assert.equal(read(`${mdxDocTextTitleShown(titled, false)}\n`)[0].props.title, 'Meeting 12/19', 'the words are kept');
  // a new one has none, and a text that is no such block is left as it is
  assert.equal(shown(mdxDocOptions.sourceDefaultCreate().text), false);
  for (const other of ['', 'words', '```js\nx\n```', 'a\n\n```mdx doc\nx\n```', '```mdx doc\nnever closed']) assert.deepEqual([mdxDocTextRead(other), mdxDocTextTitleShown(other, true)], [null, other], other);
  assert.equal(mdxDocTextRead(plain)?.raw, '- a\n\n```js\n1\n```');
});

test('mdx-doc-16: written in one line, as a tag: its text is one prop, read back as it was, whatever stands in it', () => {
  for (const text of ['', 'x', 'a "b" c', 'a\nb', '```js\na\n```', '<MdxBlock text={"x"} />', '</li></Grid>', 'a } b { c', 'back\\slash and `ticks`', '日本語\n\n- 項目']) {
    const tag = mdxBlockTextBuild({ title: 'T', text });
    assert.ok(!tag.includes('\n'), JSON.stringify(text));
    const line = `before ${tag} after`;
    const scanned = jsxTagScan(line, 7);
    assert.equal(scanned.to, 7 + tag.length, tag);
    assert.equal(mdxBlockTextRead(jsxPropsRead(scanned.propList)), text, tag);
    // what the editor writes of it when it is typed in (a text without quotes or line breaks: a plain string)
    const written = jsxTagWrite(MDX_BLOCK, { ...jsxPropsRead(scanned.propList), text });
    assert.equal(mdxBlockTextRead(jsxPropsRead(jsxTagScan(written, 0).propList)), text, written);
    // between the tags of what holds it in a line, it is one thing
    const partList = lineElementListRead(`<li>${tag}</li><li>next</li>`);
    assert.deepEqual(partList.map((part) => part.name), ['li', 'li'], tag);
    assert.equal(partList[0].inner, tag);
  }
  assert.equal(mdxBlockTextBuild({}), '<MdxBlock text={""} />');
  assert.equal(mdxBlockTextBuild({ title: 'A', format: 'md', text: 'x' }), '<MdxBlock title="A" format="md" text={"x"} />');
  assert.equal(mdxBlockTextRead({}), '');
  const comp = compDefine(() => null, mdxBlockOptions);
  assert.deepEqual([comp.layout, comp.viewInBox, comp.isLiveInBox, comp.viewList.map((view) => view.name), compViewGet(comp, {}), compViewGet(comp, {}, 'box')], ['inline', 'icon', true, ['label', 'icon'], 'label', 'icon']);
  // /mdx is one action: in a field of one line this block, in a document the fenced one
  const context = { format: 'mdx', config: { compByName: { [MDX_BLOCK]: comp, [MDX_DOC]: compDefine(() => null, mdxDocOptions) } } };
  assert.equal(mdxBlockSlashAction.isOffered({ ...context, isOneLine: true }), true);
  assert.equal(mdxBlockSlashAction.isOffered({ ...context, isOneLine: false }), true);
  assert.equal(mdxBlockSlashAction.isOffered({ ...context, isOneLine: true, format: 'md' }), false);
  assert.equal(mdxBlockSlashAction.isOffered({ ...context, isOneLine: false, format: 'md' }), true);
  assert.equal(mdxBlockSlashAction.isOffered({ format: 'mdx', isOneLine: true, config: { compByName: {} } }), false);
  assert.ok(mdxBlockSlashAction.isInLine && mdxBlockSlashAction.name === mdxDocOptions.slashName);
  assert.equal(mdxBlockSlashAction.run({ ...context, isOneLine: true }).text, '<MdxBlock text={""} />');
  assert.equal(mdxBlockSlashAction.run({ ...context, isOneLine: false }).source, '```mdx doc\n\n```');
});
