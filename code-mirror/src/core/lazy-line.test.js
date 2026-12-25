import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../test-util.js';
import { liveOneLineExtension } from './one-line.js';
import { EditorState } from '@codemirror/state';

// what is typed where "§" stands: the new text with "§" where the caret goes
function typed(textWithCaret, insert) {
  const pos = textWithCaret.indexOf('§');
  const state = testStateBuild(textWithCaret.replace('§', ''));
  const next = state.update({ changes: { from: pos, insert }, selection: { anchor: pos + insert.length }, userEvent: 'input.type' }).state;
  const doc = next.doc.toString();
  return `${doc.slice(0, next.selection.main.head)}§${doc.slice(next.selection.main.head)}`;
}

test('a line typed right under a quote or an item stays apart from it', () => {
  assert.equal(typed('> a quote\n§\nasd\n', 'q'), '> a quote\n\nq§\nasd\n');
  assert.equal(typed('- an item\n§\n', 'q'), '- an item\n\nq§\n');
  // under a lazy line of the quote too
  assert.equal(typed('> a\n$x$\n§', 'q'), '> a\n$x$\n\nq§');
});

test('what belongs to the quote or the item, or starts a block, is let be', () => {
  // at the text column of the item: the item's
  assert.equal(typed('- an item\n  §\n', 'q'), '- an item\n  q§\n');
  // ">" goes on with the quote, "-" or a digit makes the next item
  assert.equal(typed('> a quote\n§', '>'), '> a quote\n>§');
  assert.equal(typed('- an item\n§', '-'), '- an item\n-§');
  assert.equal(typed('1. an item\n§', '2'), '1. an item\n2§');
  // under a paragraph of no quote or item: a line of it, as written
  assert.equal(typed('text\n§', 'q'), 'text\nq§');
  // an empty line inside the item (more of it after): not under it
  assert.equal(typed('- a\n§\n  more\n', 'q'), '- a\nq§\n  more\n');
});

test('a document of one line: a line break is a space', () => {
  const state = EditorState.create({ doc: 'a b', extensions: [liveOneLineExtension] });
  assert.equal(state.update({ changes: { from: 1, insert: '\nx\n' }, userEvent: 'input.paste' }).state.doc.toString(), 'a x  b');
});

test('a line of dashes typed under a paragraph is a rule, never the underline of a heading', () => {
  assert.equal(typed('a\n§\nb\n', '-'), 'a\n\n-§\nb\n');
  assert.equal(typed('a\n§', '='), 'a\n\n=§');
  // under an item, "-" makes the next item
  assert.equal(typed('- a\n§', '-'), '- a\n-§');
  // after a blank line already: as it is
  assert.equal(typed('a\n\n§', '-'), 'a\n\n-§');
});

test('in the source of a document, what is typed is written as it is', () => {
  const state = testStateBuild('a\n', { mode: 'source' });
  const next = state.update({ changes: { from: 2, insert: '-' }, selection: { anchor: 3 }, userEvent: 'input.type' }).state;
  assert.equal(next.doc.toString(), 'a\n-');
  const quote = testStateBuild('> q\n', { mode: 'source' });
  assert.equal(quote.update({ changes: { from: 4, insert: 'x' }, userEvent: 'input.type' }).state.doc.toString(), '> q\nx');
});

test('a line of dashes made by Enter or by a deletion stays a rule', () => {
  // Enter cutting "aaa-----" in two
  const state = testStateBuild('aaaa\naaa-----\n');
  const pos = state.doc.toString().indexOf('-');
  const next = state.update({ changes: { from: pos, insert: '\n' }, selection: { anchor: pos + 1 }, userEvent: 'input' }).state;
  assert.equal(next.doc.toString(), 'aaaa\naaa\n\n-----\n');
  assert.equal(next.doc.lineAt(next.selection.main.head).text, '-----');
  // the blank line between deleted
  const rule = testStateBuild('a\n\n---\n');
  assert.equal(rule.update({ changes: { from: 2, to: 3 }, userEvent: 'delete.backward' }).state.doc.toString(), 'a\n\n---\n');
  // a heading underlined in the text as given is kept
  const heading = testStateBuild('Title\n=====\n\ntext\n');
  assert.equal(heading.update({ changes: { from: heading.doc.length, insert: 'x' }, userEvent: 'input.type' }).state.doc.toString(), 'Title\n=====\n\ntext\nx');
});
