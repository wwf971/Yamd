// The browser checks of files given to a document (code-mirror/doc/behavior/file-take.md):
// the bench keeps them in the memory of the page (src/test/test-asset.js).
import { benchSet, expect } from './ui-helper.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

// 300 x 150, of one color
const PNG_WIDE = 'iVBORw0KGgoAAAANSUhEUgAAASwAAACWCAIAAADrOSKFAAABTUlEQVR42u3TQQkAAAgEwYttJkOYzRTiZ2ASLGyqB3gUCcCEYELAhGBCwIRgQsCEYELAhGBCwIRgQsCEYELAhGBCwIRgQsCEYELAhGBCwIRgQsCEYELAhGBCwIRgQsCEYELAhGBCwIRgQsCEYELAhGBCwIRgQsCEYELAhGBCwIRgQsCEYELAhGBCwIRgQsCEYELAhGBCwIRgQsCEYELAhGBCMKEKYEIwIWBCMCFgQjAhYEIwIWBCMCFgQjAhYEIwIWBCMCFgQjAhYEIwIWBCMCFgQjAhYEIwIWBCMCFgQjAhYEIwIWBCMCFgQjAhYEIwIWBCMCFgQjAhYEIwIWBCMCFgQjAhYEIwIWBCMCFgQjAhYEIwIWBCMCFgQjAhYEIwIWBCMCGYUAUwIZgQMCGYEDAhmBAwIZgQMCGYEDAhmBAwIZgQMCGYEDAhmBC4soJAqkiLAk67AAAAAElFTkSuQmCC';

// files put on the editor as the browser hands them over: pasted, or dropped at a point
const give = (helper, eventType, fileList, at) => helper.page.evaluate(([type, list, point]) => {
  const data = new DataTransfer();
  for (const file of list) {
    const bytes = file.base64 ? Uint8Array.from(atob(file.base64), (char) => char.charCodeAt(0)) : new TextEncoder().encode(file.text || 'x');
    data.items.add(new File([bytes], file.name, { type: file.type }));
  }
  const target = point ? document.elementFromPoint(point.x, point.y) : window.cmtView.contentDOM;
  const common = { bubbles: true, cancelable: true, ...(point ? { clientX: point.x, clientY: point.y } : {}) };
  if (type === 'paste') {
    const event = new ClipboardEvent('paste', { ...common, clipboardData: data });
    // (Firefox makes a clipboard of its own for an event of a script, an empty one)
    if (event.clipboardData !== data && !event.clipboardData?.files.length) Object.defineProperty(event, 'clipboardData', { value: data });
    target.dispatchEvent(event);
  }
  else {
    target.dispatchEvent(new DragEvent('dragover', { ...common, dataTransfer: data }));
    target.dispatchEvent(new DragEvent('drop', { ...common, dataTransfer: data }));
  }
}, [eventType, fileList, at]);
const PAPER_OF_PAGE = '.cmt-paper:not(.cmt-paper-source)';
const textUntil = (helper, part) => helper.page.waitForFunction((value) => window.cmtView.state.doc.toString().includes(value), part, { timeout: 6000 });

// a picture pasted at a place of the text, on its way as long as the check says (window.cmtFileKeepMs)
async function pictureOnWay(helper, text, needle, name, keepMs) {
  await helper.page.evaluate((ms) => { window.cmtFileKeepMs = ms; }, keepMs);
  await helper.textSet(text);
  await helper.caretAt(needle, needle.length);
  await give(helper, 'paste', [{ name, type: 'image/png', base64: PNG_WIDE }]);
  await helper.page.locator(`${PAPER_OF_PAGE} .lv-picture-frame.is-waiting`).first().waitFor({ timeout: 2000 });
}
// its bar shown, a button of it pressed; its Display opened, a view chosen
const barPress = async (helper, words) => {
  await helper.page.locator(`${PAPER_OF_PAGE} .lv-picture-frame`).first().hover();
  await helper.page.locator(`${PAPER_OF_PAGE} .lv-picture-bar :is(.lv-comp-bar-button, .lv-comp-bar-seg-item)`, { hasText: words }).first().click();
  await helper.wait(120);
};
const viewChoose = async (helper, words) => {
  await barPress(helper, /^Display$/);
  await helper.page.locator('.lv-view-menu-item .lv-view-menu-label', { hasText: words }).first().click();
  await helper.wait(120);
};
const waitingCount = (helper) => helper.page.locator(`${PAPER_OF_PAGE} .is-waiting`).count();
const arrivedUntil = async (helper, count = 1) => {
  await helper.page.waitForFunction((n) => (window.cmtView.state.doc.toString().match(/asset:given-\d+/g) || []).length === n, count, { timeout: 8000 });
  await helper.wait(120);
};
// the address of a file of the bench, as "@"
const shortOf = (text) => text.replace(/asset:given-\d+/g, '@');

// the bench of the test What a host adds: its config has a host that takes files together, and a tray
async function hostBenchOpen(helper) {
  await helper.page.locator('.side-list-item-label', { hasText: /^What a host adds$/ }).first().click();
  await helper.page.waitForSelector(`${PAPER_OF_PAGE} .cmt-held .cm-content`, { timeout: 30000 });
  await helper.wait(300);
}

export const checkList = [
  {
    id: 'file-take-1',
    title: 'a picture pasted: there at once under a spinning circle, then the picture, in its place though text was typed meanwhile',
    async run(helper) {
      await helper.textSet('before \n');
      await helper.caretAt('before ', 7);
      await give(helper, 'paste', [{ name: 'shot.png', type: 'image/png', base64: PNG }]);
      await helper.wait(150);
      expect((await helper.box('.lv-picture-frame.is-waiting img.is-on-way')) && (await helper.box('.lv-picture-spinner')), 'its preview at once, a spinning circle on it');
      expect((await helper.text()) === 'before ![shot.png]()\n', `its place in the text at once, with no address yet: ${await helper.text()}`);
      await helper.type('after');
      await textUntil(helper, '![shot.png](asset:given-');
      expect(/^before !\[shot\.png\]\(asset:given-\d+\)after\n$/.test(await helper.text()), `the text: ${await helper.text()}`);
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
      expect((await helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-file-pending').count()) === 2, 'two labels at once');
      await textUntil(helper, 'b.txt');
      const text = await helper.text();
      expect(/^<FileLink title="a\.pdf" src="asset:given-\d+" type="application\/pdf" size=\{1\} \/> <FileLink title="b\.txt" src="asset:given-\d+" type="text\/plain" size=\{5\} \/>\n$/.test(text), `the text: ${text}`);
      await benchSet(helper, 'Markdown');
      await helper.textSet('\n');
      await helper.caretAt('\n', 0);
      await give(helper, 'paste', [{ name: 'c.txt', type: 'text/plain' }]);
      await textUntil(helper, '[c.txt](asset:given-');
    },
  },
  {
    id: 'file-take-17',
    title: 'nothing is written after what is given: the caret stands right beside the label, as tall as it, and what is typed goes on there, a little apart; a space between two given together, and before a word that stands right after',
    async run(helper) {
      const { page } = helper;
      const short = async () => (await helper.text()).replace(/<FileLink title="([^"]*)"[^>]*\/>/g, '[$1]').replace(/\(asset:[^)]*\)/g, '()');
      const PDF = { name: 'a.pdf', type: 'application/pdf' };
      const PICTURE = { name: 'p.png', type: 'image/png', base64: PNG };
      const given = async (text, needle, fileList, count = fileList.length) => {
        await helper.textSet(text);
        await helper.caretAt(needle, needle.length);
        await give(helper, 'paste', fileList);
        await page.waitForFunction((wanted) => (window.cmtView.state.doc.toString().match(/asset:given-/g) || []).length === wanted, count, { timeout: 6000 });
        await helper.wait(100);
      };
      // as the author did: in an item of a list
      await given('- first\n  - one\n  - \n- last\n', '- one\n  - ', [PDF]);
      expect((await short()) === '- first\n  - one\n  - [a.pdf]\n- last\n', `a file, nothing after it: ${JSON.stringify(await short())}`);
      const label = await helper.box('.lv-compact-label');
      const caret = await helper.unitCaret();
      expect(caret && caret.left >= label.right && caret.left <= label.right + 5 && Math.abs(caret.top - label.top) < 4, `the caret right beside it: ${JSON.stringify([caret, label])}`);
      await helper.type('and');
      expect((await short()) === '- first\n  - one\n  - [a.pdf]and\n- last\n' && (await helper.box('.lv-compact-label')).left === label.left, `typed on, in its line: ${JSON.stringify(await short())}`);
      await given('see \n', 'see ', [PICTURE]);
      await helper.type('x');
      expect((await short()) === 'see ![p.png]()x\n', `a picture the same: ${JSON.stringify(await short())}`);
      // together: a space between them. before a word: one after them, the caret before it
      await given('\n', '', [PDF, { ...PDF, name: 'b.pdf' }, PICTURE]);
      expect((await short()) === '[a.pdf] [b.pdf] ![p.png]()\n', `three, one after another: ${JSON.stringify(await short())}`);
      await given('see this\n', 'see ', [PDF]);
      await helper.type('!');
      expect((await short()) === 'see [a.pdf]! this\n', `before a word: ${JSON.stringify(await short())}`);
      await given('see , too\n', 'see ', [PDF]);
      expect((await short()) === 'see [a.pdf], too\n', `before a comma: ${JSON.stringify(await short())}`);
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
      await helper.page.waitForFunction(() => document.querySelector('.lv-file-pending.is-failed')?.textContent.includes('takes no file of that name'), null, { timeout: 6000 });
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
      expect((await helper.text()).startsWith('cells of a sheet') && !(await helper.box('.lv-picture-pending')), `the text: ${await helper.text()}`);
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
      expect(/^before <Grid columns=\{3\} rows=\{1\}><li>!\[a\.png\]\(\)<\/li><li>!\[b\.png\]\(\)<\/li><li>!\[c\.png\]\(\)<\/li><\/Grid>\n\nafter\n$/.test(await helper.text()), `the grid in the text, the place of each in its cell: ${await helper.text()}`);
      // typed on meanwhile: after the grid
      await helper.type('x');
      await arrivedUntil(helper, 3);
      const text = await helper.text();
      expect(/^before <Grid columns=\{3\} rows=\{1\}><li>!\[a\.png\]\(asset:given-\d+\)<\/li><li>!\[b\.png\]\(asset:given-\d+\)<\/li><li>!\[c\.png\]\(asset:given-\d+\)<\/li><\/Grid>x\n\nafter\n$/.test(text), `the text: ${text}`);
      // five: three columns, two rows
      await helper.textSet('\n');
      await helper.caretAt('\n', 0);
      await give(helper, 'paste', ['1.png', '2.png', '3.png', '4.png', '5.png'].map((name) => ({ name, type: 'image/png', base64: PNG })));
      await arrivedUntil(helper, 5);
      expect(/^<Grid columns=\{3\} rows=\{2\}>(<li>!\[\d\.png\]\(asset:given-\d+\)<\/li>){5}<\/Grid>\n$/.test(await helper.text()), `five: ${await helper.text()}`);
      // none taken: said in the cells, then the grid goes
      await helper.textSet('before \n');
      await helper.caretAt('before ', 7);
      await give(helper, 'paste', ['refuse-a.png', 'refuse-b.png'].map((name) => ({ name, type: 'image/png', base64: PNG })));
      await helper.page.locator(`${GRID} .lv-picture-pending-message`).first().waitFor({ timeout: 4000 });
      await helper.page.waitForFunction(() => window.cmtView.state.doc.toString() === 'before \n', null, { timeout: 9000 });
      expect((await helper.page.locator(GRID).count()) === 0, 'no grid left');
      // one picture: at the caret, no grid
      await give(helper, 'paste', [{ name: 'one.png', type: 'image/png', base64: PNG }]);
      await arrivedUntil(helper, 1);
      expect(/^before !\[one\.png\]\(asset:given-\d+\)\n$/.test(await helper.text()), `one: ${await helper.text()}`);
      // Markdown has no grid: one after another
      await benchSet(helper, 'Markdown');
      await helper.textSet('\n');
      await helper.caretAt('\n', 0);
      await give(helper, 'paste', ['m.png', 'n.png'].map((name) => ({ name, type: 'image/png', base64: PNG })));
      await arrivedUntil(helper, 2);
      expect(/^!\[m\.png\]\(asset:given-\d+\) !\[n\.png\]\(asset:given-\d+\)\n$/.test(await helper.text()), `in Markdown: ${await helper.text()}`);
    },
  },
  {
    id: 'file-take-11',
    title: 'several files given at once to the text, where the host takes files together: what the host writes for all of them stands at the caret, nothing else; files it does not take together are taken one by one, as before; given up, nothing is written; one file is never asked about',
    async run(helper) {
      await hostBenchOpen(helper);
      await helper.textSet('before \n\nafter\n');
      await helper.caretAt('before ', 7);
      await give(helper, 'paste', [{ name: 'together-a.txt', type: 'text/plain' }, { name: 'together-b.txt', type: 'text/plain' }]);
      await textUntil(helper, 'files together');
      expect((await helper.text()) === 'before **2 files together: together-a.txt, together-b.txt**\n\nafter\n', `written by the host: ${JSON.stringify(await helper.text())}`);
      await helper.textSet('before \n');
      await helper.caretAt('before ', 7);
      await give(helper, 'paste', [{ name: 'a.txt', type: 'text/plain' }, { name: 'b.txt', type: 'text/plain' }]);
      await textUntil(helper, 'b.txt');
      expect(/^before <FileLink title="a\.txt" [^>]*\/> <FileLink title="b\.txt" [^>]*\/>\n$/.test(await helper.text()), `one by one: ${JSON.stringify(await helper.text())}`);
      await helper.textSet('before \n');
      await helper.caretAt('before ', 7);
      await give(helper, 'paste', [{ name: 'giveup-a.txt', type: 'text/plain' }, { name: 'giveup-b.txt', type: 'text/plain' }]);
      await helper.wait(1500);
      expect((await helper.text()) === 'before \n', `given up: ${JSON.stringify(await helper.text())}`);
      await give(helper, 'paste', [{ name: 'together-alone.txt', type: 'text/plain' }]);
      await textUntil(helper, 'together-alone.txt');
      expect(!(await helper.text()).includes('files together'), `one file is taken by itself: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'file-take-12',
    title: 'a part of the page that takes files itself (data-file-own): a file dragged over it shows no mark of the editor, and dropped on it is its own: nothing is written into the document',
    async run(helper) {
      await hostBenchOpen(helper);
      await helper.textSet('a\n\n<Tray />\n\nb\n');
      const tray = helper.page.locator(`${PAPER_OF_PAGE} .cmt-tray`).first();
      await tray.waitFor({ timeout: 4000 });
      const box = await tray.boundingBox();
      await give(helper, 'drop', [{ name: 'for-the-tray.txt', type: 'text/plain' }], { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      await helper.wait(1500);
      expect((await tray.textContent()).includes('for-the-tray.txt'), `the tray took it: ${await tray.textContent()}`);
      expect((await helper.text()) === 'a\n\n<Tray />\n\nb\n', `nothing written: ${JSON.stringify(await helper.text())}`);
      expect((await helper.page.locator('.lv-drop-mark:visible, .lv-drag-ghost:visible').count()) === 0, 'no mark of the editor');
    },
  },
  {
    id: 'file-take-14',
    title: 'a picture on its way is a picture: shown another way, sized, put on a row, named, made a file, opened, cut and pasted, taken away; it arrives as it is by then, and what is open of it stays open',
    async run(helper) {
      const { page } = helper;
      const said = async (what, wanted) => { await arrivedUntil(helper); expect(shortOf(await helper.text()) === wanted, `${what}: ${JSON.stringify(await helper.text())}`); expect((await waitingCount(helper)) === 0, `${what}: nothing on its way any more`); };
      // each way it may be shown, chosen while it is on its way, seen at once
      await pictureOnWay(helper, 'a \n', 'a ', 'shot.png', 1500);
      await viewChoose(helper, 'Label');
      expect((await helper.text()) === 'a ![shot.png|label]()\n' && (await helper.box('.is-waiting .lv-compact-label .lv-file-pending-spin')), `a label at once: ${await helper.text()}`);
      await said('Label', 'a ![shot.png|label](@)\n');
      await pictureOnWay(helper, 'a \n', 'a ', 'shot.png', 1500);
      await viewChoose(helper, 'Icon');
      expect(await helper.box('.is-waiting .lv-compact-icon img'), 'an icon at once, its preview in it');
      await said('Icon', 'a ![shot.png|icon](@)\n');
      await pictureOnWay(helper, 'a b\n', 'a ', 'shot.png', 2600);
      await barPress(helper, /^M$/);
      await barPress(helper, /^Center$/);
      const drawn = await helper.box('.is-waiting img');
      expect(drawn.width > 400 && drawn.width <= 481, `sized at once: ${drawn.width}`);
      await said('sized, on a row', 'a\n![shot.png|center|480](@)\nb\n');
      // a file: its name with a spinning circle, and the text written so once it is there; a picture again before that
      await pictureOnWay(helper, 'a \n', 'a ', 'shot.png', 1500);
      await viewChoose(helper, 'File');
      expect((await helper.box('.is-waiting .lv-compact-label'))?.text.includes('shot.png') && (await page.locator(`${PAPER_OF_PAGE} .is-waiting img`).count()) === 0, 'as a file at once');
      await said('File', 'a <FileLink title="shot.png" src="@" type="image/png" />\n');
      await pictureOnWay(helper, 'a \n', 'a ', 'shot.png', 2200);
      await viewChoose(helper, 'File');
      await viewChoose(helper, 'Full');
      await said('File, then Full', 'a ![shot.png](@)\n');
      // named in its panel, which stays open with what is being typed as it arrives
      await pictureOnWay(helper, 'a \n', 'a ', 'shot.png', 2200);
      await viewChoose(helper, 'Label');
      await page.locator(`${PAPER_OF_PAGE} .lv-compact-label`).click();
      await page.locator('.lv-compact-panel img').waitFor({ timeout: 2000 });
      await page.locator('.lv-compact-panel-name').locator('[role="button"], span').first().click();
      await helper.key('ControlOrMeta+a');
      await helper.type('The hall');
      await arrivedUntil(helper);
      expect((await page.locator('.lv-compact-panel').count()) === 1, 'its panel stays as it arrives');
      await helper.type(' at noon');
      await helper.key('Enter');
      expect(shortOf(await helper.text()) === 'a ![The hall at noon|label](@)\n', `named: ${JSON.stringify(await helper.text())}`);
      // the list of Display open as it arrives stays, and what is chosen in it is done
      await pictureOnWay(helper, 'a \n', 'a ', 'shot.png', 900);
      await barPress(helper, /^Display$/);
      await arrivedUntil(helper);
      await page.locator('.lv-view-menu-item .lv-view-menu-label', { hasText: 'Icon' }).first().click({ timeout: 2000 });
      await helper.wait(150);
      expect(shortOf(await helper.text()) === 'a ![shot.png|icon](@)\n', `chosen after it arrived: ${JSON.stringify(await helper.text())}`);
      // cut and pasted elsewhere
      await pictureOnWay(helper, 'a \n\nlast \n', 'a ', 'shot.png', 2500);
      await helper.caretAt('![', 0);
      await helper.key('Shift+ArrowRight');
      await helper.key('ControlOrMeta+x');
      expect((await helper.text()) === 'a \n\nlast \n', `cut: ${JSON.stringify(await helper.text())}`);
      await helper.caretAt('last ', 5);
      await helper.key('ControlOrMeta+v');
      expect((await waitingCount(helper)) === 1, 'pasted, it is on its way there');
      await said('cut and pasted', 'a \n\nlast ![shot.png](@)\n');
      // taken away: it does not come back
      await pictureOnWay(helper, 'a \n', 'a ', 'shot.png', 900);
      await helper.key('Backspace');
      expect((await helper.text()) === 'a \n', `taken away: ${JSON.stringify(await helper.text())}`);
      await helper.wait(1300);
      expect((await helper.text()) === 'a \n', `it stays away: ${JSON.stringify(await helper.text())}`);
      // called as another one that is on its way: each address goes to its own
      await pictureOnWay(helper, 'a \n\nb \n', 'a ', 'image.png', 1200);
      await helper.caretAt('b ', 2);
      await give(helper, 'paste', [{ name: 'image.png', type: 'image/png', base64: PNG }]);
      await helper.wait(150);
      await helper.caretAt('b ', 0);
      await helper.type('- ');
      await arrivedUntil(helper, 2);
      const numberList = [...(await helper.text()).matchAll(/given-(\d+)/g)].map((match) => Number(match[1]));
      expect(numberList[1] === numberList[0] + 1, `the first given is the first: ${JSON.stringify(await helper.text())}`);
      await page.evaluate(() => { delete window.cmtFileKeepMs; });
    },
  },
  {
    id: 'file-take-15',
    title: 'a picture on its way, and undo: what was done to it, step by step, then the paste, whether it arrived meanwhile or not; done again, it is there whole',
    async run(helper) {
      const now = async () => shortOf(await helper.text());
      const stepsAre = async (what, key, wantedList) => { for (const wanted of wantedList) { await helper.key(key); await helper.wait(60); expect((await now()) === wanted, `${what}, ${key}: ${JSON.stringify(await now())}, not ${JSON.stringify(wanted)}`); } };
      const UNDO = 'ControlOrMeta+z';
      const REDO = 'ControlOrMeta+Shift+z';
      const doneToIt = async (keepMs) => {
        await pictureOnWay(helper, 'a \n', 'a ', 'shot.png', keepMs);
        await helper.type('typed');
        await viewChoose(helper, 'Label');
        await helper.caretAt('typed', 5);
      };
      // arrived before
      await doneToIt(900);
      await arrivedUntil(helper);
      expect((await now()) === 'a ![shot.png|label](@)typed\n', `arrived: ${await now()}`);
      await stepsAre('arrived', UNDO, ['a ![shot.png](@)typed\n', 'a ![shot.png](@)\n', 'a \n']);
      await stepsAre('arrived', REDO, ['a ![shot.png](@)\n', 'a ![shot.png](@)typed\n', 'a ![shot.png|label](@)typed\n']);
      await stepsAre('once more', UNDO, ['a ![shot.png](@)typed\n', 'a ![shot.png](@)\n', 'a \n']);
      // undone while it is on its way, arrived when it is nowhere, done again
      await doneToIt(1500);
      await stepsAre('on its way', UNDO, ['a ![shot.png]()typed\n', 'a ![shot.png]()\n', 'a \n']);
      await helper.wait(1700);
      expect((await now()) === 'a \n', `arrived while undone: ${await now()}`);
      await stepsAre('after it arrived', REDO, ['a ![shot.png](@)\n', 'a ![shot.png](@)typed\n', 'a ![shot.png|label](@)typed\n']);
      await helper.page.evaluate(() => { delete window.cmtFileKeepMs; });
    },
  },
  {
    id: 'file-take-16',
    title: 'pictures on their way in the cells of a grid: moved to another cell, made a file, one taken out, a cell typed in; each arrives where it is by then. An editor closed meanwhile (the field of a cell): it arrives all the same',
    async run(helper) {
      const { page } = helper;
      const cell = (index) => page.locator(`${PAPER_OF_PAGE} .lv-grid > [data-index="${index}"]`);
      const centerOf = async (index) => { const box = await cell(index).boundingBox(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };
      await page.evaluate(() => { window.cmtFileKeepMs = 1600; });
      await helper.textSet('\n');
      await helper.caretAt('\n', 0);
      await give(helper, 'paste', ['shot-1.png', 'shot-2.png', 'shot-3.png'].map((name) => ({ name, type: 'image/png', base64: PNG_WIDE })));
      await page.locator(`${PAPER_OF_PAGE} .lv-grid img.is-on-way`).nth(2).waitFor({ timeout: 2000 });
      // the first and the second change places
      await helper.drag(await centerOf(0), await centerOf(1));
      expect(/<li>!\[shot-2\.png\]\(\)<\/li><li>!\[shot-1\.png\]\(\)<\/li><li>!\[shot-3\.png\]\(\)<\/li>/.test(await helper.text()), `moved while on their way: ${await helper.text()}`);
      expect((await page.locator(`${PAPER_OF_PAGE} .lv-grid img.is-on-way`).count()) === 3, 'each still shown on its way');
      // the third is to be a file
      await cell(2).hover();
      await cell(2).locator('.lv-grid-tools .lv-view-menu-button').nth(1).click();
      await page.locator('.lv-view-menu-item .lv-view-menu-label', { hasText: 'File' }).click();
      await helper.wait(150);
      expect((await cell(2).locator('img').count()) === 0 && (await cell(2).innerText()).includes('shot-3.png'), 'as a file at once');
      await arrivedUntil(helper, 3);
      const text = await helper.text();
      const numberOf = (name) => Number(new RegExp(`${name}[^@]*?given-(\\d+)`).exec(text)?.[1]);
      expect(/<li>!\[shot-2\.png\]\(asset:given-\d+\)<\/li><li>!\[shot-1\.png\]\(asset:given-\d+\)<\/li><li><FileLink title="shot-3\.png" src="asset:given-\d+" type="image\/png" \/><\/li>/.test(text), `each where it is by then: ${text}`);
      expect(numberOf('shot-2\\.png') === numberOf('shot-1\\.png') + 1, `each its own address: ${text}`);
      // one taken out while it is on its way
      await helper.textSet('\n');
      await helper.caretAt('\n', 0);
      await give(helper, 'paste', ['a.png', 'b.png'].map((name) => ({ name, type: 'image/png', base64: PNG_WIDE })));
      await page.locator(`${PAPER_OF_PAGE} .lv-grid img.is-on-way`).nth(1).waitFor({ timeout: 2000 });
      await cell(0).hover();
      await cell(0).locator('[aria-label="Empty the cell"]').click();
      await arrivedUntil(helper, 1);
      await helper.wait(300);
      expect(/^<Grid columns=\{2\} rows=\{1\}><li><\/li><li>!\[b\.png\]\(asset:given-\d+\)<\/li><\/Grid>\n$/.test(await helper.text()), `one taken out stays out: ${await helper.text()}`);
      // among the words of a cell, its field left before the picture is there
      await helper.textSet('<Grid columns={2} rows={1}></Grid>\n\nend\n');
      await page.locator(`${PAPER_OF_PAGE} .lv-grid-cell`).first().click();
      await helper.wait(300);
      await helper.type('words ');
      await page.evaluate((base64) => {
        const view = (document.activeElement.cmTile ?? document.activeElement.cmView).view;
        const data = new DataTransfer();
        data.items.add(new File([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], 'in.png', { type: 'image/png' }));
        const { left, top } = view.dom.getBoundingClientRect();
        const init = { bubbles: true, cancelable: true, dataTransfer: data, clientX: left + 60, clientY: top + 8 };
        view.contentDOM.dispatchEvent(new DragEvent('dragover', init));
        view.contentDOM.dispatchEvent(new DragEvent('drop', init));
      }, PNG_WIDE);
      await helper.wait(250);
      expect((await helper.text()).includes('words') && (await helper.text()).includes('![in.png]()'), `given to the field: ${await helper.text()}`);
      const before = await helper.text();
      await helper.key('Tab');
      await helper.wait(150);
      expect((await helper.text()) === before && !before.includes('asset:'), `its field left, the text as it was, the picture not there yet: ${await helper.text()}`);
      await arrivedUntil(helper, 1);
      expect(/<li>words !\[in\.png\]\(asset:given-\d+\)/.test(await helper.text()), `it arrives in the cell: ${await helper.text()}`);
      await page.evaluate(() => { delete window.cmtFileKeepMs; });
    },
  },
];
