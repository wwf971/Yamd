// The rules of grids (code-mirror/doc/behavior/grid.md): what its source
// becomes. What is drawn and done on the page: test/ui/grid.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { cellEmptyIs, cellFreeGet, cellPictureGet, colCountSet, gridRead, gridSizeRead, gridWrite, rowCountMinGet, rowCountSet } from '../../src/builtin/grid/grid-model.js';
import { gridColumnsGet, gridHold, gridOptions, gridSlashAction, gridTextBuild } from '../../src/builtin/grid/grid-options.js';
import { compDefine, compPropRead, compViewGet, compWideIs } from '../../src/comp/comp-define.js';
import { cellLinkGet, cellThingGet } from '../../src/builtin/grid/grid-cell-view.js';
import { boxAloneIs } from '../../src/core/text-place.js';
import { linkSiteOf } from '../../src/kind/LinkTile.js';
import { MDX_BLOCK, mdxBlockOptions, mdxBlockTextBuild, mdxBlockTextRead } from '../../src/builtin/mdx-doc/mdx-doc-options.js';
import { fileLinkOptions } from '../../src/builtin/file/file-options.js';
import { fileFormListGet, pictureFormListGet } from '../../src/builtin/file/file-form.js';
import { folderOfPicked } from '../../src/file-take/folder-read.js';
import { cellModeEntryListGet, cellModeListGet, cellModeOf } from '../../src/builtin/grid/grid-cell-mode.js';
import { boxToolListGet } from '../../src/comp/box-tool.js';
import { hostFileBoxOpen } from '../../src/comp/host-file.js';

const dataOf = (columns, rows, list) => ({ props: { columns, rows }, children: list.map((text) => `<li>${text}</li>`).join('') });

test('grid-1: read into its cells and written back; the empty ones at the end are not written; nothing written by hand is lost', () => {
  const data = dataOf(3, 2, ['![a](x.png)', '', 'b']);
  const grid = gridRead(data);
  assert.deepEqual(grid, { colCount: 3, rowCount: 2, cellList: ['![a](x.png)', '', 'b', '', '', ''] });
  assert.deepEqual(gridWrite(grid), { children: data.children, props: data.props });
  // more things than cells: more rows; words between the items: a cell of their own
  const more = gridRead({ props: { columns: 2, rows: 1 }, children: '<li>1</li> loose <li>2</li><UrlLink title="u" url="v" />' });
  assert.deepEqual(more, { colCount: 2, rowCount: 2, cellList: ['1', 'loose', '2', '<UrlLink title="u" url="v" />'] });
  assert.deepEqual(gridRead({ props: {}, children: '' }), { colCount: 3, rowCount: 1, cellList: ['', '', ''] });
  assert.equal(cellPictureGet('![a](x.png)').src, 'x.png');
  assert.equal(cellPictureGet('see ![a](x.png)'), null);
  assert.ok(cellEmptyIs('![|300]()') && cellEmptyIs(' ') && !cellEmptyIs('a'));
  // a picture with a name and no image has its cell: it is on its way (file-take-16), or never came
  assert.ok(!cellEmptyIs('![a|300]()') && cellPictureGet('![a|300]()').alt === 'a');
});

test('grid-2: /grid and its size', () => {
  assert.equal(gridTextBuild({ colCount: 5, rowCount: 6 }), '<Grid columns={5} rows={6}></Grid>');
  assert.deepEqual([gridSizeRead('5x6'), gridSizeRead('5 × 6'), gridSizeRead('4'), gridSizeRead('0x2'), gridSizeRead('99x2')], [{ colCount: 5, rowCount: 6 }, { colCount: 5, rowCount: 6 }, { colCount: 4, rowCount: 4 }, null, null]);
  const config = { compByName: { Grid: compDefine(() => null, gridOptions) } };
  assert.equal(gridSlashAction.isOffered({ format: 'mdx', config }), true);
  assert.equal(gridSlashAction.isOffered({ format: 'md', config }), false);
  assert.equal(gridSlashAction.isOffered({ format: 'mdx', config: { compByName: {} } }), false);
  assert.ok(gridSlashAction.isInLine);
  // with no size said: three columns, two rows, the first of the sizes offered
  assert.equal(gridSlashAction.param.itemListGet('')[0].id, '3x2');
  assert.deepEqual(gridSlashAction.param.itemListGet('').map((item) => item.id), ['3x2', '3x3', '4x3', '5x6', '2x1']);
});

test('grid-5: columns and rows more or fewer: everything keeps its row and its column, and nothing is lost', () => {
  const grid = gridRead(dataOf(3, 2, ['a', 'b', '', 'd']));
  assert.deepEqual(colCountSet(grid, 4).cellList, ['a', 'b', '', '', 'd', '', '', '']);
  assert.deepEqual(colCountSet(grid, 1), { colCount: 2, rowCount: 2, cellList: ['a', 'b', 'd', ''] });
  assert.equal(rowCountMinGet(grid), 2);
  assert.equal(rowCountSet(grid, 1).rowCount, 2);
  assert.equal(rowCountSet(grid, 6).cellList.length, 18);
});

test('grid-6, grid-7: what is put into it, taken out of it and moved in it', () => {
  const data = dataOf(2, 1, ['a', 'b']);
  // the next empty cell, a row more where none is left; or in the place of what is there
  assert.equal(cellFreeGet(gridRead(dataOf(2, 2, ['a', 'b'])), 0), 2);
  assert.deepEqual(gridHold.put(data, { index: 0 }, { text: 'c' }).change, { children: '<li>a</li><li>b</li><li>c</li>', props: { columns: 2, rows: 2 } });
  assert.equal(gridHold.put(data, { index: 0, isReplaced: true }, { text: 'c' }).change.children, '<li>c</li><li>b</li>');
  assert.match(gridHold.put(data, { index: 0 }, { text: '', why: 'A table takes lines of its own' }).why, /a cell holds what is written in a line/);
  assert.equal(gridHold.move(data, 0, { index: 1 }).change.children, '<li>b</li><li>a</li>');
  const taken = gridHold.take(data, 0);
  assert.equal(taken.piece.text, 'a');
  assert.equal(taken.change.children, '<li></li><li>b</li>');
  assert.equal(gridHold.take(dataOf(2, 1, ['a']), 1), undefined);
});

test('grid-9, grid-10: its width and its height: fit, full, or a number; what the whole decides, its cells do not', () => {
  const comp = compDefine(() => null, gridOptions);
  const read = (props) => compPropRead(comp, props);
  assert.deepEqual(read({ columns: 3, rows: 2 }), { width: undefined, height: undefined, cellWidth: 120, ratio: 1.1 });
  assert.deepEqual(read({ width: 'full', height: 300 }), { width: 'full', height: 300, cellWidth: 120, ratio: 1.1 });
  assert.deepEqual([read({ width: '420' }).width, read({ width: 'wide' }).width], [420, undefined]);
  assert.deepEqual([{}, { width: 420 }, { width: 'full' }].map((props) => compWideIs(comp, props)), [false, false, true]);
  // (a component whose props do not say it alone is given the state of the editor)
  const byState = compDefine(() => null, { layout: 'inline', isWideGet: (props, state) => state?.isFull === true });
  assert.deepEqual([compWideIs(byState, {}), compWideIs(byState, {}, { isFull: true }), compWideIs(byState, undefined, { isFull: false })], [false, true, false]);
  assert.equal(gridColumnsGet({ width: 420, cellWidth: 120 }, 3), 'repeat(3, minmax(0, 136px))');
  assert.equal(gridColumnsGet({ cellWidth: 90 }, 2), 'repeat(2, minmax(0, 90px))');
  assert.equal(gridColumnsGet({ width: 'full', cellWidth: 90 }, 2), 'repeat(2, minmax(0, 1fr))');
  const why = Object.fromEntries(comp.propDefineList.map((define) => [define.name, define.whyDisabledGet]));
  assert.equal(why.cellWidth(read({})), '');
  assert.match(why.cellWidth(read({ width: 'full' })), /as wide as its row/);
  assert.match(why.cellWidth(read({ width: 300 })), /fixed width/);
  assert.equal(why.ratio(read({ width: 300 })), '');
  assert.match(why.ratio(read({ height: 300 })), /fixed height/);
});

test('grid-11, grid-13, display-12: how the one thing of a cell is shown; a picture as a file, and back', () => {
  const compByName = { FileLink: compDefine(() => null, { ...fileLinkOptions, formListGet: fileFormListGet }) };
  const thing = (text) => cellThingGet(text, { compByName });
  const namesOf = (one) => one.viewList.map((view) => view.name);
  // a file: its icon, unless its label is written; elsewhere its label
  const pdf = thing('<FileLink title="a.pdf" src="asset:a1b2c3" type="application/pdf" size={5} />');
  assert.deepEqual([pdf.view, namesOf(pdf), pdf.src], ['icon', ['label', 'icon'], 'asset:a1b2c3']);
  assert.equal(pdf.viewList[0].text, '<FileLink title="a.pdf" src="asset:a1b2c3" type="application/pdf" size={5} view="label" />');
  assert.equal(thing(pdf.viewList[0].text).view, 'label');
  assert.equal(compViewGet(compByName.FileLink, {}), 'label');
  // a picture: as a file, which may be the picture again
  const picture = thing('![a field.png|300](asset:a1b2c3)');
  assert.deepEqual([picture.view, namesOf(picture)], ['picture', ['picture', 'file']]);
  assert.equal(picture.viewList[1].text, '<FileLink title="a field.png" src="asset:a1b2c3" type="image/png" />');
  const file = thing(picture.viewList[1].text);
  assert.deepEqual([file.view, namesOf(file), file.viewList[2].text], ['icon', ['label', 'icon', 'picture'], '![a field.png](asset:a1b2c3)']);
  assert.deepEqual([pictureFormListGet({ src: 'x', alt: '' }, { format: 'md', compByName }), pictureFormListGet({ src: 'x', alt: '' }, { format: 'mdx', compByName: {} })], [[], []]);
  // more than one thing, words beside it, nothing known: nothing to choose
  assert.deepEqual(['see <FileLink src="a" />', '<FileLink src="a" /><FileLink src="b" />', '<Other src="a" />', 'words'].map(thing), [null, null, null, null]);
});

test('grid-14: a cell that is one link and nothing else: its address, its words in plain letters', () => {
  const thing = (text) => cellThingGet(text, { compByName: {} });
  const link = thing('[the **React** docs](https://react.dev/learn "learn")');
  assert.deepEqual([link.link, link.view, link.compName, link.viewList], [{ href: 'https://react.dev/learn', words: 'the React docs', title: 'learn' }, 'icon', '', []]);
  assert.deepEqual(cellLinkGet(' [Maxwell](note:w7q3k1x9d2a) '), { href: 'note:w7q3k1x9d2a', words: 'Maxwell', title: '' });
  assert.deepEqual(cellLinkGet('[a \\] b](<an address>)'), { href: 'an address', words: 'a ] b', title: '' });
  // a picture, words beside it, two links, a link with no address: none
  for (const text of ['![a](b.png)', 'see [a](b)', '[a](b) more', '[a](b) [c](d)', '[a]', '[a]()', '']) assert.equal(cellLinkGet(text), null, text);
  // a link alone in a box, and only there
  const stateOf = (text, textPlace) => ({ facet: () => textPlace, doc: { sliceString: (from, to) => text.slice(from, to) } });
  const text = ' [a](b) ';
  assert.equal(boxAloneIs(stateOf(text, 'box'), 1, 7), true);
  assert.equal(boxAloneIs(stateOf(text, 'line'), 1, 7), false);
  assert.equal(boxAloneIs(stateOf('x [a](b)', 'box'), 2, 8), false);
  assert.equal(linkSiteOf('https://www.react.dev/learn'), 'react.dev');
  assert.equal(linkSiteOf('note:w7q3k1x9d2a'), '');
});

test('grid-14: a link alone in a cell says what stands after its address too: what it means is its kind\'s', () => {
  assert.deepEqual(cellLinkGet('[Docs](https://react.dev "learn more")'), { href: 'https://react.dev', words: 'Docs', title: 'learn more' });
  assert.deepEqual(cellLinkGet("[Docs](note:w7q3k1x9d2a 'name popup')"), { href: 'note:w7q3k1x9d2a', words: 'Docs', title: 'name popup' });
  assert.equal(cellLinkGet('[Docs](https://react.dev)').title, '');
  assert.equal(cellThingGet('[Docs](https://react.dev "learn")', {}).link.title, 'learn');
});

test('grid-16: a folder a picker of folders answered: its name, and every file under it with its way below the folder', () => {
  const fileOf = (path) => ({ name: path.split('/').pop(), webkitRelativePath: path });
  const folder = folderOfPicked([fileOf('Trip/plan.txt'), fileOf('Trip/day 1/walk.md'), fileOf('Trip/day 1/photos/a.png')]);
  assert.equal(folder.name, 'Trip');
  assert.deepEqual(folder.itemList.map((item) => [item.file.name, item.path]), [['plan.txt', 'plan.txt'], ['walk.md', 'day 1/walk.md'], ['a.png', 'day 1/photos/a.png']]);
  // nothing chosen (a folder that holds no file): no folder; a way never climbs out of the folder
  assert.equal(folderOfPicked([]), null);
  assert.deepEqual(folderOfPicked([fileOf('Trip/../../etc/x.txt')]).itemList.map((item) => item.path), ['etc/x.txt']);
  // files with no way of their own (not from a picker of folders): each by its name
  assert.deepEqual(folderOfPicked([{ name: 'a.txt' }]), { name: 'Folder', itemList: [{ file: { name: 'a.txt' }, path: 'a.txt' }] });
});

test('grid-17: a button of a feature that is a choice among a few: its list, the one it is at, and the one chosen handed to the feature', async () => {
  const seen = [];
  const liveConfig = { boxToolList: [
    { name: 'case', get: (config, thing) => (thing.link ? { label: 'How it is written', icon: 'M0 0', choiceList: [{ name: 'a', label: 'A' }, { name: 'b', label: 'B', whyDisabled: 'Not now.' }], choice: 'a' } : null), run: async (context) => { seen.push(context.choice); return { code: 0, message: '', data: { text: `chose ${context.choice}` } }; } },
    { name: 'plain', get: () => ({ label: 'Plain' }), run: async () => ({ code: 0, message: '', data: { text: 'x' } }) },
    { name: 'broken', get: () => { throw new Error('no'); }, run: async () => ({ code: 0 }) },
  ] };
  const errorBefore = console.error;
  console.error = () => {};
  const toolList = boxToolListGet(liveConfig, { compName: '', link: { href: 'https://x.org', words: 'x', title: '' } });
  console.error = errorBefore;
  assert.deepEqual(toolList.map((tool) => [tool.name, tool.choice, tool.choiceList?.map((one) => one.name) ?? null]), [['case', 'a', ['a', 'b']], ['plain', undefined, null]]);
  assert.deepEqual(await toolList[0].run({ text: '[x](https://x.org)', choice: 'b' }), { code: 0, message: '', data: { text: 'chose b' } });
  assert.deepEqual(seen, ['b']);
  // a thing it is not offered for has no such button
  assert.deepEqual(boxToolListGet(liveConfig, { compName: 'FileLink' }).map((tool) => tool.name), ['plain']);
});

test('grid-18: a file alone in a box is shown by a host that says so; else the panel of the editor', () => {
  const opened = [];
  assert.equal(hostFileBoxOpen({ boxOpen: (src, more) => { opened.push([src, more.name]); return true; } }, 'asset:a', { name: 'a.pdf' }), true);
  assert.deepEqual(opened, [['asset:a', 'a.pdf']]);
  assert.equal(hostFileBoxOpen({ boxOpen: () => false }, 'asset:a', {}), false);
  assert.equal(hostFileBoxOpen({ boxOpen: () => undefined }, 'asset:a', {}), true, 'a host that answers nothing took it');
  assert.equal(hostFileBoxOpen({}, 'asset:a', {}), false);
  assert.equal(hostFileBoxOpen(null, 'asset:a', {}), false);
  assert.equal(hostFileBoxOpen({ boxOpen: () => true }, '', {}), false, 'a file with no address is not handed over');
  const errorBefore = console.error;
  console.error = () => {};
  assert.equal(hostFileBoxOpen({ boxOpen: () => { throw new Error('no'); } }, 'asset:a', {}), false, 'a host that fails leaves it to the editor');
  console.error = errorBefore;
});

test('grid-19: the modes of a cell: what an empty one is offered, what a host adds or takes over, what a cell is now', () => {
  const config = { compByName: { MdxBlock: {} }, slashTriggerList: [{ text: '[[', action: 'link' }] };
  const nameList = (list) => list.map((mode) => mode.name).join();
  assert.equal(nameList(cellModeListGet(config, { isFilesTaken: true, isFolderTaken: true })), 'text,picture,file,folder,link,document');
  // no host that takes files: none is chosen; a Markdown document has no MDX block
  assert.equal(nameList(cellModeListGet(config, {})), 'text,link,document');
  assert.equal(nameList(cellModeListGet(config, { format: 'md' })), 'text,link');
  // a link: what opens the links of the config is typed; none: the marks of a link
  assert.equal(cellModeListGet(config, {}).find((mode) => mode.name === 'link').typeText, '[[');
  assert.equal(cellModeListGet({}, {}).find((mode) => mode.name === 'link').typeText, '[words](https://)');
  // what the features of a host add: one of a name the list has takes its place (what the editor does for it kept), a new one comes after; one not offered is left out
  const hosted = cellModeListGet({ ...config, boxModeList: [
    { name: 'folder', label: 'Folder of files', compName: 'Shelf' }, { name: 'kept', label: 'Kept thing', typeText: '/kept ', compName: 'Kept' }, { name: 'never', label: 'Never', isOffered: () => false },
  ] }, { isFilesTaken: true, isFolderTaken: true });
  assert.equal(nameList(hosted), 'text,picture,file,folder,link,document,kept');
  assert.deepEqual([hosted[3].label, hosted[3].pick, hosted[3].compName], ['Folder of files', 'folder', 'Shelf']);
  // what a cell is now: read from what it holds
  const nowOf = (given) => { const now = cellModeOf(given, hosted); return `${now.name}:${now.label}`; };
  assert.deepEqual([
    nowOf({ isEmpty: true }), nowOf({ picture: { src: 'a.png' } }), nowOf({ thing: { link: { href: 'x' } } }), nowOf({ thing: { compName: 'FileLink' } }),
    nowOf({ thing: { compName: 'MdxBlock' } }), nowOf({ thing: { compName: 'Shelf' } }), nowOf({ thing: { compName: 'Kept' } }), nowOf({ thing: { compName: 'Badge', comp: { label: 'Badge' } } }), nowOf({}),
  ], ['empty:Empty', 'picture:Picture', 'link:Link', 'file:File', 'document:Document', 'folder:Folder of files', 'kept:Kept thing', ':Badge', 'text:Text']);
  // its list: an empty cell is offered every mode; a filled one has the others greyed, saying why, and Empty last
  const entryOf = (now) => cellModeEntryListGet(hosted, now).map((entry) => `${entry.name || '?'}${entry.whyDisabled ? '*' : ''}`).join();
  assert.equal(entryOf(cellModeOf({ isEmpty: true }, hosted)), 'text,picture,file,folder,link,document,kept,empty');
  assert.equal(entryOf(cellModeOf({ thing: { compName: 'FileLink' } }, hosted)), 'text*,picture*,file,folder*,link*,document*,kept*,empty');
  assert.equal(entryOf(cellModeOf({ thing: { compName: 'Badge', comp: { label: 'Badge' } } }, hosted)), 'text*,picture*,file*,folder*,link*,document*,kept*,?,empty');
  assert.equal(cellModeEntryListGet(hosted, cellModeOf({ thing: { link: {} } }, hosted))[0].whyDisabled, 'The cell holds a link: empty it first.');
  assert.equal(cellModeEntryListGet(hosted, cellModeOf({ picture: {} }, hosted))[0].whyDisabled, 'The cell holds a picture: empty it first.');
});

test('grid-15: a cell that is one MDX block: drawn by the grid, and what it changes is the cell in one line', () => {
  const compByName = { [MDX_BLOCK]: compDefine(() => null, mdxBlockOptions) };
  const text = '## A "quoted" title\n\n- `code`, </li></Grid>, { a brace\n\n```js\nconst a = "}";\n```';
  const cellText = mdxBlockTextBuild({ title: 'Notes', text });
  assert.ok(!cellText.includes('\n'), 'one line');
  const thing = cellThingGet(cellText, { compByName });
  assert.deepEqual([thing.compName, thing.view, thing.comp.isLiveInBox, thing.name, mdxBlockTextRead(thing.props)], [MDX_BLOCK, 'icon', true, 'Notes', text]);
  // what it changes of itself: the cell holds its tag anew, still one line, still it
  const next = thing.textOf({ ...thing.props, text: `${text}\n- more`, title: 'Renamed' });
  assert.ok(!next.includes('\n'));
  const again = cellThingGet(next, { compByName });
  assert.deepEqual([again.name, mdxBlockTextRead(again.props)], ['Renamed', `${text}\n- more`]);
  // in the grid: its cells read and written whole around it
  const data = dataOf(2, 1, [cellText, 'words']);
  const grid = gridRead(data);
  assert.deepEqual(grid.cellList, [cellText, 'words']);
  assert.deepEqual(gridWrite(grid).children, data.children);
  assert.equal(compDefine(() => null, gridOptions).isLiveInBox, false);
});
