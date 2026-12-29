// The rules of styles on the page (code-mirror/doc/behavior/style.md): what is
// drawn where, what the keys and the bar do. What the text becomes:
// test/behavior/style.test.js
import { caretSeen, expect, near } from './ui-helper.mjs';

const ALL = 'a **bold** and *it* and <u>under</u> and ~~gone~~ and ==mark== and `code` and [site](https://x.org) end\n';
const ALL_SHOWN = 'a bold and it and under and gone and mark and code and site end';
const MARK_PATTERN = /\*|~~|==|`|<u>|<\/u>|\[|\]|\(https/;

// where a position of the text is on the screen: the first place of a needle, and an offset
const coordsAt = (helper, needle, offset = 0) => helper.page.evaluate(([value, add]) => {
  const view = window.cmtView;
  const index = view.state.doc.toString().indexOf(value);
  if (index < 0) throw new Error(`not in the text: ${JSON.stringify(value)}`);
  const rect = view.coordsAtPos(index + add);
  return rect && { left: rect.left, top: rect.top, bottom: rect.bottom };
}, [needle, offset]);

// where the caret is on the screen
const caretCoords = (helper) => helper.page.evaluate(() => {
  const view = window.cmtView;
  const rect = view.coordsAtPos(view.state.selection.main.head);
  return rect && { left: rect.left, top: rect.top };
});

// where the reader sees the caret: the one the editor draws (at the end of code, and after it), or the browser's
// (drawn in the frame after a key: read once it is)
const caretLeft = async (helper) => {
  await helper.page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
  return (await helper.unitCaret())?.left ?? (await caretCoords(helper)).left;
};

// a press of the mouse on a position of the text
async function clickAt(helper, needle, offset = 0) {
  const at = await coordsAt(helper, needle, offset);
  await helper.click(at.left + 1, (at.top + at.bottom) / 2);
}

// a selection of the first place of a needle
async function select(helper, needle) {
  await helper.page.evaluate((value) => {
    const view = window.cmtView;
    const index = view.state.doc.toString().indexOf(value);
    if (index < 0) throw new Error(`not in the text: ${JSON.stringify(value)}`);
    view.focus();
    view.dispatch({ selection: { anchor: index, head: index + value.length }, userEvent: 'select' });
  }, needle);
  await helper.wait(200);
}

// the buttons of the bar: [{ title, isPressed, x, y }]
const barButtonList = (helper) => helper.page.evaluate(() => [...document.querySelectorAll('.cmt-paper:not(.cmt-paper-source) .lv-bar .lv-bar-button')].map((el) => {
  const rect = el.getBoundingClientRect();
  return { title: el.title, isPressed: el.getAttribute('aria-pressed') === 'true', x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}));

const pressedList = async (helper) => (await barButtonList(helper)).filter((button) => button.isPressed).map((button) => button.title.replace(/ \(.*$/, ''));

async function barPress(helper, titleStart) {
  const button = (await barButtonList(helper)).find((one) => one.title.startsWith(titleStart));
  expect(button, `a button "${titleStart}" on the bar`);
  await helper.click(button.x, button.y);
}

// the focus in the text of the editor
const focusInTextIs = (helper) => helper.page.evaluate(() => window.cmtView.hasFocus);

// what the first row shows, and where its words are: the rows' tops and the
// screen places of some positions
async function layoutGet(helper, needleList) {
  const rowList = await helper.rowList();
  const placeList = [];
  for (const needle of needleList) placeList.push(await coordsAt(helper, needle));
  return { topList: rowList.map((row) => Math.round(row.top)), placeList: placeList.map((at) => `${Math.round(at.left)},${Math.round(at.top)}`) };
}

const sameLayout = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// the keys of the styles: Ctrl on Windows and Linux, Cmd on the Mac
const MOD = 'ControlOrMeta';

export const checkList = [
  {
    id: 'style-1',
    title: 'the marks of styles and links are never shown: with the caret beside them, inside, or a selection over them',
    async run(helper) {
      await helper.textSet(ALL);
      const shown = async (where) => {
        const row = (await helper.rowList())[0];
        expect(row.text === ALL_SHOWN && !MARK_PATTERN.test(row.text), `${where}: the row shows ${JSON.stringify(row.text)}`);
      };
      await shown('the caret elsewhere');
      for (const className of ['lv-strong', 'lv-em', 'lv-underline', 'lv-strike', 'lv-highlight', 'lv-code-inline', 'lv-link']) {
        expect(await helper.box(`.${className}`), `the text drawn with its style (${className})`);
      }
      for (const [needle, offset] of [['**bold', 0], ['**bold', 2], ['bold**', 4], ['bold**', 6], ['*it*', 1], ['<u>', 3], ['~~gone', 2], ['==mark', 2], ['`code', 1], ['[site', 1], ['site]', 4], ['(https', 3]]) {
        await helper.caretAt(needle, offset);
        await shown(`the caret at ${JSON.stringify(needle)} + ${offset}`);
      }
      await select(helper, ALL.trim());
      await shown('all of it selected');
    },
  },
  {
    id: 'style-2',
    title: 'nothing moves when the caret comes onto styled text, goes through it, or the bar comes and goes',
    async run(helper) {
      await helper.textSet(`text above\n\n${ALL}\ntext below\n`);
      const needleList = ['and *it', 'and <u>', 'and ~~', 'and ==', 'and `', 'and [', ' end', 'text below'];
      const before = await layoutGet(helper, needleList);
      for (const [needle, offset] of [['bold', 2], ['it*', 1], ['under', 2], ['gone', 2], ['mark', 2], ['code', 2], ['site', 2]]) {
        await clickAt(helper, needle, offset);
        expect(await helper.box('.lv-bar'), `the bar shown with the caret in ${JSON.stringify(needle)}`);
        const now = await layoutGet(helper, needleList);
        expect(sameLayout(now, before), `a press in ${JSON.stringify(needle)} moved the text: ${JSON.stringify(before)} → ${JSON.stringify(now)}`);
      }
      await helper.caretAt('a **bold', 0);
      for (let index = 0; index < ALL_SHOWN.length; index += 1) {
        await helper.page.keyboard.press('ArrowRight');
        const now = await layoutGet(helper, needleList);
        expect(sameLayout(now, before), `Right through the line moved the text at the press ${index + 1}`);
      }
      await clickAt(helper, 'text above', 2);
      expect(!(await helper.box('.lv-bar')), 'no bar in plain text');
      expect(sameLayout(await layoutGet(helper, needleList), before), 'the bar gone, nothing moved');
    },
  },
  {
    id: 'style-3',
    title: 'a heading: its # never shown; "## " typed makes one at once, a "#" alone or "#tag" does not; Backspace at its start makes it a paragraph',
    async run(helper) {
      await helper.textSet('## Head\n\ntext\n\n\n\nafter\n');
      let rowList = await helper.rowList();
      expect(rowList[0].text === 'Head' && rowList[0].className.includes('lv-h2'), `a heading drawn without its marks: ${JSON.stringify(rowList[0])}`);
      await clickAt(helper, 'Head', 2);
      rowList = await helper.rowList();
      expect(rowList[0].text === 'Head', 'the caret on it: still no #');
      // typed on an empty line (the fifth line: the fifth row)
      await helper.caretAt('text\n\n', 6);
      const top = (await helper.rowList())[4].top;
      await helper.type('#');
      rowList = await helper.rowList();
      expect(rowList[4].text === '#' && !rowList[4].className.includes('lv-heading') && near(rowList[4].top, top), `a "#" alone is no heading yet, the line where it was: ${JSON.stringify(rowList[4])}`);
      await helper.type('tag');
      rowList = await helper.rowList();
      expect(rowList[4].text === '#tag' && !rowList[4].className.includes('lv-heading'), `"#tag" is no heading: ${JSON.stringify(rowList[4])}`);
      await helper.page.keyboard.press('Shift+Home');
      await helper.type('## ');
      rowList = await helper.rowList();
      expect(rowList[4].text === '' && rowList[4].className.includes('lv-h2') && near(rowList[4].top, top), `"## " typed: a heading at once, its marks not shown: ${JSON.stringify(rowList[4])}`);
      await helper.type('New');
      // Backspace at the start of its text, text right above it (an empty line
      // above: style-22)
      await helper.textSet('text\n## New\n');
      await helper.caretAt('New', 0);
      await helper.key('Backspace');
      const text = await helper.text();
      expect(text === 'text\nNew\n', `Backspace at the start of a heading's text: a paragraph: ${JSON.stringify(text)}`);
    },
  },
  {
    id: 'style-22',
    title: 'Backspace at the start of a heading, an empty line above: the line goes, the heading stays; again: a paragraph',
    async run(helper) {
      await helper.textSet('either.\n\n## What to try\n\n- x\n');
      const rowOf = async (text) => (await helper.rowList()).find((row) => row.text === text);
      const top = (await rowOf('What to try')).top;
      await helper.caretAt('What', 0);
      await helper.key('Backspace');
      expect((await helper.text()) === 'either.\n## What to try\n\n- x\n', `the empty line gone: ${JSON.stringify(await helper.text())}`);
      const row = await rowOf('What to try');
      expect(row && row.className.includes('lv-h2') && row.top < top - 5, 'still a heading of its level, moved up');
      const caret = await helper.caret();
      expect(caret.line === '## What to try' && caret.before === '## ', 'the caret at the start of its text');
      await helper.key('Backspace');
      expect((await helper.text()) === 'either.\nWhat to try\n\n- x\n', `again: a paragraph: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'style-23',
    title: 'Enter at the start of a heading: an empty line above it, the heading as it is; in its middle: cut in two',
    async run(helper) {
      await helper.textSet('either.\n## What to try\n\n- x\n');
      const rowOf = async (text) => (await helper.rowList()).find((row) => row.text === text);
      const top = (await rowOf('What to try')).top;
      await helper.caretAt('What', 0);
      await helper.key('Enter');
      expect((await helper.text()) === 'either.\n\n## What to try\n\n- x\n', `an empty line above: ${JSON.stringify(await helper.text())}`);
      const row = await rowOf('What to try');
      expect(row && row.className.includes('lv-h2') && row.top > top + 5, 'still a heading of its level, moved down');
      const caret = await helper.caret();
      expect(caret.line === '## What to try' && caret.before === '## ', 'the caret still at the start of its text');
      // in its middle: cut in two, the part after the caret a paragraph
      await helper.caretAt('to try', 0);
      await helper.key('Enter');
      const text = await helper.text();
      expect(text.includes('## What \n') && /\nto try\n/.test(text) && !text.includes('## to try'), `cut in two: ${JSON.stringify(text)}`);
    },
  },
  {
    id: 'style-4',
    title: 'the bar: over styled text, a selection, a link, a heading (a style pending: style-11); above the text, its buttons pressed by what is there',
    async run(helper) {
      await helper.textSet('plain words **bold *both*** [a link](https://x.org)\n\n## Head\n');
      await clickAt(helper, 'plain', 2);
      expect(!(await helper.box('.lv-bar')), 'the caret in plain text: no bar');
      await clickAt(helper, 'bold', 2);
      const bar = await helper.box('.lv-bar');
      const row = (await helper.rowList())[0];
      expect(bar && bar.bottom <= row.top + 1, 'the bar above the line of the caret');
      expect(JSON.stringify(await pressedList(helper)) === '["Bold"]', `in bold: Bold pressed, seen ${JSON.stringify(await pressedList(helper))}`);
      await clickAt(helper, 'both', 2);
      expect(JSON.stringify(await pressedList(helper)) === '["Bold","Italic"]', `in bold italic: both pressed, seen ${JSON.stringify(await pressedList(helper))}`);
      await select(helper, 'words');
      expect(await helper.box('.lv-bar'), 'a selection of plain text: the bar');
      await clickAt(helper, 'link', 2);
      const href = await helper.page.evaluate(() => document.querySelector('.lv-bar .lv-bar-field')?.value);
      expect(href === 'https://x.org', `in a link: its address on the bar, seen ${JSON.stringify(href)}`);
      await clickAt(helper, 'Head', 2);
      expect(JSON.stringify(await pressedList(helper)) === '["Heading 2"]', `on a heading: its level pressed, seen ${JSON.stringify(await pressedList(helper))}`);
    },
  },
  {
    id: 'style-5',
    title: 'a press on a button of the bar gives the style or takes it away, and the focus stays in the text',
    async run(helper) {
      await helper.textSet('a word here\n');
      await select(helper, 'word');
      await barPress(helper, 'Bold');
      expect((await helper.text()) === 'a **word** here\n', `Bold pressed: ${JSON.stringify(await helper.text())}`);
      expect(await focusInTextIs(helper), 'the focus still in the text');
      await barPress(helper, 'Italic');
      expect((await helper.text()) === 'a ***word*** here\n', `Italic pressed too: ${JSON.stringify(await helper.text())}`);
      await barPress(helper, 'Bold');
      expect((await helper.text()) === 'a *word* here\n', `Bold pressed again: ${JSON.stringify(await helper.text())}`);
      expect(await focusInTextIs(helper), 'the focus still in the text');
    },
  },
  {
    id: 'style-6',
    title: 'a link: its address in a field of the bar; Enter writes it, empty takes the link away; Remove keeps the text',
    async run(helper) {
      await helper.textSet('see [the site](https://x.org) now\n');
      await clickAt(helper, 'site', 2);
      const field = helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-bar .lv-bar-field');
      await field.click();
      await field.fill('https://y.org');
      await field.press('Enter');
      await helper.wait(200);
      expect((await helper.text()) === 'see [the site](https://y.org) now\n', `Enter wrote the address: ${JSON.stringify(await helper.text())}`);
      await clickAt(helper, 'site', 2);
      await field.click();
      await field.fill('');
      await field.press('Enter');
      await helper.wait(200);
      expect((await helper.text()) === 'see the site now\n', `an empty address: the link gone, its text kept: ${JSON.stringify(await helper.text())}`);
      await helper.textSet('see [the site](https://x.org) now\n');
      await clickAt(helper, 'site', 2);
      await barPress(helper, 'Remove the link');
      expect((await helper.text()) === 'see the site now\n', `Remove: the link gone, its text kept: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'style-7',
    title: 'a heading level set from the bar: H1, H2, H3, and ¶ for a paragraph',
    async run(helper) {
      await helper.textSet('## Head\n\ntext\n');
      await clickAt(helper, 'Head', 2);
      await barPress(helper, 'Heading 1');
      expect((await helper.text()) === '# Head\n\ntext\n', `H1: ${JSON.stringify(await helper.text())}`);
      await barPress(helper, 'Heading 3');
      expect((await helper.text()) === '### Head\n\ntext\n', `H3: ${JSON.stringify(await helper.text())}`);
      await barPress(helper, 'Paragraph');
      expect((await helper.text()) === 'Head\n\ntext\n', `¶: ${JSON.stringify(await helper.text())}`);
      await clickAt(helper, 'text', 2);
      expect(!(await helper.box('.lv-bar')), 'a paragraph of plain text: no bar');
    },
  },
  {
    id: 'style-8',
    title: 'a selection and the key of a style: the style given; all of it styled, taken away',
    async run(helper) {
      for (const [key, written] of [['b', '**word**'], ['i', '*word*'], ['u', '<u>word</u>'], ['e', '`word`'], ['Shift+x', '~~word~~'], ['Shift+h', '==word==']]) {
        await helper.textSet('a word here\n');
        await select(helper, 'word');
        await helper.key(`${MOD}+${key}`);
        expect((await helper.text()) === `a ${written} here\n`, `${key}: ${JSON.stringify(await helper.text())}`);
        const shown = (await helper.rowList())[0].text;
        expect(shown === 'a word here', `${key}: no marks shown: ${JSON.stringify(shown)}`);
        await helper.key(`${MOD}+${key}`);
        expect((await helper.text()) === 'a word here\n', `${key} again: taken away: ${JSON.stringify(await helper.text())}`);
      }
    },
  },
  {
    id: 'style-9',
    title: 'styles stack: each given and taken away on its own, the selection kept on the words',
    async run(helper) {
      await helper.textSet('a word here\n');
      await select(helper, 'word');
      for (const key of ['u', 'b', 'i']) await helper.key(`${MOD}+${key}`);
      expect(JSON.stringify(await pressedList(helper)) === '["Bold","Italic","Underline"]', `all three pressed: ${JSON.stringify(await pressedList(helper))}`);
      await helper.key(`${MOD}+b`);
      const text = await helper.text();
      expect(!text.includes('**') && text.includes('*') && text.includes('<u>'), `Bold again: italic and underline kept: ${JSON.stringify(text)}`);
      const selected = await helper.page.evaluate(() => {
        const { state } = window.cmtView;
        return state.sliceDoc(state.selection.main.from, state.selection.main.to);
      });
      expect(selected === 'word', `the selection still on the words: ${JSON.stringify(selected)}`);
    },
  },
  {
    id: 'style-10',
    title: 'the caret in a word, nothing selected: the key styles the whole word',
    async run(helper) {
      await helper.textSet('a word here\n');
      await helper.caretAt('word', 2);
      await helper.key(`${MOD}+b`);
      expect((await helper.text()) === 'a **word** here\n', `${JSON.stringify(await helper.text())}`);
      await helper.key(`${MOD}+b`);
      expect((await helper.text()) === 'a word here\n', `again: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'style-11',
    title: 'the caret elsewhere: the key toggles the style of what is typed next; at the end of bold text it goes on plain',
    async run(helper) {
      await helper.textSet('a sentence \n');
      await helper.caretAt('a sentence ', 11);
      await helper.key(`${MOD}+b`);
      expect(JSON.stringify(await pressedList(helper)) === '["Bold"]', `Bold pressed on the bar while pending: ${JSON.stringify(await pressedList(helper))}`);
      await helper.type('more');
      expect((await helper.text()) === 'a sentence **more**\n', `typed bold: ${JSON.stringify(await helper.text())}`);
      await helper.key(`${MOD}+b`);
      await helper.type(' x');
      const text = await helper.text();
      expect(text === 'a sentence **more** x\n', `at the end of bold, the key and typing: plain: ${JSON.stringify(text)}`);
      expect(!MARK_PATTERN.test((await helper.rowList())[0].text), 'no marks shown');
    },
  },
  {
    id: 'style-12',
    title: 'a selection made a link by the Link button or Ctrl or Cmd + K: an empty field; nothing written before Enter, then the link',
    async run(helper) {
      const field = helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-bar .lv-bar-field');
      const linkMake = async (how, open) => {
        await helper.textSet('a word here\n');
        await select(helper, 'word');
        await open();
        await helper.wait(200);
        const isSearchOpen = await helper.page.evaluate(() => Boolean(document.querySelector('[role=dialog]')));
        expect(!isSearchOpen, `${how}: a dialog of the page opened instead (its search), the focus taken from the text`);
        expect((await field.count()) === 1 && (await field.inputValue()) === '', `${how}: the field of the address, empty`);
        await field.type('https://y.org');
        expect((await helper.text()) === 'a word here\n', `${how}: nothing written before Enter`);
        await field.press('Enter');
        await helper.wait(200);
        expect((await helper.text()) === 'a [word](https://y.org) here\n', `${how}, Enter: the link: ${JSON.stringify(await helper.text())}`);
        expect((await helper.rowList())[0].text === 'a word here', `${how}: its marks and address not shown`);
      };
      await linkMake('the Link button', () => barPress(helper, 'Link'));
      await linkMake(`${MOD} + K`, () => helper.page.keyboard.press(`${MOD}+k`));
    },
  },
  {
    id: 'style-14',
    title: 'what is typed at the end of styled text has its style; at its start it has not',
    async run(helper) {
      await helper.textSet('**bold** b\n\na **bold**\n');
      await clickAt(helper, 'a **bold**', 0);
      await helper.key('End');
      await helper.type('x');
      expect((await helper.text()).includes('a **boldx**'), `End of a line ending in bold, typed: bold: ${JSON.stringify(await helper.text())}`);
      await clickAt(helper, '** b', 3);
      await helper.key('Home');
      await helper.type('y');
      expect((await helper.text()).startsWith('y**bold** b'), `Home of a line starting with bold, typed: plain: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'style-15',
    title: 'a space typed at the end of bold text shows no marks, bold kept for the next letter; moved away, the space stays plain',
    async run(helper) {
      await helper.textSet('a **bold**\n\nb **bold**\n');
      await clickAt(helper, 'a **bold**', 0);
      await helper.key('End');
      await helper.type(' ');
      expect(!MARK_PATTERN.test((await helper.rowList())[0].text), `a space typed: no marks shown: ${JSON.stringify((await helper.rowList())[0].text)}`);
      expect(JSON.stringify(await pressedList(helper)) === '["Bold"]', `Bold still pressed: ${JSON.stringify(await pressedList(helper))}`);
      await helper.type('x');
      expect((await helper.text()).startsWith('a **bold x**'), `the next letter: the bold goes on: ${JSON.stringify(await helper.text())}`);
      expect((await helper.rowList())[0].text === 'a bold x', 'no marks shown');
      await clickAt(helper, 'b **bold**', 0);
      await helper.key('End');
      await helper.type(' ');
      await helper.key('ArrowLeft');
      await helper.key('ArrowRight');
      await helper.type('y');
      expect((await helper.text()).includes('b **bold** y'), `moved away and back: the space and the letter plain: ${JSON.stringify(await helper.text())}`);
      expect(!MARK_PATTERN.test((await helper.rowList())[2].text), 'no marks shown');
    },
  },
  {
    id: 'style-16',
    title: 'text typed right against the marks, where it would break them, goes inside: "**2/**" and "2" stays bold',
    async run(helper) {
      await helper.textSet('**2/**\n\n**bold**\n');
      await helper.caretAt('**2/**', 6);
      await helper.type('2');
      expect((await helper.text()).startsWith('**2/2**'), `${JSON.stringify(await helper.text())}`);
      const strong = await helper.box('.lv-strong');
      expect(strong && strong.text === '2/2', `drawn bold, no marks: ${JSON.stringify(strong && strong.text)}`);
      await helper.caretAt('**bold**', 8);
      await helper.type('x');
      expect((await helper.text()).includes('**bold**x'), `where the marks hold, typed where it is: ${JSON.stringify(await helper.text())}`);
      // code typed by hand whose words read as styled text until its last backquote
      for (const code of ['`__init__`', '`**kwargs**`']) {
        await helper.textSet('');
        await helper.type(`- ${code} x`);
        expect((await helper.text()) === `- ${code} x` && (await helper.box('.lv-code-inline'))?.text === code.slice(1, -1), `${code} typed: ${JSON.stringify(await helper.text())}`);
      }
    },
  },
  {
    id: 'style-17',
    title: 'a "/" typed at the end of bold text opens the slash menu',
    async run(helper) {
      await helper.textSet('a **bold**\n');
      await clickAt(helper, 'bold', 2);
      await helper.key('End');
      await helper.type('/');
      expect(await helper.page.evaluate(() => Boolean(document.querySelector('.lv-slash'))), 'the slash menu open');
      await helper.key('Escape');
    },
  },
  {
    id: 'style-18',
    title: 'Left and Right move one letter on the screen each press, over hidden marks in one step',
    async run(helper) {
      await helper.textSet(`${ALL}`);
      await helper.caretAt('a **', 0);
      // (two presses more than letters: inside the code and beside it are two places, at both ends: style-27, style-28)
      const pressCount = ALL_SHOWN.length + 2;
      let at = await caretLeft(helper);
      for (let index = 0; index < pressCount; index += 1) {
        await helper.page.keyboard.press('ArrowRight');
        const now = await caretLeft(helper);
        expect(now > at + 1, `Right at the press ${index + 1}: the caret did not move on the screen (${at} to ${now})`);
        at = now;
      }
      const end = await helper.caret();
      expect(end.after === '', `after ${pressCount} presses, at the end of the line: ${JSON.stringify(end)}`);
      for (let index = 0; index < pressCount; index += 1) {
        await helper.page.keyboard.press('ArrowLeft');
        const now = await caretLeft(helper);
        expect(now < at - 1, `Left at the press ${index + 1}: the caret did not move on the screen (${at} to ${now})`);
        at = now;
      }
      expect((await helper.caret()).before === '', 'back at the start of the line');
    },
  },
  {
    id: 'style-19',
    title: 'Backspace and Delete beside the marks take a letter, never a mark',
    async run(helper) {
      await helper.textSet('a **bold** c\n');
      await helper.caretAt('** c', 2);
      await helper.key('Backspace');
      expect((await helper.text()) === 'a **bol** c\n', `Backspace after the closing marks: ${JSON.stringify(await helper.text())}`);
      await helper.caretAt('a **', 2);
      await helper.key('Delete');
      expect((await helper.text()) === 'a **ol** c\n', `Delete before the opening marks: ${JSON.stringify(await helper.text())}`);
      await helper.caretAt('a **', 2);
      await helper.key('Backspace');
      expect((await helper.text()) === 'a**ol** c\n', `Backspace before the opening marks: ${JSON.stringify(await helper.text())}`);
      expect(!MARK_PATTERN.test((await helper.rowList())[0].text), 'no marks shown');
    },
  },
  {
    id: 'style-20',
    title: 'the last letter of styled text deleted takes its marks',
    async run(helper) {
      await helper.textSet('a **b** c\n');
      await helper.caretAt('b**', 1);
      await helper.key('Backspace');
      expect((await helper.text()) === 'a  c\n', `${JSON.stringify(await helper.text())}`);
      expect(!MARK_PATTERN.test((await helper.rowList())[0].text), 'no marks shown');
    },
  },
  {
    id: 'style-21',
    title: 'in code: marks are text and shown, no other style given, no bar in a code block',
    async run(helper) {
      await helper.textSet('a `x **y** z` b\n\n```\n**bold** in a block\n```\n');
      const code = await helper.box('.lv-code-inline');
      expect(code && code.text === 'x **y** z', `inline code shows its stars: ${JSON.stringify(code && code.text)}`);
      await select(helper, '**y**');
      await helper.key(`${MOD}+b`);
      expect((await helper.text()).startsWith('a `x **y** z` b'), `Bold in inline code: nothing: ${JSON.stringify(await helper.text())}`);
      const rowList = await helper.rowList();
      expect(rowList.some((row) => row.text.includes('**bold** in a block')), 'a code block shows its stars');
      await clickAt(helper, 'in a block', 2);
      expect(!(await helper.box('.lv-bar')), 'no bar in a code block');
      await helper.key(`${MOD}+b`);
      expect((await helper.text()).includes('```\n**bold** in a block\n```'), `Bold in a code block: nothing: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'style-24',
    title: 'Enter at the end of styled text, and in the middle of it: no star shows, each line styled as it was',
    async run(helper) {
      await helper.textSet('- **one two**\n');
      await helper.caretAt('two', 3);
      await helper.key('Enter');
      await helper.type('next');
      expect((await helper.text()) === '- **one two**\n- next\n', `at its end: ${JSON.stringify(await helper.text())}`);
      await helper.caretAt('one two', 4);
      await helper.key('Enter');
      const rowList = (await helper.rowList()).map((row) => row.text);
      expect((await helper.text()) === '- **one**\n- **two**\n- next\n' && !rowList.some((text) => text.includes('*')), `in the middle: ${JSON.stringify(await helper.text())}, shown ${rowList.join(' | ')}`);
      await helper.key('Meta+z');
      expect((await helper.text()) === '- **one two**\n- next\n', 'one step of undo');
      // the style typed as marks: the caret after the closing ones
      await helper.textSet('');
      await helper.type('- **two**');
      await helper.key('Enter');
      await helper.type('three');
      expect((await helper.text()) === '- **two**\n- three', `its marks typed, then Enter: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'style-25',
    title: 'a link takes no style: none in the bar, none by the keys',
    async run(helper) {
      const text = 'see [the site](https://example.org/a) now\n';
      await helper.textSet(text);
      await helper.caretAt('the site', 5);
      expect((await helper.page.locator('.lv-bar .lv-bar-field').count()) === 1 && (await helper.page.locator('.lv-bar [aria-label="Style"]').count()) === 0, 'its address, no styles');
      for (const key of ['ControlOrMeta+b', 'Shift+ArrowRight', 'ControlOrMeta+i']) await helper.key(key);
      expect((await helper.text()) === text, `unchanged: ${await helper.text()}`);
      await helper.key('Home');
      await helper.key('Shift+End');
      await helper.key('ControlOrMeta+b');
      expect((await helper.text()) === `**${text.trim()}**\n`, `around it: ${await helper.text()}`);
    },
  },
  {
    id: 'style-26',
    title: 'a press below the last line: the caret on it, over the press',
    async run(helper) {
      await helper.textSet('first\n\n- the last line of it');
      const line = await helper.page.locator('.cmt-paper:not(.cmt-paper-source) .cm-line').last().boundingBox();
      const pressAt = async (x) => { await helper.page.evaluate((below) => { document.querySelector('.cmt-paper:not(.cmt-paper-source) .cm-content').style.paddingBottom = `${below}px`; }, 120); await helper.click(x, line.y + line.height + 70); return helper.caret(); };
      const near = await pressAt(line.x + 70);
      const far = await pressAt(line.x + 420);
      expect(near.line === '- the last line of it' && near.before.length > 3 && near.after.length > 5, `over the press: ${JSON.stringify(near.before)} | ${JSON.stringify(near.after)}`);
      expect(far.after === '' && far.line === near.line, `past its end: ${JSON.stringify(far)}`);
    },
  },
  {
    id: 'style-27',
    title: 'the caret at the end of code: Right puts it after the code, past its edge, at the end of a line too; what is typed there is plain; Left goes back into it',
    async run(helper) {
      const { page } = helper;
      const codeRight = async () => (await helper.box('.lv-code-inline')).right;
      const seenOnce = async (where) => expect((await caretSeen(page))?.shown === 1, `${where}: one caret is seen: ${JSON.stringify(await caretSeen(page))}`);
      for (const text of ['- a\n  - `__repr__`\n- next\n', 'x `__repr__` y\n', '# T `__repr__`\n', '**b `__repr__`** z\n', 'x `__repr__`']) {
        await helper.textSet(text);
        await helper.caretAt('__repr__', 7);
        await helper.key('ArrowRight');
        const inside = await helper.caret();
        const insideLeft = await caretLeft(helper);
        expect(inside.before.endsWith('`__repr__') && insideLeft < await codeRight(), `${JSON.stringify(text)}: the end of the code, inside its edge: ${JSON.stringify(inside)}`);
        await seenOnce('inside');
        await helper.key('ArrowRight');
        const outside = await helper.caret();
        const outsideLeft = await caretLeft(helper);
        expect(outside.before.endsWith('`__repr__`') && outside.line === inside.line && outsideLeft > await codeRight() && outsideLeft > insideLeft + 3, `${JSON.stringify(text)}: right after the code, past its edge: ${JSON.stringify(outside)} at ${outsideLeft}`);
        await seenOnce('after it');
        await helper.type('ab');
        expect((await helper.text()) === text.replace('`__repr__`', '`__repr__`ab'), `${JSON.stringify(text)}: typed there, not code: ${JSON.stringify(await helper.text())}`);
        for (const name of ['Backspace', 'Backspace']) await helper.key(name);
        expect((await helper.text()) === text && (await helper.caret()).head === outside.head, 'taken away again, the caret still after the code');
        await helper.key('ArrowLeft');
        expect((await helper.caret()).head === inside.head, 'Left: at the end of the code again');
      }
      // no style in the bar once it is left (its button was pressed)
      await helper.textSet('- `code`\n- next\n');
      await helper.caretAt('code', 4);
      expect((await page.locator('.lv-bar [aria-pressed="true"]').count()) === 1, 'in the code, Code is pressed');
      await helper.key('ArrowRight');
      expect((await page.locator('.lv-bar').count()) === 0, 'after it, no bar');
      await helper.key('Enter');
      await helper.type('new');
      expect((await helper.text()) === '- `code`\n- new\n- next\n', `Enter there: ${JSON.stringify(await helper.text())}`);
      // End stays in the code, as in any styled text; a selection grows by a letter each press, never standing still
      await helper.textSet('`code` y\n');
      await helper.caretAt('code', 3);
      const headList = [];
      for (let index = 0; index < 3; index += 1) {
        await helper.key('Shift+ArrowRight');
        headList.push((await helper.caret()).head);
      }
      expect(headList.join() === '5,7,8', `Shift + Right over the end of the code: ${headList.join()}`);
      await helper.textSet('a `code`\n');
      await helper.caretAt('a ', 0);
      await helper.key('End');
      expect((await helper.caret()).after === '`', `End: ${JSON.stringify(await helper.caret())}`);
    },
  },
  {
    id: 'style-28',
    title: 'the start of code has a place inside it and one before it: by the arrow keys, by a press on either side of its edge, at its end the same; what is typed is code inside, plain beside',
    async run(helper) {
      const { page } = helper;
      const codeBox = () => helper.box('.lv-code-inline');
      const seenOnce = async (where) => expect((await caretSeen(page))?.shown === 1, `${where}: one caret is seen: ${JSON.stringify(await caretSeen(page))}`);
      const LIST = ['- a\n  - `code`\n- next\n', 'x `code` y\n', 'x`code`y\n', '`code`\n', '# `code`\n', 'a **`code`** z\n'];
      const typedIs = async (text, wanted, where) => { await helper.type('ab'); expect((await helper.text()) === text.replace('`code`', wanted), `${JSON.stringify(text)}, ${where}: ${JSON.stringify(await helper.text())}`); };
      for (const text of LIST) {
        // Left from its second letter: inside at the start, then before the code; Right the same way back
        await helper.textSet(text);
        await helper.caretAt('code', 1);
        await helper.key('ArrowLeft');
        const inside = await helper.caret();
        const insideLeft = await caretLeft(helper);
        expect(inside.after.startsWith('code`') && insideLeft > (await codeBox()).left, `${JSON.stringify(text)}: inside, before the first letter: ${JSON.stringify(inside)} at ${insideLeft}`);
        await seenOnce('inside');
        await helper.key('ArrowLeft');
        const beside = await helper.caret();
        const besideLeft = await caretLeft(helper);
        // (among the marks of a style around it, before those too)
        expect(/^(?:\*\*)?`code`/.test(beside.after) && beside.line === inside.line && besideLeft < insideLeft - 3, `${JSON.stringify(text)}: before the code: ${JSON.stringify(beside)} at ${besideLeft}`);
        await seenOnce('before it');
        await helper.key('ArrowRight');
        expect((await helper.caret()).head === inside.head, `${JSON.stringify(text)}: Right: inside again`);
        await typedIs(text, '`abcode`', 'typed inside');
        // a press on either side of its edge, at both ends
        for (const [where, end, dx, wanted] of [['inside its left edge', 'left', 2, '`abcode`'], ['on the first half of its first letter', 'left', 6, '`abcode`'], ['inside its right edge', 'right', -2, '`codeab`'], ['right of it', 'right', 3, '`code`ab']]) {
          await helper.textSet(text);
          await helper.caretAt('ode', 1);
          const box = await codeBox();
          await helper.click(box[end] + dx, (box.top + box.bottom) / 2);
          await seenOnce(where);
          // (a letter further where a word follows: a space is as narrow as that)
          if (where === 'right of it' && /`code`(?:\*\*)? /.test(text)) { expect(!(await helper.caret()).after.includes('`'), 'a press right of it: out of the code'); continue; }
          await typedIs(text, wanted, `a press ${where}`);
        }
      }
      // left of it, where there is room
      await helper.textSet('- `code`\n');
      await helper.caretAt('ode', 1);
      const box = await codeBox();
      await helper.click(box.left - 2, (box.top + box.bottom) / 2);
      await typedIs('- `code`\n', 'ab`code`', 'a press left of it');
      // Home: before it
      await helper.textSet('- `code`\n');
      await helper.caretAt('ode', 1);
      await helper.key('Home');
      expect((await helper.caret()).after === '`code`', `Home: ${JSON.stringify(await helper.caret())}`);
    },
  },
];
