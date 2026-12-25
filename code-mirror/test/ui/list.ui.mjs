// The rules of lists on the page (code-mirror/doc/behavior/list.md): what
// is drawn where. What the text becomes: test/behavior/list.test.js
import { caretSeen, expect, near } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';

// where the first letter of a text stands on the page: { left, top, bottom, fontSize }
function letterBox(helper, needle) {
  return helper.page.evaluate(([paper, value]) => {
    const content = document.querySelector(`${paper} .cm-content`);
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const index = node.textContent.indexOf(value);
      if (index < 0) continue;
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const rect = range.getBoundingClientRect();
      return { left: rect.left, top: rect.top, bottom: rect.bottom, fontSize: parseFloat(getComputedStyle(node.parentElement).fontSize) };
    }
    return null;
  }, [PAPER, needle]);
}

// the markers of the items, in order: { left, right, text, isDot, isTask, dotSize, gap, fontSize }
function markList(helper) {
  return helper.page.evaluate((paper) => [...document.querySelectorAll(`${paper} .lv-li-mark`)].map((el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      text: el.textContent,
      isDot: el.classList.contains('is-dot'),
      isTask: el.classList.contains('is-task'),
      dotSize: parseFloat(getComputedStyle(el, '::before').width) || 0,
      gap: parseFloat(style.paddingRight),
      fontSize: parseFloat(style.fontSize),
    };
  }), PAPER);
}

// where the things of the rows start: a line's own left edge (--lv-edge), a
// block's box. [{ text, edge, className }]
function edgeList(helper) {
  return helper.page.evaluate((paper) => [...document.querySelectorAll(`${paper} .cm-content > *`)].map((el) => {
    const rect = el.getBoundingClientRect();
    const isBlock = el.classList.contains('lv-block');
    const edge = isBlock ? rect.left : rect.left + (parseFloat(getComputedStyle(el).getPropertyValue('--lv-edge')) || 0);
    const quoteStep = parseFloat(getComputedStyle(el).getPropertyValue('--lv-quote-step')) || 0;
    return { text: el.textContent, edge, quoteBar: edge - quoteStep, className: el.className };
  }), PAPER);
}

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

const rowOf = async (helper, text) => (await helper.rowList()).find((row) => row.text === text);

// the grip shown beside what the pointer is over: its box and its dots
async function gripAt(helper, x, y) {
  await helper.page.mouse.move(x, y);
  await helper.wait(200);
  return helper.page.evaluate(() => {
    const el = document.querySelector('.lv-drag-grip.is-shown');
    if (!el) return null;
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const tile = parseFloat(style.backgroundSize) || 0;
    const width = rect.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = rect.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, column: Math.round(width / tile), row: Math.round(height / tile) };
  });
}

// a drag by the grip of a row, the pointer let go at (x, y) moved from the grip
async function dragRow(helper, rowText, dx, toY, { isLineChecked = false } = {}) {
  const row = await rowOf(helper, rowText);
  const grip = await gripAt(helper, 420, (row.top + row.bottom) / 2);
  expect(grip, `a grip beside "${rowText}"`);
  const startX = grip.left + 9;
  const startY = grip.top + 9;
  await helper.page.mouse.move(startX, startY);
  await helper.page.mouse.down();
  await helper.page.mouse.move(startX + dx, toY, { steps: 8 });
  await helper.wait(150);
  if (isLineChecked) {
    const isLineShown = await helper.page.evaluate(() => Boolean(document.querySelector('.lv-drag-line.is-shown')));
    expect(isLineShown, 'a line shows where it would go');
  }
  await helper.page.mouse.up();
  await helper.wait(250);
}

// the first component of the document dragged by its grip to a height (null: let go over
// the grip), moved dx to a side: the line and the words shown right before it is let go
async function thingDrag(helper, { dx, y }) {
  const box = await helper.box('.lv-comp, .lv-table');
  const grip = await gripAt(helper, box.left + 24, box.top + 8);
  expect(grip, 'a grip beside the component');
  const startX = grip.left + 9;
  const startY = grip.top + 9;
  await helper.page.mouse.move(startX, startY);
  await helper.page.mouse.down();
  await helper.page.mouse.move(startX + 3, startY + 5, { steps: 2 });
  await helper.page.mouse.move(startX + dx, y ?? startY, { steps: 4 });
  await helper.wait(60);
  const shown = await helper.page.evaluate(() => {
    const el = document.querySelector('.lv-drag-line.is-shown');
    const rect = el?.getBoundingClientRect();
    return {
      line: el ? { left: rect.left, right: rect.right, top: (rect.top + rect.bottom) / 2, isItem: el.classList.contains('is-item') } : null,
      note: document.querySelector('.lv-drag-ghost-note')?.textContent ?? '',
    };
  });
  await helper.page.mouse.up();
  await helper.wait(120);
  return shown;
}

export const checkList = [
  {
    id: 'list-1',
    title: 'what an item holds is drawn at the text of the item, at any depth',
    async run(helper) {
      await helper.textSet('- alpha\n  - beta\n    ```js\n    x\n    ```\n    <Callout type="info">\n    kids\n    </Callout>\n    | t |\n    | - |\n    | 1 |\n\n    > quoted\n\nend\n');
      const beta = await letterBox(helper, 'beta');
      const edges = await edgeList(helper);
      const code = edges.find((one) => one.className.includes('lv-code-first'));
      const blockList = edges.filter((one) => one.className.includes('lv-block'));
      const quote = edges.find((one) => one.className.includes('lv-quote-line'));
      expect(code && near(code.edge, beta.left, 1.5), `the code block at ${code && Math.round(code.edge)}, the text of the item at ${Math.round(beta.left)}`);
      expect(blockList.length === 2, `the callout and the table drawn as blocks: ${blockList.length}`);
      for (const block of blockList) expect(near(block.edge, beta.left, 1.5), `a block at ${Math.round(block.edge)}, the text of the item at ${Math.round(beta.left)}`);
      expect(quote && near(quote.quoteBar, beta.left, 1.5), `the bar of the quote at ${quote && Math.round(quote.quoteBar)}, the text of the item at ${Math.round(beta.left)}`);
    },
  },
  {
    id: 'list-2',
    title: 'a component in the line of an item is as wide as it draws: the caret right after it',
    async run(helper) {
      await helper.textSet('- <Counter count={2} />\n- b\n');
      await helper.caretAt(' />', 3);
      const comp = await helper.box('.lv-comp-inline');
      expect(comp, 'the counter drawn in the line');
      const line = await helper.box('.cm-line.lv-li-first');
      const caret = await caretCoords(helper);
      expect(near(caret.left, comp.right, 2), `the caret at ${Math.round(caret.left)}, the counter ends at ${Math.round(comp.right)}`);
      expect(comp.width < line.width / 2, `the counter as wide as it draws: ${Math.round(comp.width)} of a row of ${Math.round(line.width)}`);
    },
  },
  {
    id: 'list-3',
    title: 'a level steps in by 0.96 of the size of the text',
    async run(helper) {
      await helper.textSet('- alpha\n  - beta\n    - gamma\n');
      const [alpha, beta, gamma] = [await letterBox(helper, 'alpha'), await letterBox(helper, 'beta'), await letterBox(helper, 'gamma')];
      const step = 0.96 * alpha.fontSize;
      expect(near(beta.left - alpha.left, step, 1), `a step of ${(beta.left - alpha.left).toFixed(1)}, expected ${step.toFixed(1)}`);
      expect(near(gamma.left - beta.left, step, 1), `a step of ${(gamma.left - beta.left).toFixed(1)}, expected ${step.toFixed(1)}`);
    },
  },
  {
    id: 'list-4',
    title: 'the bullet is a dot of 0.4 with a gap of 0.32; as large before a code block',
    async run(helper) {
      await helper.textSet('- text\n- ```js\n  x\n  ```\n');
      const [text, code] = await markList(helper);
      expect(text.isDot && code.isDot, 'two dots');
      expect(near(text.dotSize, 0.4 * text.fontSize, 0.5), `a dot of ${text.dotSize.toFixed(1)}, expected ${(0.4 * text.fontSize).toFixed(1)}`);
      expect(near(text.gap, 0.32 * text.fontSize, 0.5), `a gap of ${text.gap.toFixed(1)}, expected ${(0.32 * text.fontSize).toFixed(1)}`);
      expect(near(code.dotSize, text.dotSize, 0.3), `the dot before the code block ${code.dotSize.toFixed(1)}, before text ${text.dotSize.toFixed(1)}`);
      const letter = await letterBox(helper, 'text');
      expect(near(letter.left, text.right, 1), 'the text right after the gap');
    },
  },
  {
    id: 'list-5',
    title: 'the items of a numbered list start their text at one column',
    async run(helper) {
      await helper.textSet('8. eight\n9. nine\n10. ten\n');
      const leftList = [await letterBox(helper, 'eight'), await letterBox(helper, 'nine'), await letterBox(helper, 'ten')].map((box) => box.left);
      expect(near(leftList[0], leftList[1], 0.5) && near(leftList[1], leftList[2], 0.5), `the text at ${leftList.map(Math.round).join(', ')}`);
    },
  },
  {
    id: 'list-6',
    title: 'a task keeps its bullet or its number before its box',
    async run(helper) {
      await helper.textSet('- [ ] task\n\n1. [x] done\n');
      const [dot, number] = await markList(helper);
      const boxList = await helper.page.evaluate((paper) => [...document.querySelectorAll(`${paper} .lv-task-box`)].map((el) => el.getBoundingClientRect().left), PAPER);
      expect(dot && dot.isDot && dot.dotSize > 0, 'the bullet of the task drawn');
      expect(number && number.text === '1.', `the number of the task drawn: ${number && number.text}`);
      expect(boxList.length === 2, 'two boxes');
      expect(dot.right <= boxList[0] + 0.5 && number.right <= boxList[1] + 0.5, 'each box after its bullet or number');
    },
  },
  {
    id: 'list-7',
    title: '"[]" typed at the start of an item is a box at once',
    async run(helper) {
      await helper.textSet('- ');
      await caretAtEnd(helper);
      await helper.type('[]');
      expect((await helper.text()) === '- [ ] ', `the text: ${JSON.stringify(await helper.text())}`);
      expect(await helper.box('.lv-task-box'), 'a box drawn');
      expect((await helper.caret()).head === 6, 'the caret after the box');
      await helper.type('milk');
      expect((await helper.text()) === '- [ ] milk', `typed after the box: ${JSON.stringify(await helper.text())}`);
      // elsewhere: text
      await helper.textSet('an array ');
      await caretAtEnd(helper);
      await helper.type('[]');
      expect((await helper.text()) === 'an array []', `elsewhere text: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'list-8',
    title: 'Backspace right after a box takes it away whole',
    async run(helper) {
      await helper.textSet('- [ ] task\n');
      await helper.caretAt('task', 0);
      await helper.key('Backspace');
      expect((await helper.text()) === '- task\n', `the text: ${JSON.stringify(await helper.text())}`);
      expect(!(await helper.box('.lv-task-box')), 'no box drawn');
      const [mark] = await markList(helper);
      expect(mark && mark.isDot, 'a plain item, its bullet kept');
    },
  },
  {
    id: 'list-9',
    title: 'Enter right after a block that ends its item: a new empty item under it',
    async run(helper) {
      await helper.textSet('- a\n  <Callout type="info">\n  kids\n  </Callout>\n- b\n');
      await helper.caretAt('</Callout>', 10);
      await helper.key('Enter');
      expect((await helper.text()) === '- a\n  <Callout type="info">\n  kids\n  </Callout>\n- \n- b\n', `after a callout: ${JSON.stringify(await helper.text())}`);
      const callout = await helper.box('.lv-block');
      const caret = await caretCoords(helper);
      expect(caret.top >= callout.bottom - 1, 'the caret under the callout');
      expect((await markList(helper)).length === 3, 'a bullet for the new item');
      // the last line of a code block, numbered
      await helper.textSet('1. a\n   ```js\n   x\n   ```\n2. b\n');
      await helper.caretAt('x\n', 1);
      await helper.key('Enter');
      expect((await helper.text()) === '1. a\n   ```js\n   x\n   ```\n2. \n3. b\n', `after a code block: ${JSON.stringify(await helper.text())}`);
      expect((await helper.caret()).line === '2. ', 'the caret on the new item');
    },
  },
  {
    id: 'list-12',
    title: 'Backspace right before a block under a list: the block goes into the item, drawn at its text, right under it (no empty line)',
    async run(helper) {
      await helper.textSet('- alpha\n\n<Callout type="info">\nkids\n</Callout>\n');
      const before = await helper.box('.lv-block');
      await helper.caretAt('<Callout', 0);
      await helper.key('Backspace');
      expect((await helper.text()) === '- alpha\n  <Callout type="info">\n  kids\n  </Callout>\n', `the text: ${JSON.stringify(await helper.text())}`);
      const after = await helper.box('.lv-block');
      const alpha = await letterBox(helper, 'alpha');
      expect(near(after.left, alpha.left, 1.5) && after.left > before.left, `the callout at ${Math.round(after.left)}, the text of the item at ${Math.round(alpha.left)}`);
      // the code block made a block of the top (list-38), then given back: no empty line in the item
      await helper.textSet('- aaa\n- ```js\n  x\n  ```\n');
      await helper.caretAt('```js', 0);
      await helper.key('Backspace');
      await helper.key('Backspace');
      expect((await helper.text()) === '- aaa\n  ```js\n  x\n  ```\n', `back into the item: ${JSON.stringify(await helper.text())}`);
      const item = await rowOf(helper, 'aaa');
      const code = (await helper.rowList()).find((row) => row.className.includes('lv-code-first'));
      expect(code && near(code.top, item.bottom, 4), `the code block right under "aaa" (${Math.round(code?.top)}, ${Math.round(item.bottom)})`);
    },
  },
  {
    id: 'list-13',
    title: '"- " typed right before a block makes it the text of a new item',
    async run(helper) {
      await helper.textSet('text\n\n```js\nx\n```\n');
      await helper.caretAt('```js', 0);
      await helper.type('- ');
      expect((await helper.text()) === 'text\n\n- ```js\n  x\n  ```\n', `the text: ${JSON.stringify(await helper.text())}`);
      const rowList = await helper.rowList();
      const codeRow = rowList.find((row) => row.className.includes('lv-code-first'));
      expect(codeRow && codeRow.className.includes('lv-li-first'), 'the code block on the row of the item');
      const [mark] = await markList(helper);
      expect(mark && mark.isDot && mark.top >= codeRow.top - 1 && mark.top < codeRow.bottom, 'its bullet beside the code block');
    },
  },
  {
    id: 'list-14',
    title: 'a line typed right under an item stays on its row, out of the item',
    async run(helper) {
      await helper.textSet('- an item\n');
      await caretAtEnd(helper);
      const empty = (await helper.rowList())[1];
      await helper.type('q');
      expect((await helper.text()) === '- an item\n\nq', `the text: ${JSON.stringify(await helper.text())}`);
      const row = await rowOf(helper, 'q');
      expect(row && !row.className.includes('lv-li-line'), 'not a line of the item');
      expect(near(row.top, empty.top, 1), `typed at ${Math.round(empty.top)}, drawn at ${Math.round(row.top)}`);
    },
  },
  {
    id: 'list-15',
    title: 'the empty line ending a list is no line on the page; two lists stay two',
    async run(helper) {
      await helper.textSet('- an item\n\nafter\n');
      const item = await rowOf(helper, 'an item');
      const after = await rowOf(helper, 'after');
      expect(near(after.top, item.bottom, 1), 'the text after the list right under it');
      await helper.textSet('- a\n\n1. b\n');
      const rowList = await helper.rowList();
      expect(rowList[1].text === '' && rowList[1].top > rowList[0].top, 'an empty line between two lists');
    },
  },
  {
    id: 'list-16',
    title: 'Enter on an empty item: another empty item under it, with its bullet; the item before stays',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('- aaa\n  ```\n  bbb\n  ```\n- \n- \n');
      await helper.caretAt('- \n- \n', 5);
      await helper.key('Enter');
      expect((await helper.text()) === '- aaa\n  ```\n  bbb\n  ```\n- \n- \n- \n', `the text: ${JSON.stringify(await helper.text())}`);
      const markList = await page.evaluate(() => [...document.querySelectorAll('.cmt-paper:not(.cmt-paper-source) .lv-li-mark')].map((el) => el.getBoundingClientRect().top));
      expect(markList.length === 4, `four bullets: ${markList.length}`);
      const caret = await caretCoords(helper);
      expect(caret.top > markList[2] + 5, 'the caret on the new item, under the one it was on');
    },
  },
  {
    id: 'list-26',
    title: 'Enter at the start of the text of an item: an empty item above, drawn with its bullet',
    async run(helper) {
      await helper.textSet('- rt879JNK!trKarb\n');
      await helper.caretAt('rt879', 0);
      await helper.key('Enter');
      expect((await helper.text()) === '- \n- rt879JNK!trKarb\n', `the text: ${JSON.stringify(await helper.text())}`);
      const caret = await helper.caret();
      expect(caret.after === 'rt879JNK!trKarb' && caret.before === '- ', 'the caret before the text, in its own item');
      const rowList = await helper.rowList();
      const empty = rowList[0];
      const item = await rowOf(helper, 'rt879JNK!trKarb');
      expect(empty && empty.text === '' && empty.className.includes('lv-li-line'), `the empty item drawn as an item: ${JSON.stringify(empty)}`);
      expect(item && item.className.includes('lv-li-line') && item.top > empty.top, 'the text in its item, under the empty one');
    },
  },
  {
    id: 'list-36',
    title: 'Enter after a label at the end of an item of a list whose items stand apart: the new item right under it',
    async run(helper) {
      await helper.textSet('- first\n\n- HENNGE ![image.png|label](missing.png)\n');
      await helper.caretAt('missing.png)', 'missing.png)'.length);
      await helper.key('Enter');
      const text = await helper.text();
      expect(text === '- first\n\n- HENNGE ![image.png|label](missing.png)\n- \n', `the text: ${JSON.stringify(text)}`);
      const rowList = await helper.rowList();
      const at = rowList.findIndex((row) => row.text.startsWith('HENNGE'));
      const item = rowList[at];
      const next = rowList[at + 1];
      expect(next && next.className.includes('lv-li-line') && near(next.top, item.bottom, 2), `the new item right under it: ${JSON.stringify(next)} under ${Math.round(item.bottom)}`);
    },
  },
  {
    id: 'list-22',
    title: 'Enter at the end of a paragraph above a list whose first item is an empty "-": one new empty line',
    async run(helper) {
      // an empty first item: "- " (the user's case); a "-" alone is still on its way to a rule
      await helper.textSet('text\n\n- \n- aa\n');
      const text = await rowOf(helper, 'text');
      const [mark] = await markList(helper);
      expect(mark.top < text.bottom + 12, 'before: the empty item right under the paragraph');
      await helper.caretAt('text', 4);
      await helper.key('Enter');
      const rowList = await helper.rowList();
      const index = rowList.findIndex((row) => row.text === 'text');
      const between = rowList.slice(index + 1).findIndex((row) => row.className.includes('lv-li-line'));
      expect(between === 1, `one empty line between the paragraph and the list, seen: ${between}`);
      const caret = await caretCoords(helper);
      expect(near(caret.top, text.bottom, 3), 'the caret on it, right under the paragraph');
    },
  },
  {
    id: 'list-23',
    title: 'the grip goes along with its item when Enter above pushes the item down',
    async run(helper) {
      await helper.textSet('text\n\n- a\n- b\n');
      const rowB = await rowOf(helper, 'b');
      const before = await gripAt(helper, 420, (rowB.top + rowB.bottom) / 2);
      expect(before, 'a grip beside b');
      // the pointer stays where it is: Enter by the keys on the line above
      await helper.caretAt('text', 4);
      await helper.key('Enter');
      await helper.key('Enter');
      await helper.wait(200);
      const rowAfter = await rowOf(helper, 'b');
      expect(rowAfter.top > rowB.top + 10, 'the item moved down');
      const grip = await helper.page.evaluate(() => document.querySelector('.lv-drag-grip.is-shown')?.getBoundingClientRect().toJSON() || null);
      const [, mark] = await markList(helper);
      expect(grip && grip.top < rowAfter.bottom && grip.bottom > rowAfter.top, `the grip on the row of b (grip ${grip && Math.round(grip.top)}, row ${Math.round(rowAfter.top)})`);
      expect(grip.right <= mark.left + 1, 'left of its bullet');
    },
  },
  {
    id: 'list-24',
    title: 'a grip beside a paragraph and a heading; a paragraph dragged into a list becomes an item there',
    async run(helper) {
      await helper.textSet('## Title\n\n- a\n- b\n\ntext one\n');
      for (const rowText of ['Title', 'text one']) {
        const row = await rowOf(helper, rowText);
        const grip = await gripAt(helper, 420, (row.top + row.bottom) / 2);
        const letter = await letterBox(helper, rowText.slice(0, 2));
        expect(grip && grip.right <= letter.left + 1 && grip.top < row.bottom && grip.bottom > row.top, `a grip left of "${rowText}", on its first line`);
      }
      // dropped between a and b, at the level of the items
      const rowB = await rowOf(helper, 'b');
      await dragRow(helper, 'text one', 0, rowB.top + 2, { isLineChecked: true });
      expect((await helper.text()) === '## Title\n\n- a\n- text one\n- b\n', `the text: ${JSON.stringify(await helper.text())}`);
      const row = await rowOf(helper, 'text one');
      expect(row && row.className.includes('lv-li-line'), 'drawn as an item');
    },
  },
  {
    id: 'list-25',
    title: 'Shift + Enter in an item: a new line of the same item, the caret at its text column (nested, at the end of a list too)',
    async run(helper) {
      const { page } = helper;
      // the left of a word of the live document
      const wordLeft = (word) => page.evaluate((needle) => {
        const root = document.querySelector('.cmt-paper:not(.cmt-paper-source)');
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const index = node.textContent.indexOf(needle);
          if (index < 0) continue;
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + 1);
          return range.getBoundingClientRect().left;
        }
        return null;
      }, word);
      for (const [text, word] of [['1. a list\n   aaa\n2. b\n', 'aaa'], ['1. a list\n   aaa\n', 'aaa'], ['- a\n  - bbb\n- c\n', 'bbb']]) {
        await helper.textSet(text);
        await helper.caretAt(word, word.length);
        const rowTop = (await rowOf(helper, word)).top;
        await helper.key('Shift+Enter');
        const caret = await caretCoords(helper);
        const left = await wordLeft(word);
        expect(near(caret.left, left, 1), `${JSON.stringify(text)}: the caret at ${Math.round(caret.left)}, the text of the item at ${Math.round(left)}`);
        expect(caret.top > rowTop + 10, `${JSON.stringify(text)}: on a new line under it`);
        await helper.type('z');
        expect(near(await wordLeft('z'), left, 1), `${JSON.stringify(text)}: typed where the caret was`);
      }
    },
  },
  {
    id: 'list-30',
    title: 'Left at the start of a task: the caret before its box, drawn between the bullet and the box; Right back; Delete takes the box',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('- [ ] click into it\n');
      await helper.caretAt('click', 0);
      await helper.key('ArrowLeft');
      expect((await helper.caret()).before === '- ', `before the box: ${JSON.stringify((await helper.caret()).before)}`);
      const box = await helper.box('.lv-task-box');
      const [mark] = await markList(helper);
      const caret = await caretCoords(helper);
      expect(caret.left <= box.left + 1 && caret.left >= mark.right - 1, `drawn between the bullet (${Math.round(mark.right)}) and the box (${Math.round(box.left)}): ${Math.round(caret.left)}`);
      await helper.key('ArrowRight');
      expect((await helper.caret()).before === '- [ ] ', 'Right: after the box');
      await helper.key('ArrowLeft');
      await helper.key('Delete');
      expect((await helper.text()) === '- click into it\n', `Delete: the box gone whole: ${JSON.stringify(await helper.text())}`);
      expect((await page.locator('.cmt-paper:not(.cmt-paper-source) .lv-task-box').count()) === 0, 'no box drawn');
    },
  },
  {
    id: 'list-31',
    title: 'Enter right after a box, text after it: the box alone in its item, the text in the next task',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('- [ ] click into it\n- [ ] second\n');
      await helper.caretAt('click', 0);
      await helper.key('Enter');
      expect((await helper.text()) === '- [ ]\n- [ ] click into it\n- [ ] second\n', `cut: ${JSON.stringify(await helper.text())}`);
      const caret = await helper.caret();
      expect(caret.line === '- [ ] click into it' && caret.before === '- [ ] ', 'the caret at the start of the text, in the next item');
      expect((await page.locator('.cmt-paper:not(.cmt-paper-source) .lv-task-box').count()) === 3, 'three boxes: the one alone drawn too');
    },
  },
  {
    id: 'list-32',
    title: 'Enter right before a box: an empty item above; Backspace right before a box of the top: the bullet goes',
    async run(helper) {
      await helper.textSet('1. [ ] one\n2. [ ] two\n');
      await helper.caretAt('two', 0);
      await helper.key('ArrowLeft');
      await helper.key('Enter');
      expect((await helper.text()) === '1. [ ] one\n2. \n3. [ ] two\n', `an empty item above, numbers counted: ${JSON.stringify(await helper.text())}`);
      expect((await helper.caret()).before === '3. ', 'the caret still before the box');
      await helper.textSet('- [ ] click into it\n\nafter\n');
      await helper.caretAt('click', 0);
      await helper.key('ArrowLeft');
      await helper.key('Backspace');
      expect((await helper.text()) === '[ ] click into it\n\nafter\n', `the bullet gone: ${JSON.stringify(await helper.text())}`);
      // its box still a box (list-34)
      const row = await rowOf(helper, 'click into it');
      expect(row && !row.className.includes('lv-li-line'), 'a line of the top');
      expect((await helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-task-box').count()) === 1, 'its box still drawn');
    },
  },
  {
    id: 'list-33',
    title: 'Enter in the middle of an item or a quote: the part after the caret right after its marker',
    async run(helper) {
      for (const [text, needle, expected] of [
        ['- one two\n', 'two', '- one\n- two\n'],
        ['- [ ] click into it\n', 'into', '- [ ] click\n- [ ] into it\n'],
        ['> quote one two\n', 'two', '> quote one\n> two\n'],
      ]) {
        await helper.textSet(text);
        await helper.caretAt(needle, 0);
        await helper.key('Enter');
        expect((await helper.text()) === expected, `${JSON.stringify(text)}: ${JSON.stringify(await helper.text())}`);
      }
    },
  },
  {
    id: 'list-34',
    title: 'a line outside a list starting with [ ]: a box, as in a list; a press toggles it',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('[ ] a line of the top\n\nafter\n');
      const box = page.locator('.cmt-paper:not(.cmt-paper-source) .lv-task-box');
      expect((await box.count()) === 1, 'a box drawn');
      expect(!(await helper.rowList()).some((row) => row.text.includes('[ ]')), 'no brackets shown');
      await box.first().click();
      await helper.wait(200);
      expect((await helper.text()) === '[x] a line of the top\n\nafter\n', `toggled: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'list-35',
    title: 'Backspace on an empty last item: the list ends, the caret on a line of the top right under it, at its left edge',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('text\n\n- aaa\n- \n');
      await helper.caretAt('- \n', 2);
      await helper.key('Backspace');
      // the empty line that ends the list, then the caret's line (the last line break is the text's own)
      expect((await helper.text()) === 'text\n\n- aaa\n\n\n', `the text: ${JSON.stringify(await helper.text())}`);
      expect((await helper.caret()).head === 'text\n\n- aaa\n\n'.length, 'the caret on the line after the empty one');
      const item = await rowOf(helper, 'aaa');
      const text = await letterBox(helper, 'text');
      const caret = await caretCoords(helper);
      expect(near(caret.top, item.bottom, 3), `the caret right under the list (${Math.round(caret.top)}, the list ends at ${Math.round(item.bottom)})`);
      expect(near(caret.left, text.left, 2), `at the left edge, where "text" starts (${Math.round(caret.left)}, ${Math.round(text.left)})`);
      await helper.type('x');
      const row = await rowOf(helper, 'x');
      expect(row && !row.className.includes('lv-li-line'), 'what is typed: a line of the top');
      // after text, the list going on below (with and without an empty line): no empty line shown
      for (const text of ['- aa\n- bb\n- \n- other\n', '- aa\n- bb\n- \n\n- other\n']) {
        await helper.textSet(text);
        await page.evaluate((pos) => { window.cmtView.focus(); window.cmtView.dispatch({ selection: { anchor: pos } }); }, text.indexOf('bb\n- ') + 5);
        await helper.key('Backspace');
        const bb = await rowOf(helper, 'bb');
        const caretBb = await caretCoords(helper);
        expect(near(caretBb.top, bb.bottom, 3), `${JSON.stringify(text)}: the caret right under "bb" (${Math.round(caretBb.top)}, ${Math.round(bb.bottom)})`);
      }
      // two empty items, Backspace on the second, the list going on below: no empty line shown
      await helper.textSet('- x\n- \n- \n\n- other\n');
      await page.evaluate(() => { window.cmtView.focus(); window.cmtView.dispatch({ selection: { anchor: 8 } }); });
      await helper.key('Backspace');
      const markList = await page.evaluate(() => [...document.querySelectorAll('.cmt-paper:not(.cmt-paper-source) .lv-li-mark')].map((el) => el.getBoundingClientRect().bottom));
      const caretAfter = await caretCoords(helper);
      const emptyRow = (await helper.rowList())[1];
      expect(near(caretAfter.top, emptyRow.bottom, 3), `the caret right under the empty item (${Math.round(caretAfter.top)}, its row ends at ${Math.round(emptyRow.bottom)}); bullets ${markList.length}`);
    },
  },
  {
    id: 'list-37',
    title: 'Backspace on an empty last item, Backspace again, Enter: the next item, with its bullet',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('- aaaaa\n- \n');
      await helper.caretAt('- \n', 2);
      await helper.key('Backspace');
      await helper.key('Backspace');
      expect((await helper.text()) === '- aaaaa\n', `Backspace twice: the item and the line gone: ${JSON.stringify(await helper.text())}`);
      const caret = await helper.caret();
      expect(caret.line === '- aaaaa' && caret.after === '', 'the caret at the end of "aaaaa"');
      await helper.key('Enter');
      expect((await helper.text()) === '- aaaaa\n- \n', `Enter: the next item: ${JSON.stringify(await helper.text())}`);
      const markCount = await page.locator('.cmt-paper:not(.cmt-paper-source) .lv-li-mark').count();
      expect(markCount === 2, `two bullets drawn: ${markCount}`);
    },
  },
  {
    id: 'list-38',
    title: 'Backspace right after the bullet of an item of the top: its text, or the code block beside it, becomes the top\'s',
    async run(helper) {
      await helper.textSet('para\n\n- one\n- two\n- three\n');
      const left = (await letterBox(helper, 'para')).left;
      await helper.caretAt('three', 0);
      await helper.key('Backspace');
      expect((await helper.text()) === 'para\n\n- one\n- two\n\nthree\n', `its text: ${JSON.stringify(await helper.text())}`);
      const row = await rowOf(helper, 'three');
      expect(row && !row.className.includes('lv-li-line'), 'a line of the top');
      expect(near((await letterBox(helper, 'three')).left, left, 1.5), 'at the left edge of the text');
      expect(near(row.top, (await rowOf(helper, 'two')).bottom, 2), 'right under the list');
      // a code block beside the bullet
      await helper.textSet('para\n\n- a\n- ```c\n  aa\n  ```\n');
      await helper.caretAt('```c', 0);
      await helper.key('Backspace');
      expect((await helper.text()) === 'para\n\n- a\n\n```c\naa\n```\n', `the code block: ${JSON.stringify(await helper.text())}`);
      const code = (await helper.rowList()).find((one) => one.className.includes('lv-code-first'));
      expect(code && !code.className.includes('lv-li-line'), 'a code block of the top');
      const caret = await helper.caret();
      expect(caret.after.startsWith('```c'), 'the caret before it');
    },
  },
  {
    id: 'list-39',
    title: 'Tab on an item holding items: the item alone a level in, its items staying where they were',
    async run(helper) {
      await helper.textSet('- a\n- b\n  - c\n  - d\n');
      const cBefore = await letterBox(helper, 'c');
      await helper.caretAt('b', 0);
      await helper.key('Tab');
      expect((await helper.text()) === '- a\n  - b\n  - c\n  - d\n', `the text: ${JSON.stringify(await helper.text())}`);
      const [b, c] = [await letterBox(helper, 'b'), await letterBox(helper, 'c')];
      expect(near(b.left, c.left, 1) && near(c.left, cBefore.left, 1), `b in, beside c, which stayed (b ${Math.round(b.left)}, c ${Math.round(c.left)} from ${Math.round(cBefore.left)})`);
    },
  },
  {
    id: 'list-40',
    title: 'Tab on a selection from an item into the item under it: both a level in, the selection still on them',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('- aa\n  - bb\n- cc\n- dd\n  - ee\n');
      const text = await helper.text();
      await page.evaluate(([anchor, head]) => { window.cmtView.focus(); window.cmtView.dispatch({ selection: { anchor, head } }); }, [text.indexOf('dd') + 1, text.indexOf('ee') + 1]);
      await helper.wait(150);
      await helper.key('Tab');
      expect((await helper.text()) === '- aa\n  - bb\n- cc\n  - dd\n    - ee\n', `both in: ${JSON.stringify(await helper.text())}`);
      const [cc, dd, ee] = [await letterBox(helper, 'cc'), await letterBox(helper, 'dd'), await letterBox(helper, 'ee')];
      expect(dd.left > cc.left + 5 && ee.left > dd.left + 5, `dd under cc, ee under dd (${Math.round(cc.left)}, ${Math.round(dd.left)}, ${Math.round(ee.left)})`);
      const selected = await page.evaluate(() => { const v = window.cmtView; return v.state.sliceDoc(v.state.selection.main.from, v.state.selection.main.to); });
      expect(selected.startsWith('d') && selected.endsWith('e'), `the selection still on them: ${JSON.stringify(selected)}`);
    },
  },
  {
    id: 'list-17',
    title: 'a grip of six dots shows left of an item\'s bullet, and left of a block',
    async run(helper) {
      await helper.textSet('- a\n- b\n\n```js\nx\n```\n');
      const row = await rowOf(helper, 'b');
      const grip = await gripAt(helper, 420, (row.top + row.bottom) / 2);
      expect(grip, 'a grip shown');
      expect(grip.column * grip.row === 6 && grip.column === 2, `dots: ${grip.column} × ${grip.row}`);
      const [, mark] = await markList(helper);
      expect(grip.right <= mark.left + 1 && grip.top < row.bottom && grip.bottom > row.top, 'left of the bullet, on its row');
      const code = (await helper.rowList()).find((one) => one.className.includes('lv-code-first'));
      const gripCode = await gripAt(helper, 420, code.top + 10);
      const codeEdge = (await edgeList(helper)).find((one) => one.className.includes('lv-code-first')).edge;
      expect(gripCode && gripCode.right <= codeEdge + 1, 'a grip left of the code block');
      // the way to the grip of an item inside another, step by step: it stays that item's
      await helper.textSet('- a\n  - b\n    - c\n      more of c\n');
      for (const text of ['b', 'c']) {
        const own = await rowOf(helper, text);
        const y = (own.top + own.bottom) / 2;
        const first = await gripAt(helper, 420, y);
        const isOwn = (one) => one && one.left === first.left && one.top < own.bottom && one.bottom > own.top;
        for (let x = (await letterBox(helper, text)).left + 4; x >= first.left - 6; x -= 1) {
          await helper.page.mouse.move(x, y);
          const now = await helper.page.evaluate(() => document.querySelector('.lv-drag-grip.is-shown')?.getBoundingClientRect().toJSON() ?? null);
          expect(isOwn(now), `the grip of ${text} with the pointer at ${Math.round(x - first.left)} from it: ${JSON.stringify(now)}`);
        }
      }
    },
  },
  {
    id: 'list-18',
    title: 'an item dragged: a line where it would go; let go, it is there; undo takes it back',
    async run(helper) {
      await helper.textSet('- a\n- b\n- c\n');
      const rowA = await rowOf(helper, 'a');
      await dragRow(helper, 'c', 0, rowA.top + 2, { isLineChecked: true });
      expect((await helper.text()) === '- c\n- a\n- b\n', `the text: ${JSON.stringify(await helper.text())}`);
      await helper.page.evaluate(() => window.cmtView.focus());
      await helper.key('ControlOrMeta+z');
      expect((await helper.text()) === '- a\n- b\n- c\n', `after one undo: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'list-19',
    title: 'an item dragged right: a child of the item above; dragged left: out',
    async run(helper) {
      await helper.textSet('- a\n- b\n- c\n');
      const rowB = await rowOf(helper, 'b');
      const letter = await letterBox(helper, 'a');
      await dragRow(helper, 'b', 0.96 * letter.fontSize, (rowB.top + rowB.bottom) / 2);
      expect((await helper.text()) === '- a\n  - b\n- c\n', `dragged right: ${JSON.stringify(await helper.text())}`);
      const rowB2 = await rowOf(helper, 'b');
      await dragRow(helper, 'b', -0.96 * letter.fontSize, (rowB2.top + rowB2.bottom) / 2);
      expect((await helper.text()) === '- a\n- b\n- c\n', `dragged left: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'list-41',
    title: 'a folder that is the first item of a list dragged right under the title over it: a line there, at the left edge; let go, it is no list element any more',
    async run(helper) {
      const FOLDER = '<Folder title="New folder"></Folder>';
      for (const [text, result] of [
        [`# Head\n\n- ${FOLDER}\n- [ ] click\n- [ ] press\n`, `# Head\n${FOLDER}\n\n- [ ] click\n- [ ] press\n`],
        [`# Head\n- ${FOLDER}\n- [ ] click\n`, `# Head\n${FOLDER}\n- [ ] click\n`],
      ]) {
        await helper.textSet(text);
        const head = await rowOf(helper, 'Head');
        const content = await helper.box('.cm-content');
        const step = 0.96 * (await letterBox(helper, 'click')).fontSize;
        const drag = await thingDrag(helper, { dx: -step, y: head.bottom + 1 });
        expect(drag.line && near(drag.line.top, head.bottom, 3), `the line right under the title: ${JSON.stringify(drag.line)}, the title ends at ${head.bottom}`);
        expect(near(drag.line.left, (await letterBox(helper, 'Head')).left, 2) && drag.line.right <= content.right + 1 && !drag.line.isItem, 'from the left edge, no bullet on it');
        expect(drag.note === 'out of the list', `said beside the pointer: ${drag.note}`);
        expect((await helper.text()) === result, `the text: ${JSON.stringify(await helper.text())}`);
        const folder = await helper.box('.lv-comp');
        expect(near(folder.left, (await letterBox(helper, 'Head')).left, 2) && folder.top - head.bottom < 8, 'drawn right under the title, at the left edge');
        expect((await markList(helper)).length === (text.match(/\n- /g).length - 1), 'its bullet is gone');
      }
      // in the middle of a list, not moved up or down: out of it where it stands
      await helper.textSet(`- one\n- ${FOLDER}\n- two\n`);
      const step = 0.96 * (await letterBox(helper, 'one')).fontSize;
      const twoTop = (await rowOf(helper, 'two')).top;
      const drag = await thingDrag(helper, { dx: -step, y: null });
      expect(drag.line && !drag.line.isItem && drag.note === 'out of the list', `in the middle of a list: ${JSON.stringify(drag)}`);
      expect((await helper.text()) === `- one\n\n${FOLDER}\n- two\n`, `the list cut there: ${JSON.stringify(await helper.text())}`);
      expect((await markList(helper)).length === 2 && near((await rowOf(helper, 'two')).top, twoTop, 6), 'no row more than before');
    },
  },
  {
    id: 'list-42',
    title: 'a thing let go where it stands, or beside it where nothing would change: no line, "stays where it is", the text and every row as they were',
    async run(helper) {
      const KV = '<KeyValue><dt>Status</dt><dd>in progress</dd><dt>Owner</dt><dd>Tim</dd></KeyValue>';
      const textList = [
        `# Head\n\n${KV}\n\n- [ ] click\n- [ ] press\n`, `# Head\n${KV}\n- [ ] click\n`, `# Head\n\n${KV} \n\n- [ ] click\n`, `- one\n- ${KV}\n- two\n`,
        '# Head\n\n<Folder title="F"></Folder>\n\npara\n', '# Head\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n- item\n', 'para\n\n<Callout type="info" title="x">\nwords\n</Callout>\n\n- item\n',
      ];
      for (const text of textList) {
        await helper.textSet(text);
        const rows = JSON.stringify(await helper.rowList());
        const box = await helper.box('.lv-comp, .lv-table');
        for (const y of [null, box.top + 3, (box.top + box.bottom) / 2, box.bottom - 3]) {
          for (const dx of [0, 3]) {
            const drag = await thingDrag(helper, { dx, y });
            expect(!drag.line && drag.note === 'stays where it is', `let go at ${y === null ? 'the grip' : Math.round(y - box.top)}: no line, said so: ${JSON.stringify(drag)} in ${JSON.stringify(text)}`);
            expect((await helper.text()) === text, `the text is what it was: ${JSON.stringify(await helper.text())}`);
            expect(JSON.stringify(await helper.rowList()) === rows, `every row where it was: ${JSON.stringify(text)}`);
          }
        }
      }
      // a line shown always means a change, wherever the pointer is
      await helper.textSet(textList[0]);
      const rowList = await helper.rowList();
      for (let y = rowList[0].top; y < rowList[rowList.length - 1].bottom; y += 9) {
        const drag = await thingDrag(helper, { dx: 0, y });
        const isChanged = (await helper.text()) !== textList[0];
        expect(isChanged === Boolean(drag.line), `at ${Math.round(y - rowList[0].top)}: ${drag.line ? 'a line and nothing changed' : 'no line and a change'}: ${JSON.stringify(await helper.text())}`);
        if (isChanged) await helper.textSet(textList[0]);
      }
    },
  },
  {
    id: 'list-45',
    title: 'Shift + Tab takes an item, and several, a level out as drawn, also under spaces where they are indented with tabs, also in an MDX block',
    async run(helper) {
      const { page } = helper;
      // the left edge of the bullet before a word, and the place of the word
      const wordAt = (word) => page.evaluate(([root, needle]) => {
        const walker = document.createTreeWalker(document.querySelector(root), NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const index = node.textContent.indexOf(needle);
          if (index < 0) continue;
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + needle.length);
          const rect = range.getBoundingClientRect();
          return { left: rect.left, right: rect.right, y: (rect.top + rect.bottom) / 2 };
        }
        return null;
      }, ['.cmt-paper:not(.cmt-paper-source) .cm-content', word]);
      const list = '  - one\n  - two\n\t- three\n\t- four\n\t- five';
      for (const text of [`${list}\n`, `- \`\`\`mdx doc title=T\n${list.replace(/^/gm, '  ')}\n  \`\`\`\n`]) {
        for (const isMany of [false, true]) {
          await helper.textSet('x\n');
          await helper.textSet(text);
          const from = await wordAt('three');
          const to = await wordAt('five');
          const top = await wordAt('two');
          expect(from.left > top.left + 5, 'drawn under the item above');
          await helper.click(from.left + 8, from.y);
          if (isMany) {
            await page.mouse.move(from.left + 8, from.y);
            await page.mouse.down();
            await page.mouse.move(to.left + 8, to.y, { steps: 5 });
            await page.mouse.up();
          }
          await helper.key('Shift+Tab');
          const name = `${isMany ? 'three items' : 'one item'}${text === `${list}\n` ? '' : ' in a block'}`;
          expect(Math.abs((await wordAt('three')).left - top.left) < 1, `${name}: beside the item that held it: ${JSON.stringify(await helper.text())}`);
          expect(Math.abs((await wordAt('five')).left - (isMany ? top.left : to.left)) < 1, `${name}: the last of them: ${JSON.stringify(await helper.text())}`);
        }
      }
    },
  },
  {
    id: 'list-46',
    title: 'Backspace on an empty item that only holds a list: its bullet goes, no row comes, however far in the list is written',
    async run(helper) {
      for (const indent of ['  ', '    ', '\t']) {
        await helper.textSet(`- aaa\n- \n${indent}- bbb\n${indent}- ccc\n`);
        await helper.caretAt('- \n', 2);
        const before = (await helper.rowList()).map((row) => row.top);
        await helper.key('Backspace');
        const after = (await helper.rowList()).map((row) => row.top);
        expect(JSON.stringify(before) === JSON.stringify(after), `the rows stay (${JSON.stringify(indent)}): ${before} -> ${after}`);
        expect((await helper.text()) === '- aaa\n\n- bbb\n- ccc\n', `the text: ${JSON.stringify(await helper.text())}`);
      }
    },
  },
  {
    id: 'list-47',
    title: 'a line with nothing but its marks (an empty item, heading, quote line): one caret, where its text starts, as tall as the line',
    async run(helper) {
      const { page } = helper;
      for (const [text, keyList] of [['para\n\n', ['-', ' ']], ['para\n\n', ['1', '.', ' ']], ['- a\n  - b', ['Backspace']], ['para\n\n', ['>', ' ']], ['para\n\n', ['#', ' ']], ['- a', ['Backspace']]]) {
        await helper.textSet(text);
        await page.evaluate(() => { const view = window.cmtView; view.focus(); view.dispatch({ selection: { anchor: view.state.doc.length } }); });
        for (const key of keyList) await (key.length === 1 ? helper.type(key) : helper.key(key));
        const what = `${JSON.stringify(text)} ${keyList.join(' ')}: ${JSON.stringify(await helper.text())}`;
        const drawn = await helper.unitCaret();
        const line = await page.evaluate(() => { const view = window.cmtView; const head = view.state.selection.main.head; const coords = view.coordsAtPos(head); const el = view.domAtPos(head).node; const row = (el.nodeType === 1 ? el : el.parentElement).closest('.cm-line').getBoundingClientRect(); return { left: coords.left, top: row.top, bottom: row.bottom }; });
        expect(drawn && near(drawn.left, line.left, 2) && drawn.top >= line.top - 1 && drawn.bottom <= line.bottom + 1 && drawn.height >= 14, `${what}: drawn at ${JSON.stringify(drawn)}, the line ${JSON.stringify(line)}`);
        const seen = await caretSeen(page);
        expect(seen?.shown === 1, `${what}: one caret: ${JSON.stringify(seen)}`);
        await helper.type('x');
        expect((await helper.unitCaret()) === null && (await caretSeen(page))?.shown === 1, `${what}: typed in, the browser's own again`);
      }
      // an empty cell of a grid, showing what may be typed in it
      await helper.textSet('- <Grid columns={3} rows={1}><li></li><li></li><li></li></Grid>\n');
      const cell = await helper.box('.lv-grid-cell:nth-child(2)');
      await helper.click(cell.left + cell.width / 2, cell.top + cell.height / 2);
      const inCell = await page.evaluate(() => { const el = document.activeElement; const cm = el?.closest('.cm-editor'); const list = [...(cm?.querySelectorAll('.lv-unit-caret') ?? [])].filter((one) => one.getBoundingClientRect().height > 0).map((one) => one.getBoundingClientRect()); const field = cm?.querySelector('.cm-placeholder')?.getBoundingClientRect(); return { count: list.length, caret: list[0] && { left: list[0].left, top: list[0].top }, field: field && { left: field.left, top: field.top }, color: el && getComputedStyle(el).caretColor }; });
      expect(inCell.count === 1 && Math.abs(inCell.caret.left - inCell.field.left) <= 3 && Math.abs(inCell.caret.top - inCell.field.top) <= 3 && /, 0\)$/.test(inCell.color), `an empty cell: ${JSON.stringify(inCell)}`);
    },
  },
];
