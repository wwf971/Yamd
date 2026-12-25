// The browser checks of the fonts of Chinese, Japanese and Korean
// (code-mirror/doc/behavior/text-lang.md).
import { expect } from './ui-helper.mjs';

const PAPER = '.cmt-paper:not(.cmt-paper-source)';
// the runs marked: [[text, lang], …]
const runList = (helper, root = `${PAPER} .cm-content`) => helper.page.evaluate((sel) => [...document.querySelector(sel).querySelectorAll('.lv-lang')].map((el) => [el.textContent, el.lang]), root);
// the fonts an element is really drawn with, as the browser says: { [family]: letters }
async function fontOf(helper, selector, index = 0) {
  const client = await helper.page.context().newCDPSession(helper.page);
  await client.send('DOM.enable');
  await client.send('CSS.enable');
  const { root } = await client.send('DOM.getDocument', { depth: 0 });
  const { nodeIds } = await client.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector });
  const { fonts } = await client.send('CSS.getPlatformFontsForNode', { nodeId: nodeIds[index] });
  await client.detach();
  return Object.fromEntries(fonts.map((font) => [font.familyName, font.glyphCount]));
}

export const checkList = [
  {
    id: 'text-lang-1',
    title: 'a Japanese word explained in Chinese: each run marked with its language and drawn in one font',
    async run(helper) {
      await helper.textSet('ガジェット 指代小型电子设备 and words\n');
      expect(JSON.stringify(await runList(helper)) === JSON.stringify([['ガジェット', 'ja'], ['指代小型电子设备', 'zh-Hans']]), `the runs: ${JSON.stringify(await runList(helper))}`);
      for (const index of [0, 1]) {
        const fonts = await fontOf(helper, `${PAPER} .cm-content .lv-lang`, index);
        expect(Object.keys(fonts).length === 1, `one font for a run: ${JSON.stringify(fonts)}`);
      }
    },
  },
  {
    id: 'text-lang-3',
    title: 'a word that says no language takes the one of its line, else of the document; typed on, the marks follow',
    async run(helper) {
      await helper.textSet('小型\n\n电子设备\n');
      expect(JSON.stringify(await runList(helper)) === JSON.stringify([['小型', 'zh-Hans'], ['电子设备', 'zh-Hans']]), `of the document: ${JSON.stringify(await runList(helper))}`);
      await helper.textSet('小型\n\nの設定です\n');
      expect((await runList(helper))[0][1] === 'ja', 'Japanese among Japanese');
      // the nearest line that says one, in a document that is mostly of another; names of components too
      await helper.textSet('設定の確認をします。会議のメモです。\n\n- 名单怎么给\n- 小型 <UrlLink title="特定" url="https://example.org" />\n');
      const near = (await runList(helper)).slice(-3).map((run) => run.join('/')).join(' ');
      expect(near === '名单怎么给/zh-Hans 小型/zh-Hans 特定/zh-Hans', `of the nearest line: ${near}`);
      await helper.textSet('小型\n\nの設定です\n');
      await helper.caretAt('小型', 2);
      await helper.page.keyboard.insertText('电');
      await helper.wait(100);
      expect(JSON.stringify((await runList(helper))[0]) === JSON.stringify(['小型电', 'zh-Hans']), `typed on: ${JSON.stringify(await runList(helper))}`);
    },
  },
  {
    id: 'text-lang-5',
    title: 'what an input method composes is not taken from it: composed letter by letter, the text is what was chosen',
    async run(helper) {
      await helper.textSet('电子设备 \n');
      await helper.caretAt('电子设备', 2);
      const client = await helper.page.context().newCDPSession(helper.page);
      for (const text of ['x', 'xi', '小', '小x', '小型']) {
        await client.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
        await helper.wait(30);
      }
      await client.send('Input.insertText', { text: '小型' });
      await helper.wait(200);
      expect((await helper.text()) === '电子小型设备 \n', `the text: ${await helper.text()}`);
      expect(JSON.stringify(await runList(helper)) === JSON.stringify([['电子小型设备', 'zh-Hans']]), `one run once it is done: ${JSON.stringify(await runList(helper))}`);
      const caret = await helper.caret();
      expect(caret.before === '电子小型', `the caret after it: ${caret.before}`);
    },
  },
  {
    id: 'text-lang-6',
    title: 'names and cells drawn by components too: a label, a table, a key-value table, a folder',
    async run(helper) {
      await helper.textSet('<UrlLink title="电子设备" url="https://example.org" /> x\n\n| 设备 | b |\n| - | - |\n| の | 小型 |\n\n<KeyValue><dt>设备</dt><dd>ガジェット</dd></KeyValue>\n\n<Folder title="设备"><li>の機器</li></Folder>\n');
      const list = (await runList(helper)).map((run) => run.join('/')).join(' ');
      expect(list === '电子设备/zh-Hans 设备/zh-Hans の/ja 小型/zh-Hans 设备/zh-Hans ガジェット/ja 设备/zh-Hans の機器/ja', `the runs: ${list}`);
    },
  },
  {
    id: 'text-lang-7',
    title: 'a word composed by an input method is marked as soon as it is there, with no other key pressed',
    async run(helper) {
      await helper.textSet('- 名单怎么给\n- security \n');
      await helper.caretAt('security ', 9);
      const client = await helper.page.context().newCDPSession(helper.page);
      for (const text of ['x', 'xi', '小型']) {
        await client.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
        await helper.wait(30);
      }
      await client.send('Input.insertText', { text: '小型' });
      await helper.page.waitForFunction((sel) => document.querySelector(sel).querySelectorAll('.lv-lang').length === 2, `${PAPER} .cm-content`, { timeout: 2000 }).catch(() => {});
      expect(JSON.stringify(await runList(helper)) === JSON.stringify([['名单怎么给', 'zh-Hans'], ['小型', 'zh-Hans']]), `the runs: ${JSON.stringify(await runList(helper))}`);
      const caret = await helper.caret();
      expect(caret.before === '- security 小型', `the caret after it: ${caret.before}`);
      await helper.type('a');
      expect((await helper.text()) === '- 名单怎么给\n- security 小型a\n', `typed on: ${await helper.text()}`);
    },
  },
  {
    id: 'text-lang-9',
    title: 'Chinese and Japanese side by side are as heavy as each other, plain and bold: the same characters, in the font of each run, take as much ink',
    async run(helper) {
      await helper.textSet('本山登路备选\n\n本山登路もとすこ\n\n**本山登路备选**\n\n**本山登路もとすこ**\n');
      // how much of its square a character fills, drawn large in the font an element is set in
      const inkList = await helper.page.evaluate(async (sel) => {
        const list = [];
        for (const el of document.querySelector(sel).querySelectorAll('.lv-lang')) {
          // the element its letters stand in: a style is drawn inside the run
          let inner = el;
          while (inner.firstElementChild) inner = inner.firstElementChild;
          const style = getComputedStyle(inner);
          const font = `${style.fontWeight} 200px ${style.fontFamily}`;
          await document.fonts.load(font, '本山登路');
          const canvas = document.createElement('canvas');
          canvas.width = 900;
          canvas.height = 320;
          const context = canvas.getContext('2d');
          context.font = font;
          context.fillText('本山登路', 40, 240);
          const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
          let ink = 0;
          for (let at = 3; at < data.length; at += 4) ink += data[at] / 255;
          list.push({ lang: el.lang, weight: Number(style.fontWeight), ink: ink / 4 / (200 * 200) });
        }
        return list;
      }, `${PAPER} .cm-content`);
      const said = inkList.map((one) => `${one.lang} ${one.weight}: ${(one.ink * 100).toFixed(1)}%`).join(', ');
      expect(inkList.length === 4 && inkList.map((one) => one.lang).join(' ') === 'zh-Hans ja zh-Hans ja', `the runs: ${said}`);
      expect(inkList[2].weight > 500 && inkList[3].weight > 500, `the last two are bold: ${said}`);
      for (const [zh, ja] of [[inkList[0], inkList[1]], [inkList[2], inkList[3]]]) {
        expect(zh.ink > 0.1 && Math.abs(ja.ink - zh.ink) / zh.ink <= 0.12, `as heavy, within 12 in 100: ${said}`);
      }
    },
  },
];
