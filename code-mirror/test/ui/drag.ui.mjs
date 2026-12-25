// The browser checks of things dragged into a component, out of it and
// inside it (code-mirror/doc/behavior/drag.md).
import { expect, near } from './ui-helper.mjs';

const FOLDER = '<Folder title="Papers"><li>first</li><Folder title="Old"><li>older</li></Folder><li>last</li></Folder>';
const ROW = (path) => `.lv-folder-row[data-path="${path === '' ? '0' : `0/${path}`}"]`;

const pointOf = async (helper, selector, { x = 60, part = 0.5 } = {}) => {
  const box = await helper.box(selector);
  expect(box, `something at ${selector}`);
  return { x: box.left + Math.min(x, box.width / 2), y: box.top + box.height * part };
};
const folderSource = async (helper) => /<Folder[\s\S]*<\/Folder>/.exec(await helper.text())?.[0] ?? '';

// the grip of a thing of the text, shown by pointing at its words
async function gripPoint(helper, word) {
  const row = (await helper.rowList()).find((one) => one.text.includes(word));
  expect(row, `a line with ${word}`);
  const box = await helper.box('.cm-content');
  await helper.page.mouse.move(box.left + 60, (row.top + Math.min(row.bottom, row.top + 24)) / 2);
  await helper.wait(120);
  const grip = await helper.box('.lv-drag-grip.is-shown');
  expect(grip, `a grip beside ${word}`);
  return { x: (grip.left + grip.right) / 2, y: (grip.top + grip.bottom) / 2 };
}

export const checkList = [
  {
    id: 'drag-1',
    title: 'a thing of a folder dragged between two others: a line shows where; dropped, it stands there, in one step of undo',
    async run(helper) {
      await helper.textSet(`${FOLDER}\n`);
      const from = await pointOf(helper, ROW('2'));
      const to = await pointOf(helper, ROW('0'), { part: 0.2 });
      await helper.drag(from, to, {
        onOver: async () => {
          const shown = await helper.dragShown();
          const first = await helper.box(ROW('0'));
          expect(shown.name === 'last' && shown.mark?.type === 'line' && near(shown.mark.top, first.top, 2), `a line above it: ${JSON.stringify(shown)}`);
        },
      });
      expect((await folderSource(helper)) === '<Folder title="Papers"><li>last</li><li>first</li><Folder title="Old"><li>older</li></Folder></Folder>', `moved: ${await folderSource(helper)}`);
      await helper.key('Meta+z');
      expect((await folderSource(helper)) === FOLDER, 'one step back');
    },
  },
  {
    id: 'drag-2',
    title: 'over the middle of a folder: framed, and it goes into it; a folded one opens under a pointer that waits',
    async run(helper) {
      await helper.textSet(`${FOLDER}\n`);
      const old = await pointOf(helper, ROW('1'));
      await helper.click(old.x, old.y);
      expect(!(await helper.box(ROW('1/0'))), 'folded');
      const from = await pointOf(helper, ROW('2'));
      await helper.drag(from, old, {
        onOver: async () => {
          expect((await helper.dragShown()).mark?.type === 'box', 'framed');
          await helper.wait(900);
          expect(await helper.box(ROW('1/0')), 'it opened');
        },
      });
      expect((await folderSource(helper)) === '<Folder title="Papers"><li>first</li><Folder title="Old"><li>older</li><li>last</li></Folder></Folder>', `into it: ${await folderSource(helper)}`);
    },
  },
  {
    id: 'drag-3',
    title: 'under the last thing of a folder the pointer chooses, by going right or left: in the folder, or after it',
    async run(helper) {
      await helper.textSet(`${FOLDER}\n`);
      const from = await pointOf(helper, ROW('0'));
      const older = await helper.box(ROW('1/0'));
      const y = older.bottom - 4;
      await helper.drag(from, { x: older.left + 80, y });
      expect((await folderSource(helper)) === '<Folder title="Papers"><Folder title="Old"><li>older</li><li>first</li></Folder><li>last</li></Folder>', `in it: ${await folderSource(helper)}`);
      await helper.textSet(`${FOLDER}\n`);
      await helper.drag(from, { x: older.left + 16, y });
      expect((await folderSource(helper)) === '<Folder title="Papers"><Folder title="Old"><li>older</li></Folder><li>first</li><li>last</li></Folder>', `after it: ${await folderSource(helper)}`);
    },
  },
  {
    id: 'drag-4',
    title: 'a folder never goes into itself: said beside the pointer; Escape gives a drag up, nothing changes',
    async run(helper) {
      await helper.textSet(`${FOLDER}\n`);
      const from = await pointOf(helper, ROW('1'));
      await helper.drag(from, await pointOf(helper, ROW('1/0')), { onOver: async () => expect((await helper.dragShown()).why.includes('into itself'), `why: ${JSON.stringify(await helper.dragShown())}`) });
      expect((await folderSource(helper)) === FOLDER, 'unchanged');
      await helper.drag(from, await pointOf(helper, ROW('0'), { part: 0.2 }), { isGivenUp: true });
      expect((await folderSource(helper)) === FOLDER, 'given up');
      expect((await helper.dragShown()).name === null, 'nothing shown any more');
    },
  },
  {
    id: 'drag-5',
    title: 'a label of the text dragged into a folder: it goes there, out of its line; its panel does not open',
    async run(helper) {
      await helper.textSet(`see <UrlLink title="Docs" url="https://react.dev" /> here\n\n${FOLDER}\n`);
      const from = await pointOf(helper, '.lv-comp-inline .lv-compact-label');
      await helper.drag(from, await pointOf(helper, ROW('0'), { part: 0.8 }));
      expect((await helper.text()) === `see here\n\n${FOLDER.replace('<li>first</li>', '<li>first</li><li><UrlLink title="Docs" url="https://react.dev" /></li>')}\n`, `the text: ${await helper.text()}`);
      expect((await helper.page.locator('.lv-label-panel').count()) === 0, 'no panel');
    },
  },
  {
    id: 'drag-6',
    title: 'a thing of a folder dragged into a line of text: a caret shows where; it stands there, apart from the words',
    async run(helper) {
      await helper.textSet('one two\n\n<Folder title="P"><li>a</li><li><UrlLink title="Docs" url="https://react.dev" /></li></Folder>\n');
      const line = (await helper.rowList()).find((row) => row.text === 'one two');
      // between the two words: where the letter after the space starts
      const x = await helper.page.evaluate(() => window.cmtView.coordsAtPos(4, 1).left);
      const chip = await helper.box(`${ROW('1')} .lv-compact-label`);
      await helper.drag({ x: chip.left + 25, y: (chip.top + chip.bottom) / 2 }, { x, y: (line.top + line.bottom) / 2 }, { onOver: async () => expect((await helper.dragShown()).mark?.type === 'caret', 'a caret') });
      expect((await helper.text()) === 'one <UrlLink title="Docs" url="https://react.dev" /> two\n\n<Folder title="P"><li>a</li></Folder>\n', `the text: ${await helper.text()}`);
    },
  },
  {
    id: 'drag-7',
    title: 'a folder of a folder dragged into the text: a folder of its own; under the last line, on a line of its own',
    async run(helper) {
      await helper.textSet(`${FOLDER}\n\nend`);
      const from = await pointOf(helper, ROW('1'));
      const line = (await helper.rowList()).find((row) => row.text === 'end');
      await helper.drag(from, { x: from.x, y: line.bottom + 24 });
      expect((await helper.text()) === '<Folder title="Papers"><li>first</li><li>last</li></Folder>\n\nend\n\n<Folder title="Old"><li>older</li></Folder>', `the text: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'drag-8',
    title: 'a list item dragged by its grip into a folder: a thing of it, with items under it a folder; the list closes up, its numbers counted again',
    async run(helper) {
      await helper.textSet(`${FOLDER}\n\n1. one\n2. two\n   - in two\n3. three\n`);
      await helper.drag(await gripPoint(helper, 'two'), await pointOf(helper, ROW('2'), { part: 0.85 }));
      expect((await helper.text()) === '<Folder title="Papers"><li>first</li><Folder title="Old"><li>older</li></Folder><li>last</li><Folder title="two"><li>in two</li></Folder></Folder>\n\n1. one\n2. three\n', `the text: ${await helper.text()}`);
      await helper.drag(await gripPoint(helper, 'one'), await pointOf(helper, ROW('0'), { part: 0.2 }));
      expect((await helper.text()).startsWith('<Folder title="Papers"><li>one</li><li>first</li>') && (await helper.text()).endsWith('\n\n1. three\n'), `the second: ${await helper.text()}`);
    },
  },
  {
    id: 'drag-9',
    title: 'what takes lines of its own is refused by a folder, the pointer says why; beside the folder it still moves as before',
    async run(helper) {
      await helper.textSet(`${FOLDER}\n\n\`\`\`js\nconst a = 1;\n\`\`\`\n\nend\n`);
      await helper.drag(await gripPoint(helper, 'const a'), await pointOf(helper, ROW('0')), {
        onOver: async () => {
          const shown = await helper.dragShown();
          expect(shown.mark === null && shown.why.startsWith('A code block takes lines of its own'), `why: ${JSON.stringify(shown)}`);
        },
      });
      expect((await folderSource(helper)) === FOLDER && (await helper.text()).includes('```js'), 'nothing changed');
      const end = (await helper.rowList()).find((row) => row.text === 'end');
      const at = await gripPoint(helper, 'const a');
      await helper.drag(at, { x: at.x, y: end.bottom + 6 });
      expect((await helper.text()).trimEnd().endsWith('end\n\n```js\nconst a = 1;\n```'), `moved under it: ${await helper.text()}`);
    },
  },
  {
    id: 'drag-10',
    title: 'a row of a key-value table moved by its dots, into another table too; a label dropped on a table is the value of a new row',
    async run(helper) {
      await helper.textSet('<KeyValue><dt>a</dt><dd>1</dd><dt>b</dt><dd>2</dd></KeyValue>\n\n<KeyValue><dt>c</dt><dd>3</dd></KeyValue>\n\n<UrlLink title="Docs" url="https://react.dev" /> x\n');
      const gripOf = async (table, index) => {
        const row = helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-kv').nth(table).locator(`.lv-kv-row[data-index="${index}"]`);
        const box = await row.boundingBox();
        await helper.page.mouse.move(box.x + 30, box.y + box.height / 2);
        await helper.wait(80);
        return { grip: { x: box.x + 7, y: box.y + box.height / 2 }, box };
      };
      const second = await gripOf(0, 1);
      const first = await gripOf(0, 0);
      await helper.drag(first.grip, { x: first.grip.x + 40, y: second.box.y + second.box.height - 3 });
      expect((await helper.text()).startsWith('<KeyValue><dt>b</dt><dd>2</dd><dt>a</dt><dd>1</dd></KeyValue>'), `in its table: ${await helper.text()}`);
      const other = await gripOf(1, 0);
      const top = await gripOf(0, 0);
      await helper.drag(top.grip, { x: other.box.x + 40, y: other.box.y + other.box.height - 3 });
      expect((await helper.text()).startsWith('<KeyValue><dt>a</dt><dd>1</dd></KeyValue>\n\n<KeyValue><dt>c</dt><dd>3</dd><dt>b</dt><dd>2</dd></KeyValue>'), `into the other: ${await helper.text()}`);
      const now = await gripOf(0, 0);
      const chip = await helper.box('.lv-compact-label');
      await helper.drag({ x: chip.left + 20, y: (chip.top + chip.bottom) / 2 }, { x: now.box.x + 60, y: now.box.y + now.box.height - 3 });
      expect((await helper.text()).startsWith('<KeyValue><dt>a</dt><dd>1</dd><dt></dt><dd><UrlLink title="Docs" url="https://react.dev" /></dd></KeyValue>'), `a label: ${await helper.text()}`);
    },
  },
  {
    id: 'drag-11',
    title: 'a label, a picture moved in the text; a press that does not move still opens a label',
    async run(helper) {
      await helper.textSet('one <UrlLink title="Docs" url="https://react.dev" /> two three\n\n![p|240](asset:curl)\n\nend\n');
      await helper.page.waitForFunction(() => document.querySelector('.cmt-paper:not(.cmt-paper-source) .lv-picture img')?.naturalWidth > 0, null, { timeout: 6000 });
      const placeOf = (needle) => helper.page.evaluate((value) => {
        const view = window.cmtView;
        const at = view.coordsAtPos(view.state.doc.toString().indexOf(value), 1);
        return { x: at.left, y: (at.top + at.bottom) / 2 };
      }, needle);
      const chip = await helper.box('.lv-compact-label');
      await helper.drag({ x: chip.left + 20, y: (chip.top + chip.bottom) / 2 }, await placeOf('three'));
      expect((await helper.text()).startsWith('one two <UrlLink title="Docs" url="https://react.dev" /> three\n'), `the label: ${await helper.text()}`);
      const picture = await helper.box('.lv-picture-frame');
      // its lower half: over its upper left corner stands its bar
      await helper.drag({ x: picture.left + 120, y: picture.bottom - 20 }, await placeOf('end'));
      expect((await helper.text()) === 'one two <UrlLink title="Docs" url="https://react.dev" /> three\n\n![p|240](asset:curl) end\n', `the picture: ${JSON.stringify(await helper.text())}`);
      const now = await helper.box('.lv-compact-label');
      await helper.click(now.left + 20, (now.top + now.bottom) / 2);
      expect((await helper.page.locator('.lv-label-panel').count()) === 1, 'a press opens it');
    },
  },
];
