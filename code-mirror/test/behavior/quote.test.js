// The rules of quotes (code-mirror/doc/behavior/quote.md): what the text
// becomes. What is drawn where: code-mirror/test/ui/quote.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureSyntaxTree } from '@codemirror/language';
import { testStateBuild } from '../../src/test-util.js';
import { liveBlockField } from '../../src/core/draw.js';
import { quoteLeaveEnter } from '../../src/core/lazy-line.js';

const caretMarked = (state) => {
  const doc = state.doc.toString();
  const head = state.selection.main.head;
  return `${doc.slice(0, head)}§${doc.slice(head)}`;
};

// what the author types where "§" stands
function typed(textWithCaret, insert) {
  const pos = textWithCaret.indexOf('§');
  const state = testStateBuild(textWithCaret.replace('§', ''));
  return caretMarked(state.update({ changes: { from: pos, insert }, selection: { anchor: pos + insert.length }, userEvent: 'input.type' }).state);
}

// Enter where "§" stands, as a view runs the command of the key: the text
// after, or null when the command leaves it to the editor's own Enter
function entered(textWithCaret) {
  const pos = textWithCaret.indexOf('§');
  const view = {
    state: testStateBuild(textWithCaret.replace('§', ''), { anchor: pos }),
    dispatch(spec) { view.state = view.state.update(spec).state; },
  };
  return quoteLeaveEnter(view) ? caretMarked(view.state) : null;
}

const hiddenListGet = (text) => {
  const state = testStateBuild(text);
  return state.field(liveBlockField).seamList.map((seam) => text.slice(seam.from, seam.to));
};

// the blocks of the top of a text: [name, text]
function blockList(text) {
  const state = testStateBuild(text);
  const list = [];
  ensureSyntaxTree(state, state.doc.length, 1000).topNode.cursor().iterate((node) => {
    if (node.name === 'Document') return true;
    list.push([node.name, text.slice(node.from, node.to)]);
    return false;
  });
  return list;
}

test('quote-2: the empty line ending a quote after its text is no line on the page', () => {
  assert.ok(hiddenListGet('> a quote\n\nafter\n').includes('\n'));
  // between two quotes, and as the last line: shown
  assert.ok(!hiddenListGet('> one\n\n> two\n').includes('\n'));
  assert.ok(!hiddenListGet('> a quote\n').includes('\n'));
});

test('quote-3: text typed right under a quote is a paragraph of its own', () => {
  assert.equal(typed('> a quote\n§', 'q'), '> a quote\n\nq§');
  // the line after it is not taken into the quote either
  const text = typed('> a quote\n§\nasd\n', 'q');
  assert.equal(text, '> a quote\n\nq§\nasd\n');
  assert.deepEqual(blockList(text.replace('§', '')), [['Blockquote', '> a quote'], ['Paragraph', 'q\nasd']]);
  // under a line of the quote with no mark (more of its text): the same
  assert.equal(typed('> a\n$x$\n§', 'q'), '> a\n$x$\n\nq§');
  // the empty line written before it is no line on the page: it stays on its row
  assert.ok(hiddenListGet('> a quote\n\nq').includes('\n'));
});

test('quote-4: ">" typed right under a quote is more of it', () => {
  assert.equal(typed('> a quote\n§', '>'), '> a quote\n>§');
  assert.deepEqual(blockList('> a quote\n> more\n'), [['Blockquote', '> a quote\n> more']]);
});

test('quote-5: Enter on the last line of a quote with only its mark ends the quote', () => {
  assert.equal(entered('> a quote\n> §'), '> a quote\n\n§');
  // with more after the quote: the caret on a line of its own under it
  const left = entered('> a quote\n> §\n\nafter\n');
  assert.ok(left.startsWith('> a quote\n\n§'), left);
  assert.ok(!left.split('§')[0].endsWith('> '), 'the mark gone');
  // what is typed there is not the quote's
  assert.equal(typed('> a quote\n\n§', 'x'), '> a quote\n\nx§');
  assert.deepEqual(blockList('> a quote\n\nx'), [['Blockquote', '> a quote'], ['Paragraph', 'x']]);
  // more of the quote after it: the editor's own Enter
  assert.equal(entered('> a quote\n> §\n> more\n'), null);
});

test('quote-6: dashes typed in a quote right under its text make a divider, never a heading', () => {
  const text = typed('> a\n> §', '-');
  assert.equal(text, '> a\n>\n> -§');
  assert.equal(typed(text, '--').replace('§', ''), '> a\n>\n> ---');
  const state = testStateBuild('> a\n>\n> ---');
  let names = '';
  ensureSyntaxTree(state, state.doc.length, 1000).iterate({ enter(node) { names += `${node.name} `; } });
  assert.match(names, /HorizontalRule/);
  assert.doesNotMatch(names, /SetextHeading/);
});
