// The browser checks of what a feature of a host offers (code-mirror/doc/behavior/feature.md). They run on
// the bench of the test What a host adds, whose config has a feature of the test page that marks things
// (src/test/test-feature.js). The other benches have no feature: nothing of it is there.
import { expect } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';

async function benchOpen(helper) {
  await helper.page.locator('.side-list-item-label', { hasText: /^What a host adds$/ }).first().click();
  await helper.page.waitForSelector(`${PAPER} .cmt-held .cm-content`, { timeout: 30000 });
  await helper.wait(300);
}
// the switch of the feature in the label of the first code block of the document, the pointer on the label
const switchOf = async (helper) => {
  await helper.page.locator(`${PAPER} .cm-content > .cm-line .lv-code-label-name`).first().hover();
  await helper.wait(250);
  return helper.page.evaluate((paper) => {
    const tool = document.querySelector(`${paper} .cm-content > .cm-line .lv-code-label [data-tool]`);
    if (!tool) return null;
    const rect = tool.getBoundingClientRect();
    return { name: tool.dataset.tool, words: tool.textContent, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, isOn: tool.getAttribute('aria-pressed') === 'true' };
  }, PAPER);
};

export const checkList = [
  {
    id: 'feature-1',
    title: 'the switch of a feature stands in the label of a code block where the config has the feature, and nowhere else: pressed, the feature runs, and the switch shows the state it reads from the text',
    async run(helper) {
      const text = 'a\n\n```js\nconst plain = 1;\n```\n\nb\n';
      // the Playground has no feature
      await helper.textSet(text);
      await helper.page.waitForSelector(`${PAPER} .lv-code-label-name`);
      expect((await switchOf(helper)) === null, 'no switch where the config has no feature');
      await benchOpen(helper);
      await helper.textSet(text);
      await helper.page.waitForSelector(`${PAPER} .lv-code-label-name`);
      let tool = await switchOf(helper);
      expect(tool && tool.name === 'mark' && tool.words === 'Marked' && !tool.isOn, `the switch, off: ${JSON.stringify(tool)}`);
      await helper.page.mouse.click(tool.x, tool.y);
      await helper.wait(400);
      expect((await helper.text()) === 'a\n\n```js\n// marked\nconst plain = 1;\n```\n\nb\n', `pressed: ${JSON.stringify(await helper.text())}`);
      tool = await switchOf(helper);
      expect(tool && tool.isOn, `the switch, on: ${JSON.stringify(tool)}`);
      await helper.page.mouse.click(tool.x, tool.y);
      await helper.wait(400);
      expect((await helper.text()) === text && !(await switchOf(helper)).isOn, `pressed again: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'feature-2',
    title: 'the button of a feature stands among the buttons of a cell that holds one thing it is offered for: pressed, the cell says that it runs, and then holds what the feature answered',
    async run(helper) {
      await benchOpen(helper);
      const text = 'a\n\n<Grid columns={2} rows={1}><li><MdxBlock title="notes" text={"A document in a cell."} /></li><li>words</li></Grid>\n\nb\n';
      await helper.textSet(text);
      await helper.page.waitForSelector(`${PAPER} .lv-grid-cell`);
      await helper.wait(300);
      const cell = helper.page.locator(`${PAPER} .lv-grid-cell`).first();
      await cell.hover();
      await helper.wait(250);
      const button = cell.locator('.lv-grid-button[aria-label^="Mark it"]');
      expect((await button.count()) === 1, 'the button of the feature is among the buttons of the cell');
      // a cell of words is offered none
      await helper.page.locator(`${PAPER} .lv-grid-cell`).nth(1).hover();
      await helper.wait(250);
      expect((await helper.page.locator(`${PAPER} .lv-grid-cell`).nth(1).locator('.lv-grid-button[aria-label^="Mark it"]').count()) === 0, 'a cell of words has no such button');
      await cell.hover();
      await helper.wait(250);
      await button.click();
      await helper.wait(80);
      expect((await helper.page.locator(`${PAPER} .lv-grid-cell.cmt-mark-pending`).count()) === 1 && (await helper.text()) === text, 'while it runs: the cell says so, nothing is written yet');
      await helper.wait(600);
      expect((await helper.text()).includes('<MdxBlock title="NOTES" text={"A document in a cell."} />') && (await helper.page.locator(`${PAPER} .cmt-mark-pending`).count()) === 0, `after: ${JSON.stringify(await helper.text())}`);
    },
  },
];
