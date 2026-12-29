// The rules of tables on the page (code-mirror/doc/behavior/table.md): what
// is drawn where, what moves. What the text becomes: test/behavior/table.test.js
import { benchSet, expect, near } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const TABLE = '| a | b |\n| --- | --- |\n| 1 | 2 |';
const TEXT = `text\n\n${TABLE}\n\nafter\n`;
// the place on the right of the table of TEXT: the end of the empty line it owns
const AFTER = [`${TABLE}\n`, TABLE.length + 1];
const BEFORE = ['| a', 0];

// the rows of the document itself (not those of the small documents drawn in cells)
const rowListTop = (page) => page.evaluate((paper) => [...document.querySelector(`${paper} .cm-content`).children].map((el) => {
  const rect = el.getBoundingClientRect();
  return { text: el.textContent, top: rect.top, bottom: rect.bottom, className: el.className };
}), PAPER);

const tableClass = (page) => page.evaluate((paper) => document.querySelector(`${paper} .lv-table`)?.className || '', PAPER);
const cellCount = (page) => page.evaluate((paper) => document.querySelectorAll(`${paper} .lv-table td`).length, PAPER);

// a press in the middle of a cell (row 0: the header)
async function cellPress(helper, row, col) {
  const cell = await helper.box(`.lv-table [data-row="${row}"][data-col="${col}"]`);
  expect(cell, `a cell at row ${row}, column ${col}`);
  await helper.click(cell.left + cell.width / 2, cell.top + cell.height / 2);
  await helper.wait(150);
  return cell;
}

// the field of a cell: its box, its text, whether it has the focus, the text selected
const fieldGet = (page) => page.evaluate(() => {
  const el = document.querySelector('.lv-table-field');
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height, text: el.querySelector('.cm-content')?.textContent ?? '', isFocused: el.contains(document.activeElement), selected: window.getSelection().toString() };
});

// the cell whose field is open: "row/col", or ''
const fieldCell = (page) => page.evaluate((paper) => {
  const el = document.querySelector(`${paper} .lv-table .is-field`);
  return el ? `${el.dataset.row}/${el.dataset.col}` : '';
}, PAPER);

// a button or a choice of the bar of the table, by its text (the bar shows on hover)
async function barPress(helper, label) {
  const table = await helper.box('.lv-table');
  await helper.page.mouse.move(table.left + 4, table.top + 4);
  await helper.wait(150);
  const item = helper.page.locator(`${PAPER} .lv-comp-bar`).first().locator('.lv-comp-bar-seg-item, .lv-comp-bar-button').filter({ hasText: new RegExp(`^${label}$`) }).first();
  await item.click();
  await helper.wait(250);
}

// a tool of the grid in the bar: a group (Row, Column, Align), a label
async function toolPress(helper, group, label, { isForced = false } = {}) {
  await helper.page.locator(`${PAPER} .lv-table-tools-group`).filter({ hasText: group }).locator('[role=button], [role=radio]').filter({ hasText: new RegExp(`^${label}$`) }).first().click({ force: isForced });
  await helper.wait(250);
}

// the mode Grid, by way of Cells (its bar then stands above the table), a cell chosen
async function gridOpen(helper, row, col) {
  await cellPress(helper, row, col);
  await barPress(helper, 'Grid');
  await cellPress(helper, row, col);
}

// the names of the slash menu as listed ("/math", …)
const menuNameList = (page) => page.evaluate(() => [...document.querySelectorAll('.lv-slash .lv-slash-item-name')].map((el) => el.textContent));

// the left of the first text of the first row of the document
const firstTextLeft = (page, word) => page.evaluate(([paper, value]) => {
  const line = document.querySelector(`${paper} .cm-content > .cm-line`);
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent.trim() !== value) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect().left;
  }
  return null;
}, [PAPER, word]);

// the caret drawn beside the table: on its left, its right, or nowhere
async function caretSide(helper) {
  const caret = await helper.unitCaret();
  const table = await helper.box('.lv-table');
  if (!caret || !table) return 'none';
  if (near(caret.left, table.left, 8)) return 'left';
  if (near(caret.left, table.right, 8)) return 'right';
  return `elsewhere (x ${Math.round(caret.left)}, the table ${Math.round(table.left)}–${Math.round(table.right)})`;
}

const center = (box) => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 });
const cellBox = (helper, row, col) => helper.box(`.lv-table [data-row="${row}"][data-col="${col}"]`);
// the handle of a column or a row, shown by the pointer on a cell of it
async function handleGet(helper, kind, row, col) {
  const at = center(await cellBox(helper, row, col));
  await helper.page.mouse.move(at.x, at.y);
  await helper.wait(120);
  return center(await helper.box(`.lv-table-handle.is-${kind}`));
}
// what is seen while something is dragged to a point, and after it is let go (or given up)
async function dragSee(helper, from, to, { isGivenUp = false } = {}) {
  const seen = {};
  await helper.drag(from, to, { isGivenUp, onOver: async () => { Object.assign(seen, { line: await helper.box('.lv-table-drop'), ...(await helper.dragShown()), note: await helper.page.evaluate(() => document.querySelector('.lv-drag-ghost-note')?.textContent ?? '') }); } });
  return seen;
}
const ABC = '| a | b | c |\n| :--- | --- | ---: |\n| 1 | 2 | 3 |\n| 4 | 5 | 6 |';
const textOf = async (helper) => (await helper.text()).replace('text\n\n', '').replace('\n\nafter\n', '');

export const checkList = [
  {
    id: 'table-1',
    title: 'a table is drawn as a table on a row of its own, never its pipes, also with the caret beside it',
    async run(helper) {
      await helper.textSet(TEXT);
      expect(await helper.box('.lv-table table'), 'a table drawn');
      expect((await cellCount(helper.page)) === 2, 'its two cells of the body');
      for (const [needle, offset, side] of [[...BEFORE, 'left'], [...AFTER, 'right']]) {
        await helper.caretAt(needle, offset);
        const rowList = await rowListTop(helper.page);
        expect(!rowList.some((row) => row.text.includes('|')), `no pipe on the page with the caret on its ${side}`);
      }
    },
  },
  {
    id: 'table-2',
    title: 'the caret beside a table stands beside it, as tall as it, also in a list item',
    async run(helper) {
      await helper.textSet(TEXT);
      const table = await helper.box('.lv-table');
      for (const [needle, offset, side] of [[...BEFORE, 'left'], [...AFTER, 'right']]) {
        await helper.caretAt(needle, offset);
        const caret = await helper.unitCaret();
        expect((await caretSide(helper)) === side, `on its ${side}: ${await caretSide(helper)}`);
        expect(near(caret.top, table.top, 3) && near(caret.height, table.height, 3), `as tall as the table: ${Math.round(caret.height)} for ${Math.round(table.height)}`);
      }
      // in a list item, an item after it: never in the next item
      await helper.textSet('1. a\n2. t:\n   | a | b |\n   | --- | --- |\n   | 1 | 2 |\n3. c\n');
      const tableInItem = await helper.box('.lv-table');
      await helper.caretAt('| 1 | 2 |', 9);
      const caret = await helper.unitCaret();
      expect((await caretSide(helper)) === 'right', `in an item: on its right: ${await caretSide(helper)}`);
      expect(near(caret.height, tableInItem.height, 3), 'in an item: as tall as the table');
    },
  },
  {
    id: 'table-3',
    title: 'a press on the right of a table puts the caret on its right, on its left on its left',
    async run(helper) {
      await helper.textSet(TEXT);
      const table = await helper.box('.lv-table');
      await helper.click(table.right + 40, table.top + table.height / 2);
      expect((await caretSide(helper)) === 'right', `a press on its right: ${await caretSide(helper)}`);
      await helper.click(table.left - 6, table.top + table.height / 2);
      expect((await caretSide(helper)) === 'left', `a press on its left: ${await caretSide(helper)}`);
    },
  },
  {
    id: 'table-4',
    title: 'Up from the line under a table stops on its left, then the line above; Down the same way',
    async run(helper) {
      await helper.textSet(TEXT);
      await helper.caretAt('after', 0);
      await helper.key('ArrowUp');
      expect((await caretSide(helper)) === 'left', `Up: on the left of the table: ${await caretSide(helper)}`);
      await helper.key('ArrowUp');
      expect((await caretSide(helper)) === 'none' && (await helper.caret()).line === '', 'Up again: the line above the table');
      await helper.key('ArrowDown');
      expect((await caretSide(helper)) === 'left', `Down: beside the table again: ${await caretSide(helper)}`);
      await helper.key('ArrowDown');
      expect((await helper.caret()).line === 'after', 'Down again: the line under it');
    },
  },
  {
    id: 'table-5',
    title: 'text typed under a table is a line of its own right under it, never a row of it',
    async run(helper) {
      await helper.textSet(TEXT);
      await helper.caretAt(...AFTER);
      await helper.type('x');
      const rowList = await rowListTop(helper.page);
      const tableIndex = rowList.findIndex((row) => row.className.includes('lv-comp'));
      const row = rowList[tableIndex + 1];
      expect(row && row.text === 'x' && near(row.top, rowList[tableIndex].bottom, 1), `"x" on the row right under the table: ${row ? JSON.stringify(row.text) : 'none'}`);
      expect((await cellCount(helper.page)) === 2, 'the table as it was');
      // the author's case, a "4" typed under it, also where the table is all the document holds
      for (const text of [`text\n\n${TABLE}\n`, `${TABLE}\n`]) {
        await helper.textSet(text);
        const table = await helper.box('.lv-table');
        await helper.click(table.right + 40, table.top + table.height / 2);
        await helper.type('4');
        const where = text.startsWith('text') ? 'under text' : 'all the document holds';
        expect((await cellCount(helper.page)) === 2, `${where}: no row added to the table: ${JSON.stringify(await helper.text())}`);
        expect((await rowListTop(helper.page)).some((one) => one.text === '4'), `${where}: "4" on a line of its own under the table: ${JSON.stringify(await helper.text())}`);
      }
    },
  },
  {
    id: 'table-7',
    title: 'Enter on the right of a table that ends its item: a new empty item right under it',
    async run(helper) {
      await helper.textSet('1. a\n2. t:\n   | a | b |\n   | --- | --- |\n   | 1 | 2 |\n3. c\n');
      await helper.caretAt('| 1 | 2 |', 9);
      await helper.key('Enter');
      const caret = await helper.caret();
      expect(caret.line === '3. ' && caret.after === '', `the caret in a new empty item numbered 3: ${JSON.stringify(caret.line)}`);
      const rowList = await rowListTop(helper.page);
      const tableIndex = rowList.findIndex((row) => row.className.includes('lv-comp'));
      const row = rowList[tableIndex + 1];
      expect(row && row.className.includes('lv-li-line') && near(row.top, rowList[tableIndex].bottom, 1), 'the new item right under the table');
      expect(rowList[tableIndex + 2] && rowList[tableIndex + 2].text.endsWith('c'), 'the item after it next');
    },
  },
  {
    id: 'table-9',
    title: '"- " typed on the left of a table makes it an item, beside its bullet',
    async run(helper) {
      await helper.textSet(`text\n\n${TABLE}\n`);
      await helper.caretAt(...BEFORE);
      await helper.type('- ');
      expect((await helper.text()).startsWith('text\n\n- | a | b |\n  | --- | --- |'), `the table the text of an item: ${JSON.stringify(await helper.text())}`);
      const rowList = await rowListTop(helper.page);
      expect(rowList.some((row) => row.className.includes('lv-li-line') && row.text.includes('ab12')), 'drawn in the item');
      expect((await caretSide(helper)) === 'left', `the caret on its left, after the bullet: ${await caretSide(helper)}`);
    },
  },
  {
    id: 'table-10',
    title: 'Backspace on the right of a table takes it away whole',
    async run(helper) {
      await helper.textSet(TEXT);
      await helper.caretAt(...AFTER);
      await helper.key('Backspace');
      expect(!(await helper.box('.lv-table')), 'no table drawn');
      expect((await helper.text()) === 'text\n\nafter\n', `its lines taken with it: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'table-11',
    title: 'Backspace on the left of a table right under a list makes it an element of the item above',
    async run(helper) {
      await helper.textSet(`- a\n\n${TABLE}\n`);
      await helper.caretAt(...BEFORE);
      await helper.key('Backspace');
      // right under the item's text: no empty line between
      expect((await helper.text()) === '- a\n  | a | b |\n  | --- | --- |\n  | 1 | 2 |\n', `in the item: ${JSON.stringify(await helper.text())}`);
      const table = await helper.box('.lv-table');
      const textLeft = await firstTextLeft(helper.page, 'a');
      expect(near(table.left, textLeft, 2), `at the item's text column: ${Math.round(table.left)} for ${Math.round(textLeft)}`);
      expect((await caretSide(helper)) === 'left', `the caret still on its left: ${await caretSide(helper)}`);
    },
  },
  {
    id: 'table-12',
    title: 'Backspace on the left of a table not under a list deletes nothing, the caret goes above',
    async run(helper) {
      await helper.textSet(TEXT);
      await helper.caretAt(...BEFORE);
      await helper.key('Backspace');
      expect((await helper.text()) === TEXT, 'the text unchanged');
      const caret = await helper.caret();
      expect((await caretSide(helper)) === 'none' && caret.head < TEXT.indexOf('| a'), 'the caret above the table');
    },
  },
  {
    id: 'table-13',
    title: 'Shift + Right on its left selects a table whole, framed, the caret on its right; Delete takes it away',
    async run(helper) {
      await helper.textSet(TEXT);
      await helper.caretAt(...BEFORE);
      await helper.key('Shift+ArrowRight');
      const frame = await helper.box('.lv-unit-selected');
      const table = await helper.box('.lv-table');
      expect(frame && frame.left <= table.left && frame.right >= table.right && frame.top <= table.top && frame.bottom >= table.bottom, 'the table framed as selected');
      expect((await caretSide(helper)) === 'right', `the caret drawn on its right: ${await caretSide(helper)}`);
      await helper.caretAt(...AFTER);
      await helper.key('Shift+ArrowLeft');
      expect(await helper.box('.lv-unit-selected'), 'Shift + Left on its right: framed');
      expect((await caretSide(helper)) === 'left', `the caret drawn on its left: ${await caretSide(helper)}`);
      await helper.key('Delete');
      const text = await helper.text();
      expect(!text.includes('|') && !text.includes('\n\n\n'), `taken away, no two empty lines in a row: ${JSON.stringify(text)}`);
    },
  },
  {
    id: 'table-15',
    title: 'the bar of a table: View, Cells, Grid, Remove, Width and Header, no Source; each answers a press',
    async run(helper) {
      await helper.textSet(TEXT);
      const table = await helper.box('.lv-table');
      await helper.page.mouse.move(table.left + 4, table.top + 4);
      await helper.wait(200);
      const labelList = await helper.page.evaluate((paper) => [...document.querySelector(`${paper} .lv-comp-bar`).querySelectorAll('.lv-comp-bar-seg-item, .lv-comp-bar-button')].map((el) => el.textContent), PAPER);
      expect(JSON.stringify(labelList) === JSON.stringify(['View', 'Cells', 'Grid', 'Remove', 'Width', 'Header']), `the bar: ${labelList.join(', ')}`);
      // each is pressed as the author presses it, the table read (its bar beside it)
      await barPress(helper, 'Grid');
      expect((await tableClass(helper.page)).includes('is-grid'), `Grid pressed: the mode Grid (the class: ${JSON.stringify(await tableClass(helper.page))}, the caret: ${(await helper.caret()).head})`);
      await helper.textSet(TEXT);
      await barPress(helper, 'Remove');
      expect(!(await helper.box('.lv-table')), `Remove pressed: the table taken away: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'table-16',
    title: 'a pipe or a line break typed in a cell leaves the table as it was',
    async run(helper) {
      await helper.textSet(TEXT);
      await cellPress(helper, 1, 0);
      await helper.type('x|y');
      expect((await helper.text()).includes('| x\\|y | 2 |'), `the pipe written in the cell: ${JSON.stringify(await helper.text())}`);
      await helper.page.keyboard.insertText(' p\nq');
      await helper.wait(250);
      expect((await helper.text()).includes('| x\\|y p q | 2 |'), `the line break a space: ${JSON.stringify(await helper.text())}`);
      const shape = await helper.page.evaluate((paper) => [...document.querySelectorAll(`${paper} .lv-table tr`)].map((tr) => tr.children.length), PAPER);
      expect(JSON.stringify(shape) === '[2,2]', `two rows of two cells still: ${JSON.stringify(shape)}`);
    },
  },
  {
    id: 'table-17',
    title: 'a table keeps its header and one column: those tools are greyed, saying why',
    async run(helper) {
      // a column, a header and a row: the row taken away, the header is left
      await helper.textSet('| a |\n| --- |\n| 1 |\n\nafter\n');
      await gridOpen(helper, 1, 0);
      await toolPress(helper, 'Row', 'Remove');
      expect((await helper.text()).startsWith('| a |\n| --- |\n\n'), `the row taken away: ${JSON.stringify(await helper.text())}`);
      const toolList = await helper.page.evaluate((paper) => [...document.querySelectorAll(`${paper} .lv-table-tools-group`)].map((group) => [...group.querySelectorAll('[role=button]')].map((el) => ({ label: el.textContent, isDisabled: el.getAttribute('aria-disabled') === 'true', title: el.title }))), PAPER);
      const [rowRemove, colRemove] = [toolList[0].find((tool) => tool.label === 'Remove'), toolList[1].find((tool) => tool.label === 'Remove')];
      expect(rowRemove.isDisabled && /header/.test(rowRemove.title), `Remove of the row greyed, saying why: ${rowRemove.title}`);
      expect(colRemove.isDisabled && /column/.test(colRemove.title), `Remove of the column greyed, saying why: ${colRemove.title}`);
      await toolPress(helper, 'Row', 'Remove', { isForced: true });
      expect((await helper.text()).startsWith('| a |\n| --- |'), 'pressed anyway: the table as it was');
    },
  },
  {
    id: 'table-18',
    title: 'Cells: a press on a cell opens its field over it; typed, Tab, Enter, Up, Escape',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('| a | b |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |\n\nafter\n');
      const cell = await cellPress(helper, 1, 0);
      const field = await fieldGet(page);
      expect(field && near(field.left, cell.left, 1) && near(field.top, cell.top, 1), 'a field over the cell pressed');
      expect(field.isFocused && field.selected === '1', `its text selected: ${JSON.stringify(field.selected)}`);
      expect((await tableClass(page)).includes('is-cells'), 'the mode Cells');
      await helper.type('x');
      expect((await helper.text()).includes('| x | 2 |'), 'what is typed is the cell\'s');
      await helper.key('Tab');
      expect((await fieldCell(page)) === '1/1', 'Tab: the next cell');
      await helper.key('Shift+Tab');
      expect((await fieldCell(page)) === '1/0', 'Shift + Tab: the cell before');
      await helper.key('Enter');
      expect((await fieldCell(page)) === '2/0', 'Enter: the cell below');
      await helper.key('ArrowUp');
      expect((await fieldCell(page)) === '1/0', 'Up: the cell above');
      await cellPress(helper, 2, 1);
      await helper.key('Tab');
      expect((await fieldCell(page)) === '3/0' && (await helper.text()).includes('| 3 | 4 |\n|  |  |'), 'Tab at the last cell: a new row, its first cell');
      await cellPress(helper, 1, 1);
      await helper.type('zz');
      await helper.key('Escape');
      expect((await helper.text()).includes('| x | 2 |'), 'Escape: the cell as it was when its field opened');
      expect(!(await fieldGet(page)) && !(await tableClass(page)).includes('is-cells'), 'Escape: the edit left');
    },
  },
  {
    id: 'table-19',
    title: 'Grid: a press chooses a cell; rows, columns and the alignment by the tools of the bar',
    async run(helper) {
      const { page } = helper;
      await helper.textSet(TEXT);
      await gridOpen(helper, 1, 1);
      expect((await tableClass(page)).includes('is-grid'), 'the mode Grid');
      const markList = await page.evaluate((paper) => Object.fromEntries([...document.querySelectorAll(`${paper} .lv-table [data-row]`)].map((el) => [`${el.dataset.row}/${el.dataset.col}`, el.className.trim()])), PAPER);
      expect(markList['1/1'] === 'is-chosen', 'the cell chosen');
      expect(markList['0/1'] === 'is-line' && markList['1/0'] === 'is-line' && markList['0/0'] === '', 'its row and its column marked');
      await toolPress(helper, 'Row', 'Add below');
      expect((await helper.text()).includes('| 1 | 2 |\n|  |  |'), 'Row Add below');
      await toolPress(helper, 'Column', 'Add right');
      expect((await helper.text()).includes('| a | b |  |'), 'Column Add right');
      await toolPress(helper, 'Align', 'Center');
      expect((await helper.text()).includes('| --- | :---: | --- |'), 'Align Center: of the column');
      await toolPress(helper, 'Column', 'Remove');
      expect((await helper.text()).includes('| a |  |\n'), 'Column Remove');
      await toolPress(helper, 'Row', 'Remove');
      expect(!(await helper.text()).includes('| 1 |'), 'Row Remove');
    },
  },
  {
    id: 'table-20',
    title: 'nothing moves when an edit of a table opens, or goes from cell to cell',
    async run(helper) {
      const { page } = helper;
      await helper.textSet(TEXT);
      const shape = async () => (await rowListTop(page)).map((row) => `${row.top.toFixed(1)}-${row.bottom.toFixed(1)}`).join(' ');
      const before = await shape();
      const step = async (name) => {
        const now = await shape();
        expect(now === before, `${name}: the rows moved, ${before} → ${now}`);
      };
      await cellPress(helper, 1, 0);
      await step('the field of a cell opened');
      await helper.key('Tab');
      await step('the next cell');
      await helper.key('Shift+Tab');
      await barPress(helper, 'Grid');
      await step('Grid');
      await cellPress(helper, 1, 1);
      await step('a cell chosen');
      await barPress(helper, 'Cells');
      await step('Cells');
      await barPress(helper, 'View');
      await step('View');
    },
  },
  {
    id: 'table-21',
    title: 'the edit ends by View (also with a cell of the header open), by Escape, by a press beside the table; the caret on its right',
    async run(helper) {
      const { page } = helper;
      await helper.textSet(TEXT);
      const isEditing = async () => /is-(cells|grid)/.test(await tableClass(page)) || Boolean(await fieldGet(page));
      await cellPress(helper, 1, 0);
      await barPress(helper, 'View');
      expect(!(await isEditing()), 'View: the edit ended');
      expect((await caretSide(helper)) === 'right', `View: the caret on its right: ${await caretSide(helper)}`);
      await cellPress(helper, 1, 0);
      await helper.key('Escape');
      expect(!(await isEditing()), 'Escape: the edit ended');
      expect((await caretSide(helper)) === 'right', `Escape: the caret on its right: ${await caretSide(helper)}`);
      await helper.type('q');
      expect((await helper.text()).includes(`${TABLE}\n\nq\n`), `Escape, then typed: a line of its own under the table: ${JSON.stringify(await helper.text())}`);
      await helper.textSet(TEXT);
      await cellPress(helper, 1, 0);
      const table = await helper.box('.lv-table');
      // clear of the style bar of the field, which floats over what is around the cell
      await helper.click(table.right + 250, table.bottom - 6);
      expect(!(await isEditing()), 'a press beside it: the edit ended');
      expect((await caretSide(helper)) === 'right', `a press beside it: the caret on its right: ${await caretSide(helper)}`);
      // a cell of the header open: the bar of the table still pressed
      await cellPress(helper, 0, 1);
      const view = await page.evaluate((paper) => {
        const el = [...document.querySelectorAll(`${paper} .lv-comp-bar-seg-item`)].find((one) => one.textContent === 'View');
        const rect = el.getBoundingClientRect();
        const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return { isCovered: !el.contains(top), by: top.closest('.lv-table-field') ? 'the style bar of the field of the cell' : top.className };
      }, PAPER);
      expect(!view.isCovered, `a cell of the header open: View covered by ${view.by}`);
      await barPress(helper, 'View');
      expect(!(await isEditing()), 'a cell of the header open: View ended the edit');
    },
  },
  {
    id: 'table-22',
    title: 'a cell of Markdown is drawn as the document draws it: styles, a formula, a component in the line',
    async run(helper) {
      await helper.textSet('| a | b | c |\n| --- | --- | --- |\n| **bold** | $x^2$ | <Badge text="new" /> |\n\nafter\n');
      await helper.wait(400);
      const cellList = await helper.page.evaluate((paper) => [...document.querySelectorAll(`${paper} .lv-table td`)].map((td) => ({
        text: td.textContent,
        isStrong: Boolean(td.querySelector('.lv-strong')),
        isFormula: Boolean(td.querySelector('.katex')),
        isComp: Boolean(td.querySelector('.lv-comp-inline')),
      })), PAPER);
      expect(cellList[0].isStrong && cellList[0].text === 'bold', `bold, its marks never shown: ${JSON.stringify(cellList[0].text)}`);
      expect(cellList[1].isFormula && !cellList[1].text.includes('$'), 'a formula drawn');
      expect(cellList[2].isComp && !cellList[2].text.includes('<'), 'a component drawn');
      // typed in a field: drawn as it is typed
      await cellPress(helper, 1, 0);
      await helper.type('**x**');
      const field = await fieldGet(helper.page);
      expect(field.text === 'x', `typed in the field: drawn, its marks hidden: ${JSON.stringify(field.text)}`);
    },
  },
  {
    id: 'table-23',
    title: 'the slash menu in a cell offers only what stands in a line',
    async run(helper) {
      await helper.textSet(TEXT);
      await cellPress(helper, 1, 0);
      await helper.type('/');
      const nameList = await menuNameList(helper.page);
      expect(nameList.includes('/math'), `a formula offered: ${nameList.join(' ')}`);
      for (const name of ['/table', '/code', '/callout']) expect(!nameList.includes(name), `${name} not offered in a cell`);
    },
  },
  {
    id: 'table-24',
    title: '/table puts a table of two columns and two rows, its first cell open; /table 3x4 of that size',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('text\n\n');
      await helper.caretAt('text\n\n', 6);
      await helper.type('/table');
      await helper.key('Enter');
      await helper.wait(300);
      expect((await helper.text()) === 'text\n\n| Column 1 | Column 2 |\n| --- | --- |\n|  |  |\n|  |  |\n', `the table written: ${JSON.stringify(await helper.text())}`);
      expect((await fieldCell(page)) === '0/0' && (await fieldGet(page)).selected === 'Column 1', 'its first cell open, its text selected');
      await helper.type('Name');
      expect((await helper.text()).startsWith('text\n\n| Name | Column 2 |'), 'typed into the first cell');
      await helper.textSet('text\n\n');
      await helper.caretAt('text\n\n', 6);
      await helper.type('/table 3x4');
      await helper.key('Enter');
      await helper.wait(300);
      const shape = await page.evaluate((paper) => [...document.querySelectorAll(`${paper} .lv-table tr`)].map((tr) => tr.children.length), PAPER);
      expect(JSON.stringify(shape) === '[3,3,3,3,3]', `three columns, a header and four rows: ${JSON.stringify(shape)}`);
    },
  },
  {
    id: 'table-25',
    title: '/table in a list item: the table in the item, beside the bullet of an empty one or at its text column',
    async run(helper) {
      await helper.textSet('- \n');
      await helper.caretAt('- ', 2);
      await helper.type('/table');
      await helper.key('Enter');
      await helper.wait(300);
      expect((await helper.text()) === '- | Column 1 | Column 2 |\n  | --- | --- |\n  |  |  |\n  |  |  |\n\n', `beside the bullet: ${JSON.stringify(await helper.text())}`);
      await helper.key('Escape');
      await helper.textSet('1. a\n   \n');
      await helper.caretAt('   \n', 3);
      await helper.type('/table');
      await helper.key('Enter');
      await helper.wait(300);
      expect((await helper.text()) === '1. a\n   | Column 1 | Column 2 |\n   | --- | --- |\n   |  |  |\n   |  |  |\n\n', `at the text column: ${JSON.stringify(await helper.text())}`);
      await helper.key('Escape');
      const table = await helper.box('.lv-table');
      const textLeft = await firstTextLeft(helper.page, 'a');
      expect(near(table.left, textLeft, 2), `drawn at the item's text column: ${Math.round(table.left)} for ${Math.round(textLeft)}`);
    },
  },
  {
    id: 'table-27',
    title: 'an arrow key that can go no further in a cell goes on: Left and Right in reading order, Up and Down in the column; past the table, out of it',
    async run(helper) {
      const { page } = helper;
      const text = 'before\n\n| a | b |\n| --- | --- |\n| one | **two** |\n| four |  |\n\nafter\n';
      const go = async (key, cell) => {
        await helper.key(key);
        expect((await fieldCell(page)) === cell, `${key}: the cell ${cell}, is ${await fieldCell(page)}`);
      };
      await helper.textSet(text);
      await cellPress(helper, 1, 1);
      await go('ArrowLeft', '1/1');
      await go('ArrowLeft', '1/0');
      await go('ArrowLeft', '1/0');
      await go('ArrowRight', '1/0');
      await go('ArrowRight', '1/1');
      await helper.key('End');
      await go('ArrowRight', '2/0');
      await go('ArrowUp', '1/0');
      await go('ArrowUp', '0/0');
      await go('ArrowDown', '1/0');
      await helper.key('End');
      await go('ArrowRight', '1/1');
      await go('ArrowDown', '2/1');
      expect((await helper.text()) === text, 'nothing of it changed');
      for (const [row, col, keyList, isOver] of [[0, 0, ['ArrowLeft', 'ArrowLeft'], true], [0, 1, ['ArrowUp'], true], [2, 1, ['ArrowRight'], false], [2, 0, ['ArrowDown'], false]]) {
        await helper.textSet(text);
        await cellPress(helper, row, col);
        for (const key of keyList) await helper.key(key);
        expect((await fieldCell(page)) === '' && (await page.evaluate(() => window.cmtView.hasFocus)), `out of it from ${row}/${col}: the document has the keyboard`);
        const { head } = await helper.caret();
        expect(isOver ? head <= text.indexOf('| a') : head >= text.indexOf('|  |\n') + 4, `the caret ${isOver ? 'before' : 'after'} it: ${head}`);
        expect((await helper.text()) === text, 'no row added');
      }
    },
  },
  {
    id: 'table-28',
    title: 'a column dragged by its handle, a row by its: it goes where the line shows; at its own place nothing changes; Escape gives it up; one undo',
    async run(helper) {
      const text = `text\n\n${ABC}\n\nafter\n`;
      await helper.textSet(text);
      const rowTop = (await rowListTop(helper.page)).map((row) => row.top).join();
      let from = await handleGet(helper, 'col', 1, 0);
      expect((await rowListTop(helper.page)).map((row) => row.top).join() === rowTop, 'the handles take no room');
      const last = await cellBox(helper, 1, 2);
      let seen = await dragSee(helper, from, { x: last.right - 3, y: last.top + 10 });
      expect(seen.name === 'Column 1: a' && near(seen.line.left + 1.5, last.right, 3), `the line at its place: ${JSON.stringify(seen)}`);
      expect((await textOf(helper)) === '| b | c | a |\n| --- | ---: | :--- |\n| 2 | 3 | 1 |\n| 5 | 6 | 4 |', `the column last, its alignment with it: ${await textOf(helper)}`);
      await helper.caretAt('after', 5);
      await helper.key('ControlOrMeta+z');
      expect((await helper.text()) === text, 'one step of undo');
      from = await handleGet(helper, 'col', 1, 1);
      seen = await dragSee(helper, from, { x: from.x + 12, y: from.y + 8 });
      expect(!seen.line && seen.note === 'stays where it is' && (await helper.text()) === text, `its own place: ${JSON.stringify(seen)}`);
      from = await handleGet(helper, 'col', 1, 1);
      await dragSee(helper, from, { x: last.right - 3, y: last.top + 10 }, { isGivenUp: true });
      expect((await helper.text()) === text && !(await helper.box('.lv-table-drop')), 'given up by Escape');
      from = await handleGet(helper, 'row', 2, 1);
      const first = await cellBox(helper, 1, 0);
      await dragSee(helper, from, { x: from.x + 4, y: first.top + 3 });
      expect((await textOf(helper)).endsWith('| 4 | 5 | 6 |\n| 1 | 2 | 3 |'), `the row above the other: ${await textOf(helper)}`);
      from = await handleGet(helper, 'row', 1, 1);
      seen = await dragSee(helper, from, { x: from.x + 4, y: (await cellBox(helper, 0, 0)).top - 2 });
      expect(seen.note === 'becomes the header' && (await textOf(helper)).startsWith('| 4 | 5 | 6 |\n| :--- | --- | ---: |\n| a | b | c |'), `above the header: ${JSON.stringify(seen)} ${await textOf(helper)}`);
    },
  },
  {
    id: 'table-29',
    title: 'the right edge of a column dragged: as wide as the pointer says, in a table as wide as its columns and in one as wide as the text; pressed twice: as wide as its text',
    async run(helper) {
      for (const marker of ['', '<!--renderComp=Table,width=full-->\n']) {
        for (const dx of [70, -10]) {
          await helper.textSet(`text\n\n${marker}${ABC.replace(/a/g, 'a longer name')}\n\nafter\n`);
          const edge = (await cellBox(helper, 1, 0)).right;
          const y = center(await cellBox(helper, 1, 0)).y;
          let over = 0;
          await helper.drag({ x: edge - 1, y }, { x: edge - 1 + dx, y }, { onOver: async () => { over = (await cellBox(helper, 1, 0)).right; } });
          const after = (await cellBox(helper, 1, 0)).right;
          expect(near(over, edge + dx, 2.5) && near(after, over, 1), `${marker ? 'full' : 'fit'} ${dx}: from ${edge} to ${over}, then ${after}`);
          const cols = /cols=(\d+) auto auto/.exec(await helper.text());
          expect(cols && near(Number(cols[1]), (await cellBox(helper, 1, 0)).width, 1.5), `written: ${await helper.text()}`);
        }
      }
      const edge = (await cellBox(helper, 1, 0)).right;
      await helper.page.mouse.dblclick(edge - 1, center(await cellBox(helper, 1, 0)).y);
      await helper.wait(150);
      expect(!(await helper.text()).includes('cols='), `pressed twice: ${await helper.text()}`);
      // the right edge of a table with a width of its own is the table's
      const box = await helper.box('.lv-table table');
      await helper.drag({ x: box.right - 2, y: box.top + 40 }, { x: box.right - 102, y: box.top + 40 });
      expect(/width=\d+-->/.test(await helper.text()) && near((await helper.box('.lv-table table')).right, box.right - 100, 2), `the table narrower: ${await helper.text()}`);
    },
  },
  {
    id: 'table-31',
    title: 'a press on the handle of a column: its width Auto, Fixed, Up to or Stretch; Width in the bar: the table Fit, Full or Fixed; an edit open stays open',
    async run(helper) {
      const { page } = helper;
      const choose = async (label) => {
        await page.locator('.lv-table-panel [role=radio]').getByText(label, { exact: true }).first().click();
        await helper.wait(150);
      };
      const widthOf = async (col) => (await cellBox(helper, 1, col)).width;
      const long = 'words that go on and on '.repeat(8).trim();
      await helper.textSet(`text\n\n${ABC.replace('| 2 |', `| ${long} |`)}\n\nafter\n`);
      const at = await handleGet(helper, 'col', 1, 1);
      await helper.click(at.x, at.y);
      expect((await page.locator('.lv-table-panel .lv-prop-head').textContent()) === 'Column 2: b', 'its panel');
      const panelHeight = async () => (await page.locator('.lv-table-panel').boundingBox()).height;
      const height = await panelHeight();
      await choose('Up to');
      await page.locator('.lv-table-panel .lv-num-field-value').click();
      await page.keyboard.type('200');
      await page.keyboard.press('Enter');
      await helper.wait(150);
      expect((await helper.text()).includes('cols=auto max200 auto') && near(await widthOf(1), 200), `up to 200: ${await widthOf(1)}`);
      await choose('Stretch');
      expect((await helper.text()).includes('width=full,cols=auto 1fr auto'), `stretch makes the table full: ${await helper.text()}`);
      const room = (await page.evaluate((paper) => document.querySelector(`${paper} .lv-table-comp`).parentElement.getBoundingClientRect().width, PAPER));
      expect(near((await helper.box('.lv-table table')).width, room), 'as wide as the text');
      await choose('Fixed');
      expect(/cols=auto \d+ auto/.test(await helper.text()), 'fixed at the width it had');
      await choose('Auto');
      expect((await helper.text()).includes('<!--renderComp=Table,width=full-->'), `auto is not written: ${await helper.text()}`);
      expect((await panelHeight()) === height, 'the panel keeps its height');
      await helper.key('Escape');
      await barPress(helper, 'Width');
      // the number is the width the table has now, after each choice
      const widthSaid = async () => Number(await page.locator('.lv-table-panel .lv-num-field-value').textContent());
      const isSaidRight = async () => near(await widthSaid(), (await helper.box('.lv-table table')).width, 1);
      expect(await isSaidRight(), `the width said as it opens: ${await widthSaid()}`);
      await choose('Fit');
      expect(await isSaidRight(), `the width said once it fits: ${await widthSaid()}`);
      await choose('Full');
      expect((await isSaidRight()) && near(await widthSaid(), room, 1), `the width said once it is full: ${await widthSaid()}`);
      await choose('Fit');
      expect(!(await helper.text()).includes('<!--'), `nothing set, no comment: ${await helper.text()}`);
      await choose('Fixed');
      expect(/width=\d+-->/.test(await helper.text()), 'a width of its own');
      await helper.key('Escape');
      // an edit open while its first width is written stays open
      await helper.textSet(`text\n\n${ABC}\n\nafter\n`);
      await gridOpen(helper, 1, 1);
      await barPress(helper, 'Width');
      await choose('Full');
      expect((await helper.text()).includes('width=full') && (await tableClass(page)).includes('is-grid'), 'the grid stays open');
      await helper.key('Escape');
      await benchSet(helper, 'View');
      const cell = center(await cellBox(helper, 1, 1));
      await page.mouse.move(cell.x, cell.y);
      await helper.wait(120);
      expect(!(await helper.box('.lv-table-handle')) && !(await helper.box('.lv-table-edge')), 'only read: nothing to arrange it with');
    },
  },
  {
    id: 'table-32',
    title: 'a table scrolls only where its columns need more than there is: edited, read, in an item, of any width, with the pointer on it, no scrollbar',
    async run(helper) {
      const { page } = helper;
      // how much wider what is in the table's own scroller is than that
      const over = () => page.evaluate((paper) => { const el = document.querySelector(`${paper} .lv-table-scroll`); return el.scrollWidth - el.clientWidth; }, PAPER);
      const CJK = '| Column 1 | Column 2 |\n| --- | --- |\n| 先序遍历 preorder | root + 左树 + 右树 |\n| 中序遍历 inorder | 左树 + root + 右树 |';
      const inItem = (table) => `- a\n  - ${table.split('\n').join('\n    ')}\n- b\n`;
      const caseList = [CJK, inItem(CJK), '| a | b |\n| - | - |\n| 1 | 2 |', `<!--renderComp=Table,width=full-->\n${CJK}`, `<!--renderComp=Table,width=301-->\n${CJK}`, `<!--renderComp=Table,cols=101 77.5-->\n${CJK}`, `<!--renderComp=Table,header=none-->\n${CJK}`];
      for (const mode of ['Edit', 'View']) {
        await benchSet(helper, mode);
        for (const text of caseList) {
          await helper.textSet(`${text}\n\nafter\n`);
          expect((await over()) === 0, `${mode}: ${JSON.stringify(text.slice(0, 50))}: ${await over()} px too wide`);
          for (const [row, col] of [[0, 0], [1, 1]]) {
            const at = center(await cellBox(helper, row, col));
            await page.mouse.move(at.x, at.y);
            await helper.wait(80);
            expect((await over()) === 0, `${mode}, the pointer on ${row}/${col}: ${JSON.stringify(text.slice(0, 50))}: ${await over()} px too wide`);
          }
        }
        await helper.textSet(`<!--renderComp=Table,cols=900 900-->\n${CJK}\n\nafter\n`);
        expect((await over()) > 900, `${mode}: columns that need more scroll in the table: ${await over()}`);
      }
    },
  },
  {
    id: 'table-33',
    title: 'Header in the bar: the first row a header or a row like the others, marked while it is; a header nobody wrote in goes; an edit open stays open; one undo',
    async run(helper) {
      const { page } = helper;
      const HEAD = '<!--renderComp=Table,header=none-->\n';
      const headerCells = () => page.evaluate((paper) => document.querySelectorAll(`${paper} .lv-table th`).length, PAPER);
      const button = () => page.locator(`${PAPER} .lv-table-header-button`).first();
      const text = `text\n\n${ABC}\n\nafter\n`;
      await helper.textSet(text);
      const height = (await helper.box('.lv-table')).height;
      await cellPress(helper, 1, 0);
      expect((await button().getAttribute('aria-pressed')) === 'true' && (await headerCells()) === 3, 'a table has a header: the button marked');
      await barPress(helper, 'Header');
      expect((await textOf(helper)) === HEAD + ABC, `without one, all its rows there: ${await textOf(helper)}`);
      expect((await headerCells()) === 0 && (await cellCount(page)) === 9 && (await button().getAttribute('aria-pressed')) === 'false', 'its first row a row like the others, the button not marked');
      expect((await fieldCell(page)) === '1/0' && near((await helper.box('.lv-table')).height, height, 1), 'the cell typed in still open, nothing moved');
      await helper.type('x');
      expect((await textOf(helper)).includes('| x | 2 | 3 |') && (await textOf(helper)).startsWith(HEAD), `typed on, and it stays without one: ${await textOf(helper)}`);
      await barPress(helper, 'Header');
      expect((await textOf(helper)) === ABC.replace('| 1 |', '| x |') && (await headerCells()) === 3 && (await fieldCell(page)) === '1/0', `its first row the header again, the cell still open: ${await textOf(helper)}`);
      // the handles name no header where there is none, and a row goes first as any other
      await helper.textSet(`text\n\n${HEAD}${ABC}\n\nafter\n`);
      const from = await handleGet(helper, 'row', 2, 1);
      const seen = await dragSee(helper, from, { x: from.x + 4, y: (await cellBox(helper, 0, 0)).top - 2 });
      expect(seen.name === 'Row 3: 4' && seen.note === '' && (await textOf(helper)).startsWith(`${HEAD}| 4 | 5 | 6 |`), `a row put first: ${JSON.stringify(seen)} ${await textOf(helper)}`);
      // the header a new table has, nobody wrote in it: it goes. One step of undo
      const fresh = 'text\n\n| Column 1 | Column 2 |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |\n\nafter\n';
      await helper.textSet(fresh);
      await cellPress(helper, 2, 1);
      await barPress(helper, 'Header');
      expect((await textOf(helper)) === `${HEAD}| 1 | 2 |\n| --- | --- |\n| 3 | 4 |` && (await fieldCell(page)) === '1/1', `the header gone, the same cell typed in: ${await textOf(helper)} ${await fieldCell(page)}`);
      await helper.key('Escape');
      await helper.key('ControlOrMeta+z');
      expect((await helper.text()) === fresh, `one step of undo: ${await helper.text()}`);
      // only read: drawn so, and no button
      await helper.textSet(`text\n\n${HEAD}${ABC}\n\nafter\n`);
      await benchSet(helper, 'View');
      expect((await headerCells()) === 0 && (await button().count()) === 0, 'only read: without a header, nothing to press');
    },
  },
];
