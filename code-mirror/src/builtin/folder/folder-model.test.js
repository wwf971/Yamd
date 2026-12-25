import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pathAfterTake,
  childListAt, dropPlaceGet, emptyTake, folderChildListRead, folderChildListWrite, folderNameOfText, folderNew, folderTopRead, folderTopWrite,
  iconAtGet, iconCrumbListGet, iconDropPlaceGet, iconRootGet, iconRowListGet,
  itemCountGet, itemNew, nodeLevelMove, nodeMove, nodeOfPiece, nodePut, nodeSet, nodeTake, nodeToFolder, pieceOfNode, rowListGet,
} from './folder-model.js';
import { folderHold } from './folder-options.js';

const SOURCE = '<li>a</li><Folder title="Old"><li>b **bold**</li><Folder title="Deep"><li>c</li></Folder></Folder><li><UrlLink url="https://x.org" /></li>';
const treeOf = (childList) => childList.map((node) => (node.kind === 'folder' ? [node.name, treeOf(node.childList)] : node.text));
const read = () => folderChildListRead(SOURCE);

test('a folder read and written: its things in their order, at any depth, in one line', () => {
  assert.deepEqual(treeOf(read()), ['a', ['Old', ['b **bold**', ['Deep', ['c']]]], '<UrlLink url="https://x.org" />']);
  assert.equal(folderChildListWrite(read()), SOURCE);
  assert.equal(itemCountGet(read()), 4);
  // written by hand on lines, with things in it that are no item: read all the same, written in one line
  const byHand = folderChildListRead('\n  <li>one</li>\n  <UrlLink url="u" /> and words\n  <Folder title="F" fold>\n  <li>two\n  lines</li>\n  </Folder>\n');
  assert.deepEqual(treeOf(byHand), ['one', '<UrlLink url="u" /> and words', ['F', ['two lines']]]);
  assert.equal(folderChildListWrite(byHand), '<li>one</li><li><UrlLink url="u" /> and words</li><Folder title="F" fold><li>two lines</li></Folder>');
  assert.deepEqual(folderChildListRead(''), []);
});

test('a name or a text of any kind keeps the tree as it is', () => {
  const childList = [folderNew('a "quoted" <name>', [itemNew('</li></Folder>'), itemNew('`')]), itemNew('<Folder title="half')];
  const again = folderChildListRead(folderChildListWrite(childList));
  assert.equal(again.length, 2);
  assert.equal(again[0].name, 'a "quoted" <name>');
  assert.equal(again[0].childList.length, 2);
  assert.equal(again[1].kind, 'item');
});

test('the rows drawn, the things of a folded folder left out', () => {
  assert.deepEqual(rowListGet(read()).map((row) => [row.path, row.level]), [['0', 0], ['1', 0], ['1/0', 1], ['1/1', 1], ['1/1/0', 2], ['2', 0]]);
  assert.deepEqual(rowListGet(read(), (path) => path === '1').map((row) => row.path), ['0', '1', '2']);
});

test('a thing moved: the place is said as things stand before it', () => {
  const moved = (path, place) => {
    const result = nodeMove(read(), path, place);
    return result && [treeOf(result.childList), result.path];
  };
  // down and up in one list; to where it is: nothing changes
  assert.deepEqual(moved('0', { path: '', index: 3 }), [[['Old', ['b **bold**', ['Deep', ['c']]]], '<UrlLink url="https://x.org" />', 'a'], '2']);
  assert.deepEqual(moved('2', { path: '', index: 0 })[1], '0');
  assert.deepEqual(moved('0', { path: '', index: 1 }), [treeOf(read()), '0']);
  // into a folder that stands after it: the folder is one earlier once it is out
  assert.deepEqual(moved('0', { path: '1/1', index: 0 }), [[['Old', ['b **bold**', ['Deep', ['a', 'c']]]], '<UrlLink url="https://x.org" />'], '0/1/0']);
  // out of a folder; a folder with all it holds
  assert.deepEqual(moved('1/1/0', { path: '', index: 0 })[0][0], 'c');
  assert.deepEqual(moved('1/1', { path: '', index: 1 })[0].slice(0, 3), ['a', ['Deep', ['c']], ['Old', ['b **bold**']]]);
  // never into itself, nor into what it holds
  assert.equal(moved('1', { path: '1', index: 0 }), undefined);
  assert.equal(moved('1', { path: '1/1', index: 0 }), undefined);
});

test('a level in, a level out; put, taken, set, the empty ones taken out', () => {
  assert.deepEqual(treeOf(nodeLevelMove(read(), '2', true).childList), ['a', ['Old', ['b **bold**', ['Deep', ['c']], '<UrlLink url="https://x.org" />']]]);
  assert.equal(nodeLevelMove(read(), '0', true), undefined);
  assert.equal(nodeLevelMove(read(), '1/1/0', false).path, '1/2');
  assert.equal(nodeLevelMove(read(), '0', false), undefined);
  const put = nodePut(read(), { path: '1', index: 9 }, itemNew('z'));
  assert.equal(put.path, '1/2');
  // the folder it was to go into is gone: at the end
  assert.equal(nodePut(read(), { path: '7/1', index: 0 }, itemNew('z')).path, '3');
  assert.equal(nodeTake(read(), '1/1').node.name, 'Deep');
  assert.equal(nodeTake(read(), '9'), undefined);
  assert.equal(childListAt(nodeSet(read(), '1/1', { name: 'New' }), '1')[1].name, 'New');
  assert.deepEqual(treeOf(emptyTake([itemNew(''), folderNew('F', [itemNew(' '), itemNew('x')]), itemNew('')], '2')), [['F', ['x']], '']);
});

test('what is dragged into it: a list item with items is a folder, a folder stays one, the rest an item', () => {
  const one = (text, childList) => ({ text, childList });
  assert.deepEqual(treeOf([nodeOfPiece(one('Physics', [one('a'), one('b', [one('c')])]))]), [['Physics', ['a', ['b', ['c']]]]]);
  assert.deepEqual(treeOf([nodeOfPiece(one('see <UrlLink title="X" url="u" />', [one('a')]))]), [['see X', ['see <UrlLink title="X" url="u" />', 'a']]]);
  assert.deepEqual(treeOf([nodeOfPiece(one('<Folder title="F"><li>a</li></Folder>'))]), [['F', ['a']]]);
  assert.deepEqual(treeOf([nodeOfPiece(one('a <Folder title="F"><li>a</li></Folder>'))]), ['a <Folder title="F"><li>a</li></Folder>']);
  assert.deepEqual(pieceOfNode(read()[1]), { text: '<Folder title="Old"><li>b **bold**</li><Folder title="Deep"><li>c</li></Folder></Folder>', name: 'Old' });
});

test('what stands at the top: one folder is the tag itself, several stand side by side in a tag with no name', () => {
  const one = { props: { title: 'A', icon: 'book', view: 'label' }, children: '<li>x</li>' };
  const topList = folderTopRead(one);
  assert.deepEqual(topList, [folderNew('A', [itemNew('x')], { icon: 'book' })]);
  // the same again: only what changed is said
  assert.deepEqual(folderTopWrite(one, topList), { children: '<li>x</li>' });
  const two = folderTopWrite(one, [...topList, folderNew('B')]);
  assert.deepEqual(two, { children: '<Folder title="A" icon="book"><li>x</li></Folder><Folder title="B"></Folder>', props: { title: undefined, icon: undefined } });
  const read = folderTopRead({ props: { view: 'label' }, children: two.children });
  assert.deepEqual(read.map((node) => node.name), ['A', 'B']);
  // one left: its name and its icon are the tag's again
  assert.deepEqual(folderTopWrite({ props: {}, children: two.children }, [read[0]]), { children: '<li>x</li>', props: { title: 'A', icon: 'book' } });
  // a tag that says more than that is kept as it is; nothing at all is an empty one
  assert.deepEqual(folderTopWrite({ props: {} }, folderTopRead({ props: {}, children: '<Folder title="A" data-x="1"></Folder>' })), { children: '<Folder title="A" data-x="1"></Folder>' });
  assert.deepEqual(folderTopWrite({ props: { title: 'A' } }, []), { children: '', props: { title: undefined, icon: undefined } });
});

test('a thing of words alone turned into a folder; what is more than words has no name', () => {
  const childList = folderChildListRead('<li icon="star">a_b &amp; 2 * 3</li><li>**b**</li><Folder title="F"><li>c</li></Folder>');
  assert.equal(folderChildListWrite(nodeToFolder(childList, '0')), '<Folder title="a_b &amp; 2 * 3" icon="star"></Folder><li>**b**</li><Folder title="F"><li>c</li></Folder>');
  assert.equal(folderChildListWrite(nodeToFolder(childList, '2/0')).endsWith('<Folder title="F"><Folder title="c"></Folder></Folder>'), true);
  assert.equal(nodeToFolder(childList, '1'), undefined);
  assert.equal(nodeToFolder(childList, '2'), undefined);
  for (const text of ['words', '第一章 (draft)', 'a_b', '2 * 3', 'C# & D', 'what?!']) assert.equal(folderNameOfText(text), text);
  for (const text of ['', ' ', '**b**', '*b*', '`c`', '[a](b)', '[[note]]', 'https://x.org', '$a$', '<Counter />', '==m==', '~~s~~']) assert.equal(folderNameOfText(text), '', text);
});

test('the path of a thing once another is taken out', () => {
  assert.equal(pathAfterTake('0/2', '0/1'), '0/1');
  assert.equal(pathAfterTake('0/0', '0/1'), '0/0');
  assert.equal(pathAfterTake('0/3/1', '0/1'), '0/2/1');
  assert.equal(pathAfterTake('1/3', '0/1'), '1/3');
  assert.equal(pathAfterTake('0', '0/1'), '0');
});

test('a place beside the folders of the top is for folders only', () => {
  const rowList = rowListGet([folderNew('A', [itemNew('x')]), folderNew('B')]).map((row, index) => ({ ...row, top: index * 10, bottom: index * 10 + 10 }));
  const placeAt = (y, x, isTopTaken) => dropPlaceGet({ rowList, x, y, leftGet: (level) => level * 16, isFolded: () => false, isTopTaken });
  assert.deepEqual(placeAt(21, 50, true), { place: { path: '', index: 1 }, at: 'before', path: '1', level: 0 });
  assert.deepEqual(placeAt(21, 50, false), { place: { path: '1', index: 0 }, at: 'into', path: '1', level: 0 });
  assert.deepEqual(placeAt(29, 0, true).place, { path: '', index: 2 });
  assert.deepEqual(placeAt(29, 0, false).place, { path: '1', index: 0 });
  // under the last thing of one, far left: after that folder, or in it
  const one = rowList.slice(0, 2);
  const under = (isTopTaken) => dropPlaceGet({ rowList: one, x: 0, y: 19, leftGet: (level) => level * 16, isFolded: () => false, isTopTaken }).place;
  assert.deepEqual(under(true), { path: '', index: 1 });
  assert.deepEqual(under(false), { path: '0', index: 1 });
});

test('folder-18: shown as icons, one folder at a time: where it starts, the folder shown, the way down to it', () => {
  const one = [folderNew('Papers', read())];
  const several = [folderNew('A', read()), folderNew('B', [])];
  assert.equal(iconRootGet(one), '0');
  assert.equal(iconRootGet(several), '');
  // loose things at the top: no folder to start in
  assert.equal(iconRootGet(read()), '');
  // the one asked for while it is a folder; else the nearest above it; never above where it starts
  assert.equal(iconAtGet(one, '0/1/1'), '0/1/1');
  assert.equal(iconAtGet(one, '0/1/0'), '0/1');
  assert.equal(iconAtGet(one, '0/7/3'), '0');
  assert.equal(iconAtGet(one, ''), '0');
  assert.equal(iconAtGet(one, undefined), '0');
  assert.equal(iconAtGet(several, ''), '');
  assert.equal(iconAtGet(several, '1'), '1');
  assert.equal(iconAtGet(several, '5'), '');
  assert.deepEqual(iconCrumbListGet(one, '0/1/1'), ['0', '0/1', '0/1/1']);
  assert.deepEqual(iconCrumbListGet(one, '0'), ['0']);
  assert.deepEqual(iconCrumbListGet(several, '0/1'), ['', '0', '0/1']);
  assert.deepEqual(iconCrumbListGet(several, ''), ['']);
  // its things only, not what they hold
  assert.deepEqual(iconRowListGet(one, '0').map((row) => [row.path, row.node.kind, row.level]), [['0/0', 'item', 0], ['0/1', 'folder', 0], ['0/2', 'item', 0]]);
  assert.deepEqual(iconRowListGet(one, '0/1/1').map((row) => row.node.text), ['c']);
});

test('folder-20: where a thing dragged over the icons goes: beside a tile, or into a folder over its middle', () => {
  const topList = [folderNew('Papers', read())];
  // two rows: a, Old | link
  const box = (path, left, top) => ({ path, node: iconRowListGet(topList, '0').find((row) => row.path === path).node, left, right: left + 80, top, bottom: top + 70 });
  const tileList = [box('0/0', 0, 0), box('0/1', 84, 0), box('0/2', 0, 74)];
  const at = (x, y, option) => { const found = iconDropPlaceGet({ tileList, x, y, at: '0', ...option }); return [found.at, found.path, found.place.path, found.place.index]; };
  assert.deepEqual(at(10, 30), ['before', '0/0', '0', 0]);
  assert.deepEqual(at(70, 30), ['after', '0/0', '0', 1]);
  // a folder: its edges are beside it, its middle is into it, at its end
  assert.deepEqual(at(90, 30), ['before', '0/1', '0', 1]);
  assert.deepEqual(at(124, 30), ['into', '0/1', '0/1', 2]);
  assert.deepEqual(at(160, 30), ['after', '0/1', '0', 2]);
  // right of the last tile of a row: after it; under every row: after the last
  assert.deepEqual(at(400, 30), ['after', '0/1', '0', 2]);
  assert.deepEqual(at(400, 100), ['after', '0/2', '0', 3]);
  assert.deepEqual(at(10, 500), ['before', '0/2', '0', 2]);
  // nothing in it yet
  assert.deepEqual(iconDropPlaceGet({ tileList: [], x: 5, y: 5, at: '0/1/1' }), { place: { path: '0/1/1', index: 0 }, at: 'into', path: '0/1/1' });
  // beside the folders of the top stand folders only: a thing goes into the one under it
  const several = [folderNew('A', []), folderNew('B', [itemNew('x')])];
  const topTileList = [{ path: '0', node: several[0], left: 0, right: 80, top: 0, bottom: 70 }, { path: '1', node: several[1], left: 84, right: 164, top: 0, bottom: 70 }];
  assert.deepEqual(iconDropPlaceGet({ tileList: topTileList, x: 86, y: 10, at: '', isTopTaken: false }).place, { path: '1', index: 1 });
  assert.deepEqual(iconDropPlaceGet({ tileList: topTileList, x: 86, y: 10, at: '', isTopTaken: true }).place, { path: '', index: 1 });
});

test('folder-21: several things given at once stand one after another', () => {
  assert.deepEqual(folderHold.placeAfter({ path: '0/1', index: 2 }), { path: '0/1', index: 3 });
  let data = { props: { title: 'P' }, children: '<li>a</li><li>b</li>' };
  let place = { path: '0', index: 1 };
  for (const text of ['one', 'two', 'three']) {
    const put = folderHold.put(data, place, { text });
    data = { props: { ...data.props, ...put.change.props }, children: put.change.children };
    place = folderHold.placeAfter(place);
  }
  assert.equal(data.children, '<li>a</li><li>one</li><li>two</li><li>three</li><li>b</li>');
});
