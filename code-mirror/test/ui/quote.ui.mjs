// The rules of quotes on the page (code-mirror/doc/behavior/quote.md): what
// is drawn where. What the text becomes: test/behavior/quote.test.js
import { expect, near } from './ui-helper.mjs';

const rowOf = async (helper, text) => (await helper.rowList()).find((row) => row.text === text);

// where the caret is drawn: { left, top, bottom }
const caretCoords = (helper) => helper.page.evaluate(() => {
  const view = window.cmtView;
  return view.coordsAtPos(view.state.selection.main.head);
});

const caretAtEnd = async (helper) => {
  await helper.page.evaluate(() => {
    const view = window.cmtView;
    view.focus();
    view.dispatch({ selection: { anchor: view.state.doc.length } });
  });
  await helper.wait(150);
};

// the left of the first letter of a text on the page
const letterLeft = (helper, needle) => helper.page.evaluate((value) => {
  const content = document.querySelector('.cmt-paper:not(.cmt-paper-source) .cm-content');
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const index = node.textContent.indexOf(value);
    if (index < 0) continue;
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + 1);
    return range.getBoundingClientRect().left;
  }
  return null;
}, needle);

export const checkList = [
  {
    id: 'quote-1',
    title: 'a quote is drawn with its bar, never its ">", and nothing moves when the caret comes',
    async run(helper) {
      await helper.textSet('text\n\n> a quote\n> more of it\n\nafter\n');
      const before = await rowOf(helper, 'a quote');
      const leftBefore = await letterLeft(helper, 'a quote');
      expect(before && before.className.includes('lv-quote-line'), 'drawn as a line of a quote');
      for (const offset of [0, 2, 9]) {
        await helper.caretAt('> a quote', offset);
        const rowList = await helper.rowList();
        expect(!rowList.some((row) => row.text.includes('>')), `no ">" on the page, the caret at ${offset}`);
        const row = await rowOf(helper, 'a quote');
        expect(near(row.top, before.top, 0.5) && near(await letterLeft(helper, 'a quote'), leftBefore, 0.5), 'nothing moved');
      }
    },
  },
  {
    id: 'quote-2',
    title: 'the empty line ending a quote is no line on the page; two quotes stay two',
    async run(helper) {
      await helper.textSet('> a quote\n\nafter\n');
      const quote = await rowOf(helper, 'a quote');
      const after = await rowOf(helper, 'after');
      expect(near(after.top, quote.bottom, 1), 'the text after the quote right under it');
      await helper.textSet('> one\n\n> two\n');
      const rowList = await helper.rowList();
      expect(rowList[1].text === '' && !rowList[1].className.includes('lv-quote-line'), 'an empty line between two quotes');
    },
  },
  {
    id: 'quote-3',
    title: 'text typed right under a quote stays on its row, out of the quote',
    async run(helper) {
      await helper.textSet('> a quote\n');
      await caretAtEnd(helper);
      const empty = (await helper.rowList())[1];
      await helper.type('q');
      expect((await helper.text()) === '> a quote\n\nq', `the text: ${JSON.stringify(await helper.text())}`);
      const row = await rowOf(helper, 'q');
      expect(row && !row.className.includes('lv-quote-line'), 'not a line of the quote');
      expect(near(row.top, empty.top, 1), `typed at ${Math.round(empty.top)}, drawn at ${Math.round(row.top)}`);
    },
  },
  {
    id: 'quote-5',
    title: 'Enter, Enter at the end of a quote leaves it: the caret right under it',
    async run(helper) {
      await helper.textSet('> a quote\n');
      await helper.caretAt('a quote', 7);
      await helper.key('Enter');
      expect((await helper.caret()).line === '> ', `a line of the quote: ${JSON.stringify((await helper.caret()).line)}`);
      await helper.key('Enter');
      const quote = await rowOf(helper, 'a quote');
      const caret = await caretCoords(helper);
      expect(near(caret.top, quote.bottom, 3), `the caret at ${Math.round(caret.top)}, right under the quote at ${Math.round(quote.bottom)}`);
      await helper.type('x');
      const row = await rowOf(helper, 'x');
      expect(!(await helper.text()).includes('> x') && row && !row.className.includes('lv-quote-line'), `what is typed out of the quote: ${JSON.stringify(await helper.text())}`);
      expect(near(row.top, quote.bottom, 1), 'right under the quote');
    },
  },
];
