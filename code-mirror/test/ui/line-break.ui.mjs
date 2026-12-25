// The rules of line breaks in a line (code-mirror/doc/behavior/line-break.md):
// what is drawn where. What a field writes: test/behavior/line-break.test.js
import { benchSet, expect, wordTop } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';

const shownText = async (helper) => (await helper.rowList()).map((row) => row.text).join('\n');

export const checkList = [
  {
    id: 'line-break-1',
    title: '<br />, <br> and <br/> are drawn as line breaks, their tags never shown, in MDX and Markdown',
    async run(helper) {
      const { page } = helper;
      for (const format of ['MDX', 'Markdown']) {
        await benchSet(helper, format);
        const tag = format === 'MDX' ? '<br />' : '<br>';
        await helper.textSet(`some text${tag}after the break<br/>third\n\nend\n`);
        expect((await page.locator(`${PAPER} .lv-br`).count()) === 2, `${format}: two line breaks drawn`);
        const [some, after, third] = [await wordTop(page, 'some'), await wordTop(page, 'after the'), await wordTop(page, 'third')];
        expect(after > some + 5 && third > after + 5, `${format}: each on the next line of the screen (${some}, ${after}, ${third})`);
        expect(!(await shownText(helper)).includes('<br'), `${format}: no tag shown`);
      }
    },
  },
  {
    id: 'line-break-2',
    title: 'Left right after a line break puts the caret right before it in one press; Right back',
    async run(helper) {
      await helper.textSet('some text<br />after the break\n');
      const before = (await helper.text()).indexOf('<br />');
      await helper.caretAt('after the', 0);
      await helper.key('ArrowLeft');
      expect((await helper.caret()).head === before, `Left: right before it (${(await helper.caret()).head}, not ${before})`);
      await helper.key('ArrowRight');
      expect((await helper.caret()).head === before + 6, 'Right: right after it again');
    },
  },
  {
    id: 'line-break-3',
    title: 'Backspace right after a line break (Delete right before it) takes it away whole',
    async run(helper) {
      await helper.textSet('some text<br />after the break\n');
      await helper.caretAt('after the', 0);
      await helper.key('Backspace');
      expect((await helper.text()) === 'some textafter the break\n', `Backspace: ${JSON.stringify(await helper.text())}`);
      await helper.textSet('some text<br />after the break\n');
      await helper.caretAt('<br />', 0);
      await helper.key('Delete');
      expect((await helper.text()) === 'some textafter the break\n', `Delete: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'line-break-4',
    title: '<br /> in code in a line is text, shown as it is',
    async run(helper) {
      await helper.textSet('write `a<br />b` for it\n');
      expect((await helper.page.locator(`${PAPER} .lv-br`).count()) === 0, 'no line break drawn');
      expect((await shownText(helper)).includes('a<br />b'), 'the tag shown in the code');
    },
  },
];
