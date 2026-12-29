// The rules of grids on the page (code-mirror/doc/behavior/grid.md). What its
// source becomes: test/behavior/grid.test.js
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { number, propertiesOpen } from './properties.ui.mjs';
import { benchSet, expect, near, wordsField } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const svgOf = (width, height) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#8ab"/></svg>`)}`;
const WIDE = `![wide](${svgOf(800, 200)})`;
const TALL = `![tall](${svgOf(200, 800)})`;
// (in the text: small, so that the page does not scroll while it is dragged)
const SMALL = `![small](${svgOf(100, 160)})`;
const gridOf = (props, list) => `<Grid ${props}>${list.map((text) => `<li>${text}</li>`).join('')}</Grid>\n\nafter\n`;

const cell = (helper, index) => helper.page.locator(`${PAPER} .lv-grid > [data-index="${index}"]`);
const cellBox = (helper, index) => cell(helper, index).boundingBox();
const press = async (helper, index) => {
  const box = await cellBox(helper, index);
  await helper.click(box.x + box.width / 2, box.y + box.height - 10);
};
const chosenGet = (helper) => helper.page.evaluate((paper) => { const el = document.querySelector(`${paper} .lv-grid-cell.is-chosen`); return el ? { index: Number(el.dataset.index), isFocused: document.activeElement === el } : null; }, PAPER);
const fieldIndexGet = (helper) => helper.page.evaluate((paper) => { const el = document.querySelector(`${paper} .lv-grid-cell.is-field`); return el && document.activeElement?.closest('.lv-grid-field') ? Number(el.dataset.index) : null; }, PAPER);
const textUntil = (helper, source) => helper.page.waitForFunction((value) => new RegExp(value).test(window.cmtView.state.doc.toString()), source, { timeout: 8000 });
const imageDrawn = (helper, index) => helper.page.waitForFunction(([paper, at]) => [...document.querySelectorAll(`${paper} .lv-grid > [data-index="${at}"] img`)].some((image) => image.naturalWidth > 1 && !image.className), [PAPER, index], { timeout: 8000 });

// the bench of the test What a host adds: its config has a feature of the test page, and a host that takes a folder whole
async function hostBenchOpen(helper) {
  await helper.page.locator('.side-list-item-label', { hasText: /^What a host adds$/ }).first().click();
  await helper.page.waitForSelector(`${PAPER} .cmt-held .cm-content`, { timeout: 30000 });
  await helper.wait(300);
}
// a folder of this machine with files in it and in a folder inside it -> where it lies
async function folderMake(name) {
  const dir = path.join(await mkdtemp(path.join(os.tmpdir(), 'yamd-ui-')), name);
  await mkdir(path.join(dir, 'day 1'), { recursive: true });
  await writeFile(path.join(dir, 'plan.txt'), 'plan');
  await writeFile(path.join(dir, 'day 1', 'walk.md'), 'walk');
  return dir;
}
// the list of what a cell may hold, opened by the word at its top right -> [[label, checked, disabled]]
async function modeListOpen(helper, index) {
  await cell(helper, index).hover();
  await cell(helper, index).locator('.lv-grid-mode').click();
  await helper.page.waitForSelector('.lv-view-menu-item');
  return helper.page.locator('.lv-view-menu-item').evaluateAll((list) => list.map((el) => [el.querySelector('.lv-view-menu-label').textContent, el.getAttribute('aria-checked'), el.getAttribute('aria-disabled')]));
}
// the folder chosen for an empty cell: its mode Folder
async function folderChoose(helper, index, dir) {
  await cell(helper, index).hover();
  await modeListOpen(helper, index);
  const [chooser] = await Promise.all([helper.page.waitForEvent('filechooser'), helper.page.locator('.lv-view-menu-item', { hasText: /^Folder/ }).click()]);
  await chooser.setFiles(dir);
}

// pictures of a size, given where the focus is, or dropped at a point
export const filesGive = (helper, list, at = null) => helper.page.evaluate(async ([fileList, point]) => {
  const data = new DataTransfer();
  for (const { name, width, height } of fileList) {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const context = canvas.getContext('2d');
    context.fillStyle = '#8ab';
    context.fillRect(0, 0, width, height);
    const blob = await new Promise((done) => { canvas.toBlob(done, 'image/png'); });
    data.items.add(new File([blob], name, { type: 'image/png' }));
  }
  const common = { bubbles: true, cancelable: true, ...(point ? { clientX: point.x, clientY: point.y } : {}) };
  const target = point ? document.elementFromPoint(point.x, point.y) : document.activeElement;
  if (!point) target.dispatchEvent(new ClipboardEvent('paste', { ...common, clipboardData: data }));
  else for (const type of ['dragover', 'drop']) target.dispatchEvent(new DragEvent(type, { ...common, dataTransfer: data }));
}, [list, at]);

export const checkList = [
  {
    id: 'grid-1',
    title: 'cells in rows and columns, near square, a little taller than wide; a picture whole in its cell, its proportions kept',
    async run(helper) {
      await helper.textSet(gridOf('columns={5} rows={6}', [WIDE, TALL, 'some **words**']));
      await imageDrawn(helper, 1);
      expect((await helper.page.locator(`${PAPER} .lv-grid-cell`).count()) === 30, 'thirty cells');
      const boxList = await Promise.all([0, 1, 2, 5, 29].map((index) => cellBox(helper, index)));
      for (const box of boxList) expect(near(box.height / box.width, 1.1, 0.02) && near(box.width, boxList[0].width, 0.6), `a cell of ${Math.round(box.width)} × ${Math.round(box.height)}`);
      expect(near(boxList[0].y, boxList[2].y, 0.6) && near(boxList[3].x, boxList[0].x, 0.6) && boxList[3].y > boxList[0].y + boxList[0].height, 'five in a row');
      for (const index of [0, 1]) {
        const image = await cell(helper, index).locator('img').evaluate((el) => ({ fit: getComputedStyle(el).objectFit, rect: el.getBoundingClientRect().toJSON() }));
        const box = boxList[index];
        expect(image.rect.width > box.width * 0.85 && image.rect.height > box.height * 0.85, `picture ${index} as large as its cell: ${Math.round(image.rect.width)} × ${Math.round(image.rect.height)}`);
        expect(image.fit === 'contain' && image.rect.left >= box.x && image.rect.right <= box.x + box.width + 0.1 && image.rect.top >= box.y && image.rect.bottom <= box.y + box.height + 0.1, `picture ${index} within its cell`);
      }
      expect((await cell(helper, 2).locator('.lv-cell').innerText()).trim() === 'some words', `drawn: ${await cell(helper, 2).innerText()}`);
    },
  },
  {
    id: 'grid-2',
    title: '/grid: three columns and two rows in the line, its first cell open; /grid 5x6: five columns, six rows; not in Markdown',
    async run(helper) {
      await helper.textSet('here \n');
      await helper.caretAt('here ', 5);
      await helper.type('/grid');
      await helper.key('Enter');
      expect((await helper.text()).startsWith('here <Grid columns={3} rows={2}></Grid>'), `the text: ${await helper.text()}`);
      expect((await fieldIndexGet(helper)) === 0, 'the first cell typed in');
      await helper.type('one');
      await helper.key('Enter');
      await helper.type('two');
      expect((await helper.text()).includes('<li>one</li><li>two</li></Grid>'), `typed: ${await helper.text()}`);
      await helper.textSet('\n');
      await helper.caretAt('\n', 0);
      await helper.type('/grid');
      await helper.key('Tab');
      await helper.type('5x6');
      await helper.key('Enter');
      expect((await helper.text()).startsWith('<Grid columns={5} rows={6}></Grid>'), `the text: ${await helper.text()}`);
    },
  },
  {
    id: 'grid-3',
    title: 'a picture pasted into a cell: there at once, then as large as fits; several: the empty cells after it; nothing around moves',
    async run(helper) {
      await helper.textSet(gridOf('columns={3} rows={2}', ['', 'words']));
      await press(helper, 0);
      expect((await fieldIndexGet(helper)) === 0, 'an empty cell pressed is typed in');
      const before = await cellBox(helper, 4);
      await filesGive(helper, [{ name: 'a.png', width: 800, height: 300 }, { name: 'b.png', width: 300, height: 800 }]);
      await helper.page.locator(`${PAPER} .lv-grid-cell img.is-on-way`).first().waitFor({ timeout: 2000 });
      expect((await cell(helper, 0).locator('img.is-on-way').count()) === 1 && (await cell(helper, 2).locator('img.is-on-way').count()) === 1, 'both on their way, in the empty cells');
      await textUntil(helper, '<li>!\\[a\\.png\\]\\(asset:given-\\d+\\)</li><li>words</li><li>!\\[b\\.png\\]\\(asset:given-\\d+\\)</li></Grid>');
      await imageDrawn(helper, 2);
      const after = await cellBox(helper, 4);
      expect(before.x === after.x && before.y === after.y && before.height === after.height, 'no cell moved');
      const chosen = await chosenGet(helper);
      expect(chosen?.index === 0 && chosen.isFocused, `the cell pasted into is chosen: ${JSON.stringify(chosen)}`);
      // pasted onto the one chosen: in its place
      await filesGive(helper, [{ name: 'c.png', width: 100, height: 100 }]);
      await textUntil(helper, '<li>!\\[c\\.png\\]\\(asset:given-\\d+\\)</li><li>words</li><li>!\\[b');
    },
  },
  {
    id: 'grid-4',
    title: 'a picture pressed is chosen: the arrow keys go on, Delete empties the cell, undo brings it back, Escape leaves',
    async run(helper) {
      const text = gridOf('columns={3} rows={2}', [WIDE, 'words', TALL, WIDE]);
      await helper.textSet(text);
      await imageDrawn(helper, 2);
      await press(helper, 0);
      expect((await chosenGet(helper))?.isFocused, 'chosen');
      await helper.key('ArrowDown');
      expect((await chosenGet(helper))?.index === 3, 'the one under it');
      await helper.key('ArrowUp');
      await helper.key('ArrowRight');
      expect((await fieldIndexGet(helper)) === 1, 'words: typed in');
      await helper.key('Tab');
      expect((await chosenGet(helper))?.index === 2, 'a picture again');
      await helper.key('Delete');
      expect((await helper.text()) === gridOf('columns={3} rows={2}', [WIDE, 'words', '', WIDE]), `emptied: ${await helper.text()}`);
      await press(helper, 0);
      await helper.key('Delete');
      await press(helper, 3);
      await helper.key('ControlOrMeta+z');
      expect((await helper.text()) === gridOf('columns={3} rows={2}', [WIDE, 'words', '', WIDE]), `undone: ${await helper.text()}`);
      await helper.key('Escape');
      expect((await chosenGet(helper)) === null && (await helper.page.evaluate(() => window.cmtView.hasFocus)), 'left, the caret in the text');
    },
  },
  {
    id: 'grid-5',
    title: 'its columns and rows in its bar: every thing stays in its row and column; no fewer than hold something, saying why',
    async run(helper) {
      await helper.textSet(gridOf('columns={3} rows={2}', ['a', 'b', '', 'd']));
      await cell(helper, 4).hover();
      const step = (name, label) => helper.page.locator(`${PAPER} .lv-grid-size [aria-label="${name}: ${label}"]`);
      await step('More', 'Columns').click();
      await helper.wait(150);
      expect((await helper.text()) === gridOf('columns={4} rows={2}', ['a', 'b', '', '', 'd']), `a column more: ${await helper.text()}`);
      await step('More', 'Rows').click();
      await helper.wait(150);
      expect((await helper.text()).startsWith('<Grid columns={4} rows={3}>'), `a row more: ${await helper.text()}`);
      for (let count = 0; count < 3; count += 1) {
        await step('Less', 'Columns').click();
        await helper.wait(120);
      }
      expect((await helper.text()) === gridOf('columns={2} rows={3}', ['a', 'b', 'd']), `two at least: ${await helper.text()}`);
      expect(/holds something/.test(await step('Less', 'Columns').getAttribute('title')), 'says why');
    },
  },
  {
    id: 'grid-6',
    title: 'a thing dragged onto another cell changes places with what is there; out of the text into a cell, and back; one step of undo each',
    async run(helper) {
      const text = `${gridOf('columns={3} rows={2}', [WIDE, 'words'])}`.replace('after', `see ${SMALL} here`);
      await helper.textSet(text);
      await imageDrawn(helper, 0);
      const middle = async (index) => { const box = await cellBox(helper, index); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };
      await helper.drag(await middle(0), await middle(1));
      expect((await helper.text()).includes(`<li>words</li><li>${WIDE}</li></Grid>`), `changed places: ${(await helper.text()).slice(0, 200)}`);
      const image = await helper.box('.cm-line > .lv-picture img');
      // its bar goes above it as the pointer comes onto it
      await helper.page.mouse.move(image.left + 50, image.top + 120);
      await helper.page.locator(`${PAPER} .cm-line > .lv-picture .lv-picture-bar.is-inline`).waitFor({ timeout: 2000 });
      await helper.drag({ x: image.left + 50, y: image.top + 120 }, await middle(1), {
        async onOver() {
          const { mark, why, name } = await helper.dragShown();
          const box = await cellBox(helper, 2);
          expect(mark?.type === 'box' && near(mark.left, box.x, 2), `over a filled cell the next empty one is marked: ${JSON.stringify({ mark, why, name })}, it is at ${Math.round(box.x)}`);
        },
      });
      expect((await helper.text()).includes(`<li>${WIDE}</li><li>${SMALL}</li></Grid>\n\nsee here`), `into the grid: ${(await helper.text()).slice(-60)}`);
      await helper.key('ControlOrMeta+z');
      expect((await helper.text()).includes(`see ${SMALL} here`), 'one step of undo');
    },
  },
  {
    id: 'grid-7',
    title: 'files dropped on a cell: that cell, then the empty ones after it, a row more where none is left',
    async run(helper) {
      await helper.textSet(gridOf('columns={2} rows={1}', ['', 'words']));
      const box = await cellBox(helper, 0);
      await filesGive(helper, [{ name: 'a.png', width: 40, height: 40 }, { name: 'b.png', width: 40, height: 40 }], { x: box.x + 30, y: box.y + 30 });
      await textUntil(helper, '<Grid columns=\\{2\\} rows=\\{2\\}><li>!\\[a\\.png\\]\\(asset:given-\\d+\\)</li><li>words</li><li>!\\[b\\.png\\]\\(asset:given-\\d+\\)</li></Grid>');
    },
  },
  {
    id: 'grid-8',
    title: 'the document only read: the grid as it is, nothing offered to change it; a double press opens a picture large; a picture the host keeps keeps its ⋯',
    async run(helper) {
      await helper.textSet(gridOf('columns={3} rows={1}', [WIDE, '', '![kept](asset:hosted-curl)']));
      await helper.page.locator('.tester-panel-actions').getByText('View', { exact: true }).first().click();
      await imageDrawn(helper, 0);
      await press(helper, 1);
      expect((await helper.page.locator('.lv-grid-field, .lv-grid-cell.is-chosen, .lv-grid-button').count()) === 0, 'nothing to change');
      const box = await cellBox(helper, 0);
      await helper.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      expect((await helper.page.locator('.lv-grid-tools').count()) === 1 && (await helper.page.locator('.lv-grid-cell[data-index="0"] .lv-grid-tools').count()) === 0, 'a picture of its own: no tools');
      const kept = await cellBox(helper, 2);
      await helper.page.mouse.move(kept.x + kept.width / 2, kept.y + kept.height / 2);
      const menu = helper.page.locator('.lv-grid-cell[data-index="2"] .lv-grid-tools .cmt-host-menu-button');
      expect(await menu.isVisible() && (await helper.page.locator('.lv-grid-cell[data-index="2"] .lv-grid-tools > *').count()) === 1, 'a picture the host keeps: its ⋯ alone, while the pointer is on it');
      await menu.dispatchEvent('mousedown');
      await helper.page.locator('.cmt-host-menu').waitFor({ timeout: 2000 });
      await helper.page.locator('.cmt-host-menu').getByText('Done').click();
      await helper.page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
      await helper.page.locator('.lv-picture-popup img').waitFor({ timeout: 2000 });
      await helper.key('Escape');
      expect((await helper.page.locator('.lv-picture-popup').count()) === 0, 'Escape closes it');
    },
  },
  {
    id: 'grid-9',
    title: 'its width: as wide as its cells, as its text, or a number of px, never wider than its row',
    async run(helper) {
      await helper.textSet(`${gridOf('columns={2} rows={1}', ['one'])}`);
      const row = await helper.page.evaluate((paper) => { const el = document.querySelector(`${paper} .cm-line`); const style = getComputedStyle(el); return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight); }, PAPER);
      const width = async () => (await helper.box('.lv-grid')).width;
      expect(near(await width(), 246, 0.6) && row > 300, `fit: two cells of 120 and the gap: ${await width()} in ${row}`);
      await propertiesOpen(helper);
      const choose = async (label) => { await helper.page.locator('.lv-prop-choice-item', { hasText: label }).first().click(); await helper.wait(150); };
      await choose(/^Full$/);
      expect((await helper.text()).startsWith('<Grid columns={2} rows={1} width="full">') && near(await width(), row, 1.5), `full: ${await width()} of ${row}`);
      const full = Math.round(await width());
      await choose(/^Fixed$/);
      expect((await helper.text()).startsWith(`<Grid columns={2} rows={1} width={${full}}>`) && (await helper.page.locator('.lv-prop-note').count()) === 0, `fixed: at what it was: ${await helper.text()}`);
      await number(helper, 'Width, The grid').locator('.lv-num-field-value').click();
      await helper.type('3000');
      await helper.key('Enter');
      // (beside a framed thing in its line 5 px are kept for the caret)
      const note = await helper.page.locator('.lv-prop-note').allTextContents();
      expect(near(await width(), row - 5, 1.5) && /its row is no wider/.test(note.join()), `no wider than its row, and it says so: ${await width()} of ${row}, ${note.join()}`);
      // more columns than its row has room for: narrower, the page as wide as it was
      await helper.textSet(gridOf('columns={12} rows={1}', ['one']));
      const page = await helper.page.evaluate((paper) => document.querySelector(`${paper} .cm-content`).getBoundingClientRect().width, PAPER);
      expect(near(await width(), row - 5, 1.5) && page < row + 80, `twelve columns: ${await width()} of ${row}, the text ${page}`);
      await helper.textSet(gridOf('columns={2} rows={1} width={300}', ['one']));
      await propertiesOpen(helper);
      expect(near(await width(), 300, 0.6), `a width its row has room for: ${await width()}`);
      await choose(/^Fit$/);
      expect((await helper.text()).startsWith('<Grid columns={2} rows={1}>'), `fit again: ${await helper.text()}`);
    },
  },
  {
    id: 'grid-10',
    title: 'its height: its rows share it; words that need more are not cut off',
    async run(helper) {
      await helper.textSet(gridOf('columns={2} rows={2} height={200}', [WIDE, 'one']));
      await imageDrawn(helper, 0);
      const [grid, first, last] = [await helper.box('.lv-grid'), await cellBox(helper, 0), await cellBox(helper, 3)];
      expect(near(grid.height, 200, 1) && near(first.height, 97, 1) && near(last.height, 97, 1), `${grid.height}: ${first.height}, ${last.height}`);
      const long = 'many words '.repeat(30).trim();
      await helper.textSet(gridOf('columns={2} rows={2} height={200}', [WIDE, long]));
      await helper.wait(200);
      const cut = await cell(helper, 1).evaluate((el) => el.scrollHeight - el.clientHeight);
      const after = await helper.page.locator(`${PAPER} .cm-line`, { hasText: /^after$/ }).boundingBox();
      const grown = await helper.box('.lv-grid');
      expect(grown.height > 210 && cut <= 1 && after.y >= grown.bottom, `as high as the words need: ${grown.height}, cut off ${cut}`);
    },
  },
  {
    id: 'grid-11',
    title: 'a file is its icon, filling the cell; its label never wider than it; the field over it moves nothing',
    async run(helper) {
      const fileOf = (more = '') => `<FileLink title="Job posting for a company with a long name.pdf" src="asset:w7q3k2b6c5n" type="application/pdf" size={52310}${more} />`;
      for (const cellWidth of [120, 70]) {
        await helper.textSet(gridOf(`columns={4} rows={1} cellWidth={${cellWidth}}`, [fileOf(), fileOf(' view="label"'), `${fileOf()} and words`, `see ${fileOf(' view="label"')}`]));
        for (const index of [0, 1, 2, 3]) {
          const [box, inner] = [await cellBox(helper, index), await cell(helper, index).locator('.lv-compact-label, .lv-compact-icon').boundingBox()];
          expect(inner.x >= box.x && inner.x + inner.width <= box.x + box.width && inner.y >= box.y && inner.y + inner.height <= box.y + box.height + 0.6, `cell ${index} of ${cellWidth}: ${Math.round(inner.width)} × ${Math.round(inner.height)} in ${Math.round(box.width)} × ${Math.round(box.height)}`);
        }
        const [box, tile] = [await cellBox(helper, 0), await cell(helper, 0).locator('.lv-compact-icon').boundingBox()];
        expect(near(tile.width, box.width - 10, 1) && near(tile.height, box.height - 10, 1), `the tile is the cell: ${tile.width} × ${tile.height} of ${box.width} × ${box.height}`);
      }
      await helper.textSet(gridOf('columns={3} rows={1}', [fileOf(), 'one']));
      const before = await cell(helper, 0).locator('.lv-compact-icon').boundingBox();
      await cell(helper, 0).hover();
      await cell(helper, 0).locator('[aria-label="Type in the cell"]').click();
      await helper.wait(400);
      const after = await helper.page.locator('.lv-grid-field .lv-compact-icon').boundingBox();
      expect((await helper.page.locator(`${PAPER} .lv-grid`).isVisible()) && near(after.x, before.x, 1.5) && near(after.y, before.y, 1.5) && near(after.width, before.width, 1) && near(after.height, before.height, 1), `in the field: ${JSON.stringify(after)}, before ${JSON.stringify(before)}`);
    },
  },
  {
    id: 'grid-12',
    title: 'what begins a list, a heading or a quote is text in a cell, typed and drawn',
    async run(helper) {
      for (const [typed, shown] of [['- aa **b**', '- aa b'], ['1. one', '1. one'], ['# x', '# x'], ['> q', '> q'], ['- [ ] do', '- [ ] do'], ['--- a', '--- a'], ['import it', 'import it']]) {
        await helper.textSet(gridOf('columns={2} rows={1}', ['one']));
        await press(helper, 1);
        await helper.type(typed);
        const field = helper.page.locator('.lv-grid-field .cm-line');
        expect((await field.innerText()).trim() === shown, `typed ${typed}: drawn ${JSON.stringify(await field.innerText())}`);
        expect((await helper.page.locator('.lv-grid-field :is(.lv-li-mark, .lv-li-line, .lv-quote-line)').count()) === 0, `no mark of a block: ${typed}`);
        await helper.key('Tab');
        await helper.wait(200);
        // (without the button that empties it)
        // (its words, without the buttons of the cell: what it is, in a word, and its cross)
        const left = (await cell(helper, 1).evaluate((el) => { const copy = el.cloneNode(true); copy.querySelector('.lv-grid-tools')?.remove(); return copy.textContent; })).trim();
        expect(left === shown, `left: ${JSON.stringify(left)}`);
      }
    },
  },
  {
    id: 'grid-13',
    title: 'its thing shown another way: a picture as a file and back, a file as its label',
    async run(helper) {
      const choose = async (index, word) => {
        await cell(helper, index).hover();
        await cell(helper, index).locator('[aria-label="How it is shown"]').click();
        await helper.page.locator('.lv-view-menu-item', { hasText: new RegExp(`^${word}`) }).click();
        await helper.wait(300);
      };
      await helper.textSet(gridOf('columns={2} rows={1}', [WIDE]));
      await choose(0, 'File');
      expect(/<li><FileLink title="wide"/.test(await helper.text()) && (await cell(helper, 0).locator('.lv-grid-picture').count()) === 0 && (await cell(helper, 0).locator('.lv-compact-icon').count()) === 1, `a file: ${(await helper.text()).slice(0, 90)}`);
      await choose(0, 'Label');
      expect((await cell(helper, 0).locator('.lv-compact-label').count()) === 1, 'its label');
      await choose(0, 'Picture');
      expect((await helper.text()).includes('<li>![wide](') , `the picture again: ${(await helper.text()).slice(0, 60)}`);
    },
  },
  {
    id: 'grid-14',
    title: 'a cell that is one link and nothing else is its tile, filling the cell, showing the words of the link; a press goes there; with other words beside it, it is a link in a line',
    async run(helper) {
      await helper.page.evaluate(() => { window.cmtOpened = []; window.open = (url) => { window.cmtOpened.push(String(url)); return null; }; });
      await helper.textSet(gridOf('columns={3} rows={1}', ['[the **React** docs](https://react.dev/learn "learn")', 'see [a link](https://example.com) here', '']));
      const [box, tile] = [await cellBox(helper, 0), await cell(helper, 0).locator('.lv-compact-icon').boundingBox()];
      expect(tile && near(tile.width, box.width - 10, 1) && near(tile.height, box.height - 10, 1), `the tile is the cell: ${JSON.stringify(tile)} of ${box.width} × ${box.height}`);
      expect((await cell(helper, 0).locator('.lv-compact-icon-name').innerText()).trim() === 'the React docs' && (await cell(helper, 0).locator('.lv-compact-icon-sub').innerText()).trim() === 'react.dev', `its words, and where it leads: ${await cell(helper, 0).innerText()}`);
      expect((await cell(helper, 1).locator('.lv-compact-icon').count()) === 0 && (await cell(helper, 1).locator('.lv-link').count()) === 1, 'beside other words: a link in a line');
      // a press goes there, and the cell is not opened for typing
      await cell(helper, 0).locator('.lv-compact-icon').click();
      await helper.wait(200);
      expect((await helper.page.evaluate(() => window.cmtOpened.join())) === 'https://react.dev/learn' && (await fieldIndexGet(helper)) === null, `followed: ${await helper.page.evaluate(() => window.cmtOpened.join())}`);
      // typed in by its button: the link as the text it is, its words changed there
      await cell(helper, 0).hover();
      await cell(helper, 0).locator('[aria-label="Type in the cell"]').click();
      await helper.wait(300);
      expect((await fieldIndexGet(helper)) === 0 && (await helper.page.locator('.lv-grid-field .lv-link').count()) === 1 && (await helper.page.locator('.lv-grid-field .lv-compact-icon').count()) === 0, 'the field over it holds the link, as words');
      await helper.key('End');
      await helper.type('!');
      await helper.key('Tab');
      await helper.key('Escape');
      await helper.wait(300);
      expect((await helper.text()).includes('docs!](https://react.dev/learn "learn")</li>') && (await cell(helper, 0).locator('.lv-compact-icon-name').innerText()).trim() === 'the React docs!', `its words changed: ${(await helper.text()).slice(0, 120)}`);
      // only read: the same tile, followed
      await helper.textSet(gridOf('columns={2} rows={1}', ['[Docs](https://react.dev)']));
      await benchSet(helper, 'View');
      await helper.page.evaluate(() => { window.cmtOpened = []; });
      await cell(helper, 0).locator('.lv-compact-icon').click();
      await helper.wait(200);
      expect((await helper.page.evaluate(() => window.cmtOpened.join())) === 'https://react.dev', 'followed where the document is only read');
    },
  },
  {
    id: 'grid-15',
    title: 'a cell that is one MDX block is its tile; a press opens its document in a panel, typed there and written into the cell in one line; made by /mdx; only read: read',
    async run(helper) {
      const blockOf = (title, text) => `<MdxBlock title="${title}" text={${JSON.stringify(text)}} />`;
      const panel = helper.page.locator('.lv-compact-panel');
      await helper.textSet(gridOf('columns={3} rows={1}', [blockOf('Notes', '## Inner\n\n- one\n- a `</li></Grid>` in it'), 'words', '']));
      const [box, tile] = [await cellBox(helper, 0), await cell(helper, 0).locator('.lv-compact-icon').boundingBox()];
      expect(tile && near(tile.width, box.width - 10, 1) && near(tile.height, box.height - 10, 1), `the tile is the cell: ${JSON.stringify(tile)}`);
      expect((await cell(helper, 0).locator('.lv-compact-icon-name').innerText()).trim() === 'Notes' && (await cell(helper, 0).locator('.lv-compact-icon-sub').innerText()).trim() === '3 lines', `its title, its lines: ${await cell(helper, 0).innerText()}`);
      const gridBefore = await helper.page.locator(`${PAPER} .lv-grid`).boundingBox();
      await cell(helper, 0).locator('.lv-compact-icon').click();
      await helper.wait(400);
      const drawn = async () => (await panel.locator('.cm-content').innerText().catch(() => 'none')).replace(/\s+/g, ' ').trim();
      expect((await panel.count()) === 1 && (await drawn()) === 'Inner one a </li></Grid> in it' && (await panel.locator('.lv-code-inline').innerText()).trim() === '</li></Grid>', `the document in a panel, read as a document: ${await drawn()}`);
      const gridOpen = await helper.page.locator(`${PAPER} .lv-grid`).boundingBox();
      expect(near(gridOpen.height, gridBefore.height, 0.6) && near(gridOpen.y, gridBefore.y, 0.6) && (await fieldIndexGet(helper)) === null, 'nothing moves, and the cell is not opened for typing');
      // typed in the panel: a list goes on, a heading is made; all of it stays in the cell, in one line
      const one = await panel.locator('.cm-content').getByText('one', { exact: true }).boundingBox();
      await helper.click(one.x + one.width - 1, one.y + one.height / 2);
      await helper.key('End');
      await helper.key('Enter');
      await helper.type('two');
      await helper.wait(300);
      const text = await helper.text();
      expect(text.split('\n')[0].includes('- one\\n- two\\n- a `</li></Grid>` in it') && text.split('\n').length === 4 && text.endsWith('</Grid>\n\nafter\n'), `written in one line: ${text.slice(0, 200)}`);
      expect((await panel.count()) === 1 && (await panel.locator('li, .lv-li, .cm-line').filter({ hasText: 'two' }).count()) > 0, 'the panel stays open while it is typed in');
      expect((await cell(helper, 0).locator('.lv-compact-icon-sub').innerText()).trim() === '4 lines', 'its tile says so');
      // its title, typed where it stands
      const nameField = wordsField(helper.page, '.lv-compact-panel .lv-label-input.is-name');
      await nameField.fill('Renamed');
      await nameField.press('Enter');
      await helper.wait(200);
      expect((await helper.text()).includes('<li><MdxBlock title="Renamed" text={"## Inner') && (await cell(helper, 0).locator('.lv-compact-icon-name').innerText()).trim() === 'Renamed', `its title: ${(await helper.text()).slice(0, 80)}`);
      // Escape in its document closes the panel
      await helper.click(one.x + one.width - 1, one.y + one.height / 2);
      await helper.key('Escape');
      await helper.wait(300);
      expect((await panel.count()) === 0, 'Escape closes the panel');
      // /mdx in a cell: a block in it, its panel open, the caret in it
      await press(helper, 2);
      await helper.wait(200);
      await helper.type('/mdx');
      await helper.wait(300);
      await helper.key('Enter');
      await helper.wait(600);
      await helper.type('made here');
      await helper.wait(300);
      expect(/<li><MdxBlock text="made here" \/>\s*<\/li><\/Grid>/.test(await helper.text()) && (await panel.count()) === 1, `made by /mdx and typed in: ${(await helper.text()).slice(-120)}`);
      // Escape closes its panel, Escape again leaves the cell: the document typed stays
      await helper.key('Escape');
      await helper.wait(250);
      await helper.key('Escape');
      await helper.wait(350);
      expect((await panel.count()) === 0 && (await fieldIndexGet(helper)) === null && /<li><MdxBlock text="made here" \/>\s*<\/li><\/Grid>/.test(await helper.text()) && (await cell(helper, 2).locator('.lv-compact-icon-sub').innerText()).trim() === '1 line', `left by Escape twice, the document kept: ${(await helper.text()).slice(-90)}`);
      // only read: the tile, its document read in the panel
      await helper.textSet(gridOf('columns={2} rows={1}', [blockOf('Notes', '## Inner\n\nwords')]));
      await benchSet(helper, 'View');
      await cell(helper, 0).locator('.lv-compact-icon').click();
      await helper.wait(400);
      expect((await drawn()) === 'Inner words' && (await panel.locator('[contenteditable="true"]').count()) === 0 && (await panel.locator('.lv-label-input').count()) === 0, `only read: ${await drawn()}`);
    },
  },
  {
    id: 'grid-16',
    title: 'an empty cell offers a folder of the computer where the host takes one whole: chosen, it is on its way in the cell, then what the host wrote for it is the cell, one thing; refused, why is said a moment and the cell stays empty; no host that takes folders: no button',
    async run(helper) {
      await helper.textSet(gridOf('columns={2} rows={1}', ['words', '']));
      const plain = await modeListOpen(helper, 1);
      expect(plain.some((one) => one[0] === 'File') && !plain.some((one) => one[0] === 'Folder'), `no host that takes folders: files alone are chosen: ${JSON.stringify(plain)}`);
      await helper.key('Escape');
      await hostBenchOpen(helper);
      await helper.textSet(gridOf('columns={2} rows={1}', ['words', '']));
      await folderChoose(helper, 1, await folderMake('Trip'));
      await helper.wait(60);
      expect((await cell(helper, 1).locator('[aria-busy="true"]').count()) === 1 && (await cell(helper, 1).innerText()).includes('Trip'), `on its way in the cell: ${await cell(helper, 1).innerText()}`);
      await textUntil(helper, 'the folder Trip');
      expect((await helper.text()).startsWith('<Grid columns={2} rows={1}><li>words</li><li>**the folder Trip: day 1/walk.md, plan.txt**</li></Grid>'), `one thing in the cell, every file by its way: ${(await helper.text()).slice(0, 140)}`);
      // refused: said in the cell a moment, nothing written
      const before = gridOf('columns={2} rows={1}', ['words', '']);
      await helper.textSet(before);
      await folderChoose(helper, 1, await folderMake('refuse this'));
      await helper.page.waitForFunction((paper) => /takes no folder/.test(document.querySelector(`${paper} .lv-grid > [data-index="1"]`)?.textContent ?? ''), PAPER, { timeout: 4000 });
      expect((await helper.text()) === before, `nothing written: ${(await helper.text()).slice(0, 80)}`);
    },
  },
  {
    id: 'grid-17',
    title: 'a button of a feature that is a choice among a few: its list opens under it, the one it is at marked, one that cannot be chosen greyed and saying why; the one chosen is what the feature writes into the cell',
    async run(helper) {
      await hostBenchOpen(helper);
      await helper.textSet(gridOf('columns={2} rows={1}', ['[Docs](https://react.dev)', 'words']));
      const listOpen = async () => {
        await cell(helper, 0).hover();
        await cell(helper, 0).locator('[aria-label="How its words are written"]').click();
        await helper.page.waitForSelector('.lv-view-menu-item');
        return helper.page.locator('.lv-view-menu-item').evaluateAll((list) => list.map((el) => [el.querySelector('.lv-view-menu-label').textContent, el.getAttribute('aria-checked'), el.getAttribute('aria-disabled'), el.title]));
      };
      const list = await listOpen();
      expect(JSON.stringify(list) === JSON.stringify([['As typed', 'true', null, ''], ['In capitals', 'false', null, ''], ['Mirrored', 'false', 'true', 'Nobody reads that.']]), `its list: ${JSON.stringify(list)}`);
      // one that cannot be chosen: nothing happens, the list stays
      await helper.page.locator('.lv-view-menu-item', { hasText: 'Mirrored' }).click({ force: true });
      await helper.wait(200);
      expect((await helper.page.locator('.lv-view-menu-item').count()) === 3 && (await helper.text()).includes('[Docs](https://react.dev)'), 'one that cannot be chosen is not');
      await helper.page.locator('.lv-view-menu-item', { hasText: 'In capitals' }).click();
      await textUntil(helper, 'DOCS');
      expect((await helper.text()).startsWith('<Grid columns={2} rows={1}><li>[DOCS](https://react.dev)</li><li>words</li></Grid>') && (await helper.page.locator('.lv-view-menu-item').count()) === 0, `written by the feature: ${(await helper.text()).slice(0, 90)}`);
      expect((await listOpen()).map((one) => one[1]).join() === 'false,true,false', 'the one it is at is read from the text');
      await helper.key('Escape');
      // a cell that is no link has no such button
      await cell(helper, 1).hover();
      expect((await cell(helper, 1).locator('[aria-label="How its words are written"]').count()) === 0, 'not offered on words');
    },
  },
  {
    id: 'grid-18',
    title: 'a file the host keeps, alone in a cell, pressed: the host shows it its own way where it says so, and no panel opens under the cell; one it does not show itself opens the panel, as anywhere',
    async run(helper) {
      await helper.textSet(gridOf('columns={2} rows={1}', ['<FileLink title="Report.pdf" src="asset:hosted-box-report.pdf" />', '<FileLink title="Other.pdf" src="asset:hosted-other.pdf" />']));
      await helper.page.evaluate(() => { delete document.body.dataset.hostBoxOpen; });
      await cell(helper, 0).locator('.lv-compact-icon').click();
      await helper.wait(300);
      expect((await helper.page.evaluate(() => document.body.dataset.hostBoxOpen)) === 'asset:hosted-box-report.pdf' && (await helper.page.locator('.lv-compact-panel').count()) === 0, `shown by the host, no panel: ${await helper.page.evaluate(() => document.body.dataset.hostBoxOpen)}`);
      await helper.page.evaluate(() => { delete document.body.dataset.hostBoxOpen; });
      await cell(helper, 1).locator('.lv-compact-icon').click();
      await helper.wait(300);
      expect((await helper.page.evaluate(() => document.body.dataset.hostBoxOpen)) === undefined && (await helper.page.locator('.lv-compact-panel').count()) === 1, 'one the host does not show itself: the panel');
      await helper.key('Escape');
      // in a line of text the same file opens its panel: the host is asked only where the file has a box to itself
      await helper.textSet('see <FileLink title="Report.pdf" src="asset:hosted-box-report.pdf" view="icon" /> here\n');
      await helper.page.evaluate(() => { delete document.body.dataset.hostBoxOpen; });
      await helper.page.locator(`${PAPER} .lv-compact-icon`).first().click();
      await helper.wait(300);
      expect((await helper.page.evaluate(() => document.body.dataset.hostBoxOpen)) === undefined && (await helper.page.locator('.lv-compact-panel').count()) === 1, 'in a line: the panel');
    },
  },
  {
    id: 'grid-19',
    title: 'every cell says what it is, in a word at its top right, and opens the list of what a cell may hold: an empty one is made one of them by choosing it; a filled one has its own marked, the others greyed saying why, and Empty takes out what it holds',
    async run(helper) {
      await helper.textSet(gridOf('columns={3} rows={2}', ['', 'words', '[Docs](https://react.dev)', '<FileLink title="Report.pdf" src="asset:hosted-other.pdf" />', WIDE]));
      const wordOf = async (index) => { await cell(helper, index).hover(); return (await cell(helper, index).locator('.lv-grid-mode').innerText()).trim(); };
      expect([await wordOf(0), await wordOf(1), await wordOf(2), await wordOf(3), await wordOf(4)].join() === 'Empty,Text,Link,File,Picture', `each cell says what it is: ${[await wordOf(0), await wordOf(1), await wordOf(2), await wordOf(3), await wordOf(4)].join()}`);
      // an empty cell: every mode is offered, each with a line on it; Empty is the one it is
      const empty = await modeListOpen(helper, 0);
      expect(empty.map((one) => one[0]).join() === 'Text,Picture,File,Link,Document,Empty' && empty.at(-1)[1] === 'true' && empty.every((one) => one[2] === null), `the list of an empty cell: ${JSON.stringify(empty)}`);
      expect((await helper.page.locator('.lv-view-menu-description').count()) === empty.length, 'each says what it is');
      // Text: the cell is typed in
      await helper.page.locator('.lv-view-menu-item', { hasText: /^Text/ }).click();
      await helper.wait(300);
      expect((await fieldIndexGet(helper)) === 0, 'Text: its field is open');
      await helper.type('typed');
      await helper.key('Tab');
      await helper.key('Escape');
      await helper.wait(300);
      expect((await helper.text()).startsWith('<Grid columns={3} rows={2}><li>typed</li>') && (await wordOf(0)) === 'Text', `typed, and a cell of text now: ${(await helper.text()).slice(0, 60)}`);
      // a filled cell: its own marked, the others greyed, saying why; Empty empties it
      const filled = await modeListOpen(helper, 3);
      expect(filled.find((one) => one[0] === 'File')[1] === 'true' && filled.filter((one) => !['File', 'Empty'].includes(one[0])).every((one) => one[2] === 'true'), `the list of a cell that holds a file: ${JSON.stringify(filled)}`);
      expect((await helper.page.locator('.lv-view-menu-item', { hasText: /^Text/ }).getAttribute('title')) === 'The cell holds a file: empty it first.', 'why another is not chosen');
      await helper.page.locator('.lv-view-menu-item', { hasText: /^Empty/ }).click();
      await helper.wait(300);
      expect(!(await helper.text()).includes('Report.pdf') && (await wordOf(3)) === 'Empty', 'Empty takes out what it holds');
      // Document: the block is written, the cell is its tile
      await modeListOpen(helper, 3);
      await helper.page.locator('.lv-view-menu-item', { hasText: /^Document/ }).click();
      await helper.wait(400);
      expect((await helper.text()).includes('<MdxBlock title="Document"') && (await wordOf(3)) === 'Document', `a document in the cell: ${(await helper.text()).slice(0, 200)}`);
      // Link: the cell is typed in, the marks of a link there (this config has nothing that lists links)
      await helper.textSet(gridOf('columns={2} rows={1}', ['', '']));
      await modeListOpen(helper, 0);
      await helper.page.locator('.lv-view-menu-item', { hasText: /^Link/ }).click();
      await helper.wait(400);
      expect((await fieldIndexGet(helper)) === 0 && (await helper.text()).includes('<li>[words](https://)</li>'), `Link: typed for the person: ${(await helper.text()).slice(0, 80)}`);
      await helper.key('Escape');
      // only read: no word, no list
      await benchSet(helper, 'View');
      await cell(helper, 0).hover();
      expect((await helper.page.locator(`${PAPER} .lv-grid-mode`).count()) === 0, 'only read: nothing offered');
    },
  },
];
