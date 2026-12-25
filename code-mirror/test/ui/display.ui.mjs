// The rules of Display (code-mirror/doc/behavior/display.md): how a thing
// with views is switched, where its bar stands, where the caret stands
// beside a label or an icon.
import { benchSet, expect, near } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';

// the pointer over an element of the live document
async function hover(helper, selector) {
  const box = await helper.box(selector);
  expect(box, `an element ${selector}`);
  await helper.page.mouse.move(box.left + 6, box.top + box.height / 2);
  await helper.wait(250);
  return box;
}

const menuItemList = (page) => page.evaluate(() => [...document.querySelectorAll('.lv-view-menu-item')].map((el) => ({
  label: el.querySelector('.lv-view-menu-label')?.textContent || '',
  description: el.querySelector('.lv-view-menu-description')?.textContent || '',
  isSelected: el.classList.contains('is-selected'),
})));

export const checkList = [
  {
    id: 'display-1',
    title: 'a thing with views: one Display button with a chevron in its bar, no row of its views',
    async run(helper) {
      const { page } = helper;
      for (const [text, thing, barSelector, otherView] of [
        ['See <TextPanel title="Notes">text</TextPanel> here.\n', '.lv-compact-label', '.lv-comp-bar', 'Expanded'],
        ['```js\nx\n```\n\nafter\n', '.lv-code-label', '.lv-code-label', 'Plain'],
        ['```js view=icon\nx\n```\n\nafter\n', '.lv-compact-icon', '.lv-code-label', 'Card'],
      ]) {
        await helper.textSet(text);
        await hover(helper, thing);
        const bar = page.locator(`${PAPER} ${barSelector}`).first();
        const button = bar.locator('.lv-view-menu-button');
        expect((await button.count()) === 1, `${thing}: one Display button`);
        expect((await button.textContent()).trim() === 'Display' && (await button.locator('svg').count()) === 1, `${thing}: "Display" and a chevron`);
        expect(await button.isVisible(), `${thing}: Display shown`);
        // its views are not in the bar: not by their names, not by icons
        expect(!(await bar.textContent()).includes(otherView) && (await bar.locator('.lv-code-label-seg-item').count()) === 0, `${thing}: no row of its views`);
      }
    },
  },
  {
    id: 'display-2',
    title: 'Display opens the list of its views, the one it is in marked; a press on another writes it; Escape closes',
    async run(helper) {
      const { page } = helper;
      await helper.textSet('```js\nx\n```\n\nafter\n');
      await hover(helper, '.lv-code-label');
      await page.locator(`${PAPER} .lv-code-label .lv-view-menu-button`).first().click();
      await helper.wait(250);
      const itemList = await menuItemList(page);
      expect(JSON.stringify(itemList.map((one) => one.label)) === JSON.stringify(['Card', 'Plain', 'Label', 'Icon']), `its views: ${itemList.map((one) => one.label).join(', ')}`);
      expect(itemList.every((one) => one.description.length > 5), 'each with a few words on it');
      expect(itemList.filter((one) => one.isSelected).map((one) => one.label).join() === 'Card', 'the one it is in marked');
      // the pointer gone from the block: the bar stays while the list is open
      await page.mouse.move(5, 5);
      await helper.wait(200);
      expect(await page.locator(`${PAPER} .lv-code-label .lv-view-menu-button`).first().isVisible(), 'the bar stays while the list is open');
      await helper.key('Escape');
      expect((await page.locator('.lv-view-menu').count()) === 0, 'Escape: the list closed');
      await hover(helper, '.lv-code-label');
      await page.locator(`${PAPER} .lv-code-label .lv-view-menu-button`).first().click();
      await helper.wait(250);
      await page.locator('.lv-view-menu-item').filter({ hasText: 'Icon' }).first().click();
      await helper.wait(300);
      expect((await helper.text()).startsWith('```js view=icon\n'), `written: ${JSON.stringify(await helper.text())}`);
      expect((await page.locator('.lv-view-menu').count()) === 0, 'the list closed');
    },
  },
  {
    id: 'display-3',
    title: 'shown as a label or an icon: its bar above it, from its left',
    async run(helper) {
      for (const [text, thing, barSelector] of [
        ['```js view=icon\nx\n```\n\nafter\n', '.lv-compact-icon', '.lv-code-label'],
        ['text\n\n```js view=label\nx\n```\n\nafter\n', '.lv-compact-label', '.lv-code-label'],
        ['See <TextPanel title="Notes">text</TextPanel> here.\n', '.lv-compact-label', '.lv-comp-bar'],
      ]) {
        await helper.textSet(text);
        const box = await hover(helper, thing);
        const bar = await helper.box(barSelector);
        expect(bar && bar.bottom <= box.top + 2 && near(bar.left, box.left, 12), `${thing}: the bar above it, from its left (bar ${bar && Math.round(bar.left)}–${bar && Math.round(bar.bottom)}, it ${Math.round(box.left)}–${Math.round(box.top)})`);
      }
    },
  },
  {
    id: 'display-4',
    title: 'a press on the right of a code block shown as a label or an icon: the caret right at its edge',
    async run(helper) {
      for (const [view, thing] of [['icon', '.lv-compact-icon'], ['label', '.lv-compact-label']]) {
        await helper.textSet(`text\n\n- \`\`\`js view=${view}\n  x\n  \`\`\`\n\nafter\n`);
        const box = await helper.box(thing);
        await helper.click(box.right + 80, box.top + box.height / 2);
        const caret = await helper.unitCaret();
        expect(caret && near(caret.left, box.right, 4), `${view}: the caret at ${caret && Math.round(caret.left)}, its right edge at ${Math.round(box.right)}`);
      }
    },
  },
  {
    id: 'display-5',
    title: 'the caret beside a component that shows an edge, whatever it is: a little apart from that edge on both sides, as tall as it; beside a formula as beside a word',
    async run(helper) {
      const list = {
        'a URL': '<UrlLink title="aaa" url="https://example.org" />',
        'a component of the page': '<Counter count={0} />',
        'a key': '<Kbd>Ctrl</Kbd>',
        'a badge': '<Badge text="new" />',
        'a file as an icon': '<FileLink title="a.txt" src="asset:notes.txt" type="text/plain" size={52} view="icon" />',
        'a key-value table': '<KeyValue><dt>a</dt><dd>b</dd></KeyValue>',
        'a folder': '<Folder title="aaa"><li>bbb</li></Folder>',
        'a picture': '![a field|160](asset:curl)',
      };
      const caretAt = async (pos) => {
        await helper.page.evaluate((at) => { const view = window.cmtView; view.focus(); view.dispatch({ selection: { anchor: at } }); }, pos);
        await helper.wait(60);
        return { caret: await helper.unitCaret(), isOwnShown: await helper.page.evaluate(() => getComputedStyle(window.cmtView.contentDOM).caretColor !== 'rgba(0, 0, 0, 0)') };
      };
      // the outermost element of it that shows an edge
      const edgeOf = () => helper.page.evaluate(() => {
        const queue = [...document.querySelector('.cmt-paper:not(.cmt-paper-source) :is(.lv-comp-inline, [data-unit-inline])').children];
        for (let el = queue.shift(); el; el = queue.shift()) {
          const style = getComputedStyle(el);
          if (style.position === 'absolute') continue;
          if (parseFloat(style.borderRightWidth) > 0 || !/, 0\)$/.test(style.backgroundColor) || (el.tagName === 'IMG')) {
            const { left, right, top, bottom } = el.getBoundingClientRect();
            return { left, right, top, bottom };
          }
          queue.push(...el.children);
        }
        return null;
      });
      for (const [name, source] of Object.entries(list)) {
        // alone, in an item, between words
        for (const [before, after] of [['', ''], ['- ', ''], ['see', 'x']]) {
          // a folder takes a row of its own: no word stands beside it
          if (after && name === 'a folder') continue;
          const where = `${name} in ${JSON.stringify(`${before}…${after}`)}`;
          await helper.textSet(`${before}${source}${after}\n`);
          for (const side of ['before', 'after']) {
            const { caret, isOwnShown } = await caretAt(before.length + (side === 'after' ? source.length : 0));
            const edge = await edgeOf();
            expect(caret && !isOwnShown, `${where}, ${side}: one caret, drawn beside it`);
            const gap = side === 'after' ? caret.left - edge.right : edge.left - caret.right;
            // beside a bullet there is less room: in the middle between the two
            const dotRight = before === '- ' && side === 'before' ? await helper.page.evaluate(() => {
              const mark = document.querySelector('.cmt-paper:not(.cmt-paper-source) .lv-li-mark');
              return mark.getBoundingClientRect().right - parseFloat(getComputedStyle(mark).paddingRight);
            }) : null;
            if (dotRight === null) expect(gap >= 1.5 && gap <= 4, `${where}, ${side}: ${gap.toFixed(1)} px from its edge`);
            else expect(gap >= 1 && caret.left - dotRight >= 1, `${where}, ${side}: between the bullet and its edge: ${(caret.left - dotRight).toFixed(1)}, ${gap.toFixed(1)}`);
            expect(near(caret.top, edge.top, 1.5) && near(caret.bottom, edge.bottom, 1.5), `${where}, ${side}: as tall as it`);
          }
          if (after) {
            // the word after it, the word before it: clear of the caret
            const wordList = await helper.page.evaluate(() => {
              const found = [];
              const walker = document.createTreeWalker(document.querySelector('.cmt-paper:not(.cmt-paper-source) .cm-line'), NodeFilter.SHOW_TEXT);
              for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                if (!['see', 'x'].includes(node.textContent)) continue;
                const range = document.createRange();
                range.selectNodeContents(node);
                const rect = range.getBoundingClientRect();
                found.push({ text: node.textContent, left: rect.left, right: rect.right });
              }
              return found;
            });
            const edge = await edgeOf();
            expect(edge.left - wordList[0].right >= 4 && wordList[1].left - edge.right >= 4, `${where}: room for the caret: ${(edge.left - wordList[0].right).toFixed(1)}, ${(wordList[1].left - edge.right).toFixed(1)}`);
          }
        }
      }
      await helper.textSet('see $a^2$ there\n');
      const { caret, isOwnShown } = await caretAt(9);
      expect(!caret && isOwnShown, 'beside a formula: the caret of the text');
    },
  },
  {
    id: 'display-6',
    title: 'the name of a picture, of a file, typed in the panel of its label: given by Enter or by leaving it, dropped by Escape; the thing stays, the panel too',
    async run(helper) {
      const field = helper.page.locator('.lv-compact-panel input.is-name');
      const labelPress = async () => {
        const label = await helper.box('.lv-compact-label');
        await helper.click(label.left + 20, (label.top + label.bottom) / 2);
      };
      const start = '![a field|label|240](asset:curl) and more\n';
      await helper.textSet(start);
      await labelPress();
      expect((await field.inputValue()) === 'a field', 'its name in the panel');
      await field.fill('Curl of B');
      expect((await helper.text()) === start, 'nothing written while it is typed');
      await field.press('Enter');
      await helper.wait(120);
      expect((await helper.text()) === '![Curl of B|label|240](asset:curl) and more\n', `the picture: ${await helper.text()}`);
      expect((await field.inputValue()) === 'Curl of B' && (await helper.box('.lv-compact-label')).text === 'Curl of B', 'the panel stays, the label follows');
      await field.fill('x|y]z');
      await field.press('Escape');
      expect((await field.inputValue()) === 'Curl of B' && (await helper.text()).includes('![Curl of B|'), 'Escape drops it');
      await field.fill('x|y]z');
      const row = (await helper.rowList())[0];
      await helper.click((await helper.box('.cm-content')).right - 20, (row.top + row.bottom) / 2);
      expect((await helper.text()) === '![x y z|label|240](asset:curl) and more\n', `left: given, still a picture: ${await helper.text()}`);
      await helper.textSet('<FileLink title="a.txt" src="asset:notes.txt" type="text/plain" size={52} /> x\n');
      await labelPress();
      await field.fill('Lecture 3');
      await field.press('Enter');
      await helper.wait(120);
      expect((await helper.text()).startsWith('<FileLink title="Lecture 3" src="asset:notes.txt"'), `the file: ${await helper.text()}`);
      await benchSet(helper, 'View');
      await labelPress();
      expect((await helper.page.locator('.lv-compact-panel').count()) === 1 && (await field.count()) === 0, 'only read: no field');
    },
  },
  {
    id: 'display-7',
    title: 'a field open in a component, a press anywhere outside of it, on every place of the component and around it: that field closes, what was typed kept; in a folder no other is opened by it; on the page around too',
    async run(helper) {
      const paper = '.cmt-paper:not(.cmt-paper-source)';
      const caseList = [
        ['a thing of a folder', '<Folder title="F"><li>one</li><li>two</li><Folder title="G"><li>x</li></Folder></Folder>', '.lv-folder-row[data-path="0/1"]', 'click', '<li>two!</li>', true],
        ['the name of a folder', '<Folder title="F"><li>one</li><Folder title="G"><li>x</li></Folder></Folder>', '.lv-folder-row[data-path="0/1"]', 'dblclick', 'title="G!"', true],
        ['a key-value table', '<KeyValue><dt>a</dt><dd>one</dd><dt>b</dt><dd>two</dd></KeyValue>', '.lv-kv [data-cell="value"]', 'click', '<dd>one!</dd>', false],
        ['a table', '| a | b |\n| - | - |\n| one | 2 |', 'td', 'dblclick', 'one!', false],
        ['a text panel', '<TextPanel title="aaa" view="expanded">some words</TextPanel>', '.lv-label-text', 'click', 'some words!', true],
      ];
      const FIELD = '.lv-line-field, .lv-folder-name-field, .lv-label-field-over';
      for (const [name, source, selector, press, expected, isAlone] of caseList) {
        const open = async () => {
          await helper.page.evaluate((text) => {
            document.activeElement?.blur();
            window.cmtView.dispatch({ changes: { from: 0, to: window.cmtView.state.doc.length, insert: text }, selection: { anchor: 0 }, filter: false });
          }, `above\n\n${source}\n\nbelow\n`);
          await helper.wait(90);
          const box = await helper.page.locator(`${paper} ${selector}`).first().boundingBox();
          await helper.page.mouse[press](box.x + Math.min(70, box.width - 6), box.y + box.height / 2);
          await helper.page.waitForFunction(() => document.activeElement?.closest('.lv-line-field, .lv-folder-name-field, .lv-label-field-over'));
          await helper.page.keyboard.press('End');
          await helper.page.keyboard.type('!');
          await helper.wait(40);
          return helper.page.locator(FIELD).first().boundingBox();
        };
        const first = await open();
        // a press in it is no press outside: the caret goes there
        await helper.page.mouse.click(first.x + 8, first.y + first.height / 2);
        await helper.wait(90);
        expect((await helper.page.locator(FIELD).count()) === 1, `${name}: a press in its field leaves it open`);
        const comp = await helper.page.locator(`${paper} .lv-comp, ${paper} .lv-block`).first().boundingBox();
        const pointList = [[700, 8], [comp.x + 40, comp.y - 30]];
        for (let y = comp.y + 5; y < comp.y + comp.height + 8; y += 14) {
          for (const x of [comp.x - 8, comp.x + 3, comp.x + 12, comp.x + 30, comp.x + comp.width * 0.3, comp.x + comp.width * 0.7, comp.x + comp.width - 4, comp.x + comp.width + 8]) pointList.push([x, y]);
        }
        let count = 0;
        for (const [x, y] of pointList) {
          const isInField = x >= first.x - 2 && x <= first.x + first.width + 2 && y >= first.y - 2 && y <= first.y + first.height + 2;
          if (isInField) continue;
          if (count > 0) await open();
          const under = await helper.page.evaluate(([px, py]) => { const el = document.elementFromPoint(px, py); return { isBar: Boolean(el?.closest('.lv-comp-bar')), isAdd: Boolean(el?.closest('.lv-folder-button, .lv-kv-add')), what: String(el?.className).slice(0, 40) }; }, [x, y]);
          // its bar is its own; a button that adds something opens the field of that
          if (under.isBar || under.isAdd) continue;
          count += 1;
          await helper.page.mouse.click(x, y);
          await helper.wait(90);
          const now = await helper.page.locator(FIELD).first().boundingBox({ timeout: 60 }).catch(() => null);
          const at = `${name}, a press at ${Math.round(x - comp.x)}, ${Math.round(y - comp.y)} (${under.what})`;
          expect(isAlone ? now === null : !now || !near(now.x, first.x, 1) || !near(now.y, first.y, 1), `${at}: ${now ? 'a field is open' : ''}`);
          expect((await helper.text()).includes(expected), `${at}: what was typed is kept: ${await helper.text()}`);
        }
        expect(count > 20, `${name}: ${count} places pressed`);
      }
    },
  },
  {
    id: 'display-8',
    title: 'the page hands the editor other components while one types: what is typed goes on, the focus, the caret, the selection, undo and the place on the page as they were; a word being composed arrives whole',
    async run(helper) {
      const { page } = helper;
      // the config changed, and the editor of it drawn
      const renew = () => page.evaluate(() => new Promise((done) => {
        const viewBefore = window.cmtView;
        window.cmtConfigRenew();
        const look = () => (window.cmtView !== viewBefore ? done(true) : requestAnimationFrame(look));
        look();
      }));
      const lineList = Array.from({ length: 120 }, (_, index) => `line ${index}`);
      await helper.textSet(`${lineList.join('\n\n')}\n`);
      await helper.caretAt('line 90', 7);
      await page.evaluate(() => window.cmtView.dispatch({ effects: window.cmtView.constructor.scrollIntoView(window.cmtView.state.selection.main.head, { y: 'center' }) }));
      await helper.wait(150);
      await helper.type('abc');
      const top = () => page.evaluate(() => window.cmtView.coordsAtPos(window.cmtView.state.selection.main.head).top);
      const before = await top();
      await renew();
      expect(await page.evaluate(() => window.cmtView.hasFocus), 'the focus is in the text still');
      await helper.type('def');
      const caret = await helper.caret();
      expect(caret.line === 'line 90abcdef' && caret.after === '', `typed on where one was: ${JSON.stringify(caret)}`);
      expect(near(await top(), before, 3), `the line where it was on the page: ${before}, now ${await top()}`);
      await helper.key('ControlOrMeta+z');
      expect(!(await helper.text()).includes('abcdef'), 'undone');
      await helper.key('ControlOrMeta+z');
      expect((await helper.text()) === `${lineList.join('\n\n')}\n`, 'what was typed before it is undone too');
      // a selection stays one
      await page.evaluate(() => window.cmtView.dispatch({ selection: { anchor: 2, head: 9 } }));
      await renew();
      const range = await page.evaluate(() => { const { anchor, head } = window.cmtView.state.selection.main; return [anchor, head]; });
      expect(range[0] === 2 && range[1] === 9, `the selection: ${range}`);
      // the focus elsewhere is not taken
      await page.evaluate(() => document.activeElement.blur());
      await renew();
      expect(!(await page.evaluate(() => window.cmtView.hasFocus)), 'not focused when it was not');
      // a word composed by an input method: the change waits for it
      await helper.textSet('word \n');
      await helper.caretAt('word ', 5);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.imeSetComposition', { text: 'にほ', selectionStart: 2, selectionEnd: 2 });
      await page.evaluate(() => window.cmtConfigRenew());
      await helper.wait(120);
      await cdp.send('Input.imeSetComposition', { text: 'にほん', selectionStart: 3, selectionEnd: 3 });
      await cdp.send('Input.insertText', { text: '日本' });
      await helper.wait(250);
      await helper.type('!');
      expect((await helper.text()) === 'word 日本!\n', `the word whole: ${JSON.stringify(await helper.text())}`);
    },
  },
  {
    id: 'display-9',
    title: 'a file the host keeps: its names as the host says them and its menu, in the panel of a label and in the bar of a picture; the panel and the bar stay while the menu is used, a press elsewhere closes the panel',
    async run(helper) {
      const { page } = helper;
      const panel = page.locator('.lv-compact-panel');
      const button = (place) => page.locator(`.cmt-host-menu-button[data-place="${place}"]`);
      const labelPress = async () => {
        const label = await helper.box('.lv-compact-label');
        await helper.click(label.left + 20, (label.top + label.bottom) / 2);
      };
      for (const source of ['![a field|label](asset:hosted-curl)', '<FileLink title="a field" src="asset:hosted-curl" />']) {
        await helper.textSet(`see ${source} here\n\nand a line\n`);
        await labelPress();
        expect((await panel.locator('.cmt-host-name').textContent()) === 'a field (the file: curl)' && (await panel.locator('input').count()) === 0, `${source}: the names the host says, no field`);
        if (source.startsWith('!')) expect((await panel.locator('.lv-compact-button', { hasText: 'Open' }).count()) === 0, `${source}: the host's menu opens it, no Open beside it`);
        await button('panel').click();
        await page.locator('.cmt-host-menu button', { hasText: 'Stay' }).click();
        await helper.wait(80);
        expect((await panel.count()) === 1 && (await page.locator('.cmt-host-menu').count()) === 1, `${source}: the panel stays while its menu is pressed`);
        await page.locator('.cmt-host-menu button', { hasText: 'Done' }).click();
        await helper.wait(80);
        expect((await panel.count()) === 0, `${source}: closed as the host asks`);
        await labelPress();
        const row = (await helper.rowList()).find((one) => one.text === 'and a line');
        // (the panel covers the line under its label: a press beside it)
        await helper.click((await panel.boundingBox()).x - 12, (row.top + row.bottom) / 2);
        expect((await panel.count()) === 0, `${source}: a press elsewhere closes it`);
      }
      // shown full: in its bar, which stays while the menu is open
      await helper.textSet('![a field](asset:hosted-curl)\n');
      const image = page.locator('.cmt-paper:not(.cmt-paper-source) .lv-picture-frame img').first();
      await image.waitFor();
      await image.hover();
      expect((await page.locator('.lv-picture-bar .lv-comp-bar-button', { hasText: 'Open' }).count()) === 0, 'no Open in the bar beside the menu that opens it');
      await button('bar').click();
      await page.mouse.move(40, 700);
      await helper.wait(200);
      expect(await page.evaluate(() => { const el = document.querySelector('.lv-picture-bar'); return el.classList.contains('is-open') && getComputedStyle(el).visibility !== 'hidden' && Number(getComputedStyle(el).opacity) > 0.5; }), 'the bar stays while the menu is open');
      await page.locator('.cmt-host-menu button', { hasText: 'Done' }).click();
      await helper.wait(120);
      expect(!(await page.evaluate(() => document.querySelector('.lv-picture-bar').classList.contains('is-open'))), 'and goes with it');
    },
  },
  {
    id: 'display-10',
    title: 'a code block shown as a label or an icon, on a row of its own under text: where that text starts, at any depth',
    async run(helper) {
      for (const [view, thing] of [['label', '.lv-compact-label'], ['icon', '.lv-compact-icon']]) {
        for (const [place, pad, before] of [['the top', '', 'words\n\n'], ['an item', '  ', '- words\n\n'], ['an item in an item', '    ', '- a\n  - words\n\n']]) {
          await helper.textSet(`${before}${pad}\`\`\`js view=${view}\n${pad}x\n${pad}\`\`\`\n\nend\n`);
          const textLeft = await helper.page.evaluate((paper) => {
            const walker = document.createTreeWalker(document.querySelector(`${paper} .cm-content`), NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              if (!node.data.startsWith('words')) continue;
              const range = document.createRange();
              range.selectNodeContents(node);
              return range.getBoundingClientRect().left;
            }
            return null;
          }, '.cmt-paper:not(.cmt-paper-source)');
          const box = await helper.box(thing);
          expect(box && near(box.left, textLeft, 1.5), `${view} in ${place}: at ${box && Math.round(box.left)}, the text at ${Math.round(textLeft)}`);
        }
      }
    },
  },
  {
    id: 'display-11',
    title: 'the caret beside several framed things side by side: as tall as all of them',
    async run(helper) {
      const source = '<Grid columns={3} rows={2}><li>one</li><li>two</li></Grid>';
      for (const before of ['', '- ', 'see ']) {
        await helper.textSet(`${before}${source}\n`);
        const grid = await helper.box('.lv-grid');
        for (const side of ['before', 'after']) {
          await helper.page.evaluate((at) => { const view = window.cmtView; view.focus(); view.dispatch({ selection: { anchor: at } }); }, before.length + (side === 'after' ? source.length : 0));
          await helper.wait(80);
          const caret = await helper.unitCaret();
          expect(caret && near(caret.top, grid.top, 1.5) && near(caret.bottom, grid.bottom, 1.5), `${side} ${JSON.stringify(before)}: ${JSON.stringify(caret && [caret.top, caret.bottom])}, the grid ${grid.top} to ${grid.bottom}`);
          expect(side === 'after' ? caret.left >= grid.right && caret.left <= grid.right + 5 : caret.right <= grid.left && caret.right >= grid.left - 8, `${side} ${JSON.stringify(before)}: at its edge`);
        }
      }
    },
  },
  {
    id: 'display-12',
    title: 'a picture treated as a file: chosen under Display, drawn as any file; and the picture again',
    async run(helper) {
      const src = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#8ab"/></svg>')}`;
      const choose = async (selector, word) => {
        await helper.page.locator(`.cmt-paper:not(.cmt-paper-source) ${selector}`).first().hover();
        await helper.page.locator('.cmt-paper:not(.cmt-paper-source) .lv-view-menu-button').first().click();
        await helper.page.locator('.lv-view-menu-item', { hasText: new RegExp(`^${word}`) }).click();
        await helper.wait(300);
      };
      await helper.textSet(`one ![a field.png|300](${src}) two\n`);
      await choose('.lv-picture', 'File');
      expect((await helper.text()) === `one <FileLink title="a field.png" src="${src}" type="image/png" /> two\n`, `a file: ${(await helper.text()).slice(0, 80)}`);
      expect((await helper.box('.lv-compact-label')) !== null && (await helper.box('.lv-picture')) === null, 'its mark and its name, no picture');
      await choose('.lv-compact-label', 'Picture');
      expect((await helper.text()) === `one ![a field.png](${src}) two\n`, `the picture: ${(await helper.text()).slice(0, 60)}`);
    },
  },
];
