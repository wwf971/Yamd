// The rules of the values to copy (code-mirror/doc/behavior/copy-value.md):
// drawn, copied, shown, typed. What a new one is: test/behavior/copy-value.test.js
import { benchSet, expect } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const SECRET = 'correct horse battery 9';
const TEXT = `Run <CopyText text="npm install react" /> with <Password value="${SECRET}" /> here.\n\nafter\n`;

// what is copied is kept, not put on the clipboard of the machine
export const copyWatch = (helper) => helper.page.evaluate(() => {
  window.copiedList = [];
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.copiedList.push(text); } } });
});
export const copiedList = (helper) => helper.page.evaluate(() => window.copiedList);

const chip = (helper, index) => helper.page.locator(`${PAPER} .lv-value-chip`).nth(index);
const button = (helper, index, label) => chip(helper, index).locator(`[aria-label^="${label}"]`);
const boxOf = async (locator) => locator.boundingBox();
const valuePress = async (helper, index) => {
  await chip(helper, index).locator('.lv-compact-name').click({ position: { x: 12, y: 8 } });
  await helper.page.locator(`${PAPER} input.is-value:focus`).waitFor();
};
// the password, anywhere the page says something
const isTold = (helper, secret) => helper.page.evaluate(([paper, value]) => {
  const root = document.querySelector(paper);
  return root.innerText.includes(value) || [...root.querySelectorAll('*')].some((el) => [...el.attributes].some((one) => one.value.includes(value)));
}, [PAPER, secret]);

export const checkList = [
  {
    id: 'copy-value-1',
    title: 'a text to copy: Copy puts it on the clipboard, a check for a moment; nothing opens, nothing moves',
    async run(helper) {
      await helper.textSet(TEXT);
      await copyWatch(helper);
      const before = await boxOf(chip(helper, 0));
      await button(helper, 0, 'Copy').click();
      await button(helper, 0, 'Copied').waitFor();
      expect(JSON.stringify(await copiedList(helper)) === '["npm install react"]', `copied: ${JSON.stringify(await copiedList(helper))}`);
      const after = await boxOf(chip(helper, 0));
      expect(before.width === after.width && before.height === after.height && before.x === after.x, 'as large as before');
      expect((await helper.page.locator(`${PAPER} input.is-value`).count()) === 0 && (await helper.text()) === TEXT, 'nothing opened, nothing written');
      await button(helper, 0, 'Copy ').waitFor();
    },
  },
  {
    id: 'copy-value-2',
    title: 'a password: eight dots whatever its length, told nowhere in what is drawn',
    async run(helper) {
      await helper.textSet(`<Password value="${SECRET}" /> <Password value="x" />\n`);
      const nameList = await helper.page.locator(`${PAPER} .lv-value-chip .lv-compact-name`).allTextContents();
      expect(nameList.length === 2 && nameList.every((name) => name === '••••••••'), `drawn: ${nameList.join(' ')}`);
      expect(!(await isTold(helper, SECRET)), 'the password is nowhere in the page of the document');
    },
  },
  {
    id: 'copy-value-3',
    title: 'Show shows it, Hide hides it; nothing written; the caret beside it goes along with its edge',
    async run(helper) {
      const text = `<Password value="${SECRET}" />\n\nafter\n`;
      await helper.textSet(text);
      await helper.caretAt('/>', 2);
      for (const [label, shown] of [['Show', SECRET], ['Hide', '••••••••']]) {
        await button(helper, 0, label).click();
        await chip(helper, 0).filter({ hasText: shown }).waitFor();
        await helper.page.waitForFunction((paper) => {
          const box = document.querySelector(`${paper} .lv-value-chip`).getBoundingClientRect();
          const caret = document.querySelector(`${paper} .lv-unit-caret`)?.getBoundingClientRect();
          return caret && Math.abs(caret.left - box.right) < 6;
        }, PAPER, { timeout: 2000 }).catch(() => { throw new Error(`${label}: the caret is not at its edge`); });
      }
      expect((await helper.text()) === text, 'nothing written');
    },
  },
  {
    id: 'copy-value-4',
    title: 'a password is copied while it is not shown, and stays so',
    async run(helper) {
      await helper.textSet(TEXT);
      await copyWatch(helper);
      await button(helper, 1, 'Copy').click();
      await button(helper, 1, 'Copied').waitFor();
      expect((await copiedList(helper))[0] === SECRET && !(await isTold(helper, SECRET)), 'copied, not shown');
    },
  },
  {
    id: 'copy-value-5',
    title: 'its value pressed is typed where it stands: Enter writes, Escape drops, a press elsewhere writes; a password as dots, as wide as before',
    async run(helper) {
      const { page } = helper;
      await helper.textSet(TEXT);
      await valuePress(helper, 0);
      await page.keyboard.press('Meta+a');
      await page.keyboard.type('say "hi"');
      expect((await helper.text()) === TEXT, 'nothing written while it is typed');
      await helper.key('Enter');
      expect((await helper.text()).includes('<CopyText text={"say \\"hi\\""} />') && (await chip(helper, 0).innerText()).trim() === 'say "hi"', `written: ${await helper.text()}`);
      await valuePress(helper, 0);
      await page.keyboard.type('dropped');
      await helper.key('Escape');
      expect(!(await helper.text()).includes('dropped') && (await page.locator(`${PAPER} input.is-value`).count()) === 0, 'Escape drops it');
      const before = await boxOf(chip(helper, 1));
      await valuePress(helper, 1);
      const field = await page.locator(`${PAPER} input.is-value`).evaluate((el) => ({ security: getComputedStyle(el).webkitTextSecurity, type: el.type }));
      expect(field.security === 'disc' && field.type === 'text', `typed as dots, in no password field of the browser: ${JSON.stringify(field)}`);
      await page.keyboard.press('Meta+a');
      await page.keyboard.type('a much longer password than before');
      const now = await boxOf(chip(helper, 1));
      expect(Math.abs(now.width - before.width) < 0.6 && Math.abs(now.height - before.height) < 0.6, `as wide as before: ${before.width}, ${now.width}`);
      const row = (await helper.rowList()).find((one) => one.text === 'after');
      await helper.click((await helper.box('.cm-content')).left + 60, (row.top + row.bottom) / 2);
      expect((await helper.text()).includes('<Password value="a much longer password than before" />'), `a press elsewhere writes it: ${await helper.text()}`);
    },
  },
  {
    id: 'copy-value-6',
    title: 'the bar of a password: no Properties, no Source',
    async run(helper) {
      await helper.textSet(TEXT);
      await chip(helper, 1).hover();
      const bar = helper.page.locator(`${PAPER} .lv-comp:has(.lv-value-chip [aria-label="Show it"]) .lv-comp-bar`).first();
      await bar.waitFor();
      const words = await bar.innerText();
      expect(words.includes('Password') && words.includes('Remove') && !/Properties|Source/.test(words), `its bar: ${words.replace(/\n/g, ' ')}`);
    },
  },
  {
    id: 'copy-value-7',
    title: '/copy and /password put one in the line, the caret in it; a Markdown document does not offer them',
    async run(helper) {
      for (const [name, written] of [['copy', '<CopyText text="typed" />'], ['password', '<Password value="typed" />']]) {
        await helper.textSet('after\n');
        await helper.caretAt('after', 5);
        await helper.type(` /${name}`);
        await helper.key('Enter');
        await helper.page.locator(`${PAPER} input.is-value:focus`).waitFor();
        await helper.type('typed');
        await helper.key('Enter');
        expect((await helper.text()).startsWith(`after ${written}`), `/${name}: ${JSON.stringify(await helper.text())}`);
      }
      await benchSet(helper, 'Markdown');
      await helper.textSet('after\n');
      await helper.caretAt('after', 5);
      await helper.type(' /pass');
      expect((await helper.page.locator('.lv-slash .lv-slash-item-name').filter({ hasText: '/password' }).count()) === 0, 'not offered in Markdown');
    },
  },
  {
    id: 'copy-value-8',
    title: 'only read: not typed; copied and shown',
    async run(helper) {
      await helper.textSet(TEXT);
      await copyWatch(helper);
      await benchSet(helper, 'View');
      await chip(helper, 0).locator('.lv-compact-name').click();
      expect((await helper.page.locator(`${PAPER} input.is-value`).count()) === 0, 'not typed');
      await button(helper, 0, 'Copy').click();
      await button(helper, 0, 'Copied').waitFor();
      await button(helper, 1, 'Show').click();
      await chip(helper, 1).filter({ hasText: SECRET }).waitFor();
      expect((await copiedList(helper))[0] === 'npm install react', 'copied');
    },
  },
];
