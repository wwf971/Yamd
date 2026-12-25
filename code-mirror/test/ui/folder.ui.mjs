// The browser checks of folders (code-mirror/doc/behavior/folder.md).
import { benchSet, expect, near } from './ui-helper.mjs';

const FOLDER = '<Folder title="Papers"><li>first</li><Folder title="Old"><li>older</li></Folder><li><UrlLink title="React docs" url="https://react.dev" /></li><li>last</li></Folder>';
const TEXT = `Before it\n\n${FOLDER}\n\nAfter it\n`;
// a row of the one folder a component is ('' its own name); of any, by its path from the top
const ROW = (path) => `.lv-folder-row[data-path="${path === '' ? '0' : `0/${path}`}"]`;
const ROW_AT = (path) => `.lv-folder-row[data-path="${path}"]`;
const FIELD = '.lv-line-field .cm-content';

// the rows drawn: [{ path, text, left, top, bottom }]
const rowList = (helper) => helper.page.evaluate(() => [...document.querySelectorAll('.cmt-paper:not(.cmt-paper-source) .lv-folder-row')].map((el) => {
  const rect = el.getBoundingClientRect();
  const text = el.querySelector('.lv-folder-name, .lv-folder-content')?.textContent ?? el.querySelector('input')?.value ?? el.textContent;
  return { path: el.dataset.path, text, left: rect.left, top: rect.top, bottom: rect.bottom };
}));
const rowPoint = async (helper, path, { x = 60, part = 0.5 } = {}) => {
  const box = await helper.box(ROW(path));
  expect(box, `a row ${path}`);
  return { x: box.left + x, y: box.top + box.height * part };
};
const rowPress = async (helper, path, options) => {
  const at = await rowPoint(helper, path, options);
  await helper.click(at.x, at.y);
};
// the button of a row, by its words
const toolPress = async (helper, path, label) => {
  const at = await rowPoint(helper, path);
  await helper.page.mouse.move(at.x, at.y);
  await helper.page.locator(`.cmt-paper:not(.cmt-paper-source) ${ROW(path)} > .lv-folder-tools [aria-label^="${label}"]`).click();
  await helper.wait(200);
};
// what can be done with a row, chosen from its menu: by the button at its end, or by a right click
const menuPress = async (helper, path, label, { isRightClick = false } = {}) => {
  const at = await rowPoint(helper, path);
  if (isRightClick) {
    await helper.page.mouse.click(at.x, at.y, { button: 'right' });
  } else {
    await helper.page.mouse.move(at.x, at.y);
    await helper.page.locator(`.cmt-paper:not(.cmt-paper-source) ${ROW(path)} > .lv-folder-tools [aria-label^="What can be done"]`).click();
  }
  await helper.page.locator('.lv-context-menu .lv-view-menu-item', { hasText: label }).click();
  await helper.wait(200);
};
const iconOf = (helper, path) => helper.page.evaluate(([sel]) => document.querySelector(`.cmt-paper:not(.cmt-paper-source) ${sel} > .lv-folder-icon path`)?.getAttribute('d') ?? null, [ROW(path)]);
const pathOfIcon = (helper, label) => helper.page.locator(`.lv-icon-picker [aria-label="${label}"] path`).getAttribute('d');
const fieldText = (helper) => helper.page.evaluate((sel) => document.querySelector(sel)?.textContent ?? null, FIELD);
const folderSource = async (helper) => /<Folder[\s\S]*<\/Folder>/.exec(await helper.text())?.[0] ?? '';

export const checkList = [
  {
    id: 'folder-1',
    title: 'drawn as a tree: its name, each thing a row, the things of a folder in it a step in; no tag shown',
    async run(helper) {
      await helper.textSet(TEXT);
      const list = await rowList(helper);
      expect(JSON.stringify(list.map((row) => row.text)) === JSON.stringify(['Papers', 'first', 'Old', 'older', 'React docs', 'last']), `the rows: ${list.map((row) => row.text).join(', ')}`);
      const older = await helper.box(`${ROW('1/0')} .lv-folder-content`);
      const first = await helper.box(`${ROW('0')} .lv-folder-content`);
      expect(older.left > first.left + 10, 'a step in under its folder');
      expect(!(await helper.box('.cm-content')).text.includes('<li>'), 'no tag shown');
    },
  },
  {
    id: 'folder-2',
    title: 'a press on a folder folds it and opens it again; the text is not changed',
    async run(helper) {
      await helper.textSet(TEXT);
      await rowPress(helper, '1', { x: 40 });
      expect(!(await rowList(helper)).some((row) => row.text === 'older'), 'its things are gone from the page');
      await rowPress(helper, '1', { x: 40 });
      expect((await rowList(helper)).some((row) => row.text === 'older'), 'and back');
      await rowPress(helper, '', { x: 40 });
      expect((await rowList(helper)).length === 1, 'the whole folded: its name alone');
      expect((await helper.text()) === TEXT, 'the text unchanged');
    },
  },
  {
    id: 'folder-3',
    title: 'a press on a thing types it where it stands, nothing moves; a press on a label opens the label',
    async run(helper) {
      await helper.textSet(TEXT);
      const before = await rowList(helper);
      await rowPress(helper, '3', { x: 150 });
      expect((await fieldText(helper)) === 'last', `a field with its text: ${await fieldText(helper)}`);
      const after = await rowList(helper);
      expect(after.every((row, index) => near(row.top, before[index].top, 0.5) && near(row.bottom, before[index].bottom, 0.5)), 'no row moved');
      const textLeft = (selector) => helper.page.evaluate((sel) => {
        const walker = document.createTreeWalker([...document.querySelectorAll(sel)].pop(), NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        range.selectNodeContents(walker.nextNode());
        return range.getBoundingClientRect().left;
      }, selector);
      const field = await helper.page.locator('.lv-line-field').boundingBox();
      const left = await textLeft(FIELD);
      expect(near(left, await textLeft(`.cmt-paper:not(.cmt-paper-source) ${ROW('3')} > .lv-folder-content`), 0.5) && left - field.x >= 3, `its text where it was, clear of the edge of the field: ${left - field.x}`);
      await helper.page.mouse.move(field.x + 20, field.y + 8);
      await helper.wait(80);
      expect((await helper.page.locator('.lv-line-field .lv-drag-grip.is-shown').count()) === 0, 'no drag icon in the field');
      await helper.type(' one');
      expect((await folderSource(helper)).includes('<li>last one</li>'), 'written as it is typed');
      await helper.key('Escape');
      expect((await helper.text()) === TEXT, 'Escape: as it was');
      const chip = await helper.box(`${ROW('2')} .lv-compact-label`);
      await helper.click(chip.left + 30, (chip.top + chip.bottom) / 2);
      expect((await helper.page.locator('.lv-label-panel').count()) === 1 && (await fieldText(helper)) === null, 'the label of a thing opens its panel, the thing is not typed');
    },
  },
  {
    id: 'folder-4',
    title: 'Enter: the next thing, typed at once; on an empty one: the edit is left, the empty one gone',
    async run(helper) {
      await helper.textSet(TEXT);
      await rowPress(helper, '0', { x: 150 });
      await helper.key('Enter');
      await helper.type('second');
      expect((await folderSource(helper)).startsWith('<Folder title="Papers"><li>first</li><li>second</li><Folder title="Old">'), `the next thing: ${await folderSource(helper)}`);
      await helper.key('Enter');
      await helper.key('Enter');
      expect((await helper.page.locator(FIELD).count()) === 0, 'left');
      expect(!(await folderSource(helper)).includes('<li></li>'), 'the empty one gone');
      const caret = await helper.caret();
      expect(caret.before.endsWith('</Folder>'), `the caret right after the folder: ${caret.before.slice(-20)}`);
    },
  },
  {
    id: 'folder-5',
    title: 'Tab: into the folder right above it; Shift + Tab: out of its folder; typing goes on',
    async run(helper) {
      await helper.textSet('<Folder title="P"><Folder title="Q"><li>a</li></Folder><li>b</li></Folder>\n');
      await rowPress(helper, '1', { x: 150 });
      await helper.key('Tab');
      expect((await folderSource(helper)) === '<Folder title="P"><Folder title="Q"><li>a</li><li>b</li></Folder></Folder>', `in: ${await folderSource(helper)}`);
      await helper.type('!');
      await helper.key('Shift+Tab');
      expect((await folderSource(helper)) === '<Folder title="P"><Folder title="Q"><li>a</li></Folder><li>b!</li></Folder>', `out: ${await folderSource(helper)}`);
    },
  },
  {
    id: 'folder-6',
    title: 'a name is typed where it stands: a double press, or from its menu; Enter gives it, Escape keeps the old one',
    async run(helper) {
      await helper.textSet(TEXT);
      const before = await rowList(helper);
      const at = await rowPoint(helper, '1', { x: 60 });
      await helper.page.mouse.dblclick(at.x, at.y);
      await helper.wait(250);
      expect((await helper.page.locator('.lv-folder-name-field').count()) === 1, 'a field for its name');
      const after = await rowList(helper);
      expect(after.length === before.length && after.every((row, index) => near(row.top, before[index].top, 0.5)), 'nothing moved');
      await helper.type('Archive');
      await helper.key('Enter');
      expect((await folderSource(helper)).includes('<Folder title="Archive"><li>older</li>'), 'the new name');
      await menuPress(helper, '', 'Rename');
      await helper.type('Nothing');
      await helper.key('Escape');
      expect((await folderSource(helper)).startsWith('<Folder title="Papers">'), 'Escape keeps the old name');
    },
  },
  {
    id: 'folder-7',
    title: 'the pointer over a row: a button that adds a thing to a folder, one that lists what can be done with it, as a right click does; nothing moves',
    async run(helper) {
      await helper.textSet(TEXT);
      const before = await rowList(helper);
      const at = await rowPoint(helper, '1');
      await helper.page.mouse.move(at.x, at.y);
      await helper.wait(100);
      expect(JSON.stringify((await rowList(helper)).map((row) => row.top)) === JSON.stringify(before.map((row) => row.top)), 'nothing moved');
      await toolPress(helper, '1', 'Add a thing');
      await helper.type('new one');
      await helper.key('Escape');
      expect((await folderSource(helper)).includes('<li>older</li></Folder>'), 'Escape on a new thing leaves nothing');
      await menuPress(helper, '1', 'Add a folder in it');
      await helper.type('Inner');
      await helper.key('Enter');
      await helper.type('deep');
      await helper.key('Enter');
      await helper.key('Enter');
      expect((await folderSource(helper)).includes('<li>older</li><Folder title="Inner"><li>deep</li></Folder></Folder>'), `a folder in it, its first thing typed after its name: ${await folderSource(helper)}`);
      await menuPress(helper, '1', 'Take away', { isRightClick: true });
      expect((await folderSource(helper)) === '<Folder title="Papers"><li>first</li><li><UrlLink title="React docs" url="https://react.dev" /></li><li>last</li></Folder>', 'taken away with all it holds');
      const item = await rowPoint(helper, '0');
      await helper.page.mouse.click(item.x, item.y, { button: 'right' });
      expect((await helper.page.locator('.lv-context-menu .lv-view-menu-label').allTextContents()).join() === 'Choose its icon…,Edit,Turn into a folder,Take away', 'the menu of a thing, and no other');
      await helper.key('Escape');
      expect((await helper.page.locator('.lv-context-menu').count()) === 0, 'closed');
    },
  },
  {
    id: 'folder-8',
    title: '/folder: in the line, with no line break; its name typed at once, then its first thing',
    async run(helper) {
      await helper.textSet('- an item \n');
      await helper.caretAt('an item ', 8);
      await helper.type('/folder');
      await helper.key('Enter');
      await helper.wait(200);
      await helper.type('Reading');
      await helper.key('Enter');
      await helper.type('a book');
      await helper.key('Enter');
      await helper.key('Enter');
      expect((await helper.text()) === '- an item <Folder title="Reading"><li>a book</li></Folder>\n', `the text: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'folder-9',
    title: 'shown as a label: its name and how much it holds in the line; a press opens the tree in a panel, where it is typed',
    async run(helper) {
      await helper.textSet('see <Folder title="Papers" view="label"><li>one</li><li>two</li></Folder> here\n');
      const chip = await helper.box('.lv-compact-label');
      expect(chip && chip.text === 'Papers2', `the label: ${chip?.text}`);
      await helper.click(chip.left + 20, (chip.top + chip.bottom) / 2);
      const panel = () => helper.page.evaluate(() => document.querySelector('.lv-folder-panel')?.textContent ?? null);
      expect((await panel())?.includes('one') && (await panel()).includes('two'), 'the tree in a panel');
      const row = await helper.page.locator('.lv-folder-panel .lv-folder-row[data-path="0/1"]').boundingBox();
      await helper.click(row.x + 150, row.y + row.height / 2);
      await helper.type('!');
      expect((await helper.text()).includes('<li>two!</li>') && (await panel()) !== null, 'typed in the panel, which stays');
    },
  },
  {
    id: 'folder-10',
    title: 'the document only read: folders fold and open, nothing is typed, dragged or offered; "Folded at first" holds',
    async run(helper) {
      await helper.textSet(`${FOLDER.replace('title="Papers"', 'title="Papers" fold')}\n`);
      await benchSet(helper, 'View');
      expect((await rowList(helper)).length === 1, 'folded at first');
      await rowPress(helper, '', { x: 40 });
      expect((await rowList(helper)).length === 6, 'opened');
      await rowPress(helper, '0', { x: 150 });
      expect((await helper.page.locator(FIELD).count()) === 0 && (await helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-folder-tools').count()) === 0, 'nothing to type in, no tools');
      const from = await rowPoint(helper, '0');
      const to = await rowPoint(helper, '3');
      const text = await helper.text();
      await helper.drag(from, to, { onOver: async () => expect((await helper.dragShown()).name === null, 'nothing is dragged') });
      expect((await helper.text()) === text, 'unchanged');
    },
  },
  {
    id: 'folder-11',
    title: 'whatever is typed in a thing stays in it: a closing tag, half a tag, a lone back tick',
    async run(helper) {
      for (const typed of ['a </li></Folder> b', '<UrlLink title="half', 'one ` tick', '*star']) {
        await helper.textSet(TEXT);
        await rowPress(helper, '0', { x: 150 });
        await helper.key('Meta+a');
        await helper.page.keyboard.insertText(typed);
        await helper.wait(200);
        const list = await rowList(helper);
        expect(list.length === 6 && list[5].text === 'last', `the tree keeps its rows after ${JSON.stringify(typed)}: ${list.map((row) => row.text).join(' | ')}`);
        await helper.key('Escape');
      }
    },
  },
  {
    id: 'folder-12',
    title: 'the icon of a thing is pressed and another chosen, found by its words; of a folder from its menu; the one of its kind comes back; it goes along with the thing',
    async run(helper) {
      await helper.textSet('<Folder title="P"><li>one</li><li>![a](asset:curl)</li><Folder title="Q"><li icon="nobody-knows">x</li></Folder></Folder>\n');
      const page = await iconOf(helper, '0');
      expect((await iconOf(helper, '1')) !== page, 'a picture has the icon of its kind');
      expect((await iconOf(helper, '2/0')) === page && (await helper.text()).includes('icon="nobody-knows"'), 'a name nobody knows: the icon of its kind, the name kept');
      const iconPress = (path) => helper.page.locator(`.cmt-paper:not(.cmt-paper-source) ${ROW(path)} > .lv-folder-icon`).click();
      await iconPress('0');
      await helper.page.waitForSelector('.lv-icon-picker');
      expect((await helper.page.locator('.lv-icon-picker [role="option"]').count()) > 50 && (await fieldText(helper)) === null, 'the icons, the thing not typed');
      const idea = await pathOfIcon(helper, 'Idea');
      await helper.page.locator('.lv-icon-picker [aria-label="Idea"]').click();
      await helper.wait(150);
      expect((await folderSource(helper)).startsWith('<Folder title="P"><li icon="idea">one</li>') && (await iconOf(helper, '0')) === idea, `given: ${await folderSource(helper)}`);
      // a folder, and the whole: from the menu, by words and Enter
      for (const [path, word, source] of [['2', 'start project', '<Folder title="Q" icon="rocket">'], ['', 'read', '<Folder title="P" icon="book">']]) {
        await menuPress(helper, path, 'Choose its icon');
        await helper.page.waitForFunction(() => document.activeElement?.closest('.lv-icon-picker'));
        await helper.type(word);
        await helper.key('Enter');
        expect((await folderSource(helper)).includes(source), `${word}: ${await folderSource(helper)}`);
      }
      // into the folder: its icon with it; typed on, it keeps it
      const from = await rowPoint(helper, '0');
      await helper.drag(from, await rowPoint(helper, '2'));
      expect((await folderSource(helper)).includes('<li icon="nobody-knows">x</li><li icon="idea">one</li></Folder>'), `moved with its icon: ${await folderSource(helper)}`);
      await rowPress(helper, '1/1', { x: 150 });
      await helper.type('!');
      await helper.key('Enter');
      await helper.key('Enter');
      expect((await folderSource(helper)).includes('<li icon="idea">one!</li></Folder>'), `typed, the icon kept: ${await folderSource(helper)}`);
      await iconPress('1/1');
      await helper.page.locator('.lv-icon-picker-default').click();
      await helper.wait(150);
      expect((await folderSource(helper)).includes('<li>one!</li>') && (await iconOf(helper, '1/1')) === page, 'the one of its kind again, nothing left in the text');
      await benchSet(helper, 'View');
      expect((await helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-folder-icon.is-button').count()) === 0, 'only read: nothing to press');
    },
  },
  {
    id: 'folder-13',
    title: 'drawn as a file tree: rows of 28 px, an arrow as narrow as it can be, an icon before every name, names right after their icons and under each other at one level; as wide as the row, as a block, beside its bullet',
    async run(helper) {
      // a page that sets the size of its documents sets none for the things in a folder
      await helper.page.addStyleTag({ content: '.cmt-paper .lv-root { font-size: 19px; }' });
      await helper.textSet('<Folder title="F"><li>words</li><li>more!</li><li>a **bold** one</li></Folder>\n');
      const sizeList = await helper.page.evaluate(() => [...document.querySelectorAll('.cmt-paper:not(.cmt-paper-source) .lv-folder-row.is-item')].map((row) => {
        const node = document.createTreeWalker(row.querySelector('.lv-folder-content'), NodeFilter.SHOW_TEXT).nextNode();
        return `${getComputedStyle(node.parentElement).fontSize} ${row.getBoundingClientRect().height}`;
      }));
      expect(new Set(sizeList).size === 1, `one size, words or Markdown: ${sizeList.join(', ')}`);
      await helper.page.addStyleTag({ content: '.cmt-paper .lv-root { font-size: revert-layer !important; font-size: inherit !important; }' });
      for (const before of ['', '- ', '- a\n  - ']) {
        await helper.textSet(`${before}${FOLDER}\n`);
        const list = await helper.page.evaluate(() => [...document.querySelectorAll('.cmt-paper:not(.cmt-paper-source) .lv-folder-row')].map((row) => {
          const icon = row.querySelector(':scope > .lv-folder-icon .lv-icon');
          const walker = document.createTreeWalker(row.querySelector('.lv-folder-name, .lv-compact-name, .lv-folder-content'), NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          range.selectNodeContents(walker.nextNode());
          const text = range.getBoundingClientRect();
          const box = icon?.getBoundingClientRect();
          return { path: row.dataset.path, rowLeft: row.getBoundingClientRect().left, arrow: row.querySelector('.lv-folder-arrow').getBoundingClientRect().width, height: row.getBoundingClientRect().height, icon: box && { left: box.left, width: box.width, middle: (box.top + box.bottom) / 2 }, left: text.left, middle: (text.top + text.bottom) / 2, size: getComputedStyle(range.startContainer.parentElement).fontSize };
        }));
        expect(list.length === 6 && list.every((row) => near(row.height, 28, 0.5)), `the rows: ${list.map((row) => row.height)}`);
        expect(list.every((row) => row.icon && near(row.icon.width, 16, 0.1) && row.left - row.icon.left - 16 >= 2 && row.left - row.icon.left - 16 <= 6), `an icon, the name right after it: ${list.map((row) => (row.left - row.icon.left - 16).toFixed(1))}`);
        expect(list.every((row) => near(row.icon.middle, row.middle, 1.5) && row.size === list[0].size), `at one height, in one size: ${list.map((row) => row.size)}`);
        const level = list.filter((row) => ['0/0', '0/1', '0/2', '0/3'].includes(row.path));
        expect(level.every((row) => near(row.left, level[0].left, 0.6)) && near(list.find((row) => row.path === '0/1/0').left, level[0].left + 16, 0.6), `under each other: ${level.map((row) => row.left)}`);
        expect(list[0].icon.left - list[0].rowLeft <= 16 && list.every((row) => row.arrow <= 10), `little room for the arrow: the icon ${(list[0].icon.left - list[0].rowLeft).toFixed(1)} px from the edge of its row`);
        const folder = await helper.box('.lv-folder');
        const bullet = before ? await helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-li-mark').last().boundingBox() : null;
        const content = await helper.box('.cm-content');
        const paper = await helper.page.locator('.cmt-paper:not(.cmt-paper-source)').boundingBox();
        await helper.textSet(`${before}<Callout type="info" title="x">\n${before.endsWith('- ') ? ' '.repeat(before.split('\n').pop().length) : ''}words\n${before.endsWith('- ') ? ' '.repeat(before.split('\n').pop().length) : ''}</Callout>\n`);
        const block = await helper.box('.cmt-callout');
        expect(near(folder.left, block.left, 1) && near(folder.right, block.right, 1), `as wide as a block there: ${folder.left}..${folder.right}, ${block.left}..${block.right}`);
        if (bullet) expect(bullet.y >= folder.top && bullet.y + bullet.height <= folder.top + 36, `beside its bullet: ${bullet.y - folder.top}`);
        expect(folder.right <= content.right + 0.5 && content.right <= paper.x + paper.width, `as wide as its line at most: ${folder.right}, the page to ${paper.x + paper.width}`);
      }
    },
  },
  {
    id: 'folder-14',
    title: 'several folders side by side in one: added from the menu, each folded, named, dragged and taken away on its own; a folder is dragged out beside another, a thing only into one; the last one left is the folder it was',
    async run(helper) {
      const ONE = '<Folder title="A" icon="book"><li>a1</li><Folder title="C"><li>c1</li></Folder></Folder>';
      await helper.textSet(`${ONE}\n`);
      const tree = async () => (await rowList(helper)).map((row) => `${row.path} ${row.text}`).join(', ');
      await helper.page.mouse.click((await rowPoint(helper, '')).x, (await rowPoint(helper, '')).y, { button: 'right' });
      await helper.page.locator('.lv-context-menu .lv-view-menu-item', { hasText: 'Add a folder beside it' }).click();
      await helper.page.waitForFunction(() => document.activeElement?.classList.contains('lv-folder-name-field'));
      await helper.type('B');
      await helper.key('Enter');
      await helper.type('b1');
      await helper.key('Enter');
      await helper.key('Enter');
      const TWO = `<Folder>${ONE}<Folder title="B"><li>b1</li></Folder></Folder>`;
      expect((await folderSource(helper)) === TWO, `two folders: ${await folderSource(helper)}`);
      expect((await tree()) === '0 A, 0/0 a1, 0/1 C, 0/1/0 c1, 1 B, 1/0 b1', `drawn: ${await tree()}`);
      const left = async (path) => (await helper.box(`${ROW_AT(path)} > .lv-folder-icon`)).left;
      expect(near(await left('0'), await left('1'), 0.5), 'at one level');
      const at = async (path, part = 0.5, x = 60) => {
        const box = await helper.box(ROW_AT(path));
        return { x: box.left + x, y: box.top + box.height * part };
      };
      // folded on its own, nothing written
      await helper.click((await at('0')).x, (await at('0')).y);
      expect((await tree()) === '0 A, 1 B, 1/0 b1' && (await folderSource(helper)) === TWO, `folded: ${await tree()}`);
      await helper.click((await at('0')).x, (await at('0')).y);
      // a thing over the upper edge of a folder of the top: into it, never beside
      await helper.drag(await at('1/0'), await at('0', 0.1), { onOver: async () => expect((await helper.dragShown()).mark?.type === 'box', 'into the folder') });
      expect((await folderSource(helper)).includes('<Folder title="C"><li>c1</li></Folder><li>b1</li></Folder><Folder title="B"></Folder></Folder>'), `a thing goes into a folder: ${await folderSource(helper)}`);
      // a folder in one, dragged beside: over the upper edge of the other
      await helper.drag(await at('0/1'), await at('1', 0.1), { onOver: async () => expect((await helper.dragShown()).mark?.type === 'line', 'beside it') });
      expect((await folderSource(helper)) === '<Folder><Folder title="A" icon="book"><li>a1</li><li>b1</li></Folder><Folder title="C"><li>c1</li></Folder><Folder title="B"></Folder></Folder>', `out beside them: ${await folderSource(helper)}`);
      // one of them into another
      await helper.drag(await at('1'), await at('2'));
      expect((await folderSource(helper)).endsWith('<Folder title="B"><Folder title="C"><li>c1</li></Folder></Folder></Folder>'), `one into another: ${await folderSource(helper)}`);
      // taken away: what is left is one folder, written as one
      await helper.page.mouse.click((await at('1')).x, (await at('1')).y, { button: 'right' });
      await helper.page.locator('.lv-context-menu .lv-view-menu-item', { hasText: 'Take away' }).click();
      await helper.wait(200);
      expect((await folderSource(helper)) === '<Folder title="A" icon="book"><li>a1</li><li>b1</li></Folder>', `one again: ${await folderSource(helper)}`);
      await helper.textSet(`see ${TWO.replace('<Folder>', '<Folder view="label">')} here\n`);
      expect((await helper.box('.lv-compact-label')).text === 'A, B3', `as a label, by their names: ${(await helper.box('.lv-compact-label')).text}`);
    },
  },
  {
    id: 'folder-15',
    title: 'a press while a thing is typed ends that: on a folder, which folds too, no field left over the text; on another thing, which is not typed by the same press, but by the next',
    async run(helper) {
      await helper.textSet('<Folder title="F"><li>one</li><Folder title="G"><li>two</li></Folder></Folder>\n\n- [ ] a line under it\n');
      for (const [typed, pressed, rows] of [['0', '', 1], ['1/0', '1', 3], ['1/0', '', 1]]) {
        await rowPress(helper, typed, { x: 150 });
        expect((await helper.page.locator('.lv-line-field').count()) === 1, 'typed');
        await helper.type('x');
        await rowPress(helper, pressed, { x: 60 });
        expect((await rowList(helper)).length === rows, `folded: ${(await rowList(helper)).length} rows`);
        expect((await helper.page.locator('.lv-line-field').count()) === 0 && (await helper.page.locator('.lv-comp.is-editing').count()) === 0, 'the field gone, the edit over');
        await rowPress(helper, pressed, { x: 60 });
      }
      expect((await folderSource(helper)) === '<Folder title="F"><li>onex</li><Folder title="G"><li>twoxx</li></Folder></Folder>', `what was typed is kept: ${await folderSource(helper)}`);
      // on another thing, beside it, on its icon
      await rowPress(helper, '0', { x: 150 });
      await rowPress(helper, '1/0', { x: 150 });
      expect((await helper.page.locator('.lv-line-field').count()) === 0 && (await helper.page.locator('.lv-comp.is-editing').count()) === 0, 'a press on another thing only ends it');
      await rowPress(helper, '1/0', { x: 150 });
      expect((await fieldText(helper)) === 'twoxx', `the next one types it: ${await fieldText(helper)}`);
      await helper.page.locator(`.cmt-paper:not(.cmt-paper-source) ${ROW('0')} > .lv-folder-icon`).click();
      await helper.wait(150);
      expect((await helper.page.locator('.lv-line-field').count()) === 0 && (await helper.page.locator('.lv-icon-picker').count()) === 1, 'on an icon: ended, the icons shown');
      await helper.key('Escape');
      // a new thing, nothing typed: gone with it, and the row pressed is the one its menu is about
      await helper.textSet('<Folder title="F"><li>one</li><li>two</li><li>three</li></Folder>\n');
      await rowPress(helper, '0', { x: 150 });
      await helper.key('Enter');
      const third = await rowPoint(helper, '3');
      await helper.page.mouse.click(third.x, third.y, { button: 'right' });
      await helper.page.locator('.lv-context-menu .lv-view-menu-item', { hasText: 'Take away' }).click();
      await helper.wait(200);
      expect((await folderSource(helper)) === '<Folder title="F"><li>one</li><li>two</li></Folder>', `the thing pressed is taken away: ${await folderSource(helper)}`);
      await toolPress(helper, '', 'Add a thing');
      await rowPress(helper, '', { x: 60 });
      expect((await helper.page.locator('.lv-line-field').count()) === 0 && !(await folderSource(helper)).includes('<li></li>'), `nothing left of it: ${await folderSource(helper)}`);
    },
  },
  {
    id: 'folder-16',
    title: 'a thing that is words alone is turned into a folder of that name, its icon kept; one that holds more says why not; undone in one step',
    async run(helper) {
      const text = '<Folder title="F"><li icon="star">some_words: 2 * 3 "q"</li><li>a **bold** one</li><li>last</li></Folder>\n';
      await helper.textSet(text);
      await menuPress(helper, '0', 'Turn into a folder', { isRightClick: true });
      expect((await rowList(helper))[1].text === 'some_words: 2 * 3 "q"' && (await folderSource(helper)).includes('icon="star"></Folder><li>a **bold** one</li>'), `a folder: ${await folderSource(helper)}`);
      await toolPress(helper, '0', 'Add a thing');
      await helper.type('in it');
      await helper.key('Enter');
      await helper.key('Enter');
      expect((await folderSource(helper)).includes('<li>in it</li></Folder><li>a **bold** one</li>'), `holds things: ${await folderSource(helper)}`);
      await helper.textSet(text);
      await menuPress(helper, '2', 'Turn into a folder');
      expect((await folderSource(helper)).endsWith('<Folder title="last"></Folder></Folder>'), 'from the button too');
      await helper.page.evaluate(() => window.cmtView.focus());
      await helper.key('Meta+z');
      expect((await helper.text()) === text, 'one step of undo');
      const at = await rowPoint(helper, '1');
      await helper.page.mouse.click(at.x, at.y, { button: 'right' });
      const entry = helper.page.locator('.lv-context-menu .lv-view-menu-item', { hasText: 'Turn into a folder' });
      expect((await entry.getAttribute('aria-disabled')) === 'true' && /Only words/.test(await entry.textContent()), `says why not: ${await entry.textContent()}`);
      await helper.key('Escape');
    },
  },
  {
    id: 'folder-17',
    title: 'an arrow key that can go no further in a thing or a name goes on to the row over it or under it, at the column of the caret; a folded folder is stepped over; past the last one, out',
    async run(helper) {
      const text = 'Before it\n\n<Folder title="Trip"><li>alpha one</li><Folder title="Inner"><li>gamma</li></Folder><li>last</li></Folder>\n\nAfter it\n';
      // what is typed: { text, caret }: a thing in the field of one line, a name in an input
      const at = () => helper.page.evaluate((sel) => {
        const { activeElement } = document;
        if (activeElement.tagName === 'INPUT') return { text: activeElement.value, caret: activeElement.selectionStart };
        const el = document.querySelector(sel);
        if (!el) return null;
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(el);
        range.setEnd(selection.focusNode, selection.focusOffset);
        return { text: el.textContent, caret: range.toString().length };
      }, FIELD);
      const go = async (key, words, isCaret = () => true) => {
        await helper.key(key);
        const now = await at();
        expect(now && now.text === words && isCaret(now.caret), `${key}: ${JSON.stringify(words)} expected, is ${JSON.stringify(now)}`);
      };
      await helper.textSet(text);
      await rowPress(helper, '0', { x: 150 });
      await helper.key('End');
      await go('ArrowRight', 'Inner', (caret) => caret === 0);
      await go('ArrowLeft', 'alpha one', (caret) => caret === 9);
      await go('ArrowDown', 'Inner', (caret) => caret > 2);
      await go('ArrowDown', 'gamma', (caret) => caret > 0);
      await go('ArrowDown', 'last', (caret) => caret > 2);
      await go('ArrowUp', 'gamma');
      await helper.key('End');
      await go('ArrowRight', 'last', (caret) => caret === 0);
      await helper.key('ArrowDown');
      expect((await at()) === null && (await helper.caret()).before.endsWith('</Folder></Folder><li>last</li></Folder>'.slice(-9)), `out, after it: ${JSON.stringify(await helper.caret())}`);
      await rowPress(helper, '0', { x: 150 });
      await go('ArrowUp', 'Trip');
      await helper.key('ArrowUp');
      expect((await at()) === null && (await helper.caret()).before === '', 'out, before it');
      // folded: what is in it is stepped over
      await rowPress(helper, '1', { x: 60 });
      await rowPress(helper, '0', { x: 150 });
      await go('ArrowDown', 'Inner');
      await go('ArrowDown', 'last');
      expect((await helper.text()) === text, `nothing of it changed: ${JSON.stringify(await helper.text())}`);
    },
  },
];

// ---- shown as icons ----

const ICONS = '<Folder title="Papers" view="icons"><li>first</li><Folder title="Old"><li>older</li><Folder title="Deep"><li>deepest</li></Folder></Folder><li><UrlLink title="React docs" url="https://react.dev" /></li><li>last</li></Folder>';
const ICONS_TEXT = `Before it\n\n${ICONS}\n\nAfter it\n`;
const TILE = (path) => `.lv-folder-tile[data-path="${path}"]`;
// the tiles drawn: [{ path, text, left, top, right, bottom }]; the folders of the way down, by their names
const tileList = (helper) => helper.page.evaluate(() => [...document.querySelectorAll('.cmt-paper:not(.cmt-paper-source) .lv-folder-tile')].map((el) => {
  const rect = el.getBoundingClientRect();
  return { path: el.dataset.path, text: el.querySelector('.lv-folder-tile-name')?.textContent ?? el.querySelector('input')?.value ?? '', left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
}));
const crumbList = (helper) => helper.page.evaluate(() => [...document.querySelectorAll('.cmt-paper:not(.cmt-paper-source) .lv-folder-crumb')].map((el) => el.textContent));
const tilePoint = async (helper, path, { partX = 0.5, partY = 0.4 } = {}) => {
  const box = await helper.box(TILE(path));
  expect(box, `a tile ${path}`);
  return { x: box.left + box.width * partX, y: box.top + box.height * partY };
};
const tilePress = async (helper, path) => {
  const at = await tilePoint(helper, path);
  await helper.click(at.x, at.y);
};
const tileMenuPress = async (helper, path, label, { isRightClick = false } = {}) => {
  const at = await tilePoint(helper, path);
  if (isRightClick) await helper.page.mouse.click(at.x, at.y, { button: 'right' });
  else {
    await helper.page.mouse.move(at.x, at.y);
    await helper.page.locator(`.cmt-paper:not(.cmt-paper-source) ${TILE(path)} > .lv-folder-tools [aria-label^="What can be done"]`).click();
  }
  await helper.page.locator('.lv-context-menu .lv-view-menu-item', { hasText: label }).click();
  await helper.wait(200);
};
const namesOf = (list) => list.map((one) => one.text).join(', ');

checkList.push(
  {
    id: 'folder-18',
    title: 'shown as icons: the things of one folder side by side, an icon and its name under it; a press on a folder opens it in its place, a press on a folder of the way over them goes back; the text is not changed',
    async run(helper) {
      const { page } = helper;
      await helper.textSet(TEXT);
      // chosen under Display
      const at = await rowPoint(helper, '');
      await page.mouse.move(at.x, at.y);
      await page.locator('.cmt-paper:not(.cmt-paper-source) .lv-comp-bar .lv-view-menu-button').first().click();
      await helper.wait(250);
      expect((await page.locator('.lv-view-menu-item').allTextContents()).map((one) => /^(Tree|Icons|Label)/.exec(one)?.[1]).join() === 'Tree,Icons,Label', 'its views: Tree, Icons, Label');
      await page.locator('.lv-view-menu-item').filter({ hasText: 'Icons' }).first().click();
      await helper.wait(300);
      expect((await folderSource(helper)).startsWith('<Folder title="Papers" view="icons">'), `written: ${await folderSource(helper)}`);
      await helper.textSet(ICONS_TEXT);
      let list = await tileList(helper);
      expect(namesOf(list) === 'first, Old, React docs, last', `its things: ${namesOf(list)}`);
      expect((await crumbList(helper)).join(' > ') === 'Papers', `the way: ${(await crumbList(helper)).join(' > ')}`);
      // side by side, an icon over each name; no tag shown
      expect(list.every((one) => near(one.top, list[0].top, 1)) && list[1].left >= list[0].right, `side by side: ${JSON.stringify(list.map((one) => [Math.round(one.left), Math.round(one.top)]))}`);
      const face = await helper.box(`${TILE('0/0')} .lv-folder-tile-face svg`);
      const name = await helper.box(`${TILE('0/0')} .lv-folder-tile-name`);
      expect(face && face.width >= 28 && face.bottom <= name.top + 1, `an icon over its name: ${JSON.stringify(face)}`);
      expect(!(await page.locator('.cmt-paper:not(.cmt-paper-source) .cm-content').first().textContent()).includes('<Folder'), 'no tag shown');
      // as wide as the row, as a block
      const folder = await helper.box('.lv-folder');
      const content = await helper.box('.cm-content');
      expect(folder.width > content.width - 40, `as wide as the row: ${Math.round(folder.width)} of ${Math.round(content.width)}`);
      // into a folder, and one further
      await tilePress(helper, '0/1');
      expect(namesOf(await tileList(helper)) === 'older, Deep' && (await crumbList(helper)).join(' > ') === 'Papers > Old', `in Old: ${namesOf(await tileList(helper))} / ${(await crumbList(helper)).join(' > ')}`);
      await tilePress(helper, '0/1/1');
      expect(namesOf(await tileList(helper)) === 'deepest' && (await crumbList(helper)).join(' > ') === 'Papers > Old > Deep', `in Deep: ${namesOf(await tileList(helper))}`);
      // back by the way down
      await page.locator('.cmt-paper:not(.cmt-paper-source) .lv-folder-crumb', { hasText: 'Papers' }).click();
      await helper.wait(200);
      expect(namesOf(await tileList(helper)) === 'first, Old, React docs, last', `back: ${namesOf(await tileList(helper))}`);
      // folded by its arrow: its name alone
      await page.locator('.cmt-paper:not(.cmt-paper-source) .lv-folder-row.is-path .lv-folder-arrow').click();
      await helper.wait(200);
      expect((await tileList(helper)).length === 0, 'folded: no icons');
      await page.locator('.cmt-paper:not(.cmt-paper-source) .lv-folder-row.is-path .lv-folder-arrow').click();
      await helper.wait(200);
      expect((await tileList(helper)).length === 4, 'opened again');
      expect((await helper.text()) === ICONS_TEXT, 'the text is not changed');
      // a picture is its own picture, small; pressed, it opens large
      const svg = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#8ab"/></svg>')}`;
      await helper.textSet(`<Folder title="P" view="icons"><li>![a field](${svg})</li><li>words</li></Folder>\n`);
      await page.waitForFunction(() => document.querySelector('.cmt-paper:not(.cmt-paper-source) .lv-folder-tile-picture')?.naturalWidth > 1, null, { timeout: 5000 });
      const picture = await helper.box('.lv-folder-tile-picture');
      expect(picture.height <= 41 && near(picture.width / picture.height, 1.5, 0.1), `small, its proportions kept: ${Math.round(picture.width)} x ${Math.round(picture.height)}`);
      expect((await tileList(helper))[0].text === 'a field', `called by its words: ${(await tileList(helper))[0].text}`);
      await tilePress(helper, '0/0');
      await page.locator('.lv-picture-popup img').first().waitFor({ timeout: 3000 });
      await helper.key('Escape');
      // the document only read: folders are opened, nothing is typed or offered
      await benchSet(helper, 'View');
      await helper.textSet(ICONS_TEXT);
      await tilePress(helper, '0/1');
      expect(namesOf(await tileList(helper)) === 'older, Deep', 'read: a folder is opened');
      await tilePress(helper, '0/1/0');
      expect((await fieldText(helper)) === null && (await page.locator('.cmt-paper:not(.cmt-paper-source) .lv-folder-tools').count()) === 0, 'read: nothing typed, nothing offered');
    },
  },
  {
    id: 'folder-19',
    title: 'in the icons a press on a thing types it under its icon, nothing moves; Enter: the next thing; a label is opened by a press on its tile; the pointer over a tile, or a right click: what can be done with it; the folder shown is named and added to from the way over the icons',
    async run(helper) {
      const { page } = helper;
      await helper.textSet(ICONS_TEXT);
      const before = await tileList(helper);
      const afterTop = async () => (await helper.rowList()).find((one) => one.text === 'After it').top;
      const after = await afterTop();
      await tilePress(helper, '0/0');
      expect((await fieldText(helper)) === 'first', `the field over its name: ${await fieldText(helper)}`);
      const now = await tileList(helper);
      expect(now.every((one, index) => near(one.left, before[index].left, 0.5) && near(one.top, before[index].top, 0.5) && near(one.bottom, before[index].bottom, 0.5)), 'no tile moved');
      expect(near(await afterTop(), after, 0.5), 'nothing under it moved');
      await helper.key('End');
      await helper.type('!');
      await helper.key('Enter');
      await helper.type('second');
      await helper.key('Enter');
      await helper.key('Enter');
      expect((await folderSource(helper)).startsWith('<Folder title="Papers" view="icons"><li>first!</li><li>second</li><Folder title="Old">'), `typed: ${await folderSource(helper)}`);
      expect((await fieldText(helper)) === null, 'Enter on an empty one leaves');
      // a label: opened by a press anywhere on its tile, not typed
      await tilePress(helper, '0/3');
      expect((await fieldText(helper)) === null, 'a label is not typed by a press');
      // the menu of a tile: by its button and by a right click
      await tileMenuPress(helper, '0/1', 'Take away');
      expect((await folderSource(helper)).startsWith('<Folder title="Papers" view="icons"><li>first!</li><Folder title="Old">'), `taken away: ${await folderSource(helper)}`);
      await tileMenuPress(helper, '0/1', 'Rename', { isRightClick: true });
      await page.keyboard.type('Older');
      await helper.key('Enter');
      expect((await folderSource(helper)).includes('<Folder title="Older"><li>older</li>'), `renamed under its icon: ${await folderSource(helper)}`);
      // the folder shown: a thing added by the button of the way, its name typed by a double press
      await helper.page.evaluate(() => window.cmtView.focus());
      await tilePress(helper, '0/1');
      const head = await helper.box('.lv-folder-row.is-path');
      await page.mouse.move(head.left + 40, head.top + 10);
      await page.locator('.cmt-paper:not(.cmt-paper-source) .lv-folder-row.is-path > .lv-folder-tools [aria-label^="Add a thing"]').click();
      await helper.wait(200);
      await helper.type('new here');
      await helper.key('Enter');
      await helper.key('Enter');
      expect((await folderSource(helper)).includes('<Folder title="Older"><li>older</li><Folder title="Deep"><li>deepest</li></Folder><li>new here</li></Folder>'), `added to the folder shown: ${await folderSource(helper)}`);
      expect((await crumbList(helper)).join(' > ') === 'Papers > Older', `still in it: ${(await crumbList(helper)).join(' > ')}`);
      await page.locator('.cmt-paper:not(.cmt-paper-source) .lv-folder-crumb.is-here').dblclick();
      await helper.wait(200);
      await page.keyboard.type('Oldest');
      await helper.key('Enter');
      expect((await folderSource(helper)).includes('<Folder title="Oldest"><li>older</li>') && (await crumbList(helper)).join(' > ') === 'Papers > Oldest', `named on the way, still shown: ${(await crumbList(helper)).join(' > ')}`);
    },
  },
  {
    id: 'folder-20',
    title: 'dragged in the icons: a tile between two others, a line between them; onto the middle of a folder: into it; onto a folder of the way: into that one; a thing of the text into the folder shown; one step of undo each',
    async run(helper) {
      const { page } = helper;
      await helper.textSet(ICONS_TEXT);
      // last, to before first
      let shown;
      await helper.drag(await tilePoint(helper, '0/3'), await tilePoint(helper, '0/0', { partX: 0.15 }), { onOver: async () => { shown = await helper.dragShown(); } });
      expect(shown.mark?.type === 'caret' && shown.mark.height > 30, `a line between two tiles: ${JSON.stringify(shown.mark)}`);
      expect(namesOf(await tileList(helper)) === 'last, first, Old, React docs', `moved before: ${namesOf(await tileList(helper))}`);
      await helper.page.evaluate(() => window.cmtView.focus());
      await helper.key('Meta+z');
      expect((await helper.text()) === ICONS_TEXT, 'one step of undo');
      // onto the middle of a folder: into it
      await helper.drag(await tilePoint(helper, '0/0'), await tilePoint(helper, '0/1'), { onOver: async () => { shown = await helper.dragShown(); } });
      expect(shown.mark?.type === 'box', `a frame on the folder: ${JSON.stringify(shown.mark)}`);
      expect((await folderSource(helper)).startsWith('<Folder title="Papers" view="icons"><Folder title="Old"><li>older</li><Folder title="Deep"><li>deepest</li></Folder><li>first</li></Folder>'), `into it: ${await folderSource(helper)}`);
      // from inside, onto a folder of the way: back into that one
      await tilePress(helper, '0/0');
      const crumb = await helper.box('.lv-folder-crumb');
      await helper.drag(await tilePoint(helper, '0/0/2'), { x: crumb.left + crumb.width / 2, y: crumb.top + crumb.height / 2 });
      expect((await folderSource(helper)).endsWith('<li>last</li><li>first</li></Folder>'), `onto the way: ${await folderSource(helper)}`);
      // a folder is not dropped into itself
      await helper.textSet(ICONS_TEXT);
      await helper.drag(await tilePoint(helper, '0/1'), await tilePoint(helper, '0/1', { partX: 0.55, partY: 0.6 }));
      expect((await helper.text()) === ICONS_TEXT, 'onto itself: nothing changes');
      // a paragraph of the text, by its grip, into the folder shown
      const line = (await helper.rowList()).find((one) => one.text === 'After it');
      await page.mouse.move((await helper.box('.cm-content')).left + 60, (line.top + line.bottom) / 2);
      await helper.wait(200);
      const grip = await helper.box('.lv-drag-grip.is-shown');
      expect(grip, 'a grip beside the paragraph');
      await helper.drag({ x: (grip.left + grip.right) / 2, y: (grip.top + grip.bottom) / 2 }, await tilePoint(helper, '0/3', { partX: 0.9 }));
      expect(namesOf(await tileList(helper)) === 'first, Old, React docs, last, After it', `from the text: ${namesOf(await tileList(helper))}`);
    },
  },
);

// files dropped at a point, as the browser hands them over
const filesDrop = (helper, nameList, at) => helper.page.evaluate(([list, point]) => {
  const data = new DataTransfer();
  for (const name of list) data.items.add(new File([new Uint8Array(8)], name, { type: 'application/pdf' }));
  const target = document.elementFromPoint(point.x, point.y);
  for (const type of ['dragover', 'drop']) target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, dataTransfer: data }));
}, [nameList, at]);

checkList.push({
  id: 'folder-21',
  title: 'several files given to a folder at once stand in it in the order they were given, on their way and once taken, in the tree and in the icons',
  async run(helper) {
    const { page } = helper;
    const until = (part) => page.waitForFunction((value) => window.cmtView.state.doc.toString().includes(value), part, { timeout: 8000 });
    const orderOf = (text) => ['first', 'a.pdf', 'b.pdf', 'c.pdf', 'last'].map((word) => text.indexOf(word));
    const isRising = (list) => list.every((at, index) => at >= 0 && (index === 0 || at > list[index - 1]));
    // the tree: under its first thing
    await helper.textSet(TEXT);
    await filesDrop(helper, ['a.pdf', 'b.pdf', 'c.pdf'], await rowPoint(helper, '0', { part: 0.8 }));
    await helper.wait(120);
    const waitingList = await page.locator('.cmt-paper:not(.cmt-paper-source) .lv-folder-row').allTextContents();
    expect(isRising(orderOf(waitingList.join('|'))), `on their way, in their order: ${waitingList.join(' | ')}`);
    await until('c.pdf');
    expect(isRising(orderOf(await helper.text())), `taken, in their order: ${await folderSource(helper)}`);
    // the icons: after its first thing
    await helper.textSet(ICONS_TEXT);
    await filesDrop(helper, ['a.pdf', 'b.pdf', 'c.pdf'], await tilePoint(helper, '0/0', { partX: 0.9 }));
    await helper.wait(120);
    const tileNameList = (await tileList(helper)).map((one) => one.text);
    expect(tileNameList.slice(0, 4).join() === 'first,a.pdf,b.pdf,c.pdf', `on their way, as icons: ${tileNameList.join(', ')}`);
    await until('c.pdf');
    expect(isRising(orderOf(await helper.text())), `taken, in their order: ${await folderSource(helper)}`);
  },
});
