import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../test-util.js';
import { headingAt, inlineRunListGet, markEdgeSpecGet, pendingJoinSpecGet, runEndSpaceSpecGet, styleBarViewGet, styleToggleChangeGet, textBlockListGet } from './style-command.js';

// a style toggled over the first occurrence of a text, the new text
function toggled(text, styleName, needle, { format = 'md', offset = 0, length } = {}) {
  const state = testStateBuild(text, { format });
  const from = text.indexOf(needle) + offset;
  const changes = styleToggleChangeGet(state, styleName, from, from + (length ?? needle.length));
  return changes ? state.update({ changes, filter: false }).state.doc.toString() : text;
}

test('a style is given to a selection, and taken away again', () => {
  assert.equal(toggled('a word here', 'strong', 'word'), 'a **word** here');
  assert.equal(toggled('a **word** here', 'strong', 'word'), 'a word here');
  assert.equal(toggled('a word here', 'emphasis', 'word'), 'a *word* here');
  assert.equal(toggled('a word here', 'strike', 'word'), 'a ~~word~~ here');
  assert.equal(toggled('a word here', 'highlight', 'word'), 'a ==word== here');
  assert.equal(toggled('a word here', 'codeInline', 'word'), 'a `word` here');
  assert.equal(toggled('a `word` here', 'codeInline', 'word'), 'a word here');
});

test('underline is written as the HTML element, in Markdown and in MDX', () => {
  assert.equal(toggled('a word here', 'underline', 'word'), 'a <u>word</u> here');
  assert.equal(toggled('a <u>word</u> here', 'underline', 'word'), 'a word here');
  assert.equal(toggled('a word here', 'underline', 'word', { format: 'mdx' }), 'a <u>word</u> here');
  assert.equal(toggled('a <u>word</u> here', 'underline', 'word', { format: 'mdx' }), 'a word here');
  assert.equal(toggled('<u>one two</u>', 'underline', 'one'), 'one <u>two</u>');
});

test('styles stack: each is given and taken away on its own', () => {
  let text = 'a word here';
  for (const name of ['strong', 'emphasis', 'underline', 'strike']) text = toggled(text, name, 'word');
  assert.equal(text, 'a ***<u>~~word~~</u>*** here');
  // one taken away, the others kept
  assert.equal(toggled(text, 'strong', 'word'), 'a *<u>~~word~~</u>* here');
  assert.equal(toggled(text, 'underline', 'word'), 'a ***~~word~~*** here');
  assert.equal(toggled(text, 'strike', 'word'), 'a ***<u>word</u>*** here');
});

test('a cut never falls inside a run nested in the one it cuts', () => {
  // bold taken from "a" to inside the italic "b": the italic run comes out whole
  assert.equal(toggled('**a *b* c**', 'strong', 'a *b', { length: 'a *b'.length }), 'a *b* **c**');
  assert.equal(toggled('**a *b* c**', 'strong', 'b* c', { length: 'b* c'.length }), '**a** *b* c');
});

test('the spaces at the ends of a selection stay outside the marks', () => {
  assert.equal(toggled('a word here', 'strong', ' word '), 'a **word** here');
});

test('taking a style from part of a run cuts the run in two', () => {
  assert.equal(toggled('**one two three**', 'strong', 'two'), '**one** two **three**');
  assert.equal(toggled('**one two**', 'strong', 'one'), 'one **two**');
  assert.equal(toggled('**one two**', 'strong', 'two'), '**one** two');
  // a run written with "_" gets marks the two halves agree on
  assert.equal(toggled('__one two__', 'strong', 'one'), 'one **two**');
});

test('a selection that cuts another run takes it in whole, so that the marks nest', () => {
  assert.equal(toggled('plain *it al* end', 'strong', 'plain *it', { length: 'plain *it'.length }), '**plain *it al*** end');
  // runs of the same style inside are joined into the new one
  assert.equal(toggled('a **b** c', 'strong', 'a **b** c'), '**a b c**');
});

test('a selection partly in the style is given it; all in it, it is taken away', () => {
  assert.equal(toggled('**bold** plain', 'strong', 'bold** plain', { length: 'bold** plain'.length }), '**bold plain**');
});

test('nothing is styled inside code but code', () => {
  assert.equal(toggled('a `code here` b', 'strong', 'code'), 'a `code here` b');
  assert.equal(toggled('a b`c d', 'codeInline', 'b`c'), 'a ``b`c`` d');
  assert.equal(toggled('a `b d', 'codeInline', '`b'), 'a `` `b `` d');
});

test('a selection over several blocks is styled block by block', () => {
  assert.equal(toggled('one\n\ntwo\n', 'strong', 'one\n\ntwo'), '**one**\n\n**two**\n');
  assert.equal(toggled('# Title\n\n- item\n', 'emphasis', 'Title\n\n- item'), '# *Title*\n\n- *item*\n');
});

test('the text blocks and runs a range touches', () => {
  const state = testStateBuild('# Head **b** #\n\n- [ ] task [l](u)\n');
  assert.deepEqual(textBlockListGet(state, 0, state.doc.length).map((block) => [block.name, state.doc.sliceString(block.contentFrom, block.contentTo)]),
    [['ATXHeading1', 'Head **b**'], ['Task', 'task [l](u)']]);
  const runList = inlineRunListGet(state, 0, state.doc.length);
  assert.deepEqual(runList.map((run) => [run.name, state.doc.sliceString(run.contentFrom, run.contentTo)]), [['strong', 'b'], ['link', 'l']]);
  assert.equal(runList[1].link.href, 'u');
  assert.deepEqual(headingAt(state, 3), { level: 1, markFrom: 0, markTo: 1, contentFrom: 2 });
});

test('the bar: shown in styled text and over a selection, its buttons pressed by what is there', () => {
  const text = 'plain **bold *both*** [a link](https://x.org)\n';
  const pressed = (view) => view.styleList.filter((style) => style.isOn).map((style) => style.name);
  // the caret in plain text: no bar
  assert.equal(styleBarViewGet(testStateBuild(text, { anchor: 2 })), null);
  // in bold, at the end of the bold text (what is typed there is bold)
  assert.deepEqual(pressed(styleBarViewGet(testStateBuild(text, { anchor: text.indexOf('bold') + 4 }))), ['strong']);
  assert.deepEqual(pressed(styleBarViewGet(testStateBuild(text, { anchor: text.indexOf('both') + 2 }))), ['strong', 'emphasis']);
  // before the opening marks: not bold
  assert.equal(styleBarViewGet(testStateBuild(text, { anchor: text.indexOf('**') })), null);
  // in a link: its address
  assert.equal(styleBarViewGet(testStateBuild(text, { anchor: text.indexOf('link') })).link.href, 'https://x.org');
  // a selection: what all of it has
  const state = testStateBuild(text);
  const selected = state.update({ selection: { anchor: text.indexOf('bold'), head: text.indexOf('both') + 4 } }).state;
  assert.deepEqual(pressed(styleBarViewGet(selected)), ['strong']);
  // read only: none
  assert.equal(styleBarViewGet(testStateBuild(text, { anchor: text.indexOf('bold') + 2, mode: 'view' })), null);
});


// typed where "§" stands, by a spec of the style commands: the new text with "§" at the caret
function specApplied(textWithCaret, specGet) {
  const pos = textWithCaret.indexOf('§');
  const state = testStateBuild(textWithCaret.replace('§', ''));
  const spec = specGet(state, pos);
  if (!spec) return null;
  const next = state.update({ changes: spec.changes, selection: spec.selection, filter: false }).state;
  const doc = next.doc.toString();
  return `${doc.slice(0, next.selection.main.head)}§${doc.slice(next.selection.main.head)}`;
}

test('a space typed at the end of bold text goes after its marks, the style kept for what follows', () => {
  const space = (text) => specApplied(text, (state, pos) => runEndSpaceSpecGet(state, pos, ' '));
  assert.equal(space('a **bold§** here'), 'a **bold** § here');
  assert.equal(runEndSpaceSpecGet(testStateBuild('**b**'), 3, ' ').nameList.join(), 'strong');
  // two styles closing there
  assert.equal(space('***both§***'), '***both*** §');
  // inside the text, or in code or underline (a space closes them all the same): typed as it is
  assert.equal(space('**bo§ld**'), null);
  assert.equal(space('`code§`'), null);
  assert.equal(space('<u>under§</u>'), null);
});

test('the next letter typed takes the marks along: the run goes on', () => {
  const typed = (text, nameList) => specApplied(text, (state, pos) => pendingJoinSpecGet(state, pos, 'x', nameList));
  assert.equal(typed('a **bold** §', ['strong']), 'a **bold x§**');
  assert.equal(typed('a **bold**  §', ['strong']), 'a **bold  x§**');
  assert.equal(typed('***both*** §', ['emphasis', 'strong']), '***both x§***');
  // other styles pending than those of the run: no joining
  assert.equal(typed('a **bold** §', ['emphasis']), null);
});

test('text typed right against marks, where it would stop them being marks, goes inside the run', () => {
  const typed = (text, insert = '2') => specApplied(text, (state, pos) => markEdgeSpecGet(state, pos, insert));
  // a closing "**" after a "/" closes only before a space or a mark
  assert.equal(typed('**2/**§'), '**2/2§**');
  assert.equal(typed('a ***b/***§ c'), 'a ***b/2§*** c');
  // an opening "**" before a "(" opens only after a space or a mark
  assert.equal(typed('§**(a)**', 'x'), '**x§(a)**');
  // where the marks hold, typed as it is: after bold text the letter is plain
  assert.equal(typed('**bold**§'), null);
  assert.equal(typed('**2/**§', ' '), null);
});
