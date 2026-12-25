// The browser checks of a block drawn in the line (code-mirror/doc/behavior/in-line.md):
// a code block or an MDX block shown as a label or an icon, in the line of the text
// beside it. What the text becomes: test/behavior/in-line.test.js
import { expect, near } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const C = (view = 'label', pad = '') => `\`\`\`js view=${view} title=code\n${pad}x\n${pad}\`\`\``;
const M = (view = 'label', pad = '') => `\`\`\`mdx doc title=note view=${view}\n${pad}x\n${pad}\`\`\``;
// the text with each block of it by its name, and the rows of the page
const textOf = async (helper) => (await helper.text()).replace(/```(js|mdx doc)[^\n]*\n *x\n *```/g, (whole, kind) => (kind === 'js' ? '{C}' : '{M}'));
const rowsOf = async (helper) => helper.page.evaluate((paper) => [...document.querySelectorAll(`${paper} .cm-content > .cm-line`)].map((el) => {
  const row = el.cloneNode(true);
  for (const thing of row.querySelectorAll('[data-unit-inline]')) thing.replaceWith('[C]');
  return row.textContent.replace(/[\u200b\ufeff]/g, '');
}), PAPER);
const labelBoxList = (helper) => helper.page.evaluate((paper) => [...document.querySelectorAll(`${paper} :is(.lv-compact-label, .lv-compact-icon)`)].map((el) => {
  const { left, right, top, bottom } = el.getBoundingClientRect();
  return { left, right, top, bottom };
}), PAPER);
// the box of a word of the live document
const wordBox = (helper, word) => helper.page.evaluate(([paper, needle]) => {
  const walker = document.createTreeWalker(document.querySelector(paper), NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const index = node.textContent.indexOf(needle);
    if (index < 0 || node.parentElement.closest('[data-unit-inline]')) continue;
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + needle.length);
    const { left, right, top, bottom } = range.getBoundingClientRect();
    return { left, right, top, bottom };
  }
  return null;
}, [PAPER, word]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function composerGet(helper) {
  const client = await helper.page.context().newCDPSession(helper.page);
  return async (stepList, word) => {
    for (const text of stepList) {
      await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: 229, key: 'Process', code: 'KeyJ' });
      await client.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
      await helper.wait(30);
    }
    if (word) await client.send('Input.insertText', { text: word });
    else await client.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
    await helper.wait(160);
  };
}

export const checkList = [
  {
    id: 'in-line-1',
    title: 'a code block and an MDX block as a label or an icon stand in the line of the text beside them, a label no higher than it; in full they take the row',
    async run(helper) {
      await helper.textSet('plain\n');
      const [plain] = await helper.rowList();
      for (const [name, block] of [['code', C], ['mdx', M]]) {
        for (const [what, text, pad] of [['of the top', 'before\n', ''], ['of an item', '- before\n', '  '], ['of an item in an item', '- a\n  - before\n', '    ']]) {
          await helper.textSet(`${text}${pad}${block('label', pad)}\n${pad}after\n`);
          const [label] = await labelBoxList(helper);
          const before = await wordBox(helper, 'before');
          const after = await wordBox(helper, 'after');
          expect(near(before.top, after.top, 1) && label.left > before.right && after.left > label.right, `${name} ${what}: in the line, between the two (before ${Math.round(before.left)}–${Math.round(before.right)}, label ${Math.round(label.left)}–${Math.round(label.right)}, after ${Math.round(after.left)} at ${Math.round(after.top - before.top)})`);
          const row = (await helper.rowList()).find((one) => one.text.includes('before'));
          expect(near(row.bottom - row.top, plain.bottom - plain.top, 1), `${name} ${what}: the row as high as one of text alone: ${row.bottom - row.top}`);
          expect(near(label.left - before.right, 5, 2) && near(after.left - label.right, 5, 2), `${name} ${what}: a little apart from the words: ${label.left - before.right}, ${after.left - label.right}`);
        }
        await helper.textSet(`before\n${block('icon')}\nafter\n`);
        const [icon] = await labelBoxList(helper);
        const before = await wordBox(helper, 'before');
        const after = await wordBox(helper, 'after');
        expect(near(before.top, after.top, 1) && icon.left > before.right && after.left > icon.right, `${name}: an icon in the line too`);
      }
      // side by side, and in full
      await helper.textSet(`${C()}\n${M()}\nend\n\n${C()}\n\nown\n\n\`\`\`js\nx\n\`\`\`\nunder\n`);
      const [first, second, own] = await labelBoxList(helper);
      expect(near(first.top, second.top, 1) && second.left > first.right, 'two side by side');
      const ownWord = await wordBox(helper, 'own');
      expect(own.top > first.bottom && ownWord.top >= own.bottom - 2 && near(own.left, first.left, 1), 'with an empty line between, a row of its own');
      expect(near(ownWord.top - own.top, plain.bottom - plain.top, 4), `the empty line is none on the page: the next row right under it (${ownWord.top - own.top})`);
      expect((await wordBox(helper, 'under')).left < first.left + 20, 'in full: under it');
      // only read: the same
      const rows = await rowsOf(helper);
      await helper.page.locator('.tester-panel-actions').getByText('View', { exact: true }).first().click();
      await helper.wait(300);
      expect(same((await rowsOf(helper)).slice(0, 4), rows.slice(0, 4)), `only read: ${JSON.stringify(await rowsOf(helper))}`);
    },
  },
  {
    id: 'in-line-2',
    title: 'typed before it and after it: in its line, nothing else moves; the same when a word is composed, also on the empty row under it',
    async run(helper) {
      const compose = await composerGet(helper);
      for (const [name, block, start] of [['code', C, '```js'], ['mdx', M, '```mdx']]) {
        for (const [text, pad] of [[`one\n\n${block()}\n\ntwo\n`, ''], [`- one\n- ${block('label', '  ')}\n- two\n`, '  ']]) {
          const what = `${name} ${JSON.stringify(text.slice(0, 5))}`;
          const top = async () => (await wordBox(helper, 'two')).top;
          await helper.textSet(text);
          const topTwo = await top();
          for (const isComposed of [false, true]) {
            await helper.textSet(text);
            await helper.caretAt(start, 0);
            if (isComposed) await compose(['j', 'jie'], '接口');
            else await helper.type('接口');
            await helper.caretAt(`x\n${pad}\`\`\``, 5 + pad.length);
            if (isComposed) await compose(['j', 'jie'], '后面');
            else await helper.type('后面');
            expect(same((await rowsOf(helper)).filter((row) => row.includes('[C]')), ['接口[C]后面']), `${what}, composed ${isComposed}: ${JSON.stringify(await rowsOf(helper))}`);
            expect(near(await top(), topTwo, 1), `${what}, composed ${isComposed}: the row under it did not move: ${(await top()) - topTwo}`);
            const drawn = await helper.drawnAnewDiffer();
            expect(drawn === null, `${what}, composed ${isComposed}: drawn otherwise than opened anew: ${JSON.stringify(drawn)}`);
          }
        }
      }
      // while it is composed it stands in the line already; given up, nothing is left
      await helper.textSet(`one\n\n${C()}\n\ntwo\n`);
      const topTwo = (await wordBox(helper, 'two')).top;
      await helper.caretAt('x\n```', 5);
      const client = await helper.page.context().newCDPSession(helper.page);
      await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: 229, key: 'Process', code: 'KeyJ' });
      await client.send('Input.imeSetComposition', { text: 'jie', selectionStart: 3, selectionEnd: 3 });
      await helper.wait(80);
      const [label] = await labelBoxList(helper);
      const word = await wordBox(helper, 'jie');
      expect(near(word.top + word.bottom, label.top + label.bottom, 6) && word.left > label.right, 'beside it while it is composed');
      expect(near((await wordBox(helper, 'two')).top, topTwo, 1), 'and nothing moved');
      await client.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
      await helper.wait(160);
      expect((await textOf(helper)) === 'one\n\n{C}\n\ntwo\n', `given up: ${JSON.stringify(await textOf(helper))}`);
    },
  },
  {
    id: 'in-line-3',
    title: 'a dash and a space typed after it are text, drawn so; before it they make the row an item',
    async run(helper) {
      await helper.textSet(`${C()}\n\nend\n`);
      await helper.caretAt('x\n```', 5);
      await helper.type(' - why');
      expect((await textOf(helper)) === '{C}\n - why\nend\n' || (await textOf(helper)) === '{C}\n \\- why\nend\n', `the text: ${JSON.stringify(await textOf(helper))}`);
      expect(same((await rowsOf(helper)).slice(0, 2), ['[C] - why', 'end']), `the rows: ${JSON.stringify(await rowsOf(helper))}`);
      await helper.textSet(`see\n${C()}\nthis\n\nend\n`);
      await helper.caretAt('see', 0);
      await helper.type('- ');
      expect((await textOf(helper)) === '- see\n  {C}\n  this\n\n\nend\n', `an item: ${JSON.stringify(await textOf(helper))}`);
      const [label] = await labelBoxList(helper);
      expect(same((await rowsOf(helper)).slice(0, 3), ['see[C]this', '', 'end']), `the rows under it stay: ${JSON.stringify(await rowsOf(helper))}`);
      expect(near((await wordBox(helper, 'see')).top, (await wordBox(helper, 'this')).top, 1) && label.left > (await wordBox(helper, 'see')).right, 'still one line');
    },
  },
  {
    id: 'in-line-5',
    title: 'the caret goes past it as past a letter, is as tall as it beside it, and Enter, Backspace there part and join the rows',
    async run(helper) {
      await helper.textSet(`ab\n${C()}\ncd\n\nend\n`);
      await helper.caretAt('ab', 2);
      const [label] = await labelBoxList(helper);
      const caret = await helper.unitCaret();
      expect(caret && near(caret.height, label.bottom - label.top, 2) && near(caret.left, label.left, 5), `before it: ${JSON.stringify(caret)}, the label ${Math.round(label.left)}`);
      await helper.key('ArrowRight');
      expect((await helper.caret()).after === 'cd', `one step to its other side: ${JSON.stringify(await helper.caret())}`);
      const after = await helper.unitCaret();
      expect(after && near(after.left, label.right, 5), 'the caret right after it');
      await helper.key('ArrowRight');
      expect((await helper.caret()).before === 'c', 'then the text');
      for (let count = 0; count < 2; count += 1) await helper.key('ArrowLeft');
      expect((await helper.caret()).before === 'ab', 'and back before it');
      // a press beside it
      await helper.click(label.right + 2, (label.top + label.bottom) / 2);
      expect((await helper.caret()).after === 'cd', 'a press right of it');
      await helper.key('Enter');
      expect(same((await rowsOf(helper)).slice(0, 3), ['ab[C]', 'cd', '']), `Enter after it: ${JSON.stringify(await rowsOf(helper))}`);
      await helper.key('Backspace');
      expect(same((await rowsOf(helper)).slice(0, 2), ['ab[C]cd', '']), `Backspace: ${JSON.stringify(await rowsOf(helper))}`);
      await helper.key('ArrowLeft');
      await helper.key('Enter');
      expect(same((await rowsOf(helper)).slice(0, 3), ['ab', '[C]cd', '']), `Enter before it: ${JSON.stringify(await rowsOf(helper))}`);
      await helper.key('ArrowUp');
      expect((await helper.caret()).line === 'ab', 'Up from its row');
      await helper.key('ArrowDown');
      await helper.key('Home');
      await helper.key('Backspace');
      expect(same((await rowsOf(helper)).slice(0, 2), ['ab[C]cd', '']), `Backspace at the start of its row: ${JSON.stringify(await rowsOf(helper))}`);
      // (a step of undo of its own)
      await helper.wait(700);
      await helper.key('Delete');
      expect((await helper.text()) === 'abcd\n\nend\n', `Delete takes it whole: ${JSON.stringify(await helper.text())}`);
      await helper.key('ControlOrMeta+z');
      expect((await textOf(helper)) === 'ab\n{C}\ncd\n\nend\n', 'undone');
    },
  },
  {
    id: 'in-line-8',
    title: 'typed, or composed, on the empty row under it: a row of its own',
    async run(helper) {
      const compose = await composerGet(helper);
      for (const isComposed of [false, true]) {
        for (const text of [`${C()}\n`, `one\n\n${C()}\n\n\ntwo\n`]) {
          await helper.textSet(text);
          const rows = await rowsOf(helper);
          const at = rows.indexOf('[C]') + 1;
          expect(rows[at] === '', `an empty row under it: ${JSON.stringify(rows)}`);
          const row = (await helper.rowList())[at];
          const paper = await helper.box('.cm-content');
          await helper.click(paper.left + 60, (row.top + row.bottom) / 2);
          if (isComposed) await compose(['j', 'jie'], '接口');
          else await helper.type('接口');
          rows[at] = '接口';
          expect(same(await rowsOf(helper), rows), `composed ${isComposed}, ${JSON.stringify(text.slice(0, 4))}: ${JSON.stringify(await rowsOf(helper))}`);
          const drawn = await helper.drawnAnewDiffer();
          expect(drawn === null, `drawn otherwise than opened anew: ${JSON.stringify(drawn)}`);
        }
      }
    },
  },
  {
    id: 'in-line-9',
    title: 'Display chosen on a block between two lines of text: as a label on the row it stood on; in full again as it was',
    async run(helper) {
      const choose = async (selector, word) => {
        const box = await helper.box(selector);
        await helper.page.mouse.move((box.left + box.right) / 2, (box.top + box.bottom) / 2);
        await helper.wait(120);
        await helper.page.locator(`${PAPER} .lv-code-label .lv-view-menu-button`).first().click();
        await helper.wait(200);
        await helper.page.locator('.lv-view-menu-item').filter({ hasText: word }).first().click();
        await helper.wait(250);
      };
      await helper.textSet('a\n```js\nx\n```\nb\n');
      await choose('.lv-code-label', 'Label');
      expect(same((await rowsOf(helper)).slice(0, 3), ['a', '[C]', 'b']), `as a label: ${JSON.stringify(await rowsOf(helper))}`);
      await choose('.lv-compact-label', 'Card');
      expect((await helper.text()).replace(' view=card', '') === 'a\n```js\nx\n```\nb\n', `in full: ${JSON.stringify(await helper.text())}`);
      // its remove button takes it alone
      await helper.textSet(`a\n${C()}\nb\n`);
      const label = await helper.box('.lv-compact-label');
      await helper.page.mouse.move((label.left + label.right) / 2, (label.top + label.bottom) / 2);
      await helper.wait(120);
      await helper.page.locator(`${PAPER} .lv-code-label .lv-code-label-remove`).first().click();
      await helper.wait(200);
      expect((await helper.text()) === 'ab\n', `removed: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'in-line-10',
    title: 'pressed and moved it goes into the line it is let go in; by its grip its row goes whole',
    async run(helper) {
      for (const [name, block, word] of [['code', C, '{C}'], ['mdx', M, '{M}']]) {
        await helper.textSet(`see\n${block()}\nhere\n\none two\n`);
        const [label] = await labelBoxList(helper);
        const target = await wordBox(helper, 'two');
        await helper.drag({ x: label.left + 24, y: (label.top + label.bottom) / 2 }, { x: target.left, y: (target.top + target.bottom) / 2 }, { onOver: async () => expect((await helper.dragShown()).mark?.type === 'caret', `${name}: a caret where it would go`) });
        expect((await textOf(helper)) === `seehere\n\none \n${word}\ntwo\n`, `${name}: ${JSON.stringify(await textOf(helper))}`);
        expect(same((await rowsOf(helper)).slice(0, 3), ['seehere', '', 'one [C]two']), `${name}: ${JSON.stringify(await rowsOf(helper))}`);
        expect((await helper.page.locator('.lv-float-panel, .lv-label-panel').count()) === 0, `${name}: no panel opened`);
      }
      // by the grip: the whole row
      await helper.textSet(`see\n${C()}\nhere\n\none\n\ntwo\n`);
      const here = await wordBox(helper, 'here');
      await helper.page.mouse.move(here.left + 10, (here.top + here.bottom) / 2);
      await helper.wait(120);
      const grip = await helper.box('.lv-drag-grip.is-shown');
      expect(grip && near(grip.right, (await wordBox(helper, 'see')).left, 8) && near(grip.top + grip.bottom, here.top + here.bottom, 12), `its grip left of its row: ${JSON.stringify(grip)}`);
      const two = await wordBox(helper, 'two');
      await helper.drag({ x: grip.left + 9, y: grip.top + 9 }, { x: grip.left + 9, y: two.bottom + 4 });
      expect((await textOf(helper)).trimEnd() === 'one\n\ntwo\n\nsee\n{C}\nhere', `moved whole: ${JSON.stringify(await textOf(helper))}`);
      // its label still opens at a press
      const [label] = await labelBoxList(helper);
      await helper.click(label.left + 24, (label.top + label.bottom) / 2);
      expect((await helper.page.locator('.lv-code-panel').count()) === 1, 'a press opens it');
    },
  },
  {
    id: 'in-line-12',
    title: 'a label selected, copied and pasted into another line: it stands in both',
    async run(helper) {
      await helper.textSet(`- see\n  ${C('label', '  ')}\n  here\n- one two\n`);
      await helper.caretAt('see', 3);
      await helper.key('Shift+ArrowRight');
      await helper.key('ControlOrMeta+c');
      await helper.caretAt('one two', 4);
      await helper.key('ControlOrMeta+v');
      expect(same((await rowsOf(helper)).slice(0, 2), ['see[C]here', 'one [C]two']), `the rows: ${JSON.stringify(await rowsOf(helper))}`);
      expect((await textOf(helper)) === '- see\n  {C}\n  here\n- one \n  {C}\n  two\n', `the text: ${JSON.stringify(await textOf(helper))}`);
      await helper.type('x');
      expect((await rowsOf(helper))[1] === 'one [C]xtwo', `the caret right after it: ${JSON.stringify(await rowsOf(helper))}`);
      const drawn = await helper.drawnAnewDiffer();
      expect(drawn === null, `drawn otherwise than opened anew: ${JSON.stringify(drawn)}`);
    },
  },
  {
    id: 'in-line-11',
    title: 'the panel of the label of a code block: no grip beside its code',
    async run(helper) {
      await helper.textSet(`see\n${C()}\n`);
      const [label] = await labelBoxList(helper);
      await helper.click(label.left + 24, (label.top + label.bottom) / 2);
      const line = await helper.page.locator('.lv-code-panel .cm-line').first().boundingBox();
      for (const x of [line.x + 30, line.x + 6, line.x - 4]) {
        await helper.page.mouse.move(x, line.y + line.height / 2);
        await helper.wait(100);
        expect((await helper.page.locator('.lv-code-panel .lv-drag-grip').evaluateAll((list) => list.filter((el) => el.getBoundingClientRect().width > 0).length)) === 0, 'no grip');
      }
      // typed there, written into the block in the line
      await helper.page.mouse.click(line.x + 60, line.y + line.height / 2);
      await helper.key('End');
      await helper.type('yz');
      expect((await helper.text()) === 'see\n```js view=label title=code\nxyz\n```\n', `typed: ${JSON.stringify(await helper.text())}`);
      const [now] = await labelBoxList(helper);
      expect(near(now.left, label.left, 1) && near(now.top, label.top, 1), 'the label stays');
    },
  },
  {
    id: 'in-line-13',
    title: 'a formula made by the slash right before a label beside a bullet: in its line, the block whole',
    async run(helper) {
      await helper.textSet(`- ${C('label', '  ')}\n- next\n`);
      await helper.caretAt('```js', 0);
      await helper.type('/math');
      await helper.key('Enter');
      await helper.type('x^2');
      await helper.key('Enter');
      await helper.wait(200);
      expect((await textOf(helper)) === '- $x^2$\n  {C}\n- next\n', `the text: ${JSON.stringify(await helper.text())}`);
      expect(same((await rowsOf(helper)).slice(0, 2).map((row) => row.replace(/^.*\[C\]/, '…[C]')), ['…[C]', 'next']), `the rows: ${JSON.stringify(await rowsOf(helper))}`);
      const drawn = await helper.drawnAnewDiffer();
      expect(drawn === null, `drawn otherwise than opened anew: ${JSON.stringify(drawn)}`);
    },
  },
];
