// The browser checks of MDX blocks (code-mirror/doc/behavior/mdx-doc.md).
import { benchSet, caretSeen, expect, near, wordsField } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const BLOCK = `${PAPER} .lv-mdx-doc`;
const INNER = `${BLOCK} .lv-mdx-doc-editor > .lv-editor > .cm-editor .cm-content`;
const TEXT = 'before\n\n```mdx doc title="Notes"\n## Inner\n\n- one\n- **two**\n```\n\nafter\n';
const innerPress = async (helper, word) => {
  const box = await helper.page.locator(INNER).getByText(word, { exact: true }).first().boundingBox();
  expect(box, `"${word}" in the block`);
  await helper.click(box.x + box.width - 1, box.y + box.height / 2);
};
// where a box stands, without what it says
const placeOf = ({ left, top, width, height }) => ({ left, top, width, height });
const focusIn = (helper) => helper.page.evaluate((sel) => document.querySelector(sel)?.contains(document.activeElement) ?? false, BLOCK);

export const checkList = [
  {
    id: 'mdx-doc-1',
    title: 'drawn as a document in a frame: its heading, its list, its title; no fence shown',
    async run(helper) {
      await helper.textSet(TEXT);
      const box = await helper.box('.lv-mdx-doc');
      expect(box && box.text.includes('Notes') && box.text.includes('Inner') && !box.text.includes('```') && !box.text.includes('**'), `drawn: ${box?.text}`);
      expect((await helper.page.locator(`${BLOCK} .lv-li-mark`).count()) === 2 && (await helper.page.locator(`${BLOCK} .lv-h2`).count()) === 1, 'a list and a heading of its own');
    },
  },
  {
    id: 'mdx-doc-2',
    title: 'typed where it stands, as any document: Enter makes the next item, styles and the slash menu work; written into the block as it is typed',
    async run(helper) {
      await helper.textSet(TEXT);
      await innerPress(helper, 'two');
      expect(await focusIn(helper), 'the caret in it');
      await helper.key('End');
      await helper.key('Enter');
      await helper.type('three /kv');
      await helper.page.waitForSelector('.lv-slash-item');
      await helper.key('Enter');
      await helper.page.waitForSelector('.lv-line-field .cm-content');
      await helper.type('k');
      await helper.key('Escape');
      expect((await helper.text()).includes('- **two**\n- three <KeyValue>') && (await helper.text()).endsWith('</KeyValue> \n```\n\nafter\n'), `the text: ${await helper.text()}`);
    },
  },
  {
    id: 'mdx-doc-3',
    title: 'whatever is typed in it stays in it: a code block, half a tag, its own fence',
    async run(helper) {
      await helper.textSet('```mdx doc\nx\n```\n\nafter\n');
      await innerPress(helper, 'x');
      await helper.page.keyboard.insertText('\n\n```js\nconst a = 1;\n```\n\n<UrlLink title="half');
      await helper.wait(250);
      const text = await helper.text();
      expect(text.startsWith('````mdx doc\n') && text.endsWith('half\n````\n\nafter\n'), `a longer fence around it: ${text}`);
      expect((await helper.page.locator(BLOCK).count()) === 1 && (await helper.rowList()).some((row) => row.text === 'after'), 'one block still, what follows apart from it');
    },
  },
  {
    id: 'mdx-doc-4',
    title: 'the keys that leave it: Escape and Down past its end go after it, Up past its start before it',
    async run(helper) {
      await helper.textSet(TEXT);
      const after = TEXT.indexOf('```\n\nafter') + 3;
      const before = TEXT.indexOf('```mdx');
      await innerPress(helper, 'two');
      await helper.key('Escape');
      expect((await helper.caret()).head === after && !(await focusIn(helper)), `Escape: ${(await helper.caret()).head}, after it is ${after}`);
      await innerPress(helper, 'two');
      await helper.key('End');
      await helper.key('ArrowDown');
      expect((await helper.caret()).head === after && !(await focusIn(helper)), 'Down: after it');
      await innerPress(helper, 'Inner');
      await helper.key('Home');
      await helper.key('ArrowUp');
      expect((await helper.caret()).head === before && !(await focusIn(helper)), `Up: ${(await helper.caret()).head}, before it is ${before}`);
    },
  },
  {
    id: 'mdx-doc-5',
    title: '/mdx puts one at the caret, the caret in it, in Markdown documents too; in an item it is the item\'s',
    async run(helper) {
      await helper.textSet('- an item\n');
      await helper.caretAt('an item', 7);
      await helper.type(' /mdx');
      await helper.key('Enter');
      await helper.page.waitForFunction((sel) => document.querySelector(sel)?.contains(document.activeElement), BLOCK, { timeout: 4000 });
      await helper.type('- inside');
      await helper.wait(100);
      expect(/^- an item ?\n {2}```mdx doc\n {2}- inside\n {2}```\n/.test(await helper.text()), `the text: ${JSON.stringify(await helper.text())}`);
      await benchSet(helper, 'Markdown');
      await helper.textSet('x\n');
      await helper.caretAt('x', 1);
      await helper.type(' /mdx');
      await helper.page.waitForSelector('.lv-slash-item');
      expect((await helper.page.locator('.lv-slash-item-name').allTextContents()).includes('/mdx'), 'offered in Markdown');
    },
  },
  {
    id: 'mdx-doc-6',
    title: 'in one step it goes whole; a code block of mdx without the word "doc" stays a code block',
    async run(helper) {
      await helper.textSet(TEXT);
      const box = await helper.box('.lv-mdx-doc');
      await helper.click(box.right + 8, (box.top + box.bottom) / 2);
      await helper.key('Backspace');
      expect((await helper.text()) === 'before\n\nafter\n', `taken away: ${JSON.stringify(await helper.text())}`);
      await helper.textSet('```mdx\n# code\n```\n');
      expect((await helper.page.locator(BLOCK).count()) === 0 && (await helper.page.locator(`${PAPER} .lv-code-line`).count()) > 0, 'a code block');
    },
  },
  {
    id: 'mdx-doc-7',
    title: 'shown as a label: its title in a panel, typed there, the document in it; only read: nothing typed',
    async run(helper) {
      await helper.textSet('```mdx doc title="Notes" view=label\nwords\n```\n\nafter\n');
      const chip = await helper.box('.lv-compact-label');
      expect(chip?.text === 'Notes', `the label: ${chip?.text}`);
      await helper.click(chip.left + 20, (chip.top + chip.bottom) / 2);
      const words = await helper.page.locator('.lv-compact-panel .cm-content').getByText('words').boundingBox();
      await helper.click(words.x + words.width - 1, words.y + words.height / 2);
      await helper.key('End');
      await helper.type('!');
      expect((await helper.text()).includes('view=label\nwords!\n```'), `typed in the panel: ${await helper.text()}`);
      await wordsField(helper.page, '.lv-compact-panel .lv-label-input.is-name').fill('Renamed');
      await wordsField(helper.page, '.lv-compact-panel .lv-label-input.is-name').press('Enter');
      await helper.wait(120);
      expect((await helper.text()).startsWith('```mdx doc title=Renamed view=label\n'), `its title: ${await helper.text()}`);
      await helper.textSet(TEXT);
      await benchSet(helper, 'View');
      expect((await helper.page.locator(`${BLOCK} [contenteditable="true"]`).count()) === 0 && (await helper.box('.lv-mdx-doc')).text.includes('Inner'), 'only read');
    },
  },
  {
    id: 'mdx-doc-8',
    title: 'a file dropped on it goes into it; a label in it is dragged in it',
    async run(helper) {
      await helper.textSet('```mdx doc\none two\n```\n\nafter\n');
      const at = await helper.page.locator(INNER).getByText('one two').boundingBox();
      await helper.page.evaluate(([x, y]) => {
        const data = new DataTransfer();
        data.items.add(new File(['x'], 'g.txt', { type: 'text/plain' }));
        const common = { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: data };
        const target = document.elementFromPoint(x, y);
        target.dispatchEvent(new DragEvent('dragover', common));
        target.dispatchEvent(new DragEvent('drop', common));
      }, [at.x + at.width - 1, at.y + at.height / 2]);
      await helper.page.waitForFunction(() => /```mdx doc\none two ?<FileLink title="g\.txt"[^>]*\/> ?\n```\n\nafter\n$/.test(window.cmtView.state.doc.toString()), null, { timeout: 6000 });
      const chip = await helper.page.locator(`${BLOCK} .lv-compact-label`).boundingBox();
      const one = await helper.page.locator(INNER).getByText('one two').boundingBox();
      await helper.drag({ x: chip.x + 20, y: chip.y + chip.height / 2 }, { x: one.x + 1, y: one.y + one.height / 2 });
      expect(/```mdx doc\n<FileLink title="g\.txt"[^>]*\/> one two/.test(await helper.text()), `dragged in it: ${await helper.text()}`);
    },
  },
  {
    id: 'mdx-doc-9',
    title: 'its title is typed where it stands: Enter or leaving it gives it, Escape drops it, nothing moves; only read: no field',
    async run(helper) {
      await helper.textSet(TEXT);
      const field = wordsField(helper.page, `${BLOCK} .lv-mdx-doc-title .lv-label-input`);
      // (its editor stands over its text while it is typed: a row more in the page, at its place)
      const boxRead = async () => JSON.stringify([placeOf(await helper.box('.lv-mdx-doc-title')), (await helper.rowList()).filter((row) => row.className !== 'cm-line').map((row) => Math.round(row.top))]);
      const start = await boxRead();
      await field.click();
      expect((await boxRead()) === start, 'nothing moves when it is pressed');
      await helper.key('End');
      await helper.type(' 会議の "x" `y`');
      expect((await helper.text()) === TEXT, 'nothing written while it is typed');
      await helper.key('Enter');
      expect((await helper.text()) === TEXT.replace('title="Notes"', 'title="Notes 会議の \'x\' \'y\'"'), `given by Enter: ${await helper.text()}`);
      expect((await helper.page.locator(`${BLOCK} .lv-mdx-doc-title .lv-lang`).count()) === 1, 'shown in the fonts of its languages');
      const text = await helper.text();
      await field.fill('dropped');
      await helper.key('Escape');
      expect((await helper.text()) === text && (await field.value()).startsWith('Notes'), `Escape drops it: ${await helper.text()}`);
      await field.fill('Left');
      await innerPress(helper, 'one');
      expect((await helper.text()) === TEXT.replace('title="Notes"', 'title=Left'), `leaving it gives it: ${await helper.text()}`);
      await benchSet(helper, 'View');
      expect((await field.count()) === 0 && (await helper.box('.lv-mdx-doc-title')).text === 'Left', 'only read: no field');
    },
  },
  {
    id: 'mdx-doc-10',
    title: 'beside a bullet it is typed in as anywhere: the caret stays in it at every letter, and a word composed by an input method arrives whole',
    async run(helper) {
      await helper.textSet('- first\n- ```mdx doc title=a\n  - bbb\n  ```\n- last\n');
      await innerPress(helper, 'bbb');
      await helper.key('End');
      await helper.type(' one two');
      await helper.key('Enter');
      await helper.type('next ');
      expect((await helper.text()) === '- first\n- ```mdx doc title=a\n  - bbb one two\n  - next \n  ```\n- last\n' && (await focusIn(helper)), `typed: ${await helper.text()}`);
      const client = await helper.page.context().newCDPSession(helper.page);
      for (const text of ['c', 'ce', '测', '测s', '测试']) {
        await client.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
        await helper.page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
      }
      await client.send('Input.insertText', { text: '测试' });
      await helper.wait(120);
      await helper.type('!');
      expect((await helper.text()).includes('  - next 测试!\n  ```\n- last\n') && (await focusIn(helper)), `composed: ${await helper.text()}`);
    },
  },
  {
    id: 'mdx-doc-11',
    title: 'its title on a line of its own, a rule under it; title and text at the same small distance from the edge; the grip over the edge, reached without being lost; a bullet beside it at its first line',
    async run(helper) {
      const rectOf = (selector, index = 0) => helper.page.locator(`${PAPER} ${selector}`).nth(index).boundingBox();
      const middle = (box) => box.y + box.height / 2;
      await helper.textSet('- first\n- ```mdx doc title=aaa\n  - bbb\n  - ccc\n  ```\n- ```mdx doc\n  words\n  ```\n\n```mdx doc title=top\nwords\n```\n');
      const block = await rectOf('.lv-mdx-doc');
      const head = await rectOf('.lv-mdx-doc-head');
      const title = await rectOf('.lv-mdx-doc-title');
      const bullet = await rectOf('.lv-mdx-doc .lv-li-mark');
      const rule = await helper.page.locator(`${PAPER} .lv-mdx-doc-head`).first().evaluate((el) => [getComputedStyle(el).borderBottomStyle, getComputedStyle(el).borderBottomWidth].join());
      expect(rule === 'solid,1px' && near(head.x, block.x, 1.5) && near(head.width, block.width, 3), `the rule under the title, from edge to edge: ${rule}, ${head.width} of ${block.width}`);
      expect(bullet.y > head.y + head.height, 'the text under the title line');
      expect(title.x - block.x <= 16 && near(title.x, bullet.x, 1.5), `title and text from the edge: ${title.x - block.x}, ${bullet.x - block.x}`);
      // the text of one at the top, and its title
      const topTitle = await rectOf('.lv-mdx-doc-title', 1);
      const topWords = await helper.page.evaluate((paper) => {
        const line = [...document.querySelectorAll(`${paper} .lv-mdx-doc .cm-line`)].pop();
        const range = document.createRange();
        range.selectNodeContents(line);
        return range.getBoundingClientRect().left;
      }, PAPER);
      expect(near(topTitle.x, topWords, 1.5), `title and paragraph: ${topTitle.x}, ${topWords}`);
      // the bullets beside: at the title, at the first row of one without a title
      const outerList = helper.page.locator(`${PAPER} .cm-line:has(> .lv-comp .lv-mdx-doc) > .lv-li-mark`);
      expect(near(middle(await outerList.nth(0).boundingBox()), middle(title), 2), 'the bullet at the title');
      const words = await helper.page.locator(`${PAPER} .lv-mdx-doc`).nth(1).locator('.cm-line').first().boundingBox();
      expect(near(middle(await outerList.nth(1).boundingBox()), middle(words), 2), 'the bullet at the first row');
      // from the line to its grip, a pixel at a time
      await helper.page.mouse.move(bullet.x + 30, middle(bullet));
      await helper.wait(80);
      const grip = helper.page.locator(`${BLOCK} .lv-drag-grip.is-shown`).first();
      const gripBox = await grip.boundingBox();
      expect(gripBox.x < block.x && gripBox.x + gripBox.width > block.x, `the grip over the left edge: ${gripBox.x - block.x} to ${gripBox.x + gripBox.width - block.x}`);
      for (let x = bullet.x + 30; x >= gripBox.x + 5; x -= 1) await helper.page.mouse.move(x, middle(gripBox));
      expect((await grip.count()) === 1, 'reached, still shown');
      // and it drags its line
      const last = await rectOf('.lv-mdx-doc .lv-li-mark', 1);
      await helper.drag({ x: gripBox.x + 8, y: middle(gripBox) }, { x: gripBox.x + 8, y: last.y + last.height + 8 });
      expect((await helper.text()).includes('title=aaa\n  - ccc\n  - bbb\n  ```'), `dragged under the other: ${await helper.text()}`);
    },
  },
  {
    id: 'mdx-doc-12',
    title: 'shown as an icon: a tile with its title and how many lines it holds; a press opens the document, typed there',
    async run(helper) {
      await helper.textSet('- one\n- ```mdx doc title="Notes"\n  words\n\n  more\n  ```\n\nafter\n');
      const block = await helper.box('.lv-mdx-doc');
      await helper.page.mouse.move(block.left + 60, block.top + 12);
      await helper.page.locator('.lv-comp-bar button, .lv-comp-bar [role="button"]').getByText('Display').first().click();
      await helper.page.locator('.lv-view-menu-item').filter({ hasText: 'Icon' }).first().click();
      await helper.wait(200);
      expect((await helper.text()).includes('```mdx doc title=Notes view=icon\n'), `written: ${await helper.text()}`);
      const tile = await helper.box('.lv-compact-icon');
      expect(tile && tile.text.includes('Notes') && tile.text.includes('2 lines'), `the tile: ${tile?.text}`);
      await helper.click(tile.left + tile.width / 2, tile.top + 30);
      const words = await helper.page.locator('.lv-compact-panel .cm-content').getByText('more').boundingBox();
      await helper.click(words.x + words.width - 1, words.y + words.height / 2);
      await helper.key('End');
      await helper.type('!');
      expect((await helper.text()).includes('  more!\n  ```'), `typed in the panel: ${await helper.text()}`);
      expect(Math.abs((await helper.box('.lv-compact-icon')).top - tile.top) < 1, 'nothing moved');
    },
  },
  {
    id: 'mdx-doc-13',
    title: 'the caret in it is always seen, one and only one, also after the block was left and gone into again, also in a block in a block',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('- ````mdx doc title=Out\n  - 在哪里登录 abc\n  - \n\n  ```mdx doc title=In\n  - inner 字\n  - last\n  ```\n  ````\n- end\n');
      const pressIn = async (word) => {
        const box = await page.locator(`${BLOCK} .cm-line`).filter({ hasText: word }).last().boundingBox();
        await helper.click(box.x + 40, box.y + box.height / 2);
      };
      const look = async (what) => {
        const seen = await caretSeen(page);
        expect(seen && seen.shown === 1, `${what}: carets seen: ${JSON.stringify(seen)}`);
      };
      for (const word of ['在哪里', 'inner']) {
        await pressIn(word);
        await look(`pressed into "${word}"`);
        for (const key of ['Escape', 'ArrowLeft', 'Escape', 'ArrowUp']) {
          await helper.key(key);
          await look(`${key} after "${word}"`);
          await pressIn(word);
          await look(`into "${word}" again after ${key}`);
          await helper.key('ArrowDown');
          await look(`Down from "${word}"`);
        }
      }
      // beside the block, then into it
      const box = await helper.box('.lv-mdx-doc');
      await helper.click(box.right + 6, box.top + 30);
      await look('beside the block');
      await pressIn('在哪里');
      await look('into it from beside it');
      await helper.type('x');
      await look('typed in');
    },
  },
  {
    id: 'mdx-doc-14',
    title: 'Up and Down in it go from a picture to the empty item over it and back, the caret seen on each, also after the block was left',
    async run(helper) {
      const { page } = helper;
      const picture = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="160"><rect width="300" height="160" fill="#8ab"/></svg>')}`;
      await helper.textSet(`- \`\`\`mdx doc title=T\n  - \n  - ![p](${picture})\n  \`\`\`\n- end\n`);
      await page.waitForFunction((sel) => document.querySelector(`${sel} .lv-picture-frame img`)?.naturalWidth > 0, BLOCK);
      const frameBox = async () => page.locator(`${BLOCK} .lv-picture-frame`).first().boundingBox();
      for (const isLeftFirst of [false, true]) {
        for (const part of [0.2, 0.8]) {
          // the lower part of it: its bar stands over the upper
          if (isLeftFirst) {
            await helper.click((await frameBox()).x + 20, (await frameBox()).y + 120);
            await helper.key('Escape');
          }
          const box = await frameBox();
          await helper.click(box.x + box.width * part, box.y + 120);
          const at = await caretSeen(page);
          expect(at.shown === 1 && at.line === 2, `beside the picture: ${JSON.stringify(at)}`);
          await helper.key('ArrowUp');
          const up = await caretSeen(page);
          expect(up.shown === 1 && up.line === 1, `Up, on the empty item over it: ${JSON.stringify(up)}`);
          await helper.key('ArrowDown');
          const down = await caretSeen(page);
          expect(down.shown === 1 && down.line === 2, `Down, at the picture again: ${JSON.stringify(down)}`);
        }
      }
    },
  },
  {
    id: 'mdx-doc-15',
    title: 'a press on its title row beside the words of the title puts the caret at the start of its text, also from the text around it',
    async run(helper) {
      const { page } = helper;
      for (const from of ['before', 'one']) {
        await helper.textSet('before\n\n- ```mdx doc title=Notes\n  - one\n  - two\n  ```\n');
        const start = await page.locator('.cm-line').filter({ hasText: from }).last().boundingBox();
        await helper.click(start.x + 30, start.y + start.height / 2);
        const title = await helper.box('.lv-mdx-doc-title');
        await helper.click(title.right + 120, (title.top + title.bottom) / 2);
        const at = await caretSeen(page);
        expect(at && at.shown === 1 && at.line === 1, `pressed from "${from}": ${JSON.stringify(at)}`);
        await helper.type('x');
        expect((await helper.text()).includes('- xone'), `typed from "${from}": ${await helper.text()}`);
      }
    },
  },
  {
    id: 'mdx-doc-16',
    title: 'written in one line, as a tag: its label in the line of the text; a press opens its document in a panel, typed there and written into its tag, the line staying one line',
    async run(helper) {
      const panel = helper.page.locator('.lv-compact-panel');
      await helper.textSet('- see <MdxBlock title="Notes" text={"## Inner\\n\\n- one"} /> here\n- next\n');
      const chip = await helper.box('.lv-compact-label');
      const see = await helper.page.locator(`${PAPER} .cm-line`).first().boundingBox();
      expect(chip?.text === 'Notes' && chip.top >= see.y - 1 && chip.bottom <= see.y + see.height + 1, `its label in the line: ${JSON.stringify(chip)}`);
      await helper.click(chip.left + 20, (chip.top + chip.bottom) / 2);
      await helper.wait(300);
      expect((await panel.locator('.cm-content').innerText()).replace(/\s+/g, ' ').trim() === 'Inner one', `its document in a panel: ${await panel.innerText()}`);
      const one = await panel.locator('.cm-content').getByText('one', { exact: true }).boundingBox();
      await helper.click(one.x + one.width - 1, one.y + one.height / 2);
      await helper.key('End');
      await helper.key('Enter');
      await helper.type('a "quoted" two');
      await helper.wait(300);
      const text = await helper.text();
      expect(text === '- see <MdxBlock title="Notes" text={"## Inner\\n\\n- one\\n- a \\"quoted\\" two"} /> here\n- next\n', `written into its tag, in its line: ${text}`);
      expect((await panel.count()) === 1, 'the panel stays open while it is typed in');
    },
  },
  {
    id: 'mdx-doc-17',
    title: 'Escape in the document of a panel (a label, an icon) closes the panel',
    async run(helper) {
      const panel = helper.page.locator('.lv-compact-panel');
      for (const text of ['```mdx doc title="Notes" view=label\nwords\n```\n\nafter\n', 'see <MdxBlock title="Notes" text="words" /> here\n']) {
        await helper.textSet(text);
        const chip = await helper.box('.lv-compact-label');
        await helper.click(chip.left + 20, (chip.top + chip.bottom) / 2);
        const words = await panel.locator('.cm-content').getByText('words').boundingBox();
        await helper.click(words.x + words.width - 1, words.y + words.height / 2);
        expect((await panel.count()) === 1, 'open');
        await helper.key('Escape');
        await helper.wait(250);
        expect((await panel.count()) === 0, `closed: ${text.slice(0, 30)}`);
      }
    },
  },
  {
    id: 'mdx-doc-18',
    title: 'the switch Title of its bar: on, a line for its title over it, typed at once; off, no such line, its words kept and there again when it is on; a new one has none; only read: an empty one shows nothing',
    async run(helper) {
      const { page } = helper;
      const start = 'before\n\n```mdx doc\nwords\n```\n\nafter\n';
      await helper.textSet(start);
      const field = wordsField(page, `${BLOCK} .lv-mdx-doc-title .lv-label-input`);
      const button = page.locator(`${PAPER} .lv-comp-bar .lv-mdx-doc-title-button`).first();
      const press = async () => {
        await page.locator(BLOCK).first().hover();
        await helper.wait(150);
        await button.click();
        await helper.wait(250);
      };
      await page.locator(BLOCK).first().hover();
      expect((await button.getAttribute('aria-pressed')) === 'false' && (await field.count()) === 0 && (await page.locator(`${BLOCK} .lv-mdx-doc-head`).count()) === 0, 'no title: no line, the switch off');
      await press();
      expect((await helper.text()).includes('```mdx doc title=""\nwords') && (await field.placeholder()) === 'Title' && (await button.getAttribute('aria-pressed')) === 'true', `on: a place for it: ${await helper.text()}`);
      await helper.type('面談 12/19');
      expect((await field.value()) === '面談 12/19', `typed at once: ${await field.value()}`);
      await helper.key('Enter');
      expect((await helper.text()).includes('```mdx doc title="面談 12/19"\nwords'), `given: ${await helper.text()}`);
      await press();
      expect((await helper.text()).includes('title="面談 12/19" untitled\nwords') && (await field.count()) === 0 && !(await helper.box('.lv-mdx-doc')).text.includes('面談'), `off: no line, its words kept: ${await helper.text()}`);
      await press();
      expect((await helper.text()).includes('```mdx doc title="面談 12/19"\nwords') && (await field.value()) === '面談 12/19', `on again: ${await helper.text()}`);
      // emptied, the line stays until the switch takes it
      await field.fill('');
      await field.press('Enter');
      expect((await helper.text()).includes('```mdx doc title=""\nwords') && (await field.placeholder()) === 'Title', `emptied: ${await helper.text()}`);
      await benchSet(helper, 'View');
      expect((await page.locator(`${BLOCK} .lv-mdx-doc-head`).count()) === 0, 'only read: an empty title shows nothing');
      await benchSet(helper, 'Edit');
      await press();
      expect((await helper.text()) === start, `off: as it was: ${await helper.text()}`);
    },
  },
  {
    id: 'mdx-doc-19',
    title: 'a title of digits, Japanese and Chinese, on one row or on several, pressed: not one letter moves, or changes its font or its width; the caret where it was pressed',
    async run(helper) {
      const { page } = helper;
      const letters = () => page.evaluate((sel) => {
        const box = document.querySelector(sel);
        const root = box.querySelector('.cm-line') ?? box.querySelector('.lv-label-input-size');
        const list = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const { fontFamily, fontSize, fontWeight } = getComputedStyle(node.parentElement);
          for (let index = 0; index < node.data.length; index += 1) {
            const range = document.createRange();
            range.setStart(node, index);
            range.setEnd(node, index + 1);
            const rect = range.getBoundingClientRect();
            list.push({ letter: node.data[index], left: rect.left, top: rect.top, width: rect.width, height: rect.height, face: `${fontFamily} ${fontSize} ${fontWeight}` });
          }
        }
        return list;
      }, `${BLOCK} .lv-mdx-doc-title`);
      for (const title of ['202612 カジュアル面談', 'ガジェット 指代小型电子设备 abc', '長い題 '.repeat(40).trim()]) {
        await helper.textSet(`- \`\`\`mdx doc title="${title}"\n  - prime案件\n  \`\`\`\n`);
        const rest = await letters();
        const box = JSON.stringify([placeOf(await helper.box('.lv-mdx-doc')), placeOf(await helper.box('.lv-mdx-doc-title'))]);
        const at = rest[8];
        await helper.click(at.left + 1, at.top + at.height / 2);
        const open = await letters();
        expect(open.length === rest.length && [...title].length === open.length, `${title.slice(0, 12)}: all of it: ${open.length} of ${rest.length}`);
        const moved = rest.findIndex((one, index) => one.letter !== open[index].letter || one.face !== open[index].face || ['left', 'top', 'width', 'height'].some((name) => Math.abs(one[name] - open[index][name]) > 0.02));
        expect(moved < 0, `${title.slice(0, 12)}: letter ${moved} was ${JSON.stringify(rest[moved])}, is ${JSON.stringify(open[moved])}`);
        expect(JSON.stringify([placeOf(await helper.box('.lv-mdx-doc')), placeOf(await helper.box('.lv-mdx-doc-title'))]) === box, `${title.slice(0, 12)}: its box as it was`);
        await helper.type('|');
        const typed = await wordsField(page, `${BLOCK} .lv-mdx-doc-title .lv-label-input`).value();
        expect(typed === `${title.slice(0, 8)}|${title.slice(8)}`, `the caret where it was pressed: ${typed.slice(0, 20)}`);
        await helper.key('Escape');
      }
      // a word composed by an input method arrives whole, and Enter that ends it gives nothing yet
      await helper.textSet('```mdx doc title=A\nwords\n```\n');
      const field = wordsField(page, `${BLOCK} .lv-mdx-doc-title .lv-label-input`);
      await field.click();
      await helper.key('End');
      const client = await page.context().newCDPSession(page);
      for (const text of ['k', 'か', 'かい', '会議']) {
        await client.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
        await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
      }
      await client.send('Input.insertText', { text: '会議' });
      await helper.wait(120);
      await helper.type('!');
      expect((await field.value()) === 'A会議!' && (await helper.text()).startsWith('```mdx doc title=A\n'), `composed: ${await field.value()}`);
      await helper.key('Enter');
      expect((await helper.text()).startsWith('```mdx doc title=A会議!\n'), `given: ${await helper.text()}`);
    },
  },
];
