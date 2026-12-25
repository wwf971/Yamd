// The browser checks of empty lines (code-mirror/doc/behavior/blank-line.md).
import { expect, near } from './ui-helper.mjs';

// where the caret and the words of a row stand
const topOf = (helper, word) => helper.page.evaluate((value) => {
  const view = window.cmtView;
  return view.coordsAtPos(view.state.doc.toString().indexOf(value) + 1).top;
}, word);
const caretTop = (helper) => helper.page.evaluate(() => {
  const view = window.cmtView;
  const { head } = view.state.selection.main;
  return (view.coordsAtPos(head, -1) || view.coordsAtPos(head)).top;
});

export const checkList = [
  {
    id: 'blank-line-1',
    title: 'an empty bullet under a paragraph typed in, emptied and taken away: the caret and what follows stay on their rows, the text is what it was',
    async run(helper) {
      const text = 'para\n\n## Head\n';
      await helper.textSet(text);
      await helper.caretAt('para', 4);
      await helper.key('Enter');
      const start = await helper.text();
      const row = await caretTop(helper);
      const head = await topOf(helper, 'Head');
      for (const key of ['-', ' ', 'a', 'a', 'Backspace', 'Backspace', 'Backspace']) {
        if (key.length === 1) await helper.type(key);
        else await helper.key(key);
        expect(near(await caretTop(helper), row, 3), `after ${JSON.stringify(key)}: the caret's row at ${await caretTop(helper)}, it was at ${row}: ${JSON.stringify(await helper.text())}`);
        expect(near(await topOf(helper, 'Head'), head, 1), `after ${JSON.stringify(key)}: the heading at ${await topOf(helper, 'Head')}, it was at ${head}`);
      }
      expect((await helper.text()) === start, `the text: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'blank-line-2',
    title: 'the same under an empty line of the author\'s: it stays; undo takes back what was typed with what was written beside it, redo brings both',
    async run(helper) {
      await helper.textSet('para\n\n## Head\n');
      await helper.caretAt('para', 4);
      await helper.key('Enter');
      await helper.key('Enter');
      const row = await caretTop(helper);
      await helper.type('- a');
      expect(near(await caretTop(helper), row, 3), 'the row stays');
      // what is typed in one go is one step, with what was written beside it
      const typed = await helper.text();
      await helper.key('Meta+z');
      expect((await helper.text()) === 'para\n\n\n## Head\n', `undone: ${JSON.stringify(await helper.text())}`);
      await helper.key('Meta+Shift+z');
      expect((await helper.text()) === typed && near(await caretTop(helper), row, 3), `done again: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'blank-line-4',
    title: 'the first word of a bullet composed by an input method: it arrives whole, and no row moves while it is composed',
    async run(helper) {
      await helper.textSet('para\n\n## Head\n');
      await helper.caretAt('para', 4);
      await helper.key('Enter');
      await helper.type('- ');
      const row = await caretTop(helper);
      const head = await topOf(helper, 'Head');
      const client = await helper.page.context().newCDPSession(helper.page);
      for (const text of ['c', 'ce', '测', '测s', '测试']) {
        await client.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
        await helper.page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
        expect(near(await topOf(helper, 'Head'), head, 1), `composing ${text}: the heading stays`);
      }
      await client.send('Input.insertText', { text: '测试' });
      await helper.wait(120);
      const caret = await helper.caret();
      expect(caret.line === '- 测试' && caret.after === '', `the item: ${JSON.stringify(caret)}`);
      expect(near(await caretTop(helper), row, 3) && near(await topOf(helper, 'Head'), head, 1), 'the rows stay');
      await helper.type('!');
      expect((await helper.text()).includes('- 测试!\n'), `typed on: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'blank-line-5',
    title: 'in a quote, right under its text: a bullet typed, a second one, both taken away: every row stays, what is typed stays in the quote, the text is what it was',
    async run(helper) {
      await helper.textSet('> quote\n> more\n\n## Head\n');
      await helper.caretAt('quote', 5);
      await helper.key('Enter');
      const start = await helper.text();
      let row = await caretTop(helper);
      const more = await topOf(helper, 'more');
      const head = await topOf(helper, 'Head');
      let down = 0;
      for (const key of ['-', ' ', 'a', 'Enter', 'b', 'Backspace', 'Backspace', 'Backspace', 'Backspace', 'Backspace']) {
        const countBefore = (await helper.text()).split('\n> - ').length;
        if (key.length === 1) await helper.type(key);
        else await helper.key(key);
        const text = await helper.text();
        // one row more, as tall as the row of the first bullet
        if (key === 'Enter') { down = more - (await topOf(helper, 'a\n')); row += down; }
        // the row of the second bullet goes when the caret goes back into the first
        else if (down > 0 && countBefore === 2 && near(await caretTop(helper), row - down, 3)) { row -= down; down = 0; }
        expect(near(await caretTop(helper), row, 3), `after ${JSON.stringify(key)}: the caret's row at ${await caretTop(helper)}, expected ${row}: ${JSON.stringify(text)}`);
        expect(near(await topOf(helper, 'more'), more + down, 1) && near(await topOf(helper, 'Head'), head + down, 1), `after ${JSON.stringify(key)}: what is under it at ${await topOf(helper, 'more')}, expected ${more + down}`);
        expect(text.split('\n').slice(0, text.split('\n').indexOf('> more')).every((line) => line.startsWith('>')), `after ${JSON.stringify(key)}: all of the quote: ${JSON.stringify(text)}`);
      }
      expect((await helper.text()) === start, `the text: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'blank-line-6',
    title: 'an empty line goes by its key: the first of the text by Backspace, any by Delete, above a list, a heading, a table, a code block too; Backspace held down does not go on to what stands under it',
    async run(helper) {
      for (const under of ['- a\n  - b\n', '1. a\n', '# Head\n', 'para\n', '| a |\n| - |\n| 1 |\n', '```js\nx\n```\n', '<Callout type="info" title="x">\nwords\n</Callout>\n']) {
        for (const key of ['Backspace', 'Delete']) {
          await helper.textSet(`\n${under}`);
          await helper.page.evaluate(() => window.cmtView.focus());
          await helper.key(key);
          expect((await helper.text()) === under, `${key} above ${JSON.stringify(under)}: ${JSON.stringify(await helper.text())}`);
          const caret = await helper.caret();
          expect(!/^(?:- |1\. |# )/.test(caret.line) || caret.before !== '', `the caret at the text under it, not before its mark: ${JSON.stringify(caret)}`);
        }
      }
      await helper.textSet('ab\n- one\n');
      await helper.caretAt('ab', 2);
      // held down: the keydown comes again and again
      await helper.page.keyboard.down('Backspace');
      for (let count = 0; count < 6; count += 1) await helper.page.keyboard.down('Backspace');
      await helper.page.keyboard.up('Backspace');
      await helper.wait(120);
      expect((await helper.text()) === '\n- one\n', `held: the line emptied, the list as it was: ${JSON.stringify(await helper.text())}`);
      await helper.key('Backspace');
      expect((await helper.text()) === '- one\n', `pressed again: the line gone: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'blank-line-7',
    title: 'a component made on an empty line by the slash menu takes that line: no empty row under it or over it that was not there',
    async run(helper) {
      // the rows of the page; isEmpty: a line with nothing in it, drawn as an empty row
      const rows = () => helper.page.evaluate((sel) => [...document.querySelectorAll(`${sel} .cm-content > *`)].filter((el) => el.getBoundingClientRect().height >= 2).map((el) => {
        const text = el.textContent.replace(/\u200b/g, '').trim();
        const comp = el.querySelector('.lv-comp');
        return {
          text,
          isEmpty: el.matches('.cm-line') && text === '' && !el.matches('[class*="lv-code"]') && !el.querySelector('.lv-comp, .lv-li-mark, [class*="lv-math"], [class*="lv-widget"], [class*="lv-hr"]'),
          under: comp && el.matches('.cm-line') ? el.getBoundingClientRect().bottom - comp.getBoundingClientRect().bottom : 0,
        };
      }), '.cmt-paper:not(.cmt-paper-source)');
      const spotList = ['# Head\n\n§\n- [ ] a\n- b\n', '# Head\n§\n\n- a\n', 'one\n\n§\n\ntwo\n', 'one\n§\ntwo\n', '§\n\none\n', 'one\n\n§', '- a\n- §\n- b\n', '> a\n> §\n> b\n'];
      for (const name of ['folder', 'kv', 'mdx', 'table 2x2', 'code', 'math', 'callout', 'counter', 'url', 'panel', 'file-tree', 'stock-table']) {
        for (const spot of spotList) {
          const text = spot.replace('§', '');
          await helper.textSet(text);
          await helper.page.evaluate((anchor) => { window.cmtView.focus(); window.cmtView.dispatch({ selection: { anchor } }); }, spot.indexOf('§'));
          const before = await rows();
          await helper.page.keyboard.type(`/${name}`);
          await helper.wait(120);
          expect(await helper.page.locator('.lv-slash-item').count(), `/${name} is offered at ${JSON.stringify(spot)}`);
          await helper.key('Enter');
          // a formula with nothing in it goes with its field
          if (name === 'math') {
            await helper.type('x');
            await helper.key('Enter');
          }
          await helper.key('Escape');
          await helper.key('Escape');
          const after = await rows();
          const emptyCount = (list) => list.filter((row) => row.isEmpty).length;
          const isInItem = spot.includes('- §');
          expect(emptyCount(after) === emptyCount(before) - (isInItem ? 0 : 1), `/${name} at ${JSON.stringify(spot)}: ${emptyCount(before)} empty rows before, ${emptyCount(after)} after: ${JSON.stringify(await helper.text())}`);
          expect(after.every((row) => row.under <= 12), `/${name} at ${JSON.stringify(spot)}: no empty room under it in its row`);
        }
      }
    },
  },
];
