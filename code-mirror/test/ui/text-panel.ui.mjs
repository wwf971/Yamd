// The rules of text panels (code-mirror/doc/behavior/text-panel.md): what is
// drawn where. How one is read, what a new one is: test/behavior/text-panel.test.js
import { benchSet, expect, near, wordTop } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const TEXT = 'See <TextPanel title="Notes">first **point**<br />second line</TextPanel> for details.\n\n<TextPanel title="Plan" view="expanded">one<br />two</TextPanel>\n\nafter\n';

async function chipPress(helper, title) {
  const chip = helper.page.locator(`${PAPER} .lv-compact-label`).filter({ hasText: title }).first();
  const box = await chip.boundingBox();
  expect(box, `a label "${title}"`);
  await helper.click(box.x + box.width / 2, box.y + box.height / 2);
  await helper.wait(300);
}

// the panel a label opened: { text, isFocused, isField }, or null
const panelGet = (page) => page.evaluate(() => {
  const el = document.querySelector('.lv-label-panel');
  if (!el) return null;
  return { text: el.textContent, isFocused: el.contains(document.activeElement), isField: Boolean(el.querySelector('.lv-label-text-editor')) };
});

const rowTopList = async (helper) => (await helper.rowList()).map((row) => Math.round(row.top)).join(' ');

// a choice of the bar of the component under the pointer
async function barPress(helper, selector, label) {
  const box = await helper.box(selector);
  await helper.page.mouse.move(box.left + 4, box.top + box.height / 2);
  await helper.wait(200);
  await helper.page.locator(`${PAPER} .lv-comp-bar`).locator('.lv-comp-bar-seg-item, .lv-comp-bar-button').filter({ hasText: new RegExp(`^${label}$`) }).first().click();
  await helper.wait(300);
}

// a view chosen in Display of the bar of the component under the pointer (comp/ViewMenu.js)
async function displayChoose(helper, selector, label) {
  const box = await helper.box(selector);
  await helper.page.mouse.move(box.left + 4, box.top + box.height / 2);
  await helper.wait(200);
  await helper.page.locator(`${PAPER} .lv-comp-bar .lv-view-menu-button`).first().click();
  await helper.wait(200);
  await helper.page.locator('.lv-view-menu-item').filter({ hasText: label }).first().click();
  await helper.wait(300);
}

const slashNameList = (page) => page.evaluate(() => [...document.querySelectorAll('.lv-slash .lv-slash-item-name')].map((el) => el.textContent.trim()));

export const checkList = [
  {
    id: 'text-panel-1',
    title: 'a text panel in a line: its title as a label among the words, its tags never shown; no title: Untitled',
    async run(helper) {
      await helper.textSet(`${TEXT}\nAnd <TextPanel>no title</TextPanel> here.\n`);
      const rowList = await helper.rowList();
      const row = rowList.find((one) => one.text.startsWith('See'));
      const chip = await helper.box('.lv-compact-label');
      expect(chip && chip.text.includes('Notes'), 'a label with its title');
      expect(row && chip.top >= row.top && chip.bottom <= row.bottom + 1, 'the label in the line of the words around it');
      expect(row.text.includes('for details'), 'the words after it on the same line');
      expect(!rowList.some((one) => one.text.includes('<TextPanel')), 'no tag shown');
      const untitled = helper.page.locator(`${PAPER} .lv-compact-label`).filter({ hasText: 'Untitled' });
      expect((await untitled.count()) === 1, 'with no title: Untitled');
    },
  },
  {
    id: 'text-panel-2',
    title: 'expanded: a title line, its text under it, its line breaks drawn',
    async run(helper) {
      const { page } = helper;
      await helper.textSet(TEXT);
      const box = await helper.box('.lv-label-box');
      const head = await helper.box('.lv-label-box .lv-label-head');
      expect(box && head && head.text.includes('Plan'), 'a frame with its title line');
      const [one, two] = [await wordTop(page, 'one', `${PAPER} .lv-label-box-body`), await wordTop(page, 'two', `${PAPER} .lv-label-box-body`)];
      expect(one > head.bottom - 1 && two > one + 5, `its text under the title, its line break drawn (${head.bottom}, ${one}, ${two})`);
    },
  },
  {
    id: 'text-panel-3',
    title: 'written on lines of its own: read as a text panel, its lines kept',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('<TextPanel title="Block">\nline one\nline two\n</TextPanel>\n\nafter\n');
      await chipPress(helper, 'Block');
      const panel = await panelGet(page);
      expect(panel && panel.text.includes('line one') && panel.text.includes('line two'), 'its text in its panel');
      const [one, two] = [await wordTop(page, 'line one', '.lv-label-panel'), await wordTop(page, 'line two', '.lv-label-panel')];
      expect(two > one + 5, 'its lines kept as lines');
    },
  },
  {
    id: 'text-panel-4',
    title: 'a press on a label opens its text in a panel under it, focused; nothing moves',
    async run(helper) {
      const { page } = helper;
      await helper.textSet(TEXT);
      const before = await rowTopList(helper);
      const chip = await helper.box('.lv-compact-label');
      await chipPress(helper, 'Notes');
      const panel = await panelGet(page);
      expect(panel && panel.isField && panel.isFocused, 'its text open to be typed, the focus in it');
      expect(panel.text.includes('Notes') && panel.text.includes('second line'), 'its title line and its text');
      const panelBox = await page.evaluate(() => document.querySelector('.lv-label-panel').getBoundingClientRect().toJSON());
      expect(panelBox.top >= chip.bottom, 'under the label');
      expect((await rowTopList(helper)) === before, 'nothing on the page moved');
    },
  },
  {
    id: 'text-panel-5',
    title: 'what is typed in it is written between its tags as it is typed',
    async run(helper) {
      await helper.textSet(TEXT);
      await chipPress(helper, 'Notes');
      await helper.type(' more');
      expect((await helper.text()).includes('second line more</TextPanel>'), `written: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'text-panel-6',
    title: 'Enter in it: a line break, <br /> written, the text going on in the next line',
    async run(helper) {
      const { page } = helper;
      await helper.textSet(TEXT);
      await chipPress(helper, 'Notes');
      await helper.key('Enter');
      await helper.type('third');
      const text = await helper.text();
      expect(text.includes('second line<br />third</TextPanel> for details.'), `written: ${JSON.stringify(text)}`);
      expect(text.split('\n')[0].startsWith('See') && text.split('\n')[0].endsWith('for details.'), 'still one line');
      const [second, third] = [await wordTop(page, 'second', '.lv-label-panel'), await wordTop(page, 'third', '.lv-label-panel')];
      expect(third > second + 5, 'the text going on in the next line');
    },
  },
  {
    id: 'text-panel-7',
    title: 'the slash menu in it offers only what stands in a line',
    async run(helper) {
      await helper.textSet(TEXT);
      await chipPress(helper, 'Notes');
      await helper.type(' /');
      const nameList = await slashNameList(helper.page);
      expect(nameList.includes('/url') && nameList.includes('/panel'), `in a line: ${nameList.join(' ')}`);
      expect(!nameList.some((name) => ['/code', '/table', '/callout'].includes(name)), `no block: ${nameList.join(' ')}`);
    },
  },
  {
    id: 'text-panel-8',
    title: 'Escape closes its panel, the caret after the text panel',
    async run(helper) {
      await helper.textSet(TEXT);
      await chipPress(helper, 'Notes');
      await helper.key('Escape');
      expect(!(await panelGet(helper.page)), 'the panel closed');
      const caret = await helper.caret();
      expect(caret.before.endsWith('</TextPanel>') && caret.after.startsWith(' for details'), `the caret after it: ${JSON.stringify(caret.before.slice(-20))}`);
    },
  },
  {
    id: 'text-panel-9',
    title: 'a press on an expanded panel: a field over its text, where it stands; nothing moves; typed as it is typed',
    async run(helper) {
      await helper.textSet(TEXT);
      const before = await rowTopList(helper);
      const body = await helper.box('.lv-label-box-body');
      await helper.click(body.left + body.width / 2, body.top + 6);
      await helper.wait(300);
      const field = await helper.page.evaluate(() => document.querySelector('.lv-label-field-over')?.getBoundingClientRect().toJSON() || null);
      expect(field, 'a field open');
      expect(near(field.left, body.left, 1) && near(field.top, body.top, 1) && near(field.width, body.width, 1) && near(field.height, body.height, 2), `over its text (${JSON.stringify([field.left, field.top, field.width, field.height])} for ${JSON.stringify([body.left, body.top, body.width, body.height])})`);
      expect((await rowTopList(helper)) === before, 'nothing on the page moved');
      await helper.key('End');
      await helper.type(' three');
      expect((await helper.text()).includes('one<br />two three</TextPanel>'), `written: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'text-panel-10',
    title: 'Expanded in Display of its bar writes view="expanded"; Label takes the prop away',
    async run(helper) {
      await helper.textSet('See <TextPanel title="Notes">text</TextPanel> here.\n');
      await displayChoose(helper, '.lv-compact-label', 'Expanded');
      expect((await helper.text()).includes('<TextPanel title="Notes" view="expanded">'), `written: ${JSON.stringify(await helper.text())}`);
      expect(await helper.box('.lv-label-box'), 'drawn expanded');
      await displayChoose(helper, '.lv-label-box', 'Label');
      expect((await helper.text()).includes('<TextPanel title="Notes">text'), `taken away: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'text-panel-11',
    title: 'where the document is only read, a press on a label shows its text, never typed',
    async run(helper) {
      await helper.textSet(TEXT);
      await benchSet(helper, 'View');
      const text = await helper.text();
      await chipPress(helper, 'Notes');
      const panel = await panelGet(helper.page);
      expect(panel && panel.text.includes('second line') && !panel.isField, 'its text shown, no field');
      await helper.type('x');
      expect((await helper.text()) === text, 'nothing written');
    },
  },
  {
    id: 'text-panel-12',
    title: '/panel puts one at the caret in the line of an MDX document; a Markdown one does not offer it',
    async run(helper) {
      await helper.textSet('after\n');
      await helper.caretAt('after', 5);
      await helper.type(' /panel');
      await helper.key('Enter');
      expect(/^after <TextPanel title="[^"]*">[^\n]*<\/TextPanel> ?\n/.test(await helper.text()), `put in the line: ${JSON.stringify(await helper.text())}`);
      expect(await helper.box('.lv-compact-label'), 'drawn as a label');
      await benchSet(helper, 'Markdown');
      await helper.textSet('after\n');
      await helper.caretAt('after', 5);
      await helper.type(' /pan');
      expect(!(await slashNameList(helper.page)).includes('/panel'), 'not offered in Markdown');
    },
  },
  {
    id: 'text-panel-13',
    title: 'the panel of a label reaches from the label to the right edge of the text',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('- <TextPanel title="Note">first **point**<br />second line</TextPanel>\n- a longer line of text before the label at its end <TextPanel title="End">x</TextPanel>\n');
      const edge = await page.evaluate(() => {
        const text = document.querySelector('.cmt-paper:not(.cmt-paper-source) .cm-content');
        return text.getBoundingClientRect().right - parseFloat(getComputedStyle(text).paddingRight);
      });
      const measure = async (title) => {
        const chip = await page.locator('.cmt-paper:not(.cmt-paper-source) .lv-compact-label').filter({ hasText: title }).first().boundingBox();
        await chipPress(helper, title);
        const panel = await page.locator('.lv-float-panel').first().boundingBox();
        await page.keyboard.press('Escape');
        await helper.wait(200);
        return { chip, panel };
      };
      const note = await measure('Note');
      expect(note.panel && Math.abs(note.panel.x - note.chip.x) < 2, `from the label: ${note.panel?.x} and ${note.chip.x}`);
      expect(Math.abs(note.panel.x + note.panel.width - edge) < 2, `to the right edge of the text: ${note.panel.x + note.panel.width} and ${edge}`);
      const end = await measure('End');
      expect(end.panel.width >= 279 && Math.abs(end.panel.x + end.panel.width - edge) < 2 && end.panel.x <= end.chip.x, 'near the edge: further left, at least 280 px');
    },
  },
];
