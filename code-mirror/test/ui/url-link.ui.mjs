// The rules of links (code-mirror/doc/behavior/url-link.md): what is drawn
// where, what is followed. What one is called, what is followed, a new one:
// test/behavior/url-link.test.js
import { copiedList, copyWatch } from './copy-value.ui.mjs';
import { benchSet, expect, wordsField } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const TEXT = 'A <UrlLink title="React docs" url="https://react.dev" /> link, <UrlLink url="https://www.wikipedia.org/" /> and <UrlLink /> and <UrlLink title="bad" url="javascript:alert(1)" />.\n\n<UrlLink title="Ref" url="https://codemirror.net/" view="expanded" />\n\nafter\n';

// what is followed is kept, not opened: the host of the test page answers
// nothing, so the editor opens a tab of the browser
async function followWatch(helper) {
  await helper.page.evaluate(() => {
    window.followedList = [];
    window.open = (url) => {
      window.followedList.push(url);
      return null;
    };
  });
}
const followedList = (helper) => helper.page.evaluate(() => window.followedList);

async function chipPress(helper, title, { modifier } = {}) {
  const chip = helper.page.locator(`${PAPER} .lv-compact-label`).filter({ hasText: title }).first();
  const box = await chip.boundingBox();
  expect(box, `a label "${title}"`);
  if (modifier) await helper.page.keyboard.down(modifier);
  await helper.click(box.x + box.width / 2, box.y + box.height / 2);
  if (modifier) await helper.page.keyboard.up(modifier);
  await helper.wait(250);
}

async function elementPress(helper, selector, { modifier } = {}) {
  const box = await helper.page.locator(selector).first().boundingBox();
  expect(box, `an element ${selector}`);
  if (modifier) await helper.page.keyboard.down(modifier);
  await helper.click(box.x + box.width / 2, box.y + box.height / 2);
  if (modifier) await helper.page.keyboard.up(modifier);
  await helper.wait(250);
}

// the panel of a label: its two fields and its words, or null
const panelRead = (helper) => helper.page.evaluate(() => {
  const el = document.querySelector('.lv-label-panel');
  return el ? { text: el.textContent, title: el.querySelector('.lv-label-input.is-title') ? (el.querySelector('.is-words > .lv-label-input-size:not(.is-empty)')?.textContent ?? '') : undefined, url: el.querySelector('input.is-url')?.value } : null;
});

export const checkList = [
  {
    id: 'url-link-1',
    title: 'a link in a line: its title as a label among the words; no title: its site; no address: No address yet',
    async run(helper) {
      await helper.textSet(TEXT);
      const chipList = await helper.page.locator(`${PAPER} .lv-compact-label`).allTextContents();
      expect(JSON.stringify(chipList) === JSON.stringify(['React docs', 'wikipedia.org', 'No address yet', 'bad']), `the labels: ${chipList.join(', ')}`);
      const row = (await helper.rowList()).find((one) => one.text.startsWith('A '));
      expect(row && row.text.includes('link,') && !row.text.includes('<UrlLink'), 'in the line of the words around them, no tag shown');
    },
  },
  {
    id: 'url-link-2',
    title: 'expanded: its title and Open on a line of their own, its address under it',
    async run(helper) {
      await helper.textSet(TEXT);
      const head = await helper.box('.lv-label-box .lv-label-head');
      const address = await helper.box('.lv-label-box .lv-label-address');
      expect(head && head.text.includes('Ref') && head.text.includes('Open'), `its title line: ${head?.text}`);
      expect(address && address.text === 'https://codemirror.net/' && address.top >= head.bottom - 1, 'its address under it');
    },
  },
  {
    id: 'url-link-3',
    title: 'a press on a label: a panel with its title and its address, each in a field, and Open; nothing followed',
    async run(helper) {
      await helper.textSet(TEXT);
      await followWatch(helper);
      await helper.caretAt('A ', 0);
      await chipPress(helper, 'React docs');
      const panel = await panelRead(helper);
      expect(panel && panel.title === 'React docs' && panel.url === 'https://react.dev' && panel.text.includes('Open'), `the panel: ${JSON.stringify(panel)}`);
      expect(await helper.page.evaluate(() => window.cmtView.hasFocus), 'the focus stays in the text: the author may only want to see it');
      expect((await followedList(helper)).length === 0, 'nothing followed');
    },
  },
  {
    id: 'url-link-4',
    title: 'Ctrl or Cmd + press on a label follows it at once',
    async run(helper) {
      await helper.textSet(TEXT);
      await followWatch(helper);
      await chipPress(helper, 'React docs', { modifier: 'Meta' });
      expect(JSON.stringify(await followedList(helper)) === '["https://react.dev"]', `followed: ${JSON.stringify(await followedList(helper))}`);
    },
  },
  {
    id: 'url-link-5',
    title: 'Open, in its panel or in the title line of an expanded link, follows it',
    async run(helper) {
      await helper.textSet(TEXT);
      await followWatch(helper);
      await chipPress(helper, 'React docs');
      await elementPress(helper, '.lv-label-panel .lv-label-button');
      await helper.key('Escape');
      expect((await helper.page.locator('.lv-label-panel').count()) === 0, 'Escape closed its panel');
      await elementPress(helper, `${PAPER} .lv-label-box .lv-label-button`);
      expect(JSON.stringify(await followedList(helper)) === '["https://react.dev","https://codemirror.net/"]', `followed: ${JSON.stringify(await followedList(helper))}`);
    },
  },
  {
    id: 'url-link-6',
    title: 'the address of an expanded link: not followed by a press while edited, followed with Ctrl or Cmd, and by a press where only read',
    async run(helper) {
      await helper.textSet(TEXT);
      await followWatch(helper);
      const address = `${PAPER} .lv-label-box .lv-label-address`;
      await elementPress(helper, address, { modifier: 'Meta' });
      expect((await followedList(helper)).length === 1, 'Ctrl or Cmd + press: followed');
      await elementPress(helper, address);
      expect((await followedList(helper)).length === 1 && (await helper.page.locator(`${PAPER} .lv-label-box .lv-label-input`).count()) === 2, 'a press while edited: not followed, typed instead');
      await helper.key('Escape');
      await benchSet(helper, 'View');
      await elementPress(helper, address);
      expect((await followedList(helper)).length === 2, 'a press where only read: followed');
    },
  },
  {
    id: 'url-link-7',
    title: 'an address not of the web or of mail, or none: never followed; Open greyed, saying why',
    async run(helper) {
      await helper.textSet(TEXT);
      await followWatch(helper);
      for (const title of ['bad', 'No address yet']) {
        // with Ctrl or Cmd: not followed, its panel opened instead
        await chipPress(helper, title, { modifier: 'Meta' });
        const open = await helper.page.evaluate(() => {
          const el = document.querySelector('.lv-label-panel .lv-label-button');
          return el ? { isDisabled: el.classList.contains('is-disabled'), why: el.getAttribute('title') } : null;
        });
        expect(open && open.isDisabled && open.why && open.why.length > 10, `${title}: Open greyed, saying why (${open?.why})`);
        await elementPress(helper, '.lv-label-panel .lv-label-button');
        await helper.key('Escape');
      }
      expect((await followedList(helper)).length === 0, `nothing followed: ${JSON.stringify(await followedList(helper))}`);
    },
  },
  {
    id: 'url-link-8',
    title: 'an address typed in its Properties, from the left of its field: the tag written anew, the label follows',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('A <UrlLink /> here.\n');
      const chip = await helper.box('.lv-compact-label');
      await page.mouse.move(chip.left + 4, chip.top + chip.height / 2);
      await helper.wait(200);
      await page.locator(`${PAPER} .lv-comp-bar .lv-comp-bar-button`).filter({ hasText: /^Properties$/ }).first().click();
      await helper.wait(250);
      const input = page.locator('.lv-prop-row').filter({ hasText: 'Address' }).locator('.lv-prop-input').first();
      await input.click();
      expect((await input.evaluate((el) => getComputedStyle(el).textAlign)) === 'left', 'the caret of an empty field at its left');
      await input.fill('https://example.org/a');
      await input.press('Enter');
      await helper.wait(300);
      expect((await helper.text()).includes('url="https://example.org/a"'), `written: ${JSON.stringify(await helper.text())}`);
      expect((await helper.box('.lv-compact-label'))?.text === 'example.org', 'the label: its site');
    },
  },
  {
    id: 'url-link-9',
    title: '/url (or /link) puts one in the line of an MDX document, its panel open, the caret in its address; a Markdown one does not offer it',
    async run(helper) {
      await helper.textSet('after\n');
      await helper.caretAt('after', 5);
      await helper.type(' /link');
      const shown = await helper.page.evaluate(() => document.querySelector('.lv-slash .lv-slash-item')?.textContent || '');
      expect(shown.includes('/url') && shown.includes('URL'), `found by /link, shown as URL: ${shown}`);
      await helper.key('Enter');
      expect((await helper.text()).startsWith('after <UrlLink title="" url="" />'), `put in the line: ${JSON.stringify(await helper.text())}`);
      expect((await helper.box('.lv-compact-label'))?.text === 'No address yet', 'drawn: No address yet');
      await helper.wait(150);
      expect((await helper.page.evaluate(() => document.activeElement?.className)) === 'lv-label-input is-url', 'the caret in its address');
      await helper.type('https://example.org/b');
      await helper.key('Enter');
      expect((await helper.text()).startsWith('after <UrlLink title="" url="https://example.org/b" /> '), `typed at once: ${JSON.stringify(await helper.text())}`);
      const caret = await helper.caret();
      expect(caret.before.endsWith('/>') && (await helper.page.evaluate(() => window.cmtView.hasFocus)), 'then the caret right after it, in the text');
      await benchSet(helper, 'Markdown');
      await helper.textSet('after\n');
      await helper.caretAt('after', 5);
      await helper.type(' /ur');
      const nameList = await helper.page.evaluate(() => [...document.querySelectorAll('.lv-slash .lv-slash-item-name')].map((el) => el.textContent.trim()));
      expect(!nameList.includes('/url'), `not offered in Markdown: ${nameList.join(' ')}`);
    },
  },
  {
    id: 'url-link-10',
    title: 'typed in its panel: written once, by Enter or by leaving it; Escape keeps what it was; Open goes where the field says',
    async run(helper) {
      await helper.textSet(TEXT);
      await followWatch(helper);
      await chipPress(helper, 'React docs');
      await wordsField(helper.page, '.lv-label-panel .lv-label-input.is-title').click();
      await wordsField(helper.page, '.lv-label-panel .lv-label-input.is-title').fill('React');
      expect((await helper.text()) === TEXT, 'nothing written while it is typed');
      await wordsField(helper.page, '.lv-label-panel .lv-label-input.is-title').press('Enter');
      await helper.wait(200);
      expect((await helper.text()) === TEXT.replace('title="React docs"', 'title="React"') && (await panelRead(helper)) === null, `written, the panel closed: ${await helper.text()}`);
      await helper.key('Meta+z');
      expect((await helper.text()) === TEXT, 'one step of undo');
      await chipPress(helper, 'React docs');
      await helper.page.locator('.lv-label-panel input.is-url').fill('https://example.org/');
      await elementPress(helper, '.lv-label-panel .lv-label-button');
      expect((await followedList(helper)).at(-1) === 'https://example.org/', `Open: ${JSON.stringify(await followedList(helper))}`);
      await helper.page.locator('.lv-label-panel input.is-url').fill('nothing');
      await helper.page.locator('.lv-label-panel input.is-url').press('Escape');
      await helper.wait(200);
      expect((await helper.text()).includes('url="https://example.org/"') && !(await helper.text()).includes('nothing'), 'Escape drops what was typed since');
      await chipPress(helper, 'React docs');
      await helper.page.locator('.lv-label-panel input.is-url').fill('https://example.org/left');
      const row = (await helper.rowList()).at(-1);
      await helper.click((await helper.box('.cm-content')).left + 30, row.bottom - 6);
      expect((await helper.text()).includes('url="https://example.org/left"') && (await panelRead(helper)) === null, 'a press elsewhere writes it and closes');
    },
  },
  {
    id: 'url-link-11',
    title: 'expanded: its title or its address pressed is typed where it stands; nothing moves',
    async run(helper) {
      await helper.textSet('<UrlLink title="Ref" url="https://codemirror.net/" view="expanded" />\n\nafter\n');
      const box = await helper.box('.lv-label-box');
      const address = await helper.box('.lv-label-address');
      const after = (await helper.rowList()).find((row) => row.text === 'after').top;
      await elementPress(helper, `${PAPER} .lv-label-head-title`);
      await helper.wait(100);
      expect((await helper.page.evaluate(() => Boolean(document.activeElement?.closest('.lv-label-input.is-title')))), 'its title typed');
      const now = await helper.box('.lv-label-box');
      expect(Math.abs(now.height - box.height) < 0.6 && Math.abs(now.width - box.width) < 0.6, `as large as before: ${box.width}x${box.height}, ${now.width}x${now.height}`);
      expect(Math.abs((await helper.rowList()).find((row) => row.text === 'after').top - after) < 0.6, 'what follows did not move');
      const field = await helper.page.evaluate((paper) => {
        const el = document.querySelector(`${paper} input.is-url`);
        return el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft);
      }, PAPER);
      expect(Math.abs(field - address.left) < 0.6, 'the address in its field where it stood');
      await helper.page.keyboard.press('Meta+a');
      await helper.type('Reference');
      await helper.key('Enter');
      expect((await helper.text()).startsWith('<UrlLink title="Reference" url="https://codemirror.net/" view="expanded" />'), `written: ${await helper.text()}`);
    },
  },
  {
    id: 'url-link-12',
    title: 'Copy on a label, in its panel and on an expanded one: its address copied, nothing followed; the two lines of the panel start at one edge',
    async run(helper) {
      const { page } = helper;
      await helper.textSet(TEXT);
      await followWatch(helper);
      await copyWatch(helper);
      const label = (title) => page.locator(`${PAPER} .lv-compact-label`).filter({ hasText: title }).first();
      await label('React docs').locator('[aria-label="Copy the address"]').click();
      expect((await panelRead(helper)) === null && (await copiedList(helper))[0] === 'https://react.dev', `from the label, nothing opened: ${JSON.stringify(await copiedList(helper))}`);
      expect((await label('No address yet').locator('[role="button"]').count()) === 0, 'nothing to copy: no button');
      await chipPress(helper, 'React docs');
      const line = await page.evaluate(() => {
        const panel = document.querySelector('.lv-label-panel');
        const left = (selector) => panel.querySelector(selector).getBoundingClientRect().left;
        return { title: left('.lv-label-input.is-title'), address: left('input.is-url'), height: panel.getBoundingClientRect().height, buttonList: [...panel.querySelectorAll('.lv-label-button')].map((el) => { const rect = el.getBoundingClientRect(); return `${rect.left}:${rect.width}`; }) };
      });
      expect(Math.abs(line.title - line.address) < 0.1 && line.buttonList.length === 2 && line.buttonList[0] === line.buttonList[1], `one edge: ${JSON.stringify(line)}`);
      expect(line.height < 76, `two lines close together: ${line.height}`);
      await page.locator('.lv-label-panel input.is-url').fill('https://example.org/typed');
      await page.locator('.lv-label-panel .lv-label-button').nth(1).click();
      expect((await copiedList(helper))[1] === 'https://example.org/typed' && (await panelRead(helper)) !== null, 'in the panel: the one typed there, the panel still open');
      await helper.key('Escape');
      await page.locator(`${PAPER} .lv-label-box .lv-label-button`).nth(1).click();
      expect((await copiedList(helper))[2] === 'https://codemirror.net/', 'expanded');
      expect((await followedList(helper)).length === 0, 'nothing followed');
    },
  },
];
