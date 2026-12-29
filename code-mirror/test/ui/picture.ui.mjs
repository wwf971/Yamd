// The rules of pictures (code-mirror/doc/behavior/picture.md): what is drawn where while its
// source is typed, where its bar stands. What is read and written: test/behavior/picture.test.js
import { filesGive } from './grid.ui.mjs';
import { benchSet, caretSeen, expect } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const svgOf = (width, height) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#8ab"/></svg>`)}`;
const SMALL = svgOf(800, 400);

const pictureBox = (helper) => helper.box('.lv-picture-frame img');

// the pointer on the picture, near its bottom right corner (the bar stands at its top)
async function pictureHover(helper) {
  const box = await pictureBox(helper);
  expect(box, 'a picture drawn');
  await helper.page.mouse.move(box.left + box.width - 6, box.top + box.height - 6);
  await helper.wait(200);
}

async function sourceOpen(helper) {
  await pictureHover(helper);
  const button = helper.page.locator(`${PAPER} .lv-picture-bar .lv-comp-bar-button`, { hasText: 'Source' }).first();
  expect(await button.count() === 1, 'a Source button in its bar');
  await button.dispatchEvent('mousedown', { button: 0 });
  await helper.wait(350);
}

const field = (helper) => helper.page.locator('.lv-source-field-input');
const same = (a, b) => Math.abs(a - b) < 0.6;

export const checkList = [
  {
    id: 'picture-1',
    title: 'Source: its Markdown in a field under it; the picture stays where it was, nothing moves',
    async run(helper) {
      await helper.textSet(`- item\n- ![a field|240](${SMALL})\n\nafter\n`);
      await helper.wait(400);
      const before = await pictureBox(helper);
      const rowBefore = await helper.rowList();
      await sourceOpen(helper);
      const after = await pictureBox(helper);
      expect(after && same(after.left, before.left) && same(after.top, before.top) && same(after.width, before.width) && same(after.height, before.height), 'the picture where it was, as large');
      const rowAfter = await helper.rowList();
      expect(JSON.stringify(rowAfter.map((row) => Math.round(row.top))) === JSON.stringify(rowBefore.map((row) => Math.round(row.top))), 'no row moved');
      expect(!rowAfter.some((row) => row.text.includes('![a field')), 'its text does not take its place');
      expect(await field(helper).count() === 1, 'a field');
      expect((await field(helper).inputValue()).startsWith('![a field|240]('), 'its Markdown in it');
      const focused = await helper.page.evaluate(() => document.activeElement?.className ?? '');
      expect(focused.includes('lv-source-field-input'), 'the caret in the field');
      const fieldBox = await field(helper).boundingBox();
      expect(fieldBox.y >= after.bottom, 'the field under the picture');
    },
  },
  {
    id: 'picture-2',
    title: 'typed in its field: the picture drawn from what is typed, the text not changed yet',
    async run(helper) {
      await helper.textSet(`![a field|240](${SMALL})\n`);
      await helper.wait(400);
      await sourceOpen(helper);
      const value = await field(helper).inputValue();
      await field(helper).fill(value.replace('|240', '|360'));
      await helper.wait(300);
      const box = await pictureBox(helper);
      expect(box && Math.round(box.width) === 360, `drawn 360 px wide: ${box && box.width}`);
      expect((await helper.text()).includes('|240'), 'the text as it was');
      // text that is no picture yet: the picture as it was last
      await field(helper).fill(value.replace('|240', '|300').replace(/\)$/, ''));
      await helper.wait(300);
      const kept = await pictureBox(helper);
      expect(kept && Math.round(kept.width) === 360, 'a picture still drawn while the text is none');
    },
  },
  {
    id: 'picture-3',
    title: 'Enter writes what was typed, Escape drops it',
    async run(helper) {
      await helper.textSet(`see ![a field|240](${SMALL}) here\n`);
      await helper.wait(400);
      await sourceOpen(helper);
      const value = await field(helper).inputValue();
      await field(helper).fill(value.replace('|240', '|300'));
      await field(helper).press('Escape');
      await helper.wait(300);
      expect(await field(helper).count() === 0, 'Escape: the field gone');
      expect((await helper.text()).includes('|240'), 'Escape: the text as it was');
      expect(Math.round((await pictureBox(helper)).width) === 240, 'Escape: the picture as it was');
      await sourceOpen(helper);
      await field(helper).fill(value.replace('|240', '|300'));
      await field(helper).press('Enter');
      await helper.wait(300);
      const text = await helper.text();
      expect(text.startsWith('see ![a field|300](') && text.endsWith(') here\n'), `Enter: written in its place: ${text.slice(0, 30)}`);
      expect(Math.round((await pictureBox(helper)).width) === 300, 'Enter: drawn from it');
    },
  },
  {
    id: 'picture-4',
    title: 'a picture narrower than its bar: the bar above it, on one row, covering none of it',
    async run(helper) {
      await helper.textSet(`text\n\n![a field|240](${SMALL})\n`);
      await helper.wait(400);
      await pictureHover(helper);
      const picture = await pictureBox(helper);
      const bar = await helper.box('.lv-picture-bar');
      expect(bar && bar.bottom <= picture.top + 1, `the bar above the picture: bar bottom ${bar && Math.round(bar.bottom)}, picture top ${Math.round(picture.top)}`);
      expect(bar.height < 30, `one row: ${Math.round(bar.height)} px`);
    },
  },
  {
    id: 'picture-5',
    title: 'a picture as wide as its line, a space after it: no empty row under it, in a block too; typed after it, the space is there',
    async run(helper) {
      const { page } = helper;
      const wide = `![p](${svgOf(2400, 900)}) `;
      for (const [text, root] of [[`- ${wide}\n- after\n`, ''], [`- \`\`\`mdx doc title=T\n  - ${wide}\n  - after\n  \`\`\`\n`, '.lv-mdx-doc ']]) {
        await helper.textSet(text);
        await page.waitForFunction(() => document.querySelector('.cmt-paper:not(.cmt-paper-source) .lv-picture-frame img')?.naturalWidth > 0);
        await helper.wait(80);
        const heights = () => page.evaluate((sel) => {
          const frame = document.querySelector(`.cmt-paper:not(.cmt-paper-source) ${sel}.lv-picture-frame`);
          return { line: frame.closest('.cm-line').getBoundingClientRect().height, picture: frame.getBoundingClientRect().height };
        }, root);
        const { line, picture } = await heights();
        expect(Math.abs(line - picture) < 4, `the line ${line}, the picture ${picture}`);
        // the caret after the space, as a paste leaves it: seen, and typed on
        await page.evaluate((sel) => {
          const el = document.querySelector(`.cmt-paper:not(.cmt-paper-source) ${sel}.lv-picture-frame`).closest('.cm-content');
          const { view } = el.cmTile ?? el.cmView;
          view.focus();
          view.dispatch({ selection: { anchor: view.state.doc.toString().indexOf(') \n') + 2 } });
        }, root);
        await helper.wait(60);
        const seen = await caretSeen(page);
        expect(seen?.shown === 1, `the caret after it: ${JSON.stringify(seen)}`);
        await helper.type('x');
        expect((await helper.text()).includes(') x\n'), `typed after the space: ${(await helper.text()).slice(-40)}`);
      }
    },
  },
  {
    id: 'picture-6',
    title: '/image: a place for an image in the line; the one pasted next goes into it, under its name; text typed instead goes on after it',
    async run(helper) {
      await helper.textSet('see \n');
      await helper.caretAt('see ', 4);
      await helper.type('/image');
      await helper.key('Enter');
      expect((await helper.text()) === 'see ![]()\n', `the text: ${await helper.text()}`);
      const holder = await helper.box('.lv-picture-holder');
      expect(holder && holder.width >= 200 && holder.height >= 120 && /Paste or drop an image/.test(holder.text), `its place: ${JSON.stringify(holder)}`);
      await filesGive(helper, [{ name: 'shot.png', width: 600, height: 300 }]);
      await helper.page.locator(`${PAPER} .lv-picture img.is-on-way`).waitFor({ timeout: 2000 });
      expect((await helper.text()) === 'see ![]()\n', 'nothing written yet');
      await helper.page.waitForFunction(() => /^see !\[shot\.png\]\(asset:given-\d+\)\n$/.test(window.cmtView.state.doc.toString()), null, { timeout: 6000 });
      await helper.type(' more');
      expect(/^see !\[shot\.png\]\(asset:given-\d+\) more\n$/.test(await helper.text()), `the caret after it: ${await helper.text()}`);
    },
  },
  {
    id: 'picture-7',
    title: 'an image chosen for the place, or dropped on it: how it is displayed stays; what is no image is refused there, saying why',
    async run(helper) {
      await helper.textSet('- one\n- ![a field|center|300]()\n- last\n');
      const holder = helper.page.locator(`${PAPER} .lv-picture-holder`);
      const before = await holder.boundingBox();
      expect(Math.abs(before.width - 300) < 1, `as wide as it says: ${before.width}`);
      const chooser = helper.page.waitForEvent('filechooser', { timeout: 4000 });
      await holder.locator('[role="button"]').click();
      await (await chooser).setFiles({ name: 'words.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
      await helper.page.locator(`${PAPER} .lv-picture-pending-message`, { hasText: 'is no image' }).waitFor({ timeout: 3000 });
      expect((await helper.text()) === '- one\n- ![a field|center|300]()\n- last\n', 'nothing written');
      await filesGive(helper, [{ name: 'shot.png', width: 600, height: 300 }], { x: before.x + 20, y: before.y + 20 });
      await helper.page.waitForFunction(() => /- !\[a field\|center\|300\]\(asset:given-\d+\)\n- last/.test(window.cmtView.state.doc.toString()), null, { timeout: 6000 });
    },
  },
  {
    id: 'picture-8',
    title: 'Empty, in its bar: the image is taken out, its place stays as large, for another one; undo brings it back',
    async run(helper) {
      const text = `![a field|right|240](${SMALL})\n`;
      await helper.textSet(text);
      await helper.wait(300);
      await pictureHover(helper);
      await helper.page.locator(`${PAPER} .lv-picture-bar .lv-comp-bar-button`, { hasText: 'Empty' }).dispatchEvent('mousedown', { button: 0 });
      await helper.wait(250);
      expect((await helper.text()) === '![a field|right|240]()\n', `the text: ${await helper.text()}`);
      const holder = await helper.box('.lv-picture-holder');
      expect(holder && same(holder.width, 240), 'its place');
      expect((await helper.page.locator(`${PAPER} .lv-picture-bar .lv-comp-bar-button`, { hasText: 'Empty' }).count()) === 0, 'nothing more to take out');
      await helper.key('ControlOrMeta+z');
      expect((await helper.text()) === text, 'undone');
    },
  },
  {
    id: 'picture-9',
    title: 'an image that is not found: its place stays, with its name, and takes another; only read: it says so and offers nothing',
    async run(helper) {
      await helper.textSet('![gone|300](asset:missing)\n');
      const holder = helper.page.locator(`${PAPER} .lv-picture-holder`);
      await holder.waitFor({ timeout: 3000 });
      expect(/gone \(not found\)/.test(await holder.innerText()), `says: ${await holder.innerText()}`);
      const box = await holder.boundingBox();
      await filesGive(helper, [{ name: 'shot.png', width: 600, height: 300 }], { x: box.x + 20, y: box.y + 20 });
      await helper.page.waitForFunction(() => /^!\[gone\|300\]\(asset:given-\d+\)\n$/.test(window.cmtView.state.doc.toString()), null, { timeout: 6000 });
      await helper.textSet('![]()\n');
      await benchSet(helper, 'View');
      expect((await holder.innerText()).trim() === 'No image' && (await holder.locator('[role="button"]').count()) === 0, 'only read');
    },
  },
];
