// The browser checks of key-value tables (code-mirror/doc/behavior/key-value.md).
import { benchSet, expect, near } from './ui-helper.mjs';

const TABLE = '<KeyValue><dt>Status</dt><dd>in **progress**</dd><dt>Owner</dt><dd>Tim</dd></KeyValue>';
const TEXT = `Before it\n\n${TABLE}\n\nAfter it\n`;
const CELL = (index, name) => `.lv-kv-row[data-index="${index}"] > [data-cell="${name}"]`;
const FIELD = '.lv-line-field .cm-content';

const cellPress = async (helper, index, name) => {
  const box = await helper.box(CELL(index, name));
  expect(box, `the cell ${index}/${name}`);
  await helper.click(box.left + box.width / 2, (box.top + box.bottom) / 2);
};
const tableSource = async (helper) => /<KeyValue>[\s\S]*<\/KeyValue>/.exec(await helper.text())?.[0] ?? '';
const fieldText = (helper) => helper.page.evaluate((sel) => document.querySelector(sel)?.textContent ?? null, FIELD);
// the field typed in: its words, how many of them stand before the caret, and where that is
const fieldCaret = (helper) => helper.page.evaluate((sel) => {
  const el = document.querySelector(sel);
  const selection = window.getSelection();
  if (!el || !el.contains(selection.focusNode)) return null;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.setEnd(selection.focusNode, selection.focusOffset);
  const own = selection.getRangeAt(0).cloneRange();
  own.collapse(selection.focusNode === own.startContainer && selection.focusOffset === own.startOffset);
  return { text: el.textContent, caret: range.toString().length, left: own.getClientRects()[0]?.left ?? 0 };
}, FIELD);
const rowText = (helper) => helper.page.evaluate(() => [...document.querySelectorAll('.cmt-paper:not(.cmt-paper-source) .lv-kv-row')].map((el) => [...el.querySelectorAll('[data-cell]')].map((cell) => cell.textContent).join('=')).join(';'));

export const checkList = [
  {
    id: 'key-value-1',
    title: 'drawn as rows of two cells, the keys in one column; Markdown drawn, no tag shown',
    async run(helper) {
      await helper.textSet(TEXT);
      expect((await rowText(helper)) === 'Status=in progress;Owner=Tim', `the rows: ${await rowText(helper)}`);
      const first = await helper.box(CELL(0, 'value'));
      const second = await helper.box(CELL(1, 'value'));
      expect(near(first.left, second.left, 0.5), 'the values start at one column');
      expect(await helper.box(`${CELL(0, 'value')} .lv-strong`), 'bold drawn');
    },
  },
  {
    id: 'key-value-2',
    title: 'a press on a cell: a field over it, its text selected; nothing moves; written as it is typed',
    async run(helper) {
      await helper.textSet(TEXT);
      const before = await helper.box('.lv-kv');
      const after = (await helper.rowList()).find((row) => row.text === 'After it').top;
      await cellPress(helper, 1, 'value');
      expect((await fieldText(helper)) === 'Tim', `the field: ${await fieldText(helper)}`);
      const now = await helper.box('.lv-kv');
      expect(near(now.width, before.width, 0.5) && near(now.height, before.height, 0.5), 'as large as before');
      expect(near((await helper.rowList()).find((row) => row.text === 'After it').top, after, 0.5), 'what follows did not move');
      await helper.type('Max');
      expect((await tableSource(helper)).endsWith('<dt>Owner</dt><dd>Max</dd></KeyValue>'), 'written as it is typed');
      await helper.key('Escape');
      expect((await helper.text()) === TEXT, 'Escape: the cell as it was');
    },
  },
  {
    id: 'key-value-3',
    title: 'Enter and Tab go on: key, value, the next key, at the end a new row; Enter on the empty last row leaves',
    async run(helper) {
      await helper.textSet(TEXT);
      await cellPress(helper, 1, 'key');
      await helper.key('Enter');
      expect((await fieldText(helper)) === 'Tim', 'from a key to its value');
      await helper.key('Enter');
      await helper.type('City');
      await helper.key('Tab');
      await helper.type('Tokyo');
      await helper.key('Enter');
      await helper.key('Enter');
      expect((await helper.page.locator(FIELD).count()) === 0, 'left');
      expect((await tableSource(helper)) === '<KeyValue><dt>Status</dt><dd>in **progress**</dd><dt>Owner</dt><dd>Tim</dd><dt>City</dt><dd>Tokyo</dd></KeyValue>', `the rows: ${await tableSource(helper)}`);
      const caret = await helper.caret();
      expect(caret.before.endsWith('</KeyValue>'), 'the caret right after the table');
    },
  },
  {
    id: 'key-value-4',
    title: 'Shift + Tab, Up and Down go between cells; Backspace in an empty one goes back, an empty row goes',
    async run(helper) {
      await helper.textSet(TEXT);
      await cellPress(helper, 1, 'key');
      await helper.key('Shift+Tab');
      expect((await fieldText(helper)) === 'in progress', `back to the value above: ${await fieldText(helper)}`);
      await helper.key('ArrowDown');
      expect((await fieldText(helper)) === 'Tim', 'down in its column');
      await helper.key('ArrowUp');
      expect((await fieldText(helper)) === 'in progress', 'up in its column');
      await helper.key('ArrowDown');
      await helper.key('Enter');
      await helper.key('Backspace');
      expect((await tableSource(helper)) === TABLE && (await fieldText(helper)) === 'Tim', 'the empty row gone, the value above typed');
    },
  },
  {
    id: 'key-value-5',
    title: 'the pointer over the table: a row added under the last, a row taken away; nothing moves by pointing',
    async run(helper) {
      await helper.textSet(TEXT);
      const before = await helper.box('.lv-kv');
      const cell = await helper.box(CELL(0, 'value'));
      await helper.page.mouse.move(cell.left + 20, cell.top + 10);
      await helper.wait(100);
      const now = await helper.box('.lv-kv');
      expect(near(now.height, before.height, 0.5) && near(now.width, before.width, 0.5), 'nothing moved');
      await helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-kv-add').click();
      await helper.wait(200);
      await helper.type('City');
      await helper.key('Escape');
      const box = await helper.box(CELL(0, 'value'));
      await helper.page.mouse.move(box.left + 20, box.top + 10);
      await helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-kv-row[data-index="0"] .lv-kv-remove').click();
      await helper.wait(200);
      expect((await tableSource(helper)) === '<KeyValue><dt>Owner</dt><dd>Tim</dd></KeyValue>', `one row left: ${await tableSource(helper)}`);
    },
  },
  {
    id: 'key-value-6',
    title: 'lines pasted into a cell that are rows become rows; one line stays in the cell',
    async run(helper) {
      await helper.textSet(TEXT);
      await cellPress(helper, 1, 'value');
      const paste = (text) => helper.page.evaluate((value) => {
        const data = new DataTransfer();
        data.setData('text/plain', value);
        document.querySelector('.lv-line-field .cm-content').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      }, text);
      await paste('City: Tokyo\nCountry: Japan');
      await helper.wait(250);
      expect((await rowText(helper)) === 'Status=in progress;Owner=Tim;City=Tokyo;Country=Japan', `the rows: ${await rowText(helper)}`);
      await paste('Nippon');
      await helper.wait(250);
      expect((await rowText(helper)).endsWith('Country=Nippon'), `one line: ${await rowText(helper)}`);
    },
  },
  {
    id: 'key-value-7',
    title: '/key-value and /kv: in the line, with no line break, the first key open; a Markdown document does not offer it',
    async run(helper) {
      await helper.textSet('- an item \n');
      await helper.caretAt('an item ', 8);
      await helper.type('/kv');
      await helper.key('Enter');
      await helper.wait(200);
      await helper.type('Name');
      await helper.key('Enter');
      await helper.type('Tim');
      await helper.key('Enter');
      await helper.key('Enter');
      expect((await helper.text()) === '- an item <KeyValue><dt>Name</dt><dd>Tim</dd></KeyValue> \n', `the text: ${JSON.stringify(await helper.text())}`);
      await benchSet(helper, 'Markdown');
      await helper.textSet('\n');
      await helper.caretAt('\n', 0);
      await helper.type('/kv');
      expect((await helper.page.locator('.lv-slash-item').count()) === 0, 'not offered in Markdown');
    },
  },
  {
    id: 'key-value-8',
    title: 'a cell draws what stands in a line: a label in it opens by a press, the cell is not typed by that',
    async run(helper) {
      await helper.textSet('<KeyValue><dt>Site</dt><dd><UrlLink title="React docs" url="https://react.dev" /></dd></KeyValue>\n');
      const chip = await helper.box(`${CELL(0, 'value')} .lv-compact-label`);
      expect(chip, 'a label in the cell');
      await helper.click(chip.left + 20, (chip.top + chip.bottom) / 2);
      expect((await helper.page.locator('.lv-label-panel').count()) === 1 && (await helper.page.locator(FIELD).count()) === 0, 'a press on it opens it, the cell is not typed');
    },
  },
  {
    id: 'key-value-9',
    title: 'the document only read: the table as it is, nothing offered, nothing typed',
    async run(helper) {
      await helper.textSet(TEXT);
      await benchSet(helper, 'View');
      await cellPress(helper, 0, 'key');
      expect((await helper.page.locator(FIELD).count()) === 0 && (await helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-kv-add').count()) === 0, 'nothing to type in');
    },
  },
  {
    id: 'key-value-10',
    title: 'an arrow key that can go no further in a cell goes on: Left and Right to the cell before and after, Up and Down to the one over and under it, where the caret was; past the table, out of it',
    async run(helper) {
      const long = 'a value so long that it takes more than one row of its cell, so that Up and Down have rows of its own to go through before they leave it for the cell over it or the one under it, however far that is from here';
      const at = () => fieldCaret(helper);
      const go = async (key, text, caret) => {
        await helper.key(key);
        const now = await at();
        expect(now && now.text === text && (caret === undefined || now.caret === caret), `${key}: expected ${JSON.stringify(text)} at ${caret}, is ${JSON.stringify(now)}`);
      };
      await helper.textSet(TEXT);
      await cellPress(helper, 0, 'value');
      // its text selected: the first press is the selection's
      await go('ArrowLeft', 'in progress', 0);
      await go('ArrowLeft', 'Status', 6);
      await go('ArrowLeft', 'Status', 5);
      await go('ArrowRight', 'Status', 6);
      await go('ArrowRight', 'in progress', 0);
      await helper.key('End');
      await go('ArrowRight', 'Owner', 0);
      await go('ArrowUp', 'Status', 0);
      // out of it: over it and under it, the caret beside the table, no text changed
      for (const [index, name, keyList, side] of [[0, 'key', ['ArrowLeft', 'ArrowLeft'], 'before'], [0, 'value', ['ArrowUp'], 'before'], [1, 'value', ['ArrowRight', 'ArrowRight'], 'after'], [1, 'key', ['ArrowDown'], 'after']]) {
        await helper.textSet(TEXT);
        await cellPress(helper, index, name);
        for (const key of keyList) await helper.key(key);
        const caret = await helper.caret();
        expect((await helper.page.locator(FIELD).count()) === 0 && caret.line === TABLE && caret[side] === '', `out of it ${side}: ${JSON.stringify(caret)}`);
        expect(await helper.page.evaluate(() => window.cmtView.hasFocus), 'the document has the keyboard');
        await helper.type('x');
        expect((await helper.text()) === (side === 'before' ? TEXT.replace('<KeyValue>', 'x<KeyValue>') : TEXT.replace('</KeyValue>', '</KeyValue>x')), `typed there: ${JSON.stringify(await helper.text())}`);
      }
      // a cell of several rows: its own rows first; up and down at the column of the caret
      await helper.textSet(`<KeyValue><dt>Status</dt><dd>${long}</dd><dt>Owner</dt><dd>Tim and Ana</dd></KeyValue>\n`);
      await cellPress(helper, 1, 'value');
      await helper.key('Home');
      for (let count = 0; count < 4; count += 1) await helper.key('ArrowRight');
      const from = await at();
      await helper.key('ArrowUp');
      const last = await at();
      expect(last.text === long && near(last.left, from.left, 8) && last.caret > 100, `on the last row of the cell over it, at the column: ${JSON.stringify({ from, last })}`);
      let count = 0;
      for (let now = last; now && now.text === long && count < 9; count += 1) {
        await helper.key('ArrowDown');
        now = await at();
      }
      expect(count === 1, 'down from its last row: the cell under it');
      await go('ArrowUp', long);
      await helper.key('ArrowUp');
      const inside = await at();
      expect(inside && inside.text === long && inside.caret < last.caret, 'up within it: a row of its own');
    },
  },
];
