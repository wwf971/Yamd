// The browser checks of a document that is one thing (code-mirror/doc/behavior/one-unit.md). They run on
// the bench of the test What a host adds, where a component of the test page (Held: src/test/DemoComp.jsx)
// holds a thing as a text of its own and types it in an editor held to that thing (core/one-unit.js).
import { expect } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const HELD = `${PAPER} .cmt-held`;

async function benchOpen(helper) {
  await helper.page.locator('.side-list-item-label', { hasText: /^What a host adds$/ }).first().click();
  await helper.page.waitForSelector(`${HELD} .cm-content`, { timeout: 30000 });
  await helper.wait(300);
}
const heldTag = (text) => `<Held text={${JSON.stringify(text)}} />`;
// the text the first held thing of the document holds, read from its tag
const heldText = async (helper) => {
  const found = /<Held text=\{(".*?[^\\]")\} \/>/s.exec(await helper.text());
  return found ? JSON.parse(found[1]) : null;
};
const focusIs = (helper) => helper.page.evaluate(() => window.cmtView.hasFocus);

export const checkList = [
  {
    id: 'one-unit-2',
    title: 'a press beside a held thing puts the caret of the document after it: what is typed there is of the document, never of what is held',
    async run(helper) {
      await benchOpen(helper);
      const table = '| a |\n| --- |\n| 1 |';
      const text = `a\n\n${heldTag(table)}\n\nb\n`;
      await helper.textSet(text);
      await helper.page.waitForSelector(`${HELD} table`);
      await helper.wait(300);
      const box = await helper.box('.cmt-held');
      await helper.click(box.right - 60, box.top + box.height / 2);
      const end = text.indexOf('/>') + 2;
      const caret = await helper.caret();
      expect(caret.head === end && (await focusIs(helper)), `the caret: ${caret.head}, after it is ${end}; the document has the focus: ${await focusIs(helper)}`);
      await helper.type('x');
      expect((await helper.text()).includes('/>x') && (await heldText(helper)) === table, `typed: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'one-unit-3',
    title: 'a held code block of several lines: End on its last line and Home on its first stay in its code; Down on its last line and Up on its first leave it, the caret of the document after it and before it',
    async run(helper) {
      await benchOpen(helper);
      const text = `a\n\n${heldTag('```js\nconst one = 1;\n\nconst hello = "world";\n```')}\n\nb\n`;
      await helper.textSet(text);
      await helper.page.waitForSelector(`${HELD} .cm-line`);
      await helper.wait(300);
      const press = (word) => helper.page.locator(`${HELD} .cm-line`, { hasText: word }).first().click({ position: { x: 60, y: 8 } });
      // the end of a row is taken by where it is drawn, and the closing fence is drawn in the last
      // row: the place after it is put back to the end of the code, and is no leaving
      await press('hello');
      await helper.key('End');
      await helper.type(' // end');
      await press('one');
      await helper.key('Home');
      await helper.type('let ');
      expect((await heldText(helper)) === '```js\nlet const one = 1;\n\nconst hello = "world"; // end\n```', `typed at the ends of its lines, in its code: ${JSON.stringify(await heldText(helper))}`);
      // a press in its last line, right of its text: the end of that line, in its code (code-block-25)
      for (const fromRight of [6, 60, 6, 60]) {
        const box = await helper.page.locator(`${HELD} .cm-line`, { hasText: 'hello' }).first().boundingBox();
        await helper.click(box.x + box.width - fromRight, box.y + 9);
        await helper.type('!');
      }
      expect((await heldText(helper)).endsWith('// end!!!!\n```'), `typed after a press right of its last line, in its code: ${JSON.stringify(await heldText(helper))}`);
      // Down in a line that has one under it: that line, in the code
      await press('one');
      await helper.key('ArrowDown');
      expect(!(await focusIs(helper)), 'Down on its first line stays in it');
      await helper.type('// between');
      expect((await heldText(helper)).includes('1;\n// between\nconst hello'), `typed on the line under: ${JSON.stringify(await heldText(helper))}`);
      // Down on its last line, Up on its first: out of it, and nothing written by leaving
      const before = await helper.text();
      await press('hello');
      await helper.key('ArrowDown');
      let caret = await helper.caret();
      expect(caret.head === before.indexOf('/>') + 2 && (await focusIs(helper)), `Down on its last line: the caret after it, ${caret.head}`);
      await press('one');
      await helper.key('ArrowUp');
      caret = await helper.caret();
      expect(caret.head === before.indexOf('<Held') && (await focusIs(helper)), `Up on its first line: the caret before it, ${caret.head}`);
      expect((await helper.text()) === before, 'nothing was written in the document');
    },
  },
  {
    id: 'one-unit-4',
    title: 'Enter at the end of the code of a held code block leaves it: the caret of the document after it',
    async run(helper) {
      await benchOpen(helper);
      const text = `a\n\n${heldTag('```js\nconst one = 1;\n```')}\n\nb\n`;
      await helper.textSet(text);
      await helper.page.waitForSelector(`${HELD} .cm-line`);
      await helper.wait(300);
      await helper.page.locator(`${HELD} .cm-line`, { hasText: 'one' }).first().click({ position: { x: 60, y: 8 } });
      await helper.key('End');
      await helper.key('Enter');
      await helper.wait(200);
      const now = await helper.text();
      const caret = await helper.caret();
      expect((await focusIs(helper)) && caret.head === now.indexOf('/>') + 2, `the caret after it, in the document: ${caret.head} of ${JSON.stringify(now)}`);
    },
  },
];
