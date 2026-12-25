// The browser checks of files given to a document (code-mirror/doc/behavior/file-take.md):
// the bench keeps them in the memory of the page (src/test/test-asset.js).
import { benchSet, expect } from './ui-helper.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

// files put on the editor as the browser hands them over: pasted, or dropped at a point
const give = (helper, eventType, fileList, at) => helper.page.evaluate(([type, list, point]) => {
  const data = new DataTransfer();
  for (const file of list) {
    const bytes = file.base64 ? Uint8Array.from(atob(file.base64), (char) => char.charCodeAt(0)) : new TextEncoder().encode(file.text || 'x');
    data.items.add(new File([bytes], file.name, { type: file.type }));
  }
  const target = point ? document.elementFromPoint(point.x, point.y) : window.cmtView.contentDOM;
  const common = { bubbles: true, cancelable: true, ...(point ? { clientX: point.x, clientY: point.y } : {}) };
  if (type === 'paste') target.dispatchEvent(new ClipboardEvent('paste', { ...common, clipboardData: data }));
  else {
    target.dispatchEvent(new DragEvent('dragover', { ...common, dataTransfer: data }));
    target.dispatchEvent(new DragEvent('drop', { ...common, dataTransfer: data }));
  }
}, [eventType, fileList, at]);
const PAPER_OF_PAGE = '.cmt-paper:not(.cmt-paper-source)';
const textUntil = (helper, part) => helper.page.waitForFunction((value) => window.cmtView.state.doc.toString().includes(value), part, { timeout: 6000 });

export const checkList = [
  {
    id: 'file-take-1',
    title: 'a picture pasted: a box with a spinning circle at once, then the picture, in its place though text was typed meanwhile',
    async run(helper) {
      await helper.textSet('before \n');
      await helper.caretAt('before ', 7);
      await give(helper, 'paste', [{ name: 'shot.png', type: 'image/png', base64: PNG }]);
      await helper.wait(150);
      expect(await helper.box('.lv-picture-upload'), 'a box at once');
      expect((await helper.text()) === 'before \n', 'nothing in the text yet');
      await helper.type('after');
      await textUntil(helper, '![shot.png](asset:given-');
      expect(/^before !\[shot\.png\]\(asset:given-\d+\) after\n$/.test(await helper.text()), `the text: ${await helper.text()}`);
      await helper.page.waitForFunction(() => [...document.querySelectorAll('.cmt-paper:not(.cmt-paper-source) .lv-picture img')].some((image) => image.naturalWidth > 0), null, { timeout: 6000 });
    },
  },
  {
    id: 'file-take-2',
    title: 'other files: their labels at once, then the files, in the order they were given; in Markdown a link',
    async run(helper) {
      await helper.textSet('\n');
      await helper.caretAt('\n', 0);
      await give(helper, 'paste', [{ name: 'a.pdf', type: 'application/pdf' }, { name: 'b.txt', type: 'text/plain', text: 'words' }]);
      await helper.wait(150);
      expect((await helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-file-upload').count()) === 2, 'two labels at once');
      await textUntil(helper, 'b.txt');
      const text = await helper.text();
      expect(/^<FileLink title="a\.pdf" src="asset:given-\d+" type="application\/pdf" size=\{1\} \/> <FileLink title="b\.txt" src="asset:given-\d+" type="text\/plain" size=\{5\} \/> \n$/.test(text), `the text: ${text}`);
      await benchSet(helper, 'Markdown');
      await helper.textSet('\n');
      await helper.caretAt('\n', 0);
      await give(helper, 'paste', [{ name: 'c.txt', type: 'text/plain' }]);
      await textUntil(helper, '[c.txt](asset:given-');
    },
  },
  {
    id: 'file-take-3',
    title: 'a file dropped on the text goes where the pointer is, not where the caret was',
    async run(helper) {
      await helper.textSet('first line\n\nsecond line\n');
      await helper.caretAt('first', 0);
      const at = await helper.page.evaluate(() => {
        const rect = window.cmtView.coordsAtPos(window.cmtView.state.doc.toString().indexOf('line\n', 12), 1);
        return { x: rect.left + 1, y: (rect.top + rect.bottom) / 2 };
      });
      await give(helper, 'drop', [{ name: 'd.txt', type: 'text/plain' }], at);
      await textUntil(helper, 'd.txt');
      expect(/second <FileLink title="d\.txt"[^>]*\/> line/.test(await helper.text()), `the text: ${await helper.text()}`);
    },
  },
  {
    id: 'file-take-4',
    title: 'a file dropped on a folder: on its way at its place in the tree, then a thing of it',
    async run(helper) {
      await helper.textSet('<Folder title="P"><li>one</li><Folder title="Q"><li>two</li></Folder></Folder>\n');
      const row = await helper.box('.lv-folder-row[data-path="0/1"]');
      await give(helper, 'drop', [{ name: 'e.txt', type: 'text/plain' }], { x: row.left + 60, y: (row.top + row.bottom) / 2 });
      await helper.wait(200);
      const waiting = await helper.box('.lv-folder-row.is-waiting');
      const two = await helper.box('.lv-folder-row[data-path="0/1/0"]');
      expect(waiting && waiting.text.includes('e.txt') && waiting.top >= two.bottom - 1, 'a row with its name under the last thing of that folder');
      await textUntil(helper, 'e.txt');
      expect(/<Folder title="Q"><li>two<\/li><li><FileLink title="e\.txt"[^>]*\/><\/li><\/Folder><\/Folder>/.test(await helper.text()), `the text: ${await helper.text()}`);
      expect(!(await helper.box('.lv-folder-row.is-waiting')), 'no longer on its way');
    },
  },
  {
    id: 'file-take-5',
    title: 'a file refused says why where it would stand, and nothing is written',
    async run(helper) {
      await helper.textSet('text \n');
      await helper.caretAt('text ', 5);
      await give(helper, 'paste', [{ name: 'refuse.txt', type: 'text/plain' }]);
      await helper.page.waitForFunction(() => document.querySelector('.lv-file-upload.is-failed')?.textContent.includes('takes no file of that name'), null, { timeout: 6000 });
      expect((await helper.text()) === 'text \n', 'nothing written');
    },
  },
  {
    id: 'file-take-6',
    title: 'text copied with a picture of itself is pasted as text',
    async run(helper) {
      await helper.textSet('\n');
      await helper.caretAt('\n', 0);
      await helper.page.evaluate((base64) => {
        const data = new DataTransfer();
        data.setData('text/plain', 'cells of a sheet');
        data.items.add(new File([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], 'image.png', { type: 'image/png' }));
        window.cmtView.contentDOM.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      }, PNG);
      await helper.wait(200);
      expect((await helper.text()).startsWith('cells of a sheet') && !(await helper.box('.lv-picture-upload')), `the text: ${await helper.text()}`);
    },
  },
  {
    id: 'file-take-7',
    title: 'Add a file… of the test page: the file picked, at the caret; nothing leaves the page',
    async run(helper) {
      const requestList = [];
      helper.page.on('request', (request) => { if (request.method() !== 'GET') requestList.push(`${request.method()} ${request.url()}`); });
      await helper.textSet('here \n');
      await helper.caretAt('here ', 5);
      await helper.page.locator('[data-test="file-pick"]').setInputFiles({ name: 'f.txt', mimeType: 'text/plain', buffer: Buffer.from('f') });
      await textUntil(helper, 'f.txt');
      expect(requestList.length === 0, `sent: ${requestList.join(', ')}`);
    },
  },
  {
    id: 'file-take-9',
    title: 'files handed over while the caret stands before the bullet of an item: where the text of the item starts, the item kept whole',
    async run(helper) {
      await helper.textSet('- one\n- two\n');
      // (the caret where an editor never pressed keeps it: at the start of the text, before the bullet)
      expect((await helper.caret()).head === 0, 'the caret at the start of the text');
      await helper.page.locator('[data-test="file-pick"]').setInputFiles({ name: 'f.txt', mimeType: 'text/plain', buffer: Buffer.from('f') });
      await textUntil(helper, 'f.txt');
      const text = await helper.text();
      expect(/^- \S*.*f\.txt.*one\n- two\n$/s.test(text) && !/^[^-]/.test(text), `after the bullet: ${JSON.stringify(text)}`);
    },
  },
  {
    id: 'file-take-8',
    title: 'a picture pasted that keeps its name in itself (the Title of its PNG) is written under that name; one without a title stays image.png',
    async run(helper) {
      // the PNG with a Title put in before its end, as a program copying a picture keeps its name
      const bytes = Buffer.from(PNG, 'base64');
      const data = Buffer.concat([Buffer.from('Title\0\0\0\0\0'), Buffer.from('20261219_21090000+09')]);
      const length = Buffer.alloc(4);
      length.writeUInt32BE(data.length);
      const titled = Buffer.concat([bytes.subarray(0, -12), length, Buffer.from('iTXt'), data, Buffer.alloc(4), bytes.subarray(-12)]);
      await helper.textSet('a \n');
      await helper.caretAt('a ', 2);
      await give(helper, 'paste', [{ name: 'image.png', type: 'image/png', base64: titled.toString('base64') }]);
      await textUntil(helper, '![20261219_21090000+09.png](asset:given-');
      await helper.textSet('a \n');
      await helper.caretAt('a ', 2);
      await give(helper, 'paste', [{ name: 'image.png', type: 'image/png', base64: PNG }]);
      await textUntil(helper, '![image.png](asset:given-');
    },
  },
  {
    id: 'file-take-10',
    title: 'several pictures pasted at once: a grid made for them at the caret, each on its way in a cell at once, then the pictures in their order; none taken: the grid goes again; one picture: as before',
    async run(helper) {
      const GRID = `${PAPER_OF_PAGE} .lv-grid`;
      await helper.textSet('before \n\nafter\n');
      await helper.caretAt('before ', 7);
      await give(helper, 'paste', ['a.png', 'b.png', 'c.png'].map((name) => ({ name, type: 'image/png', base64: PNG })));
      await helper.page.locator(`${GRID} img.is-on-way`).first().waitFor({ timeout: 2000 });
      expect((await helper.page.locator(`${GRID} > .lv-grid-cell`).count()) === 3, 'a grid of three cells at once');
      expect((await helper.page.locator(`${GRID} img.is-on-way`).count()) === 3, 'each on its way in a cell');
      expect(/^before <Grid columns=\{3\} rows=\{1\}><\/Grid> \n\nafter\n$/.test(await helper.text()), `the grid in the text, nothing in it yet: ${await helper.text()}`);
      // typed on meanwhile: after the grid
      await helper.type('x');
      await textUntil(helper, 'c.png');
      const text = await helper.text();
      expect(/^before <Grid columns=\{3\} rows=\{1\}><li>!\[a\.png\]\(asset:given-\d+\)<\/li><li>!\[b\.png\]\(asset:given-\d+\)<\/li><li>!\[c\.png\]\(asset:given-\d+\)<\/li><\/Grid> x\n\nafter\n$/.test(text), `the text: ${text}`);
      // five: three columns, two rows
      await helper.textSet('\n');
      await helper.caretAt('\n', 0);
      await give(helper, 'paste', ['1.png', '2.png', '3.png', '4.png', '5.png'].map((name) => ({ name, type: 'image/png', base64: PNG })));
      await textUntil(helper, '5.png');
      expect(/^<Grid columns=\{3\} rows=\{2\}>(<li>!\[\d\.png\]\(asset:given-\d+\)<\/li>){5}<\/Grid> \n$/.test(await helper.text()), `five: ${await helper.text()}`);
      // none taken: said in the cells, then the grid goes
      await helper.textSet('before \n');
      await helper.caretAt('before ', 7);
      await give(helper, 'paste', ['refuse-a.png', 'refuse-b.png'].map((name) => ({ name, type: 'image/png', base64: PNG })));
      await helper.page.locator(`${GRID} .lv-picture-upload-message`).first().waitFor({ timeout: 4000 });
      await helper.page.waitForFunction(() => window.cmtView.state.doc.toString() === 'before \n', null, { timeout: 9000 });
      expect((await helper.page.locator(GRID).count()) === 0, 'no grid left');
      // one picture: at the caret, no grid
      await give(helper, 'paste', [{ name: 'one.png', type: 'image/png', base64: PNG }]);
      await textUntil(helper, 'one.png');
      expect(/^before !\[one\.png\]\(asset:given-\d+\) \n$/.test(await helper.text()), `one: ${await helper.text()}`);
      // Markdown has no grid: one after another
      await benchSet(helper, 'Markdown');
      await helper.textSet('\n');
      await helper.caretAt('\n', 0);
      await give(helper, 'paste', ['m.png', 'n.png'].map((name) => ({ name, type: 'image/png', base64: PNG })));
      await textUntil(helper, 'n.png');
      expect(/^!\[m\.png\]\(asset:given-\d+\) !\[n\.png\]\(asset:given-\d+\) \n$/.test(await helper.text()), `in Markdown: ${await helper.text()}`);
    },
  },
];
