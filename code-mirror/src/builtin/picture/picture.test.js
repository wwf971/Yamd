import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { testStateBuild } from '../../test-util.js';
import { pictureAltRead, pictureAltWrite, pictureIsRow } from './picture-alt.js';
import { lineLeadGet, pictureAlignSpecGet, pictureFind, pictureListGet, pictureRemoveSpecGet, pictureRowTypedSpecGet, pictureSizeSpecGet } from './picture-edit.js';
import { pictureLeadsLine, pictureUploadBeginSpecGet, pictureUploadEffect, pictureUploadEndSpecGet, pictureUploadField, pictureUploadListGet } from './picture-upload.js';

const stateOf = (text, option = {}) => {
  const state = testStateBuild(text, option);
  ensureSyntaxTree(state, state.doc.length, 1000);
  return state;
};
// the text after a spec is applied
const applied = (state, spec) => state.update(spec).state.doc.toString();

test('the display options of a picture: read from its alt text, and written back', () => {
  assert.deepEqual(pictureAltRead('a field'), { alt: 'a field', align: 'inline', width: null, height: null });
  assert.deepEqual(pictureAltRead('a field|300'), { alt: 'a field', align: 'inline', width: 300, height: null });
  assert.deepEqual(pictureAltRead('a field|300x200'), { alt: 'a field', align: 'inline', width: 300, height: 200 });
  assert.deepEqual(pictureAltRead('a field|center|480'), { alt: 'a field', align: 'center', width: 480, height: null });
  assert.deepEqual(pictureAltRead('a field| Right '), { alt: 'a field', align: 'right', width: null, height: null }, 'any case, spaces around');
  // a word that is neither is part of the alt text, where it stands
  assert.deepEqual(pictureAltRead('a|b|left|c'), { alt: 'a|b|c', align: 'left', width: null, height: null });
  assert.deepEqual(pictureAltRead('x|0'), { alt: 'x|0', align: 'inline', width: null, height: null }, 'no size of nothing');
  assert.equal(pictureAltWrite({ alt: 'a field' }), 'a field', 'inline and no size write nothing more');
  assert.equal(pictureAltWrite({ alt: 'a field', align: 'center', width: 480 }), 'a field|center|480');
  assert.equal(pictureAltWrite({ alt: 'a field', align: 'inline', width: 300, height: 200 }), 'a field|300x200');
  for (const text of ['a field', 'a field|left', 'a field|right|240', 'a field|100x50']) assert.equal(pictureAltWrite(pictureAltRead(text)), text, `"${text}" written back as it was`);
  assert.equal(pictureIsRow('center'), true);
  assert.equal(pictureIsRow('inline'), false);
});

test('what leads a line: its quote marks, its indentation, its list marker as spaces', () => {
  assert.deepEqual(lineLeadGet('- text'), { lead: '- ', pad: '  ' });
  assert.deepEqual(lineLeadGet('  10. text'), { lead: '  10. ', pad: '      ' });
  assert.deepEqual(lineLeadGet('> - text'), { lead: '> - ', pad: '>   ' });
  assert.deepEqual(lineLeadGet('text'), { lead: '', pad: '' });
});

test('a picture found at a position: in it, or at one of its ends', () => {
  const text = 'see ![a|center|240](x.png) here';
  const state = stateOf(text);
  const picture = pictureFind(state, 4);
  assert.equal(picture.from, 4);
  assert.equal(picture.to, 4 + '![a|center|240](x.png)'.length);
  assert.equal(picture.src, 'x.png');
  assert.equal(picture.align, 'center');
  assert.equal(picture.width, 240);
  assert.equal(text.slice(picture.altFrom, picture.altTo), 'a|center|240');
  assert.equal(pictureFind(state, picture.to).from, 4, 'at its end');
  assert.equal(pictureFind(state, 1), undefined);
  assert.equal(pictureListGet(stateOf('![a](1) and ![b](2)')).length, 2);
});

test('centered, a picture in a list item takes a row of its own: line breaks at the item\'s text column', () => {
  const text = '- text before ![a](x.png) and after it\n';
  const state = stateOf(text);
  const picture = pictureFind(state, text.indexOf('!'));
  assert.equal(applied(state, pictureAlignSpecGet(state, picture, 'center')), '- text before\n  ![a|center](x.png)\n  and after it\n');
  // nothing beside it: only its alt text changes
  const alone = '- ![a|240](x.png)\n';
  const stateAlone = stateOf(alone);
  assert.equal(applied(stateAlone, pictureAlignSpecGet(stateAlone, pictureFind(stateAlone, 2), 'left')), '- ![a|left|240](x.png)\n');
  // a picture followed by spaces alone (as a host writes it after a paste): the spaces go, no row is left under it
  const spaced = '- ![a](x.png) \n';
  const stateSpaced = stateOf(spaced);
  assert.equal(applied(stateSpaced, pictureAlignSpecGet(stateSpaced, pictureFind(stateSpaced, 2), 'center')), '- ![a|center](x.png)\n');
  // back to inline: the alt text alone (the line breaks stay)
  const row = '- text\n  ![a|center](x.png)\n';
  const stateRow = stateOf(row);
  assert.equal(applied(stateRow, pictureAlignSpecGet(stateRow, pictureFind(stateRow, row.indexOf('!')), 'inline')), '- text\n  ![a](x.png)\n');
  // in a quote, the line of its own keeps the quote mark
  const quote = '> see ![a](x.png)\n';
  const stateQuote = stateOf(quote);
  assert.equal(applied(stateQuote, pictureAlignSpecGet(stateQuote, pictureFind(stateQuote, quote.indexOf('!')), 'right')), '> see\n> ![a|right](x.png)\n');
});

test('the size of a picture, and its text taken away', () => {
  const text = 'a ![b|center](x.png) c';
  const state = stateOf(text);
  const picture = pictureFind(state, 2);
  assert.equal(applied(state, pictureSizeSpecGet(state, picture, 480)), 'a ![b|center|480](x.png) c');
  const sized = stateOf('![b|480](x.png)');
  assert.equal(applied(sized, pictureSizeSpecGet(sized, pictureFind(sized, 0), null)), '![b](x.png)', 'Original: no size');
  // between two spaces, one of them goes too
  assert.equal(applied(state, pictureRemoveSpecGet(state, picture)), 'a c');
  // alone on a line that is no list item: the line goes with it
  const alone = 'one\n![b](x.png)\ntwo';
  const stateAlone = stateOf(alone);
  assert.equal(applied(stateAlone, pictureRemoveSpecGet(stateAlone, pictureFind(stateAlone, 4))), 'one\ntwo');
  // in a list item: the item stays
  const item = '- ![b](x.png)\n';
  const stateItem = stateOf(item);
  assert.equal(applied(stateItem, pictureRemoveSpecGet(stateItem, pictureFind(stateItem, 2))), '- \n');
});

test('text typed beside a picture on a row of its own goes to a line of its own', () => {
  const text = '- ![a|center](x.png)\n';
  const state = stateOf(text);
  const end = text.indexOf('\n');
  assert.equal(applied(state, pictureRowTypedSpecGet(state, end, 'x')), '- ![a|center](x.png)\n  x\n');
  assert.equal(applied(state, pictureRowTypedSpecGet(state, 2, 'x')), '- x\n  ![a|center](x.png)\n');
  // an inline picture: typed in the line, as any text
  const inline = stateOf('a ![b](x.png)');
  assert.equal(pictureRowTypedSpecGet(inline, inline.doc.length, 'x'), null);
});

test('a picture leading its line: alone on it, or right after a list marker', () => {
  const text = '- ![a](x)\ntext ![b](y)\n![c](z)';
  const state = stateOf(text);
  assert.equal(pictureLeadsLine(state.doc, text.indexOf('![a')), true);
  assert.equal(pictureLeadsLine(state.doc, text.indexOf('![b')), false);
  assert.equal(pictureLeadsLine(state.doc, text.indexOf('![c')), true);
});

test('a picture on its way: a box at the caret, mapped through the changes, then its text written there', () => {
  let state = EditorState.create({ doc: 'one two', selection: { anchor: 4 }, extensions: [pictureUploadField] });
  state = state.update(pictureUploadBeginSpecGet(state, 'u1', { previewUrl: 'blob:x', name: 'p.png' })).state;
  assert.deepEqual(pictureUploadListGet(state).map(({ id, pos, name }) => ({ id, pos, name })), [{ id: 'u1', pos: 4, name: 'p.png' }]);
  assert.equal(state.doc.toString(), 'one two', 'nothing written yet');
  // typed at the caret right after the box: the box stays before it
  state = state.update({ changes: { from: 4, insert: 'big ' }, selection: { anchor: 8 } }).state;
  assert.equal(pictureUploadListGet(state)[0].pos, 4);
  // something written before it moves it along
  state = state.update({ changes: { from: 0, insert: '> ' } }).state;
  assert.equal(pictureUploadListGet(state)[0].pos, 6);
  const end = pictureUploadEndSpecGet(state, 'u1', '![p](asset:1)');
  state = state.update(end).state;
  assert.equal(state.doc.toString(), '> one ![p](asset:1)big two');
  assert.deepEqual(pictureUploadListGet(state), []);
  assert.equal(pictureUploadEndSpecGet(state, 'u1', 'x'), null, 'ended once');
  // a selection is replaced by the box, as typing would; two at once; one that fails
  let other = EditorState.create({ doc: 'abcdef', selection: { anchor: 1, head: 3 }, extensions: [pictureUploadField] });
  other = other.update(pictureUploadBeginSpecGet(other, 'a')).state;
  assert.equal(other.doc.toString(), 'adef');
  other = other.update({ selection: { anchor: 4 } }).state;
  other = other.update(pictureUploadBeginSpecGet(other, 'b')).state;
  assert.deepEqual(pictureUploadListGet(other).map((one) => one.pos), [1, 4]);
  other = other.update({ effects: pictureUploadEffect.failSet.of({ id: 'a', message: 'too large' }) }).state;
  assert.equal(pictureUploadListGet(other)[0].message, 'too large');
  // the caret right after the box goes after the picture written
  other = other.update({ selection: { anchor: 4 } }).state;
  other = other.update(pictureUploadEndSpecGet(other, 'b', '![b](2)')).state;
  assert.equal(other.doc.toString(), 'adef![b](2)');
  assert.equal(other.selection.main.head, 'adef![b](2)'.length);
});
