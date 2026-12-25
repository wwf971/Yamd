// The rules of dividers on the page (code-mirror/doc/behavior/divider.md):
// what is drawn where. What the text becomes: test/behavior/divider.test.js
import { expect, near } from './ui-helper.mjs';

const RULE = '.lv-rule-block';

// the rows between the row of a text and the divider: the empty lines shown there
async function rowsBetween(helper, text) {
  const rowList = await helper.rowList();
  const index = rowList.findIndex((row) => row.text === text);
  const ruleIndex = rowList.findIndex((row, at) => at > index && row.className.includes('lv-rule-block'));
  return rowList.slice(index + 1, ruleIndex);
}

export const checkList = [
  {
    id: 'divider-1',
    title: 'a divider is a line on a row of its own, never its dashes, also with the caret beside it',
    async run(helper) {
      await helper.textSet('text\n\n---\n\nafter\n');
      const rule = await helper.box(RULE);
      expect(rule && rule.text === '', 'the divider is drawn as a row with no text');
      for (const offset of [0, 3]) {
        await helper.caretAt('---', offset);
        const rowList = await helper.rowList();
        expect(!rowList.some((row) => row.text.includes('---')), `no "---" on the page with the caret ${offset ? 'on its right' : 'on its left'}`);
      }
    },
  },
  {
    id: 'divider-3',
    title: 'dashes typed under text stay on the line where they are typed',
    async run(helper) {
      await helper.textSet('text\n\nnext\n');
      await helper.caretAt('text\n', 5);
      const rowList = await helper.rowList();
      const top = rowList[rowList.findIndex((row) => row.text === 'text') + 1].top;
      for (const dashes of ['-', '--']) {
        await helper.type('-');
        const row = (await helper.rowList()).find((one) => one.text === dashes);
        expect(row && near(row.top, top), `"${dashes}" at ${row ? Math.round(row.top) : 'none'}, where the line was typed: ${Math.round(top)}`);
      }
      await helper.type('-');
      const rule = await helper.box(RULE);
      expect(rule && near(rule.top, top), `the divider at ${rule ? Math.round(rule.top) : 'none'}, where the line was typed: ${Math.round(top)}`);
    },
  },
  {
    id: 'divider-4',
    title: 'Enter at the end of the text above a divider shows one new line',
    async run(helper) {
      await helper.textSet('text\n\n---\n\nafter\n');
      expect((await rowsBetween(helper, 'text')).length === 0, 'no empty line shown between the text and the divider');
      await helper.caretAt('text', 4);
      await helper.key('Enter');
      const between = await rowsBetween(helper, 'text');
      expect(between.length === 1 && between[0].text === '', `one empty line between the text and the divider, seen: ${between.length}`);
    },
  },
  {
    id: 'divider-5',
    title: 'a click on a divider puts the caret beside it, as tall as its row',
    async run(helper) {
      await helper.textSet('text\n\n---\n\nafter\n');
      const rule = await helper.box(RULE);
      await helper.click(rule.left + rule.width / 2, rule.top + rule.height / 2);
      const caret = await helper.unitCaret();
      expect(caret, 'a caret drawn beside the divider');
      expect(near(caret.height, rule.height, 3), `as tall as its row: ${Math.round(caret.height)} for ${Math.round(rule.height)}`);
      expect(near(caret.left, rule.left, 8) || near(caret.left, rule.right, 8), 'on its left or its right');
    },
  },
  {
    id: 'divider-6',
    title: 'Right from the line above: the left of the divider, then its right; Left back',
    async run(helper) {
      await helper.textSet('text\n\n---\n\nafter\n');
      const rule = await helper.box(RULE);
      await helper.caretAt('text', 4);
      await helper.key('ArrowRight');
      let caret = await helper.unitCaret();
      expect(caret && near(caret.left, rule.left, 8), 'Right: on the left of the divider');
      await helper.key('ArrowRight');
      caret = await helper.unitCaret();
      expect(caret && near(caret.left, rule.right, 8), 'Right again: on its right');
      await helper.key('ArrowLeft');
      caret = await helper.unitCaret();
      expect(caret && near(caret.left, rule.left, 8), 'Left: on its left again');
    },
  },
  {
    id: 'divider-7',
    title: 'Up from the start of the line under a divider: its left; Up again: the line above',
    async run(helper) {
      await helper.textSet('text\n\n---\nafter\n');
      const rule = await helper.box(RULE);
      await helper.caretAt('after', 0);
      await helper.key('ArrowUp');
      const caret = await helper.unitCaret();
      expect(caret && near(caret.left, rule.left, 8), 'Up: on the left of the divider');
      await helper.key('ArrowUp');
      expect((await helper.caret()).line === 'text', 'Up again: the line above the divider');
      await helper.key('ArrowDown');
      expect(await helper.unitCaret(), 'Down from above: beside the divider again');
    },
  },
  {
    id: 'divider-11',
    title: 'Enter on the right of a divider: a new line under it',
    async run(helper) {
      await helper.textSet('text\n\n---\n\nafter\n');
      const rule = await helper.box(RULE);
      await helper.caretAt('---', 3);
      await helper.key('Enter');
      const caret = await helper.caret();
      expect(caret.line === '', 'the caret on a new empty line');
      const rowList = await helper.rowList();
      const ruleIndex = rowList.findIndex((row) => row.className.includes('lv-rule-block'));
      expect(rowList[ruleIndex + 1] && rowList[ruleIndex + 1].text === '' && near(rowList[ruleIndex + 1].top, rule.bottom, 3), 'the new line right under the divider');
    },
  },
  {
    id: 'divider-12',
    title: 'Backspace on the right of a divider takes it away whole',
    async run(helper) {
      await helper.textSet('text\n\n---\nafter\n');
      await helper.caretAt('---', 3);
      await helper.key('Backspace');
      expect(!(await helper.box(RULE)), 'no divider drawn');
      expect(!(await helper.text()).includes('---'), 'no dashes in the text');
    },
  },
  {
    id: 'divider-13',
    title: 'Backspace on the left of a divider deletes nothing, the caret goes above',
    async run(helper) {
      await helper.textSet('text\n\n---\n\nafter\n');
      const before = await helper.text();
      await helper.caretAt('---', 0);
      await helper.key('Backspace');
      expect((await helper.text()) === before, 'the text unchanged');
      const caret = await helper.caret();
      expect(caret.line === 'text' && caret.after === '', 'the caret at the end of the text above');
    },
  },
  {
    id: 'divider-14',
    title: 'Shift + Right on its left selects it whole, framed, the caret on its right; Delete takes it away',
    async run(helper) {
      await helper.textSet('text\n\n---\n\nafter\n');
      const rule = await helper.box(RULE);
      await helper.caretAt('---', 0);
      await helper.key('Shift+ArrowRight');
      expect(await helper.box('.lv-unit-selected'), 'the divider framed as selected');
      const caret = await helper.unitCaret();
      expect(caret && near(caret.left, rule.right, 8), 'the caret drawn on its right');
      await helper.key('Shift+ArrowLeft');
      await helper.caretAt('---', 3);
      await helper.key('Shift+ArrowLeft');
      const caretBack = await helper.unitCaret();
      expect(caretBack && near(caretBack.left, rule.left, 8), 'Shift + Left on its right: the caret drawn on its left');
      await helper.key('Delete');
      const text = await helper.text();
      expect(!text.includes('---') && !text.includes('\n\n\n'), `taken away, no two empty lines in a row: ${JSON.stringify(text)}`);
    },
  },
];
