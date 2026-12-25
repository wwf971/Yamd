// The rules of the properties of a component (code-mirror/doc/behavior/properties.md),
// on a grid, which has the most of them. What a number may be: test/behavior/properties.test.js
import { expect, near } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const GRID = '<Grid columns={3} rows={2}><li>one</li><li>two</li></Grid>';
const TEXT = `${GRID}\n\nafter\n`;
const textOf = (props) => TEXT.replace('rows={2}', `rows={2}${props ? ` ${props}` : ''}`);

export async function propertiesOpen(helper) {
  // (its button closes the panel when it is open)
  if ((await helper.page.locator('.lv-prop-panel').count()) > 0) return;
  await helper.page.locator(`${PAPER} .lv-grid-cell`).first().hover();
  await helper.page.locator(`${PAPER} .lv-comp-bar .lv-comp-bar-button`).filter({ hasText: /^Properties$/ }).first().click();
  await helper.page.locator('.lv-prop-panel .lv-num-field').first().waitFor();
  await helper.wait(60);
}
export const number = (helper, label) => helper.page.locator(`.lv-prop-panel .lv-num-field:has([aria-label="${label}"])`);
const value = (helper, label) => number(helper, label).locator('.lv-num-field-value');
const gridBox = (helper) => helper.box('.lv-grid');
const middle = (box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
// pressed and moved sideways, still held
async function dragHold(helper, locator, dx) {
  const at = middle(await locator.boundingBox());
  await helper.page.mouse.move(at.x, at.y);
  await helper.page.mouse.down();
  await helper.page.mouse.move(at.x + dx / 2, at.y, { steps: 3 });
  await helper.page.mouse.move(at.x + dx, at.y, { steps: 3 });
  await helper.wait(60);
}

export const checkList = [
  {
    id: 'properties-1',
    title: 'a number dragged sideways: the component drawn at it all the while, written once when let go, one undo',
    async run(helper) {
      await helper.textSet(TEXT);
      const before = await gridBox(helper);
      await propertiesOpen(helper);
      expect((await helper.page.locator('.lv-prop-panel input[type="number"]').count()) === 0, 'no browser number field');
      await dragHold(helper, value(helper, 'Width, The grid'), -80);
      const during = await gridBox(helper);
      expect(near(during.width, before.width - 100, 1.5), `drawn at it: ${before.width} then ${during.width}`);
      expect((await helper.text()) === TEXT, 'nothing written while it is dragged');
      await helper.page.mouse.up();
      await helper.wait(120);
      const set = Math.round(before.width) - 100;
      expect((await helper.text()) === textOf(`width={${set}}`), `written: ${await helper.text()}`);
      expect(near((await gridBox(helper)).width, set, 1), 'as it was drawn');
      // begun on + : a drag all the same, no step of it
      await dragHold(helper, number(helper, 'Width, The grid').locator('[aria-label^="More"]'), 16);
      await helper.page.mouse.up();
      await helper.wait(120);
      expect((await helper.text()) === textOf(`width={${set + 20}}`), `from its button: ${await helper.text()}`);
      // a number with decimals
      await dragHold(helper, value(helper, 'Height to width, Each cell'), 24);
      await helper.page.mouse.up();
      await helper.wait(120);
      expect((await helper.text()) === textOf(`width={${set + 20}} ratio={1.25}`), `decimals: ${await helper.text()}`);
      await helper.page.keyboard.press('Escape');
      await helper.caretAt('after', 0);
      for (let count = 0; count < 3; count += 1) await helper.key('ControlOrMeta+z');
      expect((await helper.text()) === TEXT, `one undo each: ${await helper.text()}`);
    },
  },
  {
    id: 'properties-2',
    title: 'let go on Cancel, or Escape: as it was, nothing written',
    async run(helper) {
      await helper.textSet(TEXT);
      const before = await gridBox(helper);
      await propertiesOpen(helper);
      for (const how of ['Cancel', 'Escape']) {
        await dragHold(helper, value(helper, 'Width, The grid'), -64);
        expect((await gridBox(helper)).width < before.width - 60, `${how}: drawn meanwhile`);
        if (how === 'Cancel') {
          const at = middle(await helper.page.locator('.lv-num-field-cancel').boundingBox());
          await helper.page.mouse.move(at.x, at.y, { steps: 3 });
          await helper.page.locator('.lv-num-field-cancel.is-here').waitFor({ timeout: 2000 });
        } else await helper.page.keyboard.press('Escape');
        await helper.page.mouse.up();
        await helper.wait(120);
        expect((await helper.text()) === TEXT && near((await gridBox(helper)).width, before.width, 0.6), `${how}: as it was`);
        expect((await helper.page.locator('.lv-num-field-cancel').count()) === 0 && (await helper.page.locator('.lv-prop-panel').count()) === 1, `${how}: Cancel gone, the panel there`);
      }
    },
  },
  {
    id: 'properties-3',
    title: 'typed, all of it selected; stepped; the bounds hold; Escape drops it',
    async run(helper) {
      await helper.textSet(TEXT);
      await propertiesOpen(helper);
      const ratio = value(helper, 'Height to width, Each cell');
      await ratio.click();
      await helper.type('1.333');
      await helper.key('Enter');
      expect((await helper.text()) === textOf('ratio={1.33}'), `typed: ${await helper.text()}`);
      await number(helper, 'Height to width, Each cell').locator('[aria-label^="Less"]').click();
      await helper.wait(100);
      expect((await helper.text()) === textOf('ratio={1.28}'), `a step: ${await helper.text()}`);
      await ratio.click();
      await helper.type('500');
      await helper.key('Enter');
      expect((await helper.text()) === textOf('ratio={10}'), `at most ten: ${await helper.text()}`);
      await ratio.click();
      await helper.type('3');
      await helper.key('Escape');
      expect((await helper.text()) === textOf('ratio={10}') && (await ratio.textContent()) === '10', 'Escape drops it, the panel stays');
    },
  },
  {
    id: 'properties-4',
    title: 'not set: what it is now, dimmed; ↺ takes a set one back; one decided by another is greyed, saying why',
    async run(helper) {
      await helper.textSet(TEXT);
      const box = await gridBox(helper);
      await propertiesOpen(helper);
      const width = value(helper, 'Width, The grid');
      expect((await width.textContent()) === String(Math.round(box.width)) && /is-empty/.test(await width.getAttribute('class')), `what it is now: ${await width.textContent()} of ${box.width}`);
      const back = helper.page.locator('.lv-prop-back[aria-label="Width: back to 120"]');
      expect(!(await back.isVisible()), 'nothing to take back');
      await number(helper, 'Width, Each cell').locator('[aria-label^="Less"]').click();
      await helper.wait(100);
      expect((await helper.text()) === textOf('cellWidth={115}'), `a step: ${await helper.text()}`);
      await back.click();
      await helper.wait(100);
      expect((await helper.text()) === TEXT, `taken back: ${await helper.text()}`);
      await helper.page.locator('.lv-prop-choice-item', { hasText: /^Full$/ }).click();
      await helper.wait(120);
      const cell = number(helper, 'Width, Each cell');
      expect(/is-disabled/.test(await cell.getAttribute('class')) && /its columns share it/.test(await cell.getAttribute('title')), 'greyed, saying why');
      const written = await helper.text();
      await cell.locator('[aria-label^="More"]').click();
      expect((await helper.text()) === written, 'and does nothing');
    },
  },
  {
    id: 'properties-5',
    title: 'the panel stands beside the component, and does not move while that grows',
    async run(helper) {
      await helper.textSet(TEXT);
      await propertiesOpen(helper);
      const panel = helper.page.locator('.lv-prop-panel');
      const before = await panel.boundingBox();
      const grid = await gridBox(helper);
      expect(before.x >= grid.right, `beside it: the panel at ${Math.round(before.x)}, the grid to ${Math.round(grid.right)}`);
      await dragHold(helper, value(helper, 'Width, The grid'), 60);
      await helper.page.mouse.up();
      await helper.wait(120);
      const after = await panel.boundingBox();
      expect(after.x === before.x && after.y === before.y, 'where it was');
    },
  },
];
