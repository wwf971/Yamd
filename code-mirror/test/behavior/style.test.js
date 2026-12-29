// The rules of styles (code-mirror/doc/behavior/style.md): what the text
// becomes. What is drawn where, what the keys and the bar do:
// code-mirror/test/ui/style.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../../src/test-util.js';
import { liveBlockThingListGet } from '../../src/core/draw.js';
import { styleEnterGet } from '../../src/style/style-enter.js';
import { headingAt, headingBackspaceChangeGet, headingEnterChangeGet, markEdgeSpecGet, pendingJoinSpecGet, runEndSpaceSpecGet, styleBarViewGet, styleToggleChangeGet } from '../../src/style/style-command.js';

// a style toggled over the first place of a needle: the new text
function toggled(text, styleName, needle, { format = 'md', length } = {}) {
  const state = testStateBuild(text, { format });
  const from = text.indexOf(needle);
  const changes = styleToggleChangeGet(state, styleName, from, from + (length ?? needle.length));
  return changes ? state.update({ changes, filter: false }).state.doc.toString() : text;
}

// a spec of the style commands applied where "§" stands: the new text, "§" at the caret
function specApplied(textWithCaret, specGet) {
  const pos = textWithCaret.indexOf('§');
  const state = testStateBuild(textWithCaret.replace('§', ''));
  const spec = specGet(state, pos);
  if (!spec) return null;
  const next = state.update({ changes: spec.changes, selection: spec.selection, filter: false }).state;
  const doc = next.doc.toString();
  return `${doc.slice(0, next.selection.main.head)}§${doc.slice(next.selection.main.head)}`;
}

// a deletion made by the author (it passes the editor's filters): the new text
function deleted(text, from, to) {
  return testStateBuild(text).update({ changes: { from, to }, userEvent: 'delete' }).state.doc.toString();
}
const at = (text, needle, offset = 0) => text.indexOf(needle) + offset;

// the styles pressed on the bar for a caret or a selection
function barPressed(text, anchor, head = anchor) {
  const state = testStateBuild(text).update({ selection: { anchor, head } }).state;
  const view = styleBarViewGet(state);
  return view && view.styleList.filter((style) => style.isOn).map((style) => style.name);
}

test('style-3: a heading: its # kept, never deleted on its own; "#" alone is not drawn as one yet', () => {
  assert.deepEqual(headingAt(testStateBuild('## Head\n'), 3), { level: 2, markFrom: 0, markTo: 2, contentFrom: 3 });
  assert.equal(deleted('# Title\n', 0, 1), '# Title\n');
  // its text deleted: an empty heading, still one
  assert.equal(deleted('# Title\n', 2, 7), '# \n');
  const headingCount = (text) => liveBlockThingListGet(testStateBuild(text)).filter((thing) => thing.name === 'heading').length;
  assert.equal(headingCount('#\n'), 0);
  assert.equal(headingCount('# \n'), 1);
  assert.equal(headingCount('## Head\n'), 1);
});

test('style-22: Backspace at the start of a heading, an empty line above: the line goes, the heading stays', () => {
  const backspaced = (text, pos) => {
    const state = testStateBuild(text, { anchor: pos });
    const spec = headingBackspaceChangeGet(state);
    return spec ? state.update({ ...spec, filter: false }).state.doc.toString() : null;
  };
  const text = 'either.\n\n## What to try\n';
  assert.equal(backspaced(text, text.indexOf('What')), 'either.\n## What to try\n');
  // two empty lines: one at a time
  assert.equal(backspaced('a\n\n\n# H\n', 6), 'a\n\n# H\n');
  // no empty line above: left to the marks (the heading becomes a paragraph)
  assert.equal(backspaced('either.\n## What\n', 11), null);
  // not at the start of its text
  assert.equal(backspaced(text, text.indexOf('hat')), null);
  // the empty line that ends a list is no line on the page: left alone
  assert.equal(backspaced('- a\n\n## H\n', 8), null);
});

test('style-23: Enter at the start of a heading: an empty line above it, the heading as it is', () => {
  const entered = (text, pos) => {
    const state = testStateBuild(text, { anchor: pos });
    const spec = headingEnterChangeGet(state);
    if (!spec) return null;
    const next = state.update({ ...spec, filter: false }).state;
    const doc = next.doc.toString();
    return `${doc.slice(0, next.selection.main.head)}§${doc.slice(next.selection.main.head)}`;
  };
  assert.equal(entered('either.\n## What to try\n', 11), 'either.\n\n## §What to try\n');
  assert.equal(entered('# Title\n', 2), '\n# §Title\n');
  // in its text, at its end, in an empty heading: left to the editor's Enter
  assert.equal(entered('## What to try\n', 7), null);
  assert.equal(entered('## What\n', 7), null);
  assert.equal(entered('## \n', 3), null);
});

test('style-4: the bar shows in styled text, over a selection, on a heading, in a link; its buttons pressed by what is there', () => {
  const text = 'plain **bold *both*** [a link](https://x.org)\n\n## Head\n';
  assert.equal(barPressed(text, 2), null);
  assert.deepEqual(barPressed(text, at(text, 'bold', 2)), ['strong']);
  // at the end of bold text: what is typed there is bold
  assert.deepEqual(barPressed(text, at(text, 'bold', 4)), ['strong']);
  assert.deepEqual(barPressed(text, at(text, 'both', 2)), ['strong', 'emphasis']);
  // before the opening marks: not bold, no bar
  assert.equal(barPressed(text, at(text, '**')), null);
  // a selection of plain text: the bar, nothing pressed
  assert.deepEqual(barPressed(text, 0, 5), []);
  const linkState = testStateBuild(text, { anchor: at(text, 'link', 2) });
  assert.equal(styleBarViewGet(linkState).link.href, 'https://x.org');
  assert.deepEqual(styleBarViewGet(testStateBuild(text, { anchor: at(text, 'Head', 2) })).heading, { level: 2 });
  // read only: none
  assert.equal(styleBarViewGet(testStateBuild(text, { anchor: at(text, 'bold', 2), mode: 'view' })), null);
});

test('style-8: a style given to a selection, taken away when all of it has it', () => {
  for (const [name, written] of [['strong', '**word**'], ['emphasis', '*word*'], ['underline', '<u>word</u>'], ['strike', '~~word~~'], ['highlight', '==word=='], ['codeInline', '`word`']]) {
    assert.equal(toggled('a word here', name, 'word'), `a ${written} here`);
    assert.equal(toggled(`a ${written} here`, name, 'word'), 'a word here');
  }
  // underline in MDX too
  assert.equal(toggled('a word here', 'underline', 'word', { format: 'mdx' }), 'a <u>word</u> here');
  // part of the selection in the style: given to all of it
  assert.equal(toggled('**bold** plain', 'strong', 'bold** plain'), '**bold plain**');
});

test('style-9: styles stack, each given and taken away on its own', () => {
  let text = 'a word here';
  for (const name of ['strong', 'emphasis', 'underline', 'strike']) text = toggled(text, name, 'word');
  assert.equal(text, 'a ***<u>~~word~~</u>*** here');
  assert.equal(toggled(text, 'strong', 'word'), 'a *<u>~~word~~</u>* here');
  assert.equal(toggled(text, 'underline', 'word'), 'a ***~~word~~*** here');
  assert.equal(toggled(text, 'strike', 'word'), 'a ***<u>word</u>*** here');
});

test('style-13: the marks written read back as the styles shown', () => {
  // the spaces at the ends of a selection stay outside the marks ("** word**" is no bold)
  assert.equal(toggled('a word here', 'strong', ' word '), 'a **word** here');
  // a style taken from part of a run cuts it in two, with marks both halves can close
  assert.equal(toggled('**one two three**', 'strong', 'two'), '**one** two **three**');
  assert.equal(toggled('__one two__', 'strong', 'one'), 'one **two**');
  // a selection cutting another run takes it in whole: the marks nest
  assert.equal(toggled('plain *it al* end', 'strong', 'plain *it'), '**plain *it al*** end');
  assert.equal(toggled('**a *b* c**', 'strong', 'a *b'), 'a *b* **c**');
  // runs of the same style inside are joined
  assert.equal(toggled('a **b** c', 'strong', 'a **b** c'), '**a b c**');
  // block by block
  assert.equal(toggled('one\n\ntwo\n', 'strong', 'one\n\ntwo'), '**one**\n\n**two**\n');
  assert.equal(toggled('# Title\n\n- item\n', 'emphasis', 'Title\n\n- item'), '# *Title*\n\n- *item*\n');
});

test('style-15: a space typed at the end of bold text goes after its marks, bold kept; the next letter takes the marks along', () => {
  const space = (text) => specApplied(text, (state, pos) => runEndSpaceSpecGet(state, pos, ' '));
  assert.equal(space('a **bold§** here'), 'a **bold** § here');
  assert.deepEqual(runEndSpaceSpecGet(testStateBuild('**b**'), 3, ' ').nameList, ['strong']);
  assert.equal(space('***both§***'), '***both*** §');
  assert.equal(space('a ~~gone§~~'), 'a ~~gone~~ §');
  // inside the text: typed as it is
  assert.equal(space('**bo§ld**'), null);
  const typed = (text, nameList) => specApplied(text, (state, pos) => pendingJoinSpecGet(state, pos, 'x', nameList));
  assert.equal(typed('a **bold** §', ['strong']), 'a **bold x§**');
  assert.equal(typed('***both*** §', ['emphasis', 'strong']), '***both x§***');
  // other styles pending than those of the run: not joined
  assert.equal(typed('a **bold** §', ['emphasis']), null);
});

test('style-16: text typed right against the marks, where it would break them, goes inside the run', () => {
  const typed = (text, insert = '2') => specApplied(text, (state, pos) => markEdgeSpecGet(state, pos, insert));
  assert.equal(typed('**2/**§'), '**2/2§**');
  assert.equal(typed('a ***b/***§ c'), 'a ***b/2§*** c');
  assert.equal(typed('§**(a)**', 'x'), '**x§(a)**');
  // where the marks hold: typed where it is
  assert.equal(typed('**bold**§'), null);
  assert.equal(typed('**2/**§', ' '), null);
  // the mark that closes the style, typed: the caret after it, not among the marks
  assert.equal(typed('**two*§', '*'), null);
  assert.equal(typed('***two**§', '*'), null);
  // the backquote closing code whose words read as styled text until then
  assert.equal(typed('- `__init__§', '`'), null);
  assert.equal(typed('a `**kwargs**§ b', '`'), null);
});

test('style-19: the marks of a style are never deleted on their own', () => {
  const text = 'a **bold** b';
  assert.equal(deleted(text, at(text, '**'), at(text, '**', 1)), text);
  assert.equal(deleted(text, at(text, '** b'), at(text, '** b', 2)), text);
  // a selection from inside the bold text to after it keeps the closing marks
  assert.equal(deleted(text, at(text, 'ld'), text.length), 'a **bo**');
  // taken whole, it goes
  assert.equal(deleted(text, at(text, '**'), at(text, '** b', 2)), 'a  b');
  // a link's address is not deleted in place
  const link = 'see [the site](https://x.org) now';
  assert.equal(deleted(link, at(link, 'x.org'), at(link, 'x.org', 1)), link);
});

test('style-20: the last letter of styled text deleted takes its marks', () => {
  assert.equal(deleted('a **b** c', 4, 5), 'a  c');
  assert.equal(deleted('a ***b*** c', 5, 6), 'a  c');
  assert.equal(deleted('a ~~b~~ c', 4, 5), 'a  c');
  assert.equal(deleted('a [x](u) c', 3, 4), 'a  c');
  // replaced, it stays
  const state = testStateBuild('a **b** c');
  assert.equal(state.update({ changes: { from: 4, to: 5, insert: 'z' } }).state.doc.toString(), 'a **z** c');
});

test('style-21: in code, marks are text: no other style given, a space typed as it is, no bar in a code block', () => {
  assert.equal(toggled('a `code here` b', 'strong', 'code'), 'a `code here` b');
  assert.equal(toggled('a `x **y** z` b', 'strong', '**y**'), 'a `x **y** z` b');
  assert.equal(specApplied('`code§`', (state, pos) => runEndSpaceSpecGet(state, pos, ' ')), null);
  // code itself: written with fences longer than the backquotes it holds
  assert.equal(toggled('a b`c d', 'codeInline', 'b`c'), 'a ``b`c`` d');
  const block = '```\n**bold** in a block\n```\n';
  assert.equal(styleBarViewGet(testStateBuild(block, { anchor: at(block, 'bold', 2) })), null);
});

test('style-24: Enter in styled text: the style ends before the line break; in the middle of it, it goes on after', () => {
  const entered = (text) => specApplied(text, styleEnterGet);
  // at its end, in an item, a quote, a paragraph; inside another style; a link
  assert.equal(entered('- **two§**\n'), '- **two**\n- §\n');
  assert.equal(entered('1. ~~two§~~\n2. b\n'), '1. ~~two~~\n2. §\n3. b\n');
  assert.equal(entered('> `two§`\n'), '> `two`\n> §\n');
  assert.equal(entered('**two§**\n'), '**two**\n§\n');
  assert.equal(entered('- **a *b§***\n'), '- **a *b***\n- §\n');
  assert.equal(entered('- [link§](https://x.org)\n'), '- [link](https://x.org)\n- §\n');
  // at its start: the whole goes down
  assert.equal(entered('- **§two**\n'), '- \n- §**two**\n');
  // in the middle, and in the middle of the outer one of two
  assert.equal(entered('- **on§e**\n'), '- **on**\n- §**e**\n');
  assert.equal(entered('- **one §two**\n'), '- **one**\n- §**two**\n');
  assert.equal(entered('- **one§ two**\n'), '- **one**\n- §**two**\n');
  assert.equal(entered('- **a *b§* c**\n'), '- **a *b***\n- §**c**\n');
  assert.equal(entered('- [li§nk](https://x.org)\n'), '- [li](https://x.org)\n- §[nk](https://x.org)\n');
  // the caret among the marks themselves: at that end of the text
  assert.equal(entered('- **two*§*\n'), '- **two**\n- §\n');
  assert.equal(entered('- *§*two**\n'), '- \n- §**two**\n');
  // no style around the caret: the Enter there is
  assert.equal(entered('- **two** x§\n'), null);
});
