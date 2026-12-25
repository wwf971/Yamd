// The rules of doc/behavior/picture.md, each test named by its rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureSyntaxTree } from '@codemirror/language';
import { testStateBuild } from '../../src/test-util.js';
import { liveSourceField } from '../../src/core/source.js';
import { pictureSourceRead } from '../../src/builtin/picture/picture-alt.js';
import { pictureEmptyAtCaret, pictureFind, pictureSourceSpecGet, pictureSrcSpecGet } from '../../src/builtin/picture/picture-edit.js';

const stateOf = (text) => {
  const state = testStateBuild(text);
  ensureSyntaxTree(state, state.doc.length, 1000);
  return state;
};

test('picture-1: its Markdown is read for the field under it; no source of the text is opened in its place', () => {
  const text = '- item\n- ![a field|240](asset:curl)\n';
  const state = stateOf(text);
  const picture = pictureFind(state, text.indexOf('!['));
  // what the field opens with: the picture's own text, whole
  assert.equal(state.doc.sliceString(picture.from, picture.to), '![a field|240](asset:curl)');
  // the text is drawn as it was: no source is open
  assert.equal(state.field(liveSourceField, false) ?? null, null);
});

test('picture-2: what is typed is drawn as it is typed; text that is no picture yet leaves it as it was', () => {
  assert.deepEqual(pictureSourceRead('![a field|center|360](asset:curl)'), { src: 'asset:curl', alt: 'a field', align: 'center', width: 360, height: null, view: 'full' });
  assert.deepEqual(pictureSourceRead('![a field|icon](<my file.png> "its title")'), { src: 'my file.png', alt: 'a field', align: 'inline', width: null, height: null, view: 'icon' });
  assert.equal(pictureSourceRead('![a field|360](asset:curl'), null);
  assert.equal(pictureSourceRead('[a field](asset:curl)'), null);
  assert.equal(pictureSourceRead('![a](x.png) more'), null);
});

test('picture-3: Enter writes what was typed in the picture\'s place, once; the same text writes nothing', () => {
  const text = 'see ![a field|240](asset:curl) here\n';
  const state = stateOf(text);
  const picture = pictureFind(state, text.indexOf('!['));
  const spec = pictureSourceSpecGet(state, picture, '![a field|right|300](asset:curl)');
  assert.equal(state.update(spec).state.doc.toString(), 'see ![a field|right|300](asset:curl) here\n');
  assert.equal(pictureSourceSpecGet(state, picture, '![a field|240](asset:curl)'), null);
});

test('picture-7, picture-8: the image of a picture put in and taken out; how it is displayed stays', () => {
  const state = stateOf('see ![a field|right|240](asset:curl "its title") and ![|300]()\n');
  const full = pictureFind(state, 4);
  const emptied = state.update(pictureSrcSpecGet(state, full, '')).state;
  assert.equal(emptied.doc.toString(), 'see ![a field|right|240]() and ![|300]()\n');
  const empty = pictureFind(state, state.doc.toString().lastIndexOf('!['));
  assert.deepEqual([empty.src, empty.alt, empty.width], ['', '', 300]);
  // called by the name of its file, as it had none; one that has a name keeps it
  assert.equal(state.update(pictureSrcSpecGet(state, empty, 'my shot.png', 'my [shot].png')).state.doc.toString().slice(empty.from), '![my shot .png|300](<my shot.png>)\n');
  const named = pictureFind(stateOf('![a]()'), 0);
  assert.deepEqual(pictureSrcSpecGet(state, named, 'b.png', 'b.png').changes, [{ from: 5, to: 5, insert: 'b.png' }]);
  assert.equal(pictureSourceRead('![a|480]()').src, '');
  assert.equal(pictureSourceRead('![a|480]('), null);
});

test('picture-6: the empty picture the caret stands right beside takes what is pasted; a full one, or one a space away, does not', () => {
  const text = 'a ![]() b ![c](x.png)';
  const state = stateOf(text);
  const at = (anchor, head = anchor) => pictureEmptyAtCaret(state.update({ selection: { anchor, head } }).state)?.from;
  assert.deepEqual([at(2), at(7), at(2, 7), at(1), at(8), at(10), at(text.length)], [2, 2, 2, undefined, undefined, undefined, undefined]);
});
