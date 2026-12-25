import test from 'node:test';
import assert from 'node:assert/strict';
import { ICON_LIST, iconFind, iconGet, iconKnownIs } from '../../comp/icon-set.js';
import { iconShownGet, itemIconKindGet, itemLabelIs } from './folder-icon.js';
import { folderChildListRead, folderChildListWrite, nodeOfPiece, nodeSet, pieceOfNode } from './folder-model.js';

test('the icons: each a name of its own and a drawing, found by any of their words', () => {
  assert.equal(new Set(ICON_LIST.map((icon) => icon.name)).size, ICON_LIST.length);
  for (const icon of ICON_LIST) assert.ok(/^M/i.test(icon.path) && icon.label, icon.name);
  assert.deepEqual(iconFind('Start PROJECT').map((icon) => icon.name), ['rocket']);
  assert.equal(iconFind('').length, ICON_LIST.length);
  assert.deepEqual(iconFind('no such thing'), []);
  // what the rows are drawn with is not to be chosen
  assert.ok(iconGet('arrow') && !iconKnownIs('arrow') && !iconFind('arrow').length);
});

test('the icon of a thing: the one given, else the one of what its line is', () => {
  const kindList = [
    ['words', 'page'], ['', 'page'], ['a [link](https://x.org) in words', 'page'], ['[a](https://x.org)', 'link'], ['https://x.org/a', 'link'], ['<UrlLink title="a" url="b" />', 'link'],
    ['![a|200](asset:1)', 'image'], ['`x`', 'code'], ['$a^2$', 'math'], ['<TextPanel title="t">x</TextPanel>', 'note'],
    ['<FileLink title="Lecture 3" name="a.pdf" src="asset:1" />', 'pdf'], ['<FileLink title="t" type="video/mp4" src="asset:1" />', 'video'], ['<FileLink title="t" src="asset:1" />', 'page'], ['<Counter />', 'page'],
  ];
  for (const [text, kind] of kindList) {
    assert.equal(itemIconKindGet(text), kind, text);
    assert.ok(iconKnownIs(kind), kind);
  }
  assert.equal(iconShownGet({ icon: 'star' }, 'page'), 'star');
  assert.equal(iconShownGet({ icon: 'nobody-knows' }, 'page'), 'page');
  assert.equal(iconShownGet(undefined, 'link'), 'link');
  assert.ok(itemLabelIs(' <UrlLink title="a" url="b" /> ') && !itemLabelIs('see <UrlLink title="a" url="b" />') && !itemLabelIs('<Counter />'));
});

test('the icon is kept in the tag of the thing, and goes along with it', () => {
  const source = '<li icon="star">a</li><Folder title="F" icon="book"><li data-x="1">b</li></Folder>';
  const childList = folderChildListRead(source);
  assert.equal(folderChildListWrite(childList), source);
  assert.equal(folderChildListWrite(nodeSet(childList, '0', { props: { icon: undefined } })), source.replace(' icon="star"', ''));
  // taken out and put into another folder
  const piece = pieceOfNode(childList[0]);
  assert.deepEqual(piece, { text: 'a', name: 'a', icon: 'star' });
  assert.equal(folderChildListWrite([nodeOfPiece(piece)]), '<li icon="star">a</li>');
  assert.equal(folderChildListWrite([nodeOfPiece(pieceOfNode(childList[1]))]), '<Folder title="F" icon="book"><li data-x="1">b</li></Folder>');
});
