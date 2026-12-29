// The browser checks of the right-click menu (code-mirror/doc/behavior/context-menu.md).
import { benchSet, expect, near, wordsField } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
const MENU = '.lv-context-menu';
const TEXT = 'before\n\n- first\n- aaa\n  - bbb\n    - ccc\n- last\n\nafter\n';
const PANEL = 'before\n\n- first\n- ```mdx doc title=aaa\n  - bbb\n    - ccc\n  ```\n- last\n\nafter\n';

// the middle of a word of the live document
const wordAt = (helper, word) => helper.page.evaluate(([paper, needle]) => {
  const walker = document.createTreeWalker(document.querySelector(paper), NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const index = node.textContent.indexOf(needle);
    if (index < 0) continue;
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + needle.length);
    const rect = range.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, left: rect.left };
  }
  throw new Error(`not drawn: ${needle}`);
}, [PAPER, word]);

// a right click; whether the browser's own menu was left to come
async function rightClick(helper, { x, y }, modifier) {
  await helper.page.evaluate(() => {
    window.menuNative = null;
    window.addEventListener('contextmenu', (event) => { window.menuNative = !event.defaultPrevented; }, { once: true });
    // what the editor takes does not come that far
    document.addEventListener('contextmenu', (event) => setTimeout(() => { if (window.menuNative === null) window.menuNative = !event.defaultPrevented; }), { once: true, capture: true });
  });
  if (modifier) await helper.page.keyboard.down(modifier);
  await helper.page.mouse.click(x, y, { button: 'right' });
  if (modifier) await helper.page.keyboard.up(modifier);
  await helper.page.waitForFunction(() => window.menuNative !== null);
  await helper.wait(120);
  return helper.page.evaluate(() => window.menuNative);
}
const labelList = (helper) => helper.page.locator(`${MENU} .lv-view-menu-label`).allTextContents();
const choose = async (helper, label) => {
  await helper.page.locator(`${MENU} .lv-view-menu-item`, { hasText: label }).click();
  await helper.wait(250);
};

export const checkList = [
  {
    id: 'context-menu-1',
    title: 'on the text of a list element, its bullet, its grip: a menu at the pointer, the element with all it holds shaded; the caret stays, no word selected, nothing moves',
    async run(helper) {
      await helper.textSet(TEXT);
      await helper.caretAt('before', 2);
      const rowList = await helper.rowList();
      const topOf = (word) => rowList.find((row) => row.text.endsWith(word));
      const word = await wordAt(helper, 'aaa');
      const bullet = await helper.page.locator(`${PAPER} .lv-li-mark`).nth(1).boundingBox();
      const grip = async () => {
        await helper.page.mouse.move(word.x, word.y);
        await helper.wait(80);
        const box = await helper.page.locator('.lv-drag-grip.is-shown').first().boundingBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      for (const [name, point] of [['text', word], ['bullet', { x: bullet.x + bullet.width / 2, y: bullet.y + bullet.height / 2 }], ['grip', await grip()]]) {
        const isNative = await rightClick(helper, point);
        expect(!isNative && (await labelList(helper)).join() === 'Turn into an MDX panel,Paste,Delete this list element', `${name}: the menu: ${await labelList(helper)}`);
        const menu = await helper.page.locator(MENU).boundingBox();
        expect(near(menu.x, point.x, 12) && near(menu.y, point.y, 12), `${name}: at the pointer: ${menu.x}, ${menu.y} for ${point.x}, ${point.y}`);
        const shade = await helper.page.locator('.lv-menu-shade').boundingBox();
        expect(near(shade.y, topOf('aaa').top, 2) && near(shade.y + shade.height, topOf('ccc').bottom, 2), `${name}: shaded from its row to the last it holds: ${shade.y} to ${shade.y + shade.height}`);
        const caret = await helper.caret();
        expect(caret.head === 2 && caret.anchor === 2 && (await helper.page.evaluate(() => getSelection().toString())) === '', `${name}: the caret where it was: ${JSON.stringify(caret)}`);
        expect((await helper.rowList()).every((row, index) => near(row.top, rowList[index].top, 0.5)), `${name}: nothing moves`);
        await helper.key('Escape');
        expect((await helper.page.locator(`${MENU}, .lv-menu-shade`).count()) === 0, `${name}: closed`);
      }
    },
  },
  {
    id: 'context-menu-2',
    title: '"aaa" holding "bbb" turned into an MDX panel titled aaa that holds the list, its bullet beside it; one step of undo',
    async run(helper) {
      await helper.textSet(TEXT);
      await rightClick(helper, await wordAt(helper, 'aaa'));
      await choose(helper, 'Turn into an MDX panel');
      expect((await helper.text()) === PANEL, `the text: ${await helper.text()}`);
      const panel = `${PAPER} .lv-mdx-doc`;
      expect((await wordsField(helper.page, `${panel} .lv-mdx-doc-title .lv-label-input`).value()) === 'aaa', 'its title');
      expect((await helper.page.locator(`${panel} .lv-li-mark`).count()) === 2 && (await helper.box('.lv-mdx-doc')).text.includes('bbb'), 'the tree in it');
      const box = await helper.box('.lv-mdx-doc');
      const bullet = await helper.page.locator(`${PAPER} .lv-li-mark`).nth(1).boundingBox();
      expect(bullet.x < box.left && bullet.y >= box.top - 4 && bullet.y < box.top + 24, 'its bullet beside it');
      const rowList = (await helper.rowList()).map((row) => row.text);
      expect(rowList.some((text) => text.endsWith('first')) && rowList.some((text) => text.endsWith('last')), 'the others as they were');
      await helper.key('Meta+z');
      expect((await helper.text()) === TEXT, `undone in one step: ${await helper.text()}`);
    },
  },
  {
    id: 'context-menu-4',
    title: 'an element with nothing under it: an empty panel with its title, the caret in it',
    async run(helper) {
      await helper.textSet(TEXT);
      await rightClick(helper, await wordAt(helper, 'last'));
      await choose(helper, 'Turn into an MDX panel');
      await helper.page.waitForFunction(() => document.activeElement?.closest('.lv-mdx-doc'));
      await helper.type('- in');
      expect((await helper.text()).includes('- ```mdx doc title=last\n  - in\n  ```\n\nafter\n'), `typed in it at once: ${await helper.text()}`);
    },
  },
  {
    id: 'context-menu-5',
    title: 'a task: its box and its text stay, and can be ticked; what was under it is in a panel under them',
    async run(helper) {
      await helper.textSet('- [ ] task\n  - bbb\n- [ ] next\n');
      await rightClick(helper, await wordAt(helper, 'task'));
      await choose(helper, 'Turn into an MDX panel');
      expect((await helper.text()) === '- [ ] task\n  ```mdx doc\n  - bbb\n  ```\n- [ ] next\n', `the text: ${await helper.text()}`);
      const word = await wordAt(helper, 'task');
      const panel = await helper.box('.lv-mdx-doc');
      expect(panel.top > word.y && panel.text.includes('bbb'), 'the panel under its text');
      const boxEl = await helper.page.locator(`${PAPER} .lv-task-box`).first().boundingBox();
      await helper.click(boxEl.x + boxEl.width / 2, boxEl.y + boxEl.height / 2);
      expect((await helper.text()).startsWith('- [x] task\n'), `ticked: ${await helper.text()}`);
    },
  },
  {
    id: 'context-menu-6',
    title: 'on such a panel, at its title and at its bullet: turned back into the list it was',
    async run(helper) {
      const bullet = async () => {
        const box = await helper.page.locator(`${PAPER} .lv-li-mark`).nth(1).boundingBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      for (const pointGet of [() => wordAt(helper, 'aaa'), bullet]) {
        await helper.textSet(PANEL);
        await rightClick(helper, await pointGet());
        expect((await labelList(helper)).join() === 'Turn back into a list element,Paste,Delete this list element', `its menu: ${await labelList(helper)}`);
        await choose(helper, 'Turn back');
        expect((await helper.text()) === TEXT, `the list: ${await helper.text()}`);
      }
    },
  },
  {
    id: 'context-menu-7',
    title: 'Down and Enter choose; Escape, a press elsewhere, typing, scrolling close it, the text as it was',
    async run(helper) {
      await helper.textSet(TEXT);
      await helper.caretAt('before', 6);
      const open = async () => {
        await rightClick(helper, await wordAt(helper, 'aaa'));
        expect((await helper.page.locator(MENU).count()) === 1, 'open');
      };
      const closedIs = async (how) => expect((await helper.page.locator(`${MENU}, .lv-menu-shade`).count()) === 0 && (await helper.text()) === TEXT, `${how}: closed, the text as it was: ${await helper.text()}`);
      await open();
      await helper.key('Escape');
      await closedIs('Escape');
      await open();
      const after = await wordAt(helper, 'after');
      await helper.click(after.x, after.y);
      await closedIs('a press elsewhere');
      await open();
      // what scrolls around the document
      await helper.page.evaluate((paper) => {
        let el = document.querySelector(paper);
        while (el && el !== document.documentElement && !(/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight)) el = el.parentElement;
        (el === document.documentElement || !el ? document : el).dispatchEvent(new Event('scroll'));
      }, PAPER);
      await helper.wait(120);
      await closedIs('scrolling');
      await helper.caretAt('before', 6);
      await open();
      await helper.type('!');
      expect((await helper.page.locator(MENU).count()) === 0 && (await helper.text()).startsWith('before!\n'), `typing goes into the text: ${await helper.text()}`);
      await helper.textSet(TEXT);
      await open();
      await helper.key('ArrowDown');
      await helper.key('Enter');
      await helper.wait(150);
      expect((await helper.text()) === PANEL, `chosen by the keys: ${await helper.text()}`);
    },
  },
  {
    id: 'context-menu-8',
    title: 'selected text, a picture, a code block, Shift held, the document only read, its source: the browser\'s own menu',
    async run(helper) {
      const nativeIs = async (point, how, modifier) => {
        const isNative = await rightClick(helper, point, modifier);
        expect(isNative && (await helper.page.locator(MENU).count()) === 0, `${how}: the browser's menu`);
      };
      await helper.textSet(`${TEXT}\n- ![a field](asset:curl)\n\n\`\`\`js\nconst words = 1;\n\`\`\`\n`);
      await nativeIs(await wordAt(helper, 'words'), 'a code block');
      await nativeIs(await wordAt(helper, 'aaa'), 'Shift', 'Shift');
      const picture = await helper.page.locator(`${PAPER} img:not(.cm-widgetBuffer)`).first().boundingBox();
      await nativeIs({ x: picture.x + picture.width / 2, y: picture.y + picture.height / 2 }, 'a picture');
      await helper.page.evaluate(() => {
        const view = window.cmtView;
        const index = view.state.doc.toString().indexOf('bbb');
        view.focus();
        view.dispatch({ selection: { anchor: index, head: index + 3 } });
      });
      await helper.wait(100);
      await nativeIs(await wordAt(helper, 'bbb'), 'selected text');
      await benchSet(helper, 'View');
      await nativeIs(await wordAt(helper, 'aaa'), 'only read');
      await helper.page.locator('.tester-panel-actions').getByText('Source', { exact: true }).first().click();
      await helper.wait(300);
      await nativeIs(await wordAt(helper, 'aaa'), 'its source');
    },
  },
  {
    id: 'context-menu-9',
    title: 'an element of a list in an MDX panel has the menu of its own; the panel it makes stands in the panel',
    async run(helper) {
      await helper.textSet(PANEL);
      await rightClick(helper, await wordAt(helper, 'bbb'));
      expect((await helper.page.locator(MENU).count()) === 1, 'one menu');
      const shade = await helper.page.locator('.lv-menu-shade').boundingBox();
      const panel = await helper.box('.lv-mdx-doc');
      expect((await helper.page.locator('.lv-menu-shade').count()) === 1 && shade.y > panel.top && shade.y + shade.height <= panel.bottom, 'what it is about, in the panel');
      await choose(helper, 'Turn into an MDX panel');
      expect((await helper.text()).includes('- ````mdx doc title=aaa\n  - ```mdx doc title=bbb\n    - ccc\n    ```\n  ````\n- last'), `a panel in the panel: ${await helper.text()}`);
      expect((await helper.page.locator(`${PAPER} .lv-mdx-doc .lv-mdx-doc`).count()) === 1, 'drawn in it');
    },
  },
  {
    id: 'context-menu-11',
    title: 'an empty line, also the first of the text above a list; a paragraph, one line of it; a heading; a list element with what is under it: deleted from its menu, nothing else with it, one step of undo',
    async run(helper) {
      const lineAt = (index) => helper.page.evaluate(([paper, at]) => {
        const rect = document.querySelectorAll(`${paper} .cm-content > .cm-line`)[at].getBoundingClientRect();
        return { x: rect.left + 120, y: rect.top + rect.height / 2 };
      }, [PAPER, index]);
      const caseList = [
        ['\n- 打印出错误行为分析\n  - aaa\n', () => lineAt(0), 'Delete this empty line', '- 打印出错误行为分析\n  - aaa\n'],
        ['para\n\n\n- one\n- two\n', () => lineAt(1), 'Delete this empty line', 'para\n\n- one\n- two\n'],
        ['one\n\ntwo words\n\nthree\n', () => wordAt(helper, 'two'), 'Delete this paragraph', 'one\n\nthree\n'],
        ['one\n\ntwo\nmore\nlast\n\nthree\n', () => wordAt(helper, 'more'), 'Delete this line', 'one\n\ntwo\nlast\n\nthree\n'],
        ['one\n\ntwo\nmore\nlast\n\nthree\n', () => wordAt(helper, 'more'), 'Delete this paragraph', 'one\n\nthree\n'],
        ['# Head\n\npara\n', () => wordAt(helper, 'Head'), 'Delete this heading', 'para\n'],
        ['1. one\n2. two\n   - under\n3. three\n', () => wordAt(helper, 'two'), 'Delete this list element', '1. one\n2. three\n'],
      ];
      for (const [text, pointGet, label, expected] of caseList) {
        await helper.textSet(text);
        await rightClick(helper, await pointGet());
        const entry = helper.page.locator(`${MENU} .lv-view-menu-item`).filter({ has: helper.page.locator('.lv-view-menu-label').getByText(label, { exact: true }) });
        expect((await entry.count()) === 1, `${JSON.stringify(text)}: ${label} in ${await labelList(helper)}`);
        await entry.click();
        await helper.wait(200);
        expect((await helper.text()) === expected, `${label}: ${JSON.stringify(await helper.text())}`);
        await helper.key('Meta+z');
        expect((await helper.text()) === text, `undone in one step: ${JSON.stringify(await helper.text())}`);
      }
    },
  },
  {
    id: 'context-menu-12',
    title: 'Paste: what the clipboard holds goes where the menu was opened, text and a picture; not allowed by the browser: the menu says so, and how to paste',
    async run(helper) {
      const context = helper.page.context();
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await helper.textSet('one\n\n\n- two\n');
      await helper.caretAt('two', 3);
      await helper.page.evaluate(() => navigator.clipboard.writeText('pasted words'));
      const empty = await helper.page.evaluate((paper) => {
        const rect = document.querySelectorAll(`${paper} .cm-content > .cm-line`)[1].getBoundingClientRect();
        return { x: rect.left + 100, y: rect.top + rect.height / 2 };
      }, PAPER);
      await rightClick(helper, empty);
      await choose(helper, 'Paste');
      expect((await helper.text()) === 'one\npasted words\n\n- two\n', `on the empty line: ${JSON.stringify(await helper.text())}`);
      await helper.page.evaluate(async () => {
        const canvas = document.createElement('canvas');
        canvas.width = 4;
        canvas.height = 4;
        const blob = await new Promise((done) => { canvas.toBlob(done, 'image/png'); });
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      });
      await rightClick(helper, await wordAt(helper, 'two'));
      await choose(helper, 'Paste');
      await helper.page.waitForFunction(() => /!\[[^\]]*\]\(asset:/.test(window.cmtView.state.doc.toString()), null, { timeout: 8000 });
      await context.clearPermissions();
      await helper.textSet('one\n');
      await rightClick(helper, await wordAt(helper, 'one'));
      await choose(helper, 'Paste');
      const entry = helper.page.locator(`${MENU} .lv-view-menu-item`);
      await entry.first().waitFor();
      expect((await entry.count()) === 1 && (await entry.getAttribute('aria-disabled')) === 'true' && /did not allow it\. Press (?:Ctrl|Cmd) \+ V/.test(await entry.textContent()), `says so: ${await entry.allTextContents()}`);
      await helper.key('Escape');
      expect((await helper.text()) === 'one\n', 'nothing changed');
    },
  },
  {
    id: 'context-menu-13',
    title: 'a link: go there, its address, changed, removed; then what its line offers',
    async run(helper) {
      await helper.textSet('- one\n- see [the site](https://example.org/a) now\n');
      await rightClick(helper, await wordAt(helper, 'the site'));
      const labelList = await helper.page.locator(`${MENU} .lv-view-menu-label`).allTextContents();
      expect(labelList.slice(0, 4).join('|') === 'Go to this link|Copy its address|Change its address…|Remove the link' && labelList.at(-1) === 'Delete this list element', `offered: ${labelList.join('|')}`);
      expect((await helper.page.locator(`${MENU} .lv-context-menu-line`).count()) === 1, 'a line between the link and its line');
      await helper.page.locator(`${MENU} .lv-view-menu-item`, { hasText: 'Remove the link' }).click();
      await helper.wait(200);
      expect((await helper.text()) === '- one\n- see the site now\n', `removed: ${JSON.stringify(await helper.text())}`);
      // beside it: the menu of the line alone
      await helper.textSet('- see [the site](https://example.org/a) now\n');
      await rightClick(helper, await wordAt(helper, 'now'));
      expect(!(await helper.page.locator(`${MENU} .lv-view-menu-label`).allTextContents()).includes('Go to this link'), 'not beside it');
    },
  },
  {
    id: 'context-menu-14',
    title: 'near the foot of the window: moved up, every entry in sight',
    async run(helper) {
      await helper.page.setViewportSize({ width: 1500, height: 560 });
      await helper.textSet(`${'line\n\n'.repeat(3)}- see [the site](https://example.org/a) now\n`);
      const at = await wordAt(helper, 'the site');
      await rightClick(helper, at);
      const box = await helper.page.locator(MENU).evaluate((el) => { const rect = el.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom, cut: el.scrollHeight - el.clientHeight, room: window.innerHeight }; });
      expect(box.cut <= 1 && box.top >= 0 && box.bottom <= box.room, `the pointer at ${Math.round(at.y)}: ${JSON.stringify(box)}`);
    },
  },
  {
    id: 'context-menu-15',
    title: 'the page scrolls while a menu of a thing is open (of a row of a folder, by its button and by a right click; the slash menu; Display): it goes along with its thing, near the edge of the window too, and never changes its side',
    async run(helper) {
      const { page } = helper;
      await page.setViewportSize({ width: 1500, height: 620 });
      const gap = 'a line of words\n\n';
      await helper.textSet(`${gap.repeat(12)}<Folder title="Papers"><li>one thing</li><li>two</li></Folder>\n\nslash here\n\n\`\`\`js\ncode\n\`\`\`\n\n${gap.repeat(24)}`);
      const row = page.locator(`${PAPER} .lv-folder`).getByText('one thing').first();
      const line = page.locator(`${PAPER} .cm-line`, { hasText: 'slash here' }).first();
      const code = page.locator(`${PAPER} .lv-code-label`).first();
      // what scrolls the live document, put so that a thing stands at a height of the window
      const scrollBy = (el, by) => el.evaluate((node, add) => {
        let box = node.parentElement;
        while (box && !(/(auto|scroll)/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight + 4)) box = box.parentElement;
        const scroller = box ?? document.scrollingElement;
        const before = scroller.scrollTop;
        scroller.scrollTop += add;
        return scroller.scrollTop - before;
      }, by);
      const topOf = async (el) => (await el.boundingBox()).y;
      const goesAlong = async (what, el, open, menuSelector, at) => {
        await scrollBy(el, Math.round(await topOf(el)) - at);
        await helper.wait(150);
        await open();
        await helper.wait(300);
        const menu = page.locator(menuSelector).first();
        expect((await menu.count()) === 1, `${what}: open`);
        const before = { el: await topOf(el), menu: await topOf(menu) };
        // there and back, so far that the other side of the thing would have more room
        for (const by of [60, 140, -260]) {
          const scrolled = await scrollBy(el, by);
          await helper.wait(120);
          expect(Math.abs(scrolled) > 40, `${what}: the page scrolls: ${scrolled}`);
          const gapNow = (await topOf(menu)) - (await topOf(el));
          expect(near(gapNow, before.menu - before.el, 1.5), `${what}, at ${at}, scrolled by ${by}: ${Math.round(gapNow)} px from its thing, ${Math.round(before.menu - before.el)} before`);
        }
        await helper.key('Escape');
        await helper.wait(100);
        expect((await page.locator(menuSelector).count()) === 0, `${what}: closed`);
      };
      for (const at of [200, 430]) {
        await goesAlong('a right click on a row', row, () => row.click({ button: 'right' }), MENU, at);
        await goesAlong('the button of a row', row, async () => { await row.hover(); await page.locator(`${PAPER} .lv-folder-tools [aria-label^="What can be done"] >> visible=true`).first().click(); }, MENU, at);
        await goesAlong('the slash menu', line, async () => { await helper.caretAt('slash here', 10); await page.keyboard.type(' /'); }, '.lv-slash', at);
        await helper.caretAt(' /', 2);
        await page.keyboard.press('Backspace');
        await page.keyboard.press('Backspace');
        await goesAlong('Display of a code block', code, async () => { await code.hover(); await helper.wait(150); await code.locator('.lv-view-menu-button').click(); }, '.lv-view-menu', at);
      }
    },
  },
];
