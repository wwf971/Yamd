// The browser checks of single lines (code-mirror/doc/behavior/single-line.md).
import { expect } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const LINE = '.lv-single-line';
const FIELD = `${PAPER} ${LINE} .cm-content`;
const isIn = (helper) => helper.page.evaluate((sel) => Boolean(document.activeElement?.closest(sel)), LINE);
const press = async (helper, index = 0) => {
  await helper.page.locator(FIELD).nth(index).click();
  await helper.wait(150);
};

export const checkList = [
  {
    id: 'single-line-1',
    title: 'its text on a row of its own, at the top and beside a bullet; its Markdown drawn, no tag shown; a mark of a block is the words written',
    async run(helper) {
      await helper.textSet('above\n\n<SingleLine>buy **milk**</SingleLine>\n\n- <SingleLine># not a heading</SingleLine>\n- next\n');
      const shown = await helper.page.locator(`${PAPER} ${LINE}`).allInnerTexts();
      expect(shown.map((text) => text.trim()).join('|') === 'buy milk|# not a heading', `shown: ${JSON.stringify(shown)}`);
      expect(await helper.box(`${LINE} .lv-strong`), 'bold drawn');
      const [one, paper] = [await helper.box(LINE), await helper.page.locator(PAPER).first().boundingBox()];
      expect(one.width > paper.width * 0.6 && one.height < 40, `as wide as its text, one row: ${JSON.stringify([one.width, paper.width, one.height])}`);
    },
  },
  {
    id: 'single-line-2',
    title: 'written as it is typed, between its tags; several lines pasted are one line',
    async run(helper) {
      await helper.textSet('<SingleLine>buy</SingleLine>\n\nafter\n');
      await press(helper);
      await helper.key('End');
      await helper.type(' two');
      expect((await helper.text()) === '<SingleLine>buy two</SingleLine>\n\nafter\n', JSON.stringify(await helper.text()));
      await helper.page.evaluate(() => {
        const data = new DataTransfer();
        data.setData('text/plain', ' and\nthree\nmore');
        document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      });
      await helper.wait(250);
      expect((await helper.text()) === '<SingleLine>buy two and three more</SingleLine>\n\nafter\n', `pasted: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'single-line-3',
    title: 'what is not closed stays in the line, as typed; nothing after it is taken into it',
    async run(helper) {
      for (const typed of ['a <b', 'a ` lone', 'a { open', 'a </SingleLine> b']) {
        await helper.textSet('<SingleLine></SingleLine>\n\nafter `code` {x}\n');
        await press(helper);
        await helper.type(typed);
        await helper.wait(150);
        const field = await helper.page.locator(FIELD).first().evaluate((el) => el.cmTile?.view?.state.doc.toString() ?? el.cmView?.view?.state.doc.toString() ?? el.textContent);
        const text = await helper.text();
        expect(field === typed, `the line keeps what was typed: ${JSON.stringify(field)} for ${JSON.stringify(typed)}`);
        expect(text.endsWith('</SingleLine>\n\nafter `code` {x}\n') && (await helper.page.locator(`${PAPER} ${LINE}`).count()) === 1, `what follows is as it was: ${JSON.stringify(text)}`);
      }
    },
  },
  {
    id: 'single-line-4',
    title: 'its slash menu offers what is as small as a word: a formula, a label; no grid, no folder, no document, no image, no other line',
    async run(helper) {
      await helper.textSet('<SingleLine>a </SingleLine>\n\nafter\n');
      await press(helper);
      await helper.key('End');
      await helper.type(' /');
      await helper.wait(300);
      const words = await helper.page.locator('.lv-slash').innerText();
      const nameList = [...words.matchAll(/\/([\w-]+)/g)].map((match) => match[1]);
      expect(['math', 'panel', 'url'].every((name) => nameList.includes(name)), `offered: ${nameList}`);
      expect(!['grid', 'folder', 'mdx', 'image', 'line', 'keyvalue', 'key-value'].some((name) => nameList.includes(name)), `not offered: ${nameList}`);
      // Enter is the menu's while it is open: what is chosen stands in the line, the caret still in it
      await helper.type('pan');
      await helper.wait(250);
      await helper.key('Enter');
      await helper.wait(300);
      expect((await helper.text()).startsWith('<SingleLine>a <TextPanel') && (await isIn(helper)), `chosen: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'single-line-5',
    title: 'Enter, Escape and Down leave it, the caret after it; Up, before it',
    async run(helper) {
      const text = 'above\n\n<SingleLine>words</SingleLine>\n\nafter\n';
      const end = text.indexOf('</SingleLine>') + '</SingleLine>'.length;
      for (const [key, head] of [['Enter', end], ['Escape', end], ['ArrowDown', end], ['ArrowUp', text.indexOf('<SingleLine>')]]) {
        await helper.textSet(text);
        await press(helper);
        expect(await isIn(helper), 'typed in');
        await helper.key(key);
        await helper.wait(200);
        const caret = await helper.caret();
        expect(!(await isIn(helper)) && caret.head === head && (await helper.text()) === text, `${key}: the caret at ${caret.head}, ${head} is right; ${JSON.stringify(await helper.text())}`);
      }
    },
  },
  {
    id: 'single-line-6',
    title: '/line puts one, the caret in it: what is typed next is its text',
    async run(helper) {
      await helper.textSet('- one\n- \n');
      await helper.caretAt('- \n', 2);
      await helper.type('/line');
      await helper.wait(250);
      await helper.key('Enter');
      await helper.wait(500);
      await helper.type('bread');
      expect((await helper.text()) === '- one\n- <SingleLine>bread</SingleLine>\n', JSON.stringify(await helper.text()));
    },
  },
];
