import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../test-util.js';
import { compDefine } from './comp-define.js';
import { liveConfigBuild } from '../live-config.js';

const Comp = () => null;
const config = liveConfigBuild({ compByName: { Callout: compDefine(Comp), Counter: compDefine(Comp), Kbd: compDefine(Comp, { isInline: true }) } });

const TEXT = 'before\n\n<Callout type="info">\nsome text\nmore text\n</Callout>\n\nafter\n';

// the text after a change of a document of the test, as the editor makes it
function changed(text, change, option = {}) {
  const state = testStateBuild(text, { config, format: 'mdx' });
  const next = state.update({ changes: change, ...option }).state;
  return { text: next.doc.toString(), caret: next.selection.main.head };
}
const at = (text, needle, offset = 0) => text.indexOf(needle) + offset;
const remove = (text, needle) => changed(text, { from: at(text, needle), to: at(text, needle) + needle.length }).text;

test('the frame of an element is not typed and not deleted', () => {
  assert.equal(remove(TEXT, 'Callout'), TEXT);
  assert.equal(remove(TEXT, '<Callout '), TEXT);
  assert.equal(remove(TEXT, '</Callout>'), TEXT);
  assert.equal(remove(TEXT, '">'), TEXT.replace('"info">', '"info>'));
  assert.equal(changed(TEXT, { from: at(TEXT, 'Callout', 3), insert: 'x' }).text, TEXT);
  assert.equal(changed(TEXT, { from: at(TEXT, '</Callout>', 2), insert: 'x' }).text, TEXT);
});

test('its props and what stands between its tags are typed', () => {
  assert.equal(remove(TEXT, 'type="info"'), TEXT.replace('type="info"', ''));
  assert.equal(changed(TEXT, { from: at(TEXT, 'type='), insert: 'title="a" ' }).text, TEXT.replace('type=', 'title="a" type='));
  assert.equal(remove(TEXT, 'some text\n'), TEXT.replace('some text\n', ''));
  assert.equal(changed(TEXT, { from: at(TEXT, 'more text', 9), insert: '\nand more' }).text, TEXT.replace('more text', 'more text\nand more'));
});

test('its tags stay on lines of their own', () => {
  // the line break after the opening tag, and the one before the closing tag
  assert.equal(changed(TEXT, { from: at(TEXT, '">\n', 2), to: at(TEXT, '">\n', 3) }).text, TEXT);
  assert.equal(changed(TEXT, { from: at(TEXT, '\n</Callout>'), to: at(TEXT, '\n</Callout>', 1) }).text, TEXT);
});

test('a change over a part of an element is made without its frame', () => {
  // from the middle of its children to beyond its end: its closing tag stays
  // on a line of its own (no line joins the element)
  const result = changed(TEXT, { from: at(TEXT, 'more text'), to: at(TEXT, 'after') });
  assert.equal(result.text, 'before\n\n<Callout type="info">\nsome text\n\n</Callout>\nafter\n');
});

test('an element is taken out as a whole', () => {
  const from = at(TEXT, '<Callout');
  const to = at(TEXT, '</Callout>', 10);
  assert.equal(changed(TEXT, { from, to }).text, 'before\n\n\n\nafter\n');
  assert.equal(changed(TEXT, { from: 0, to: TEXT.length }).text, '');
});

test('a tag with no props takes them after a space', () => {
  const text = '<Counter />\n\ntext with <Kbd>Ctrl</Kbd> in it\n';
  assert.equal(changed(text, { from: at(text, '<Kbd', 4), insert: 'x' }).text, text);
  assert.equal(changed(text, { from: at(text, '<Kbd', 4), insert: ' size="s"' }).text, text.replace('<Kbd>', '<Kbd size="s">'));
  assert.equal(remove(text, 'Ctrl'), text.replace('Ctrl', ''));
  assert.equal(remove(text, '</Kbd>'), text);
});

test('what the editor writes itself is not held back', () => {
  const result = changed(TEXT, { from: at(TEXT, '<Callout'), to: at(TEXT, '">', 2), insert: '<Callout type="warn">' }, { filter: false });
  assert.equal(result.text, TEXT.replace('info', 'warn'));
});

test('text typed at an end of a unit goes to a line of its own', () => {
  const text = 'before\n\n<Counter count={1} />\n\n- item\n  <Counter count={2} />\n- <Counter count={3} />\n';
  // after a unit of whole lines
  let result = changed(text, { from: at(text, '{1} />', 6), insert: 'x' });
  assert.equal(result.text, text.replace('{1} />\n', '{1} />\nx\n'));
  assert.equal(result.text[result.caret - 1], 'x');
  // before it
  result = changed(text, { from: at(text, '<Counter count={1}'), insert: 'x' });
  assert.equal(result.text, text.replace('<Counter count={1}', 'x\n<Counter count={1}'));
  // in a list item, at the text column of the item
  result = changed(text, { from: at(text, '{2} />', 6), insert: 'x' });
  assert.equal(result.text, text.replace('{2} />\n', '{2} />\n  x\n'));
  // before a unit standing beside its bullet: the text becomes the text of the item
  result = changed(text, { from: at(text, '<Counter count={3}'), insert: 'x' });
  assert.equal(result.text, text.replace('- <Counter count={3}', '- x\n  <Counter count={3}'));
  // a line break typed there is a line break
  result = changed(text, { from: at(text, '{1} />', 6), insert: '\n' });
  assert.equal(result.text, text.replace('{1} />\n', '{1} />\n\n'));
});

test('text typed where the end of a tag meets the marks of a style is typed', () => {
  const text = 'a **b <Kbd>K</Kbd>** c\n';
  const pos = at(text, '</Kbd>', 6);
  assert.equal(changed(text, { from: pos, insert: 'x' }, { userEvent: 'input.type' }).text, 'a **b <Kbd>K</Kbd>x** c\n');
});
