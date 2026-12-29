// The rules of code blocks on the page (code-mirror/doc/behavior/code-block.md):
// what is drawn where. What the text becomes: test/behavior/code-block.test.js
import { benchSet, expect, near, wordsField } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const TEXT = 'para\n\n```js\nconst a = 1;\nb();\n```\n\nafter\n';

// the left and the top of the first character of a text on the page (a word
// of code is colored apart, so one word): { left, top }, or null
const textBoxGet = (helper, needle) => helper.page.evaluate(([paper, value]) => {
  const walker = document.createTreeWalker(document.querySelector(`${paper} .cm-content`), NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const index = node.data.indexOf(value);
    if (index < 0) continue;
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + 1);
    const rect = range.getBoundingClientRect();
    return { left: rect.left, top: rect.top };
  }
  return null;
}, [PAPER, needle]);

// the grounds of the code blocks on the page, in order: { left, right, top,
// bottom } over the lines of each (a line of code starts its block when it is
// lv-code-first)
const codeBoxListGet = (helper) => helper.page.evaluate((paper) => {
  const boxList = [];
  for (const el of document.querySelectorAll(`${paper} .cm-content > .lv-code-line`)) {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const left = rect.left + (parseFloat(style.getPropertyValue('--lv-edge')) || 0);
    const right = rect.right - (parseFloat(style.getPropertyValue('--lv-pad-base')) || 0);
    const last = boxList[boxList.length - 1];
    if (!el.classList.contains('lv-code-first') && last) {
      last.bottom = rect.bottom;
      last.lineCount += 1;
    } else {
      boxList.push({ left, right, top: rect.top, bottom: rect.bottom, lineCount: 1 });
    }
  }
  return boxList;
}, PAPER);

// the bullets on the page: { left, top, bottom, size }
const bulletListGet = (helper) => helper.page.evaluate((paper) => [...document.querySelectorAll(`${paper} .lv-li-mark.is-dot`)].map((el) => {
  const rect = el.getBoundingClientRect();
  return { left: rect.left, top: rect.top, bottom: rect.bottom, size: parseFloat(getComputedStyle(el, '::before').width) };
}), PAPER);

// where a text is in the document (with an offset)
const posOf = (helper, needle, offset = 0) => helper.page.evaluate(([value, add]) => window.cmtView.state.doc.toString().indexOf(value) + add, [needle, offset]);

// the lines of code the panel of a label shows, as text
const panelLineListGet = (helper) => helper.page.evaluate(() => [...document.querySelectorAll('.lv-code-panel .cm-content > .cm-line')].map((el) => {
  const copy = el.cloneNode(true);
  for (const widget of copy.querySelectorAll('.lv-code-label-holder')) widget.remove();
  return copy.textContent;
}));

const fenceShownIs = async (helper) => (await helper.rowList()).some((row) => row.text.includes('```') || row.text.includes('~~~'));

export const checkList = [
  {
    id: 'code-block-1',
    title: 'a code block is its lines of code and a label, never its fences, wherever the caret is',
    async run(helper) {
      await helper.textSet(TEXT);
      expect((await codeBoxListGet(helper)).length === 1, 'one code block drawn');
      const label = await helper.box('.lv-code-label-name');
      expect(label && label.text === 'js', `its language on its label: ${label ? label.text : 'none'}`);
      for (const [needle, offset, where] of [['const', 0, 'at the start of its code'], ['b();', 4, 'at the end of its code'], ['```js', 0, 'on its left'], ['b();\n```', 8, 'on its right']]) {
        await helper.caretAt(needle, offset);
        expect(!(await fenceShownIs(helper)), `no fence on the page with the caret ${where}`);
      }
    },
  },
  {
    id: 'code-block-2',
    title: 'as the text of an item: beside its bullet, the bullet as big as the others, the block at the item\'s text column',
    async run(helper) {
      await helper.textSet('- item\n- ```js\n  alpha\n  ```\n- after\n  - deep\n  - ```js\n    beta\n    ```\n');
      const bulletList = await bulletListGet(helper);
      expect(bulletList.length === 5, `five bullets, seen: ${bulletList.length}`);
      expect(bulletList.every((bullet) => near(bullet.size, bulletList[0].size, 0.5)), `bullets of one size: ${bulletList.map((bullet) => bullet.size.toFixed(1)).join(', ')}`);
      expect(near(bulletList[1].left, bulletList[0].left, 1) && near(bulletList[4].left, bulletList[3].left, 1), 'the bullet of a code block where the bullets of its list are');
      const [code, codeDeep] = await codeBoxListGet(helper);
      expect(bulletList[1].top >= code.top - 1 && bulletList[1].bottom <= code.bottom + 1, 'the first line of code on the row of its bullet');
      const item = await textBoxGet(helper, 'item');
      const deep = await textBoxGet(helper, 'deep');
      expect(near(code.left, item.left, 1.5), `the block where the text of an item starts: ${code.left.toFixed(1)} for ${item.left.toFixed(1)}`);
      expect(near(codeDeep.left, deep.left, 1.5), `one level deeper, the same: ${codeDeep.left.toFixed(1)} for ${deep.left.toFixed(1)}`);
    },
  },
  {
    id: 'code-block-3',
    title: '``` typed at the start of a line: a closed block at once, its language field open, then its code',
    async run(helper) {
      await helper.textSet('a\n\n\n\nnext\n');
      await helper.caretAt('a\n\n', 3);
      await helper.type('```');
      expect((await codeBoxListGet(helper)).length === 1, 'a code block drawn');
      expect(!(await fenceShownIs(helper)), 'no fence on the page');
      const focused = await helper.page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
      expect(focused === 'Language', `its language field open, the keys in it: ${focused}`);
      const next = (await helper.rowList()).find((row) => row.text === 'next');
      expect(next && !next.className.includes('lv-code'), 'the line after it stays out of it');
      await helper.type('js');
      await helper.key('Enter');
      await helper.type('x');
      expect((await helper.text()) === 'a\n\n```js\nx\n```\n\nnext\n', `the language written, then the code: ${JSON.stringify(await helper.text())}`);
      const label = await helper.box('.lv-code-label-name');
      expect(label && label.text === 'js', 'its language on its label');
    },
  },
  {
    id: 'code-block-4',
    title: '/code then Enter: a code block, the caret in it',
    async run(helper) {
      await helper.textSet('a\n\n\n\nnext\n');
      await helper.caretAt('a\n\n', 3);
      await helper.type('/code');
      await helper.wait(200);
      await helper.key('Enter');
      expect((await codeBoxListGet(helper)).length === 1, 'a code block drawn');
      expect(!(await fenceShownIs(helper)), 'no fence on the page');
      const text = await helper.text();
      const caret = await helper.caret();
      expect(text.includes('```\n\n```') && caret.line === '' && text.slice(0, caret.head).endsWith('```\n'), `the caret on its empty line: ${JSON.stringify(text)} at ${caret.head}`);
    },
  },
  {
    id: 'code-block-5',
    title: 'a press on the right of a block: the caret after it, on its right, as tall as the block',
    async run(helper) {
      await helper.textSet(TEXT);
      const [code] = await codeBoxListGet(helper);
      await helper.click(code.right + 6, (code.top + code.bottom) / 2);
      const caret = await helper.caret();
      expect(caret.head === await posOf(helper, 'b();\n```', 8), `the caret right after the block: ${JSON.stringify(caret)}`);
      const drawn = await helper.unitCaret();
      expect(drawn && near(drawn.left, code.right, 4), 'drawn on its right');
      expect(drawn && near(drawn.height, code.bottom - code.top, 2), `as tall as the block: ${drawn ? Math.round(drawn.height) : 'none'} for ${Math.round(code.bottom - code.top)}`);
    },
  },
  {
    id: 'code-block-6',
    title: 'a press on the left of a block: the caret before it, on its left, as tall as the block; beside a bullet the same',
    async run(helper) {
      await helper.textSet(TEXT);
      const [code] = await codeBoxListGet(helper);
      await helper.click(code.left - 6, (code.top + code.bottom) / 2);
      const caret = await helper.caret();
      expect(caret.head === await posOf(helper, '```js'), `the caret right before the block: ${JSON.stringify(caret)}`);
      const drawn = await helper.unitCaret();
      expect(drawn && near(drawn.left, code.left, 6), 'drawn on its left');
      expect(drawn && near(drawn.height, code.bottom - code.top, 2), 'as tall as the block');
      await helper.textSet('- ```js\n  alpha\n  beta\n  ```\n');
      await helper.caretAt('```js', 0);
      const [codeInItem] = await codeBoxListGet(helper);
      const drawnInItem = await helper.unitCaret();
      expect(drawnInItem && near(drawnInItem.left, codeInItem.left, 6) && near(drawnInItem.height, codeInItem.bottom - codeInItem.top, 2), 'beside a bullet: between the bullet and the block, as tall as it');
    },
  },
  {
    id: 'code-block-7',
    title: 'Right at the end of its last line: after the block; Left: back to the end of the code',
    async run(helper) {
      await helper.textSet(TEXT);
      const [code] = await codeBoxListGet(helper);
      await helper.caretAt('b();', 4);
      await helper.key('ArrowRight');
      expect((await helper.caret()).head === await posOf(helper, 'b();\n```', 8), 'Right: right after the block');
      const drawn = await helper.unitCaret();
      expect(drawn && near(drawn.left, code.right, 4), 'drawn on its right');
      await helper.key('ArrowLeft');
      const caret = await helper.caret();
      expect(caret.line === 'b();' && caret.after === '', `Left: the end of its last line: ${JSON.stringify(caret)}`);
      expect(!(await helper.unitCaret()), 'the caret in the code, not beside the block');
    },
  },
  {
    id: 'code-block-8',
    title: 'Left at the start of its code: before the block; Right: back into the code; Right from the line above: before it',
    async run(helper) {
      await helper.textSet(TEXT);
      const [code] = await codeBoxListGet(helper);
      await helper.caretAt('const', 0);
      await helper.key('ArrowLeft');
      expect((await helper.caret()).head === await posOf(helper, '```js'), 'Left: right before the block');
      const drawn = await helper.unitCaret();
      expect(drawn && near(drawn.left, code.left, 6), 'drawn on its left');
      await helper.key('ArrowRight');
      const caret = await helper.caret();
      expect(caret.line === 'const a = 1;' && caret.before === '', `Right: the start of its code: ${JSON.stringify(caret)}`);
      await helper.caretAt('para\n', 5);
      await helper.key('ArrowRight');
      expect((await helper.caret()).head === await posOf(helper, '```js'), 'Right from the empty line above: right before the block');
    },
  },
  {
    id: 'code-block-9',
    title: 'Up and Down go through its lines, never onto its fences',
    async run(helper) {
      await helper.textSet(TEXT);
      await helper.caretAt('after', 0);
      await helper.key('ArrowUp');
      expect((await helper.caret()).line === '', 'Up: the empty line under the block');
      await helper.key('ArrowUp');
      expect((await helper.caret()).line === 'b();', `Up: its last line: ${JSON.stringify(await helper.caret())}`);
      await helper.key('ArrowUp');
      expect((await helper.caret()).line === 'const a = 1;', 'Up: its first line');
      await helper.key('ArrowUp');
      expect((await helper.caret()).line === '', 'Up: out of it, the empty line above it');
      await helper.key('ArrowDown');
      expect((await helper.caret()).line === 'const a = 1;', 'Down: its first line');
    },
  },
  {
    id: 'code-block-10',
    title: 'Enter in the code: a line of code; in an item at the item\'s text column',
    async run(helper) {
      await helper.textSet('- a\n  ```js\n  alpha\n  beta\n  ```\n- b\n');
      await helper.caretAt('alpha', 5);
      await helper.key('Enter');
      const caret = await helper.caret();
      expect(caret.line === '  ' && caret.before === '  ', `the caret on a new line at the item's text column: ${JSON.stringify(caret)}`);
      const [code] = await codeBoxListGet(helper);
      expect(code.lineCount === 3, `a line more in the block: ${code.lineCount}`);
      await helper.type('gamma');
      const gamma = await textBoxGet(helper, 'gamma');
      const alpha = await textBoxGet(helper, 'alpha');
      expect(gamma && near(gamma.left, alpha.left, 1), 'typed where the code starts');
    },
  },
  {
    id: 'code-block-11',
    title: 'Enter at the end of its last line: out of the block; the next item when it ends its item',
    async run(helper) {
      await helper.textSet('- a\n  ```js\n  x\n  ```\n- b\n');
      await helper.caretAt('x', 1);
      await helper.key('Enter');
      expect((await helper.text()) === '- a\n  ```js\n  x\n  ```\n- \n- b\n', `a new item under it: ${JSON.stringify(await helper.text())}`);
      expect((await helper.caret()).line === '- ', 'the caret in the new item');
      const [code] = await codeBoxListGet(helper);
      expect((await bulletListGet(helper)).some((bullet) => near(bullet.top, code.bottom, 8)), 'its bullet right under the block');
      await helper.textSet(TEXT);
      await helper.caretAt('b();', 4);
      await helper.key('Enter');
      const caret = await helper.caret();
      const [codeTop] = await codeBoxListGet(helper);
      const row = (await helper.rowList()).find((one) => near(one.top, codeTop.bottom, 1));
      expect(caret.line === '' && row && row.text === '' && !row.className.includes('lv-code'), 'not in an item: the caret on an empty line right under the block');
      expect(codeTop.lineCount === 2, 'the block keeps its lines');
    },
  },
  {
    id: 'code-block-12',
    title: 'Shift + Enter at the end of its last line: a line of code',
    async run(helper) {
      await helper.textSet(TEXT);
      await helper.caretAt('b();', 4);
      await helper.key('Shift+Enter');
      const [code] = await codeBoxListGet(helper);
      expect(code.lineCount === 3, `a line more in the block: ${code.lineCount}`);
      expect((await helper.text()).includes('b();\n\n```'), 'the new line in the code');
      expect(!(await helper.unitCaret()), 'the caret in the code');
    },
  },
  {
    id: 'code-block-13',
    title: 'text typed after a block: a line of its own under it, in its item; Enter there: the next item',
    async run(helper) {
      await helper.textSet('- a\n  ```js\n  x\n  ```\n- b\n');
      await helper.caretAt('x', 1);
      await helper.key('ArrowRight');
      await helper.type('more');
      const more = await textBoxGet(helper, 'more');
      const a = await textBoxGet(helper, 'a');
      const [code] = await codeBoxListGet(helper);
      expect(more && near(more.left, a.left, 1) && more.top >= code.bottom - 1, 'under the block, at the text of the item');
      expect((await helper.text()) === '- a\n  ```js\n  x\n  ```\n  more\n- b\n', `more of the item: ${JSON.stringify(await helper.text())}`);
      await helper.textSet('- a\n  ```js\n  x\n  ```\n- b\n');
      await helper.caretAt('x', 1);
      await helper.key('ArrowRight');
      await helper.key('Enter');
      expect((await helper.text()) === '- a\n  ```js\n  x\n  ```\n- \n- b\n', `Enter after it: the next item: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'code-block-14',
    title: 'text typed before a block: a line of its own above it',
    async run(helper) {
      await helper.textSet(TEXT);
      await helper.caretAt('```js', 0);
      await helper.type('note');
      const note = (await helper.rowList()).find((row) => row.text === 'note');
      const [code] = await codeBoxListGet(helper);
      expect(note && !note.className.includes('lv-code') && near(note.bottom, code.top, 1), 'a row of its own, right above the block');
      expect(code.lineCount === 2 && !(await fenceShownIs(helper)), 'the block as it was');
    },
  },
  {
    id: 'code-block-15',
    title: 'its fences are never deleted alone: Backspace at the start of its code, Delete at its end do nothing; all its code deleted, it stays',
    async run(helper) {
      await helper.textSet(TEXT);
      await helper.caretAt('const', 0);
      await helper.key('Backspace');
      expect((await helper.text()) === TEXT, 'Backspace at the start of its code: the text unchanged');
      await helper.caretAt('b();', 4);
      await helper.key('Delete');
      expect((await helper.text()) === TEXT, 'Delete at the end of its code: the text unchanged');
      await helper.page.evaluate(() => {
        const view = window.cmtView;
        const doc = view.state.doc.toString();
        view.dispatch({ selection: { anchor: doc.indexOf('const'), head: doc.indexOf('b();') + 4 } });
      });
      await helper.key('Backspace');
      expect((await helper.text()) === 'para\n\n```js\n\n```\n\nafter\n', `all its code deleted, the block stays: ${JSON.stringify(await helper.text())}`);
      expect((await codeBoxListGet(helper)).length === 1 && !(await fenceShownIs(helper)), 'drawn as a block of one empty line');
    },
  },
  {
    id: 'code-block-16',
    title: 'Backspace after a block, or its cross: it goes whole',
    async run(helper) {
      await helper.textSet('para\n\n```js\nx\n```\nafter\n');
      await helper.caretAt('x\n```', 5);
      await helper.key('Backspace');
      expect((await helper.text()) === 'para\n\nafter\n', `Backspace after it: gone with its lines: ${JSON.stringify(await helper.text())}`);
      expect((await codeBoxListGet(helper)).length === 0, 'no block drawn');
      await helper.textSet('para\n\n```js\nx\n```\nafter\n');
      const label = await helper.box('.lv-code-label');
      await helper.page.mouse.move(label.left + label.width / 2, label.top + label.height / 2);
      await helper.wait(200);
      const cross = await helper.box('.lv-code-label-remove');
      expect(cross, 'its cross shown while the pointer is on its label');
      await helper.click(cross.left + cross.width / 2, cross.top + cross.height / 2);
      expect((await helper.text()) === 'para\n\nafter\n', `its cross: gone with its lines: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'code-block-17',
    title: 'Shift + Right on its left selects it whole, framed, the caret on its right; Shift + Left on its right the same; Delete takes it away',
    async run(helper) {
      await helper.textSet(TEXT);
      const [code] = await codeBoxListGet(helper);
      await helper.caretAt('```js', 0);
      await helper.key('Shift+ArrowRight');
      expect(await helper.box('.lv-unit-selected'), 'the block framed as selected');
      const drawn = await helper.unitCaret();
      expect(drawn && near(drawn.left, code.right, 4), 'the caret drawn on its right');
      await helper.caretAt('b();\n```', 8);
      await helper.key('Shift+ArrowLeft');
      expect(await helper.box('.lv-unit-selected'), 'from its right: framed as selected');
      const drawnBack = await helper.unitCaret();
      expect(drawnBack && near(drawnBack.left, code.left, 6), 'the caret drawn on its left');
      await helper.key('Delete');
      const text = await helper.text();
      expect(!text.includes('```') && !text.includes('\n\n\n'), `taken away, no two empty lines in a row: ${JSON.stringify(text)}`);
    },
  },
  {
    id: 'code-block-18',
    title: '"- " typed on the left of a block: the block beside a new bullet',
    async run(helper) {
      await helper.textSet(TEXT);
      await helper.caretAt('```js', 0);
      await helper.type('- ');
      expect((await helper.text()) === 'para\n\n- ```js\n  const a = 1;\n  b();\n  ```\n\nafter\n', `the text of a new item: ${JSON.stringify(await helper.text())}`);
      const [code] = await codeBoxListGet(helper);
      const bulletList = await bulletListGet(helper);
      expect(bulletList.length === 1 && bulletList[0].top >= code.top - 1 && bulletList[0].bottom <= code.bottom + 1, 'a bullet on the row of its first line');
    },
  },
  {
    id: 'code-block-19',
    title: 'Backspace on the left of a block right under a list: it goes into the item above',
    async run(helper) {
      await helper.textSet('- a\n```js\nx\n```\n');
      await helper.caretAt('```js', 0);
      await helper.key('Backspace');
      expect((await helper.text()) === '- a\n  ```js\n  x\n  ```\n', `in the item: ${JSON.stringify(await helper.text())}`);
      const [code] = await codeBoxListGet(helper);
      const a = await textBoxGet(helper, 'a');
      expect(near(code.left, a.left, 1.5), 'the block at the text of the item');
    },
  },
  {
    id: 'code-block-21',
    title: 'a code block made a block of the top and given back to its item: what is typed in its code stays in the item',
    async run(helper) {
      await helper.textSet('- aaa\n- ```\n  \n  ```\n- bb\n');
      await helper.caretAt('```', 0);
      await helper.key('Backspace');
      await helper.key('Backspace');
      expect((await helper.text()) === '- aaa\n  ```\n  \n  ```\n- bb\n', `given back: ${JSON.stringify(await helper.text())}`);
      // into its code, and type
      await helper.caretAt('```\n  \n', 6);
      await helper.type('aaa');
      expect((await helper.text()) === '- aaa\n  ```\n  aaa\n  ```\n- bb\n', `typed in the item: ${JSON.stringify(await helper.text())}`);
      expect(!(await fenceShownIs(helper)), 'the block whole: no fence shown');
      const rowList = await helper.rowList();
      expect(rowList.filter((row) => row.className.includes('lv-li-first')).length === 2, 'two items still');
      // an empty line of its code written short of the column: typed in the item all the same
      await helper.textSet('- aaa\n  ```\n\n  ```\n- bb\n');
      await helper.page.evaluate(() => { window.cmtView.focus(); window.cmtView.dispatch({ selection: { anchor: 12 } }); });
      await helper.type('x');
      expect((await helper.text()) === '- aaa\n  ```\n  x\n  ```\n- bb\n', `indented first: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'code-block-22',
    title: 'the text over a code block with empty lines taken away and typed again: the block whole, drawn as the text opened anew',
    async run(helper) {
      for (const info of ['js', 'js view=label lineNumbers']) {
        await helper.textSet(`- one\n- ab\n  \`\`\`${info}\n  a = 1\n\n  b = 2\n      c = 3\n\n          d = 4\n  \`\`\`\n- last\n`);
        await helper.caretAt('ab', 2);
        for (const key of ['Backspace', 'Backspace', 'x', 'y']) {
          await helper.key(key);
          expect(!(await fenceShownIs(helper)), `${info}, ${key}: no fence shown`);
        }
        expect((await helper.text()).startsWith('- one\n- xy\n  ```'), `typed again: ${JSON.stringify((await helper.text()).slice(0, 30))}`);
        const drawn = await helper.drawnAnewDiffer();
        expect(drawn === null, `${info}: drawn otherwise than opened anew: ${JSON.stringify(drawn)}`);
      }
    },
  },
  {
    id: 'code-block-24',
    title: 'the panel of a code label: the label of the block over its code, Display changing the block; the caret only in its code',
    async run(helper) {
      const panelCaret = () => helper.page.evaluate(() => {
        const el = document.querySelector('.lv-code-panel .cm-content');
        const view = (el.cmTile ?? el.cmView).view;
        const { doc, selection } = view.state;
        const unitCaretCount = [...document.querySelectorAll('.lv-code-panel .lv-unit-caret')].filter((one) => one.getBoundingClientRect().height > 0).length;
        return { head: selection.main.head, codeFrom: doc.line(2).from, codeTo: doc.line(doc.lines - 1).to, unitCaretCount };
      });
      for (const view of ['label', 'icon']) {
        await helper.textSet(`- see\n  \`\`\`js view=${view} title=code\n  \n  \`\`\`\n- last\n`);
        const label = await helper.box('.lv-compact-label, .lv-compact-icon');
        await helper.click(label.left + 24, label.top + 12);
        const card = await helper.page.locator('.lv-code-panel .cm-line').first().boundingBox();
        await helper.click(card.x + card.width - 4, card.y + card.height / 2);
        for (const key of ['', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
          if (key) await helper.key(key);
          const caret = await panelCaret();
          expect(caret.head >= caret.codeFrom && caret.head <= caret.codeTo && caret.unitCaretCount === 0, `${view}, ${key || 'a press right of it'}: the caret in its code: ${JSON.stringify(caret)}`);
        }
        await helper.key('Enter');
        await helper.type('y');
        expect((await helper.text()).includes('\n  y\n  ```'), `${view}: Enter and a letter, a line of code: ${JSON.stringify(await helper.text())}`);
        const shown = await helper.page.evaluate(() => [...document.querySelectorAll('.lv-code-panel .lv-code-label')].filter((el) => el.getBoundingClientRect().width > 0).map((el) => el.textContent));
        expect(shown.length === 1 && shown[0].includes('Display') && shown[0].includes('js'), `${view}: one label over the code, the block's: ${JSON.stringify(shown)}`);
      }
      // Display there changes the block of the document
      const choose = async (word) => {
        await helper.page.locator('.lv-code-panel-head .lv-view-menu-button').click();
        await helper.wait(200);
        const marked = await helper.page.locator('.lv-view-menu-item.is-selected').first().textContent();
        expect(marked.startsWith(word === 'Label' ? 'Icon' : 'Label'), `the view it is in marked: ${marked}`);
        await helper.page.locator('.lv-view-menu-item').filter({ hasText: word }).first().click();
        await helper.wait(300);
      };
      await choose('Label');
      expect((await helper.text()).startsWith('- see\n  ```js view=label title=code') && (await helper.page.locator('.lv-code-panel').count()) === 1, `as a label, the panel open: ${JSON.stringify(await helper.text())}`);
      await choose('Card');
      expect((await helper.text()).startsWith('- see\n  ```js title=code') && (await helper.page.locator('.lv-code-panel').count()) === 0, `in full: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'code-block-25',
    title: 'presses in the last line of code, right of its text, each followed by a letter: every letter is code, at the end of that line; a selection of the hidden closing fence alone is the caret there',
    async run(helper) {
      const before = 'a\n\n```js\nconst one = 1;\nconst hello = "world";';
      const after = '\n```\n\nb\n';
      await helper.textSet(`${before}${after}`);
      const line = () => helper.page.locator(`${PAPER} .cm-line`, { hasText: 'hello' }).first().boundingBox();
      // (a press reads its place more than once, and the end of the code and the place after the
      // hidden fence are one place: one press in a few gave a selection of the fence alone)
      let typed = '';
      for (const fromRight of [4, 40, 120, 200, 4, 40, 120, 200, 60, 90]) {
        const box = await line();
        await helper.click(box.x + box.width - fromRight, box.y + 9);
        const caret = await helper.caret();
        expect(caret.head === caret.anchor && caret.head === before.length + typed.length, `a press ${fromRight} px from the right edge of the line: the caret at the end of its code, ${JSON.stringify(caret)}`);
        await helper.type('x');
        typed += 'x';
        expect((await helper.text()) === `${before}${typed}${after}`, `the letter typed after that press is code: ${JSON.stringify(await helper.text())}`);
        expect(!(await helper.unitCaret()), 'the caret in the code, not beside the block');
      }
      // the selection such a press could give, given as it is
      await helper.page.evaluate((end) => {
        const view = window.cmtView;
        const Selection = view.state.selection.constructor;
        view.focus();
        view.dispatch({ selection: Selection.create([Selection.range(end + 4, end)]), userEvent: 'select.pointer' });
      }, before.length + typed.length);
      await helper.wait(150);
      const caret = await helper.caret();
      expect(caret.head === caret.anchor && caret.head === before.length + typed.length, `a selection of the hidden fence alone is a caret at the end of the code: ${JSON.stringify(caret)}`);
      await helper.type('y');
      expect((await helper.text()) === `${before}${typed}y${after}`, `what is typed then is code: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'code-block-26',
    title: 'the panel of a code label: # over the code switches the numbers of its lines; a block of no language stays of no language; the list of Display closes at a press elsewhere in the panel',
    async run(helper) {
      const numberedCount = () => helper.page.locator('.lv-code-panel .lv-code-numbered').count();
      const switchOf = () => helper.page.locator('.lv-code-panel-head .lv-code-label-numbers');
      for (const [lang, view] of [['js', 'label'], ['', 'label'], ['', 'icon']]) {
        const info = `${lang}${lang ? ' ' : ''}view=${view}`;
        await helper.textSet(`see\n\n\`\`\`${info}\na = 1\nb = 2\n\`\`\`\n\nlast\n`);
        const label = await helper.box('.lv-compact-label, .lv-compact-icon');
        await helper.click(label.left + 24, label.top + 12);
        await helper.wait(250);
        expect((await switchOf().count()) === 1 && (await switchOf().getAttribute('aria-pressed')) === 'true' && (await numberedCount()) === 2, `${info}: the switch of the numbers over the code, on: its two lines numbered`);
        await switchOf().click();
        await helper.wait(300);
        const text = await helper.text();
        expect(text.includes(lang ? `\`\`\`js view=${view} lineNumbers=false\n` : `\`\`\`view=${view} lineNumbers=false\n`), `${info}: written as an option of the block: ${JSON.stringify(text)}`);
        expect((await helper.page.locator('.lv-code-panel').count()) === 1 && (await numberedCount()) === 0 && (await switchOf().getAttribute('aria-pressed')) === 'false', `${info}: the panel open, no line numbered, the switch off: ${await numberedCount()}`);
        const name = await helper.page.locator('.lv-code-panel-head .lv-code-label-name').textContent();
        expect(name === (lang || 'code'), `${info}: its language as it was: ${name}`);
        await switchOf().click();
        await helper.wait(300);
        expect((await numberedCount()) === 2 && !(await helper.text()).includes('lineNumbers'), `${info}: on again, nothing written: ${JSON.stringify(await helper.text())}`);
        await helper.key('Escape');
      }
      // the numbers taken away in full with no language: the option never becomes its language
      await helper.textSet('see\n\n```\na = 1\n```\n\nlast\n');
      await helper.page.locator(`${PAPER} .lv-code-label`).first().hover();
      await helper.page.locator(`${PAPER} .lv-code-label-numbers`).first().click();
      await helper.wait(300);
      expect((await helper.text()).includes('```lineNumbers=false\n') && (await helper.page.locator(`${PAPER} .lv-code-numbered`).count()) === 0, `not numbered, of no language: ${JSON.stringify(await helper.text())}`);
      const nameFull = await helper.page.locator(`${PAPER} .lv-code-label-name`).first().textContent();
      expect(nameFull === 'code', `its label says no language: ${nameFull}`);
      // what was written so before (the option standing as the first word) reads the same
      await helper.textSet('see\n\n```lineNumbers view=label\na = 1\nb = 2\n```\n\nlast\n');
      const tile = await helper.box('.lv-compact-label');
      const tileText = await helper.page.locator('.lv-compact-label').first().textContent();
      expect(tileText.includes('code') && !tileText.includes('lineNumbers'), `a label of no language: ${tileText}`);
      await helper.click(tile.left + 24, tile.top + 12);
      await helper.wait(250);
      expect((await numberedCount()) === 2 && (await switchOf().getAttribute('aria-pressed')) === 'true', 'its lines numbered in the panel');
      // the list of Display: closed by a press elsewhere in the panel it was opened from
      await helper.page.locator('.lv-code-panel-head .lv-view-menu-button').click();
      await helper.wait(200);
      expect((await helper.page.locator('.lv-view-menu-item').count()) === 4, 'the list of Display open');
      const code = await helper.page.locator('.lv-code-panel .cm-line').last().boundingBox();
      await helper.click(code.x + code.width / 2, code.y + code.height / 2);
      await helper.wait(200);
      expect((await helper.page.locator('.lv-view-menu-item').count()) === 0 && (await helper.page.locator('.lv-code-panel').count()) === 1, 'a press in the code closes the list, and leaves the panel open');
      await helper.page.locator('.lv-code-panel-head .lv-view-menu-button').click();
      await helper.wait(200);
      const head = await helper.page.locator('.lv-code-panel-head').boundingBox();
      await helper.click(head.x + 12, head.y + head.height / 2);
      await helper.wait(200);
      expect((await helper.page.locator('.lv-view-menu-item').count()) === 0 && (await helper.page.locator('.lv-code-panel').count()) === 1, 'a press on the empty part of the bar too');
      // a press on an entry of the list is a press in the list
      await helper.page.locator('.lv-code-panel-head .lv-view-menu-button').click();
      await helper.wait(200);
      await helper.page.locator('.lv-view-menu-item').filter({ hasText: 'Icon' }).first().click();
      await helper.wait(300);
      expect((await helper.text()).includes('view=icon'), `an entry chosen: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'code-block-27',
    title: 'the title of a code block typed at the top of its panel: given by Enter, by a press in the code, by closing; Escape drops it, emptied it goes; the language apart',
    async run(helper) {
      const field = wordsField(helper.page, '.lv-code-panel-head .lv-label-input.is-name');
      const panelCount = () => helper.page.locator('.lv-code-panel').count();
      const labelPress = async () => {
        const label = await helper.box('.lv-compact-label, .lv-compact-icon');
        await helper.click(label.left + 24, label.top + 12);
        await helper.wait(250);
      };
      for (const view of ['label', 'icon']) {
        const start = `- see\n  \`\`\`view=${view}\n  a = 1\n  \`\`\`\n- last\n`;
        await helper.textSet(start);
        await labelPress();
        expect((await field.count()) === 1 && (await field.value()) === '' && (await field.placeholder()) === 'Title', `${view}: no title: its place says so`);
        await field.click();
        await helper.type('Mail to Bob');
        expect((await helper.text()) === start, `${view}: nothing written while it is typed`);
        await helper.key('Enter');
        await helper.wait(150);
        expect((await helper.text()) === start.replace(`view=${view}`, `view=${view} title="Mail to Bob"`), `${view}: given by Enter: ${JSON.stringify(await helper.text())}`);
        expect((await panelCount()) === 1 && (await helper.page.locator('.lv-compact-label, .lv-compact-icon').first().textContent()).includes('Mail to Bob'), `${view}: the panel stays, the label follows`);
        await field.fill('dropped');
        await field.press('Escape');
        expect((await field.value()) === 'Mail to Bob' && (await panelCount()) === 1 && !(await helper.text()).includes('dropped'), `${view}: Escape drops it`);
        // left by a press in the code: given, and the next letter is code
        await field.fill('a `b`');
        const code = await helper.page.locator('.lv-code-panel .cm-line:not(.lv-label-input .cm-line)').first().boundingBox();
        await helper.click(code.x + code.width - 6, code.y + code.height / 2);
        await helper.type('2');
        const text = await helper.text();
        expect(text.includes(`title="a 'b'"\n  a = 12\n`), `${view}: given by a press in the code, which is typed next: ${JSON.stringify(text)}`);
        // the language: a field of its own, the title as it was
        await helper.page.locator('.lv-code-panel-head .lv-code-label-name').click();
        await helper.wait(150);
        expect((await helper.page.locator('.lv-code-panel-head .lv-code-label-field input').count()) === 1, `${view}: the field of the language alone`);
        await helper.type('js');
        await helper.key('Enter');
        await helper.wait(150);
        expect((await helper.text()).includes(`\`\`\`js view=${view} title="a 'b'"\n`), `${view}: the language written, the title kept: ${JSON.stringify(await helper.text())}`);
        if ((await panelCount()) === 0) await labelPress();
        // closed with something typed: given
        await field.fill('closed');
        const row = (await helper.rowList())[0];
        await helper.click((await helper.box('.cm-content')).right - 20, (row.top + row.bottom) / 2);
        await helper.wait(200);
        expect((await panelCount()) === 0 && (await helper.text()).includes('title=closed\n'), `${view}: given by closing the panel: ${JSON.stringify(await helper.text())}`);
        await labelPress();
        await field.fill('');
        await field.press('Enter');
        await helper.wait(150);
        expect((await helper.text()).includes(`\`\`\`js view=${view}\n`), `${view}: emptied, it has none: ${JSON.stringify(await helper.text())}`);
        await helper.key('Escape');
      }
    },
  },
  {
    id: 'code-block-28',
    title: 'the lines of a block are numbered where nothing says otherwise: in full, made by typing, in the panel of a label; # takes the numbers away and brings them back',
    async run(helper) {
      const numberList = () => helper.page.evaluate((paper) => [...document.querySelectorAll(`${paper} .lv-code-numbered`)].map((el) => el.getAttribute('data-ln')), PAPER);
      const switchOf = () => helper.page.locator(`${PAPER} .lv-code-label-numbers`).first();
      for (const view of ['', ' view=plain']) {
        await helper.textSet(`para\n\n\`\`\`js${view}\nconst a = 1;\nb();\nc();\n\`\`\`\n\nafter\n`);
        expect((await numberList()).join() === '1,2,3', `js${view}: its three lines numbered: ${await numberList()}`);
        const code = await textBoxGet(helper, 'const');
        const number = await helper.page.evaluate((paper) => {
          const el = document.querySelector(`${paper} .lv-code-numbered`);
          const style = getComputedStyle(el, '::after');
          return { left: el.getBoundingClientRect().left + parseFloat(style.left), width: parseFloat(style.width) };
        }, PAPER);
        expect(number.left + number.width < code.left, `js${view}: the numbers left of the code: ${JSON.stringify(number)} ${code.left}`);
        await helper.page.locator(`${PAPER} .lv-code-label`).first().hover();
        expect((await switchOf().getAttribute('aria-pressed')) === 'true', `js${view}: # on its label, on`);
        await switchOf().click();
        await helper.wait(250);
        expect((await helper.text()).includes(`\`\`\`js${view} lineNumbers=false\n`) && (await numberList()).length === 0, `js${view}: taken away, written so: ${JSON.stringify(await helper.text())}`);
        await helper.page.locator(`${PAPER} .lv-code-label`).first().hover();
        await switchOf().click();
        await helper.wait(250);
        expect((await helper.text()).includes(`\`\`\`js${view}\n`) && (await numberList()).join() === '1,2,3', `js${view}: brought back, by saying nothing: ${JSON.stringify(await helper.text())}`);
      }
      // a block made by typing
      await helper.textSet('para\n\n\nafter\n');
      await helper.caretAt('para\n\n', 6);
      await helper.type('```');
      await helper.type('js');
      await helper.key('Enter');
      await helper.type('a = 1');
      await helper.key('Shift+Enter');
      await helper.type('b = 2');
      expect((await helper.text()).includes('```js\na = 1\nb = 2\n```') && (await numberList()).join() === '1,2', `typed: numbered as it is typed: ${JSON.stringify(await helper.text())} ${await numberList()}`);
      // in the panel of a label
      await helper.textSet('see\n\n```js view=label\na = 1\nb = 2\n```\n\nlast\n');
      const label = await helper.box('.lv-compact-label');
      await helper.click(label.left + 24, label.top + 12);
      await helper.wait(250);
      expect((await helper.page.locator('.lv-code-panel .lv-code-numbered').count()) === 2, 'a label: the lines of its panel numbered');
    },
  },
  {
    id: 'code-block-29',
    title: 'a line of backquotes typed into the code, in full and in the panel of a label: the block stays whole, what is typed next is code',
    async run(helper) {
      const blockCount = (text) => (text.match(/^\s*`{3,}[^`\n]*$/gm) || []).length;
      // in full: a new line of code after its first, and backquotes on it
      await helper.textSet(TEXT);
      await helper.caretAt('const a = 1;', 12);
      await helper.key('Enter');
      await helper.type('```');
      let text = await helper.text();
      expect(text === 'para\n\n````js\nconst a = 1;\n```\nb();\n````\n\nafter\n', `in full: the fences longer: ${JSON.stringify(text)}`);
      let boxList = await codeBoxListGet(helper);
      expect(boxList.length === 1 && boxList[0].lineCount === 3, `in full: one block of three lines: ${JSON.stringify(boxList)}`);
      expect((await helper.rowList()).filter((row) => row.text.includes('`')).length === 1, 'in full: the only backquotes shown are the line typed');
      await helper.type('js');
      await helper.key('Enter');
      await helper.type('x');
      text = await helper.text();
      expect(text === 'para\n\n````js\nconst a = 1;\n```js\nx\nb();\n````\n\nafter\n', `in full: typed on, code: ${JSON.stringify(text)}`);
      // a fourth and a fifth backquote: longer again
      await helper.textSet('```\n\n```\n');
      await helper.caretAt('```\n', 4);
      await helper.type('`````');
      expect((await helper.text()) === '``````\n`````\n``````\n' && (await codeBoxListGet(helper)).length === 1, `five typed in an empty block: ${JSON.stringify(await helper.text())}`);
      // in the panel of a label and of an icon
      for (const view of ['label', 'icon']) {
        await helper.textSet(`- see\n  \`\`\`js view=${view}\n  a = 1\n  \`\`\`\n- last\n`);
        const label = await helper.box('.lv-compact-label, .lv-compact-icon');
        await helper.click(label.left + 24, label.top + 12);
        await helper.wait(250);
        const code = await helper.page.locator('.lv-code-panel .cm-line').first().boundingBox();
        await helper.click(code.x + code.width - 6, code.y + code.height / 2);
        await helper.key('Enter');
        await helper.type('```');
        await helper.wait(150);
        text = await helper.text();
        expect(text === `- see\n  \`\`\`\`js view=${view}\n  a = 1\n  \`\`\`\n  \`\`\`\`\n- last\n`, `${view}: written into the block, its fences longer: ${JSON.stringify(text)}`);
        await helper.key('Enter');
        await helper.type('b = 2');
        await helper.wait(150);
        text = await helper.text();
        expect(text === `- see\n  \`\`\`\`js view=${view}\n  a = 1\n  \`\`\`\n  b = 2\n  \`\`\`\`\n- last\n`, `${view}: typed on in the panel, code: ${JSON.stringify(text)}`);
        const lineList = await panelLineListGet(helper);
        expect(lineList.join('|') === 'a = 1|```|b = 2' && (await helper.page.locator('.lv-code-panel').count()) === 1, `${view}: the panel shows its three lines, no fence: ${JSON.stringify(lineList)}`);
        expect((await helper.page.locator('.lv-compact-label, .lv-compact-icon').first().textContent()).includes('3 lines'), `${view}: the label counts three lines`);
        await helper.key('Escape');
      }
    },
  },
  {
    id: 'code-block-30',
    title: 'a fenced block pasted into the code, in full and in the panel of a label: its code without its fences, its language into a block of none; text with blocks in it pasted whole',
    async run(helper) {
      const paste = (text) => helper.page.evaluate((value) => {
        const data = new DataTransfer();
        data.setData('text/plain', value);
        document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      }, text);
      const BLOCK = '```python\ndef area(w, h):\n    return w * h\n```';
      // in full, into a block of no language made by typing
      await helper.textSet('para\n\n\nafter\n');
      await helper.caretAt('para\n\n', 6);
      await helper.type('```');
      await helper.key('Enter');
      await paste(BLOCK);
      await helper.wait(200);
      let text = await helper.text();
      expect(text.startsWith('para\n\n```python\ndef area(w, h):\n    return w * h\n```\n'), `in full: its code, its language: ${JSON.stringify(text)}`);
      let boxList = await codeBoxListGet(helper);
      expect(boxList.length === 1 && boxList[0].lineCount === 2 && !(await fenceShownIs(helper)), `in full: one block of two lines, no fence shown: ${JSON.stringify(boxList)}`);
      await helper.type('!');
      expect((await helper.text()).includes('return w * h!\n```'), 'the caret after what was pasted');
      // into a block that has code and a language: its code alone
      await helper.textSet(TEXT);
      await helper.caretAt('b();', 4);
      await helper.key('Shift+Enter');
      await paste(BLOCK);
      await helper.wait(200);
      text = await helper.text();
      expect(text === 'para\n\n```js\nconst a = 1;\nb();\ndef area(w, h):\n    return w * h\n```\n\nafter\n', `into code: ${JSON.stringify(text)}`);
      // text with blocks in it: whole, as code
      await helper.textSet(TEXT);
      await helper.caretAt('b();', 4);
      await helper.key('Shift+Enter');
      await paste('see:\n```sh\nls\n```\nthen');
      await helper.wait(200);
      text = await helper.text();
      expect(text === 'para\n\n````js\nconst a = 1;\nb();\nsee:\n```sh\nls\n```\nthen\n````\n\nafter\n', `text with a block in it: ${JSON.stringify(text)}`);
      boxList = await codeBoxListGet(helper);
      expect(boxList.length === 1 && boxList[0].lineCount === 7, `one block of seven lines: ${JSON.stringify(boxList)}`);
      // in the panel of a label, in an item
      for (const view of ['label', 'icon']) {
        await helper.textSet(`- see\n  \`\`\`view=${view}\n  \n  \`\`\`\n- last\n`);
        const label = await helper.box('.lv-compact-label, .lv-compact-icon');
        await helper.click(label.left + 24, label.top + 12);
        await helper.wait(250);
        const code = await helper.page.locator('.lv-code-panel .cm-line').first().boundingBox();
        await helper.click(code.x + code.width / 2, code.y + code.height / 2);
        await paste(BLOCK);
        await helper.wait(300);
        text = await helper.text();
        expect(text === `- see\n  \`\`\`python view=${view}\n  def area(w, h):\n      return w * h\n  \`\`\`\n- last\n`, `${view}: its code in the block, its language: ${JSON.stringify(text)}`);
        const lineList = await panelLineListGet(helper);
        expect(lineList.join('|') === 'def area(w, h):|    return w * h' && (await helper.page.locator('.lv-code-panel').count()) === 1, `${view}: the panel open on its two lines: ${JSON.stringify(lineList)}`);
        await helper.type('  # m2');
        await helper.wait(150);
        expect((await helper.text()).includes('return w * h  # m2\n'), `${view}: typed on in the panel: ${JSON.stringify(await helper.text())}`);
        await helper.key('Escape');
      }
    },
  },
  {
    id: 'code-block-31',
    title: 'Ctrl + A in the code: all of the code and nothing else, edited and only read, in full and in the panel of a label, long code whole; again: the document where it is edited in full',
    async run(helper) {
      const { page } = helper;
      const key = async () => { await page.keyboard.press('ControlOrMeta+a'); await helper.wait(150); };
      // what is selected on the page: whether all of it is in one block of code, and what a copy of it is
      const selected = () => page.evaluate(() => {
        const selection = document.getSelection();
        const elementOf = (node) => (node?.nodeType === 1 ? node : node?.parentElement);
        const contentOf = (node) => elementOf(node)?.closest('.cm-content') ?? null;
        const [from, to] = [contentOf(selection.anchorNode), contentOf(selection.focusNode)];
        const data = new DataTransfer();
        elementOf(selection.focusNode)?.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }));
        const range = selection.rangeCount ? selection.getRangeAt(0) : null;
        const isCodeAlone = Boolean(range && from && from === to) && [...from.querySelectorAll('.cm-line')].every((line) => line.classList.contains('lv-code-line') || !range.intersectsNode(line) || line.textContent === '');
        return { isCodeAlone, isInPanel: Boolean(from?.closest('.lv-code-panel')), copied: data.getData('text/plain') };
      });
      const CODE = 'def a(b):\n    return b\n\nprint(a(1))';
      const LONG = Array.from({ length: 400 }, (none, index) => `line_${index + 1} = ${index + 1}`).join('\n');
      const inItem = (code, view) => `- see\n  \`\`\`py${view}\n${code.split('\n').map((line) => (line ? `  ${line}` : '')).join('\n')}\n  \`\`\`\n- last\n\nafter\n`;
      const linePress = async (scope) => {
        const box = await page.locator(`${scope} .lv-code-line`).nth(1).boundingBox();
        await helper.click(box.x + 90, box.y + box.height / 2);
      };
      const panelOpen = async () => {
        const label = await helper.box('.lv-compact-label, .lv-compact-icon');
        await helper.click(label.left + 24, label.top + 12);
        await helper.wait(250);
      };
      for (const mode of ['Edit', 'View']) {
        await benchSet(helper, mode);
        const full = `${mode}, in full`;
        await helper.textSet(inItem(CODE, ''));
        await linePress(PAPER);
        await key();
        let now = await selected();
        expect(now.isCodeAlone && now.copied === CODE, `${full}: all of the code, nothing else: ${JSON.stringify(now)}`);
        await key();
        now = await selected();
        expect(mode === 'Edit' ? /^(- )?see\n[^]*\nafter\n$/.test(now.copied) : now.isCodeAlone && now.copied === CODE, `${full}, again: ${JSON.stringify(now)}`);
        await helper.textSet(inItem(LONG, ''));
        await linePress(PAPER);
        await key();
        now = await selected();
        expect(now.copied === LONG, `${full}, 400 lines: all copied: ${now.copied.length} of ${LONG.length}`);
        for (const view of ['label', 'icon']) {
          const what = `${mode}, the panel of a${view === 'icon' ? 'n' : ''} ${view}`;
          await helper.textSet(inItem(CODE, ` view=${view}`));
          await panelOpen();
          if (mode === 'View') {
            await key();
            now = await selected();
            expect(now.isCodeAlone && now.isInPanel && now.copied === CODE, `${what}, open and not pressed: its code: ${JSON.stringify(now)}`);
          }
          await linePress('.lv-code-panel');
          for (const time of ['once', 'again']) {
            await key();
            now = await selected();
            expect(now.isCodeAlone && now.isInPanel && now.copied === CODE, `${what}, ${time}: its code: ${JSON.stringify(now)}`);
          }
          await helper.key('Escape');
        }
        await helper.textSet(inItem(LONG, ' view=label'));
        await panelOpen();
        await linePress('.lv-code-panel');
        await key();
        now = await selected();
        expect(now.isInPanel && now.copied === LONG, `${mode}, the panel, 400 lines: all copied: ${now.copied.length} of ${LONG.length}`);
        await helper.key('Escape');
        // in other text the key is as it was
        await helper.textSet(inItem(CODE, ''));
        await helper.click((await helper.box('.cm-content')).left + 60, (await helper.rowList()).find((row) => row.text === 'after').top + 8);
        await key();
        expect(!(await selected()).isCodeAlone, `${mode}, in other text: not the code alone`);
      }
    },
  },
];
