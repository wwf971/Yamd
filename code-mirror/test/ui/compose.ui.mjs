// The rules of a word composed by an input method (code-mirror/doc/behavior/compose.md).
// Composed as the browser does it for one: through its own protocol, with the key an
// input method holds back (229) before each step, or with none (dictation).
import { expect } from './ui-helper.mjs';

const UNIT_LIST = [
  ['a code block shown as a label', '- one\n- ```js view=label\n  x\n  ```\n- last\n', '```js', '  ```\n- last', 5],
  ['a code block', '- one\n- ```js\n  x\n  ```\n- last\n', '```js', '  ```\n- last', 5],
  ['a code block in an empty list', '- \n- ```view=label lineNumbers\n  \n  ```\n- ![a|80](asset:curl)\n', '```view', '  ```\n- !', 5],
  // code with empty lines in it, and lines further in
  ['code of many lines shown as a label', '- one\n- ```js view=label lineNumbers\n  a = 1\n\n  b = 2\n      c = 3\n\n          d = 4\n  ```\n- last\n', '```js', '  ```\n- last', 5],
  ['code of many lines', '- one\n- ```js\n  a = 1\n\n  b = 2\n      c = 3\n\n          d = 4\n  ```\n- last\n', '```js', '  ```\n- last', 5],
  ['a code block of the top', 'para\n\n```js view=icon\nx\n```\n\nafter\n', '```js', '```\n\nafter', 3],
  ['a formula on a row', '- one\n- $$\n  x\n  $$\n- last\n', '$$\n  x', '$$\n- last', 2],
  ['a callout', '- one\n- <Callout type="info">\n  some\n  </Callout>\n- last\n', '<Callout', '</Callout>', 10],
  ['a table', 'para\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\nafter\n', '| a', '| 1 | 2 |\n', 10],
  ['a divider', 'para\n\n---\n\nafter\n', '---', '---\n\nafter', 3],
  ['a picture', '- one\n- ![a|80](asset:curl)\n- last\n', '![a', '(asset:curl)', 12],
];

async function composerGet(helper) {
  const client = await helper.page.context().newCDPSession(helper.page);
  // step by step, then the word it ends with ('' given up)
  return async (stepList, word, { isKeyTold = true } = {}) => {
    for (const text of stepList) {
      if (isKeyTold) await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: 229, key: 'Process', code: 'KeyJ' });
      await client.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
      await helper.wait(30);
    }
    if (word) await client.send('Input.insertText', { text: word });
    else await client.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
    await helper.wait(160);
  };
}

const placeAt = async (helper, [, text, before, after, offset], side) => {
  await helper.textSet(text);
  await (side === 'before' ? helper.caretAt(before, 0) : helper.caretAt(after, offset));
};

export const checkList = [
  {
    id: 'compose-1',
    title: 'a word composed right before or after a thing: the text and the caret as when it is typed; one undo takes it back',
    async run(helper) {
      const compose = await composerGet(helper);
      for (const unit of UNIT_LIST) {
        for (const side of ['before', 'after']) {
          await placeAt(helper, unit, side);
          await helper.type('接口');
          const typed = [await helper.text(), (await helper.caret()).head];
          await placeAt(helper, unit, side);
          await compose(['j', 'jie', 'jiekou'], '接口');
          const composed = [await helper.text(), (await helper.caret()).head];
          const drawn = await helper.drawnAnewDiffer();
          expect(drawn === null, `${side} ${unit[0]}: drawn otherwise than the same text opened anew: ${JSON.stringify(drawn)}`);
          await placeAt(helper, unit, side);
          await compose(['j', 'jie', 'jiekou'], '接口');
          expect(JSON.stringify(typed) === JSON.stringify(composed), `${side} ${unit[0]}: typed ${JSON.stringify(typed)}, composed ${JSON.stringify(composed)}`);
          await helper.key('ControlOrMeta+z');
          expect((await helper.text()) === unit[1], `${side} ${unit[0]}, undone: ${JSON.stringify(await helper.text())}`);
        }
      }
    },
  },
  {
    id: 'compose-2',
    title: 'a word given up: the text and the caret as they were',
    async run(helper) {
      const compose = await composerGet(helper);
      for (const unit of UNIT_LIST) {
        for (const side of ['before', 'after']) {
          await placeAt(helper, unit, side);
          const { head } = await helper.caret();
          await compose(['j', 'jie'], '');
          expect((await helper.text()) === unit[1] && (await helper.caret()).head === head, `${side} ${unit[0]}: ${JSON.stringify(await helper.text())}, the caret at ${(await helper.caret()).head}, it was at ${head}`);
        }
      }
    },
  },
  {
    id: 'compose-3',
    title: 'begun by no key (dictation): the thing stays whole, the word beside it as when it is typed',
    async run(helper) {
      const compose = await composerGet(helper);
      for (const unit of UNIT_LIST) {
        // (before a divider an empty line more may stand over the word)
        for (const side of unit[0] === 'a divider' ? ['after'] : ['before', 'after']) {
          await placeAt(helper, unit, side);
          await helper.type('接口');
          const typed = await helper.text();
          await placeAt(helper, unit, side);
          await compose(['j', 'jie'], '接口', { isKeyTold: false });
          const composed = await helper.text();
          const drawn = await helper.drawnAnewDiffer();
          expect(drawn === null, `${side} ${unit[0]}: drawn otherwise than the same text opened anew: ${JSON.stringify(drawn)}`);
          expect(composed === typed, `${side} ${unit[0]}: typed ${JSON.stringify(typed)}, composed ${JSON.stringify(composed)}`);
        }
      }
    },
  },
  {
    id: 'compose-4',
    title: 'two words begun by no key, one right after the other, right before a label: both stand',
    async run(helper) {
      const client = await helper.page.context().newCDPSession(helper.page);
      await helper.textSet('- ```js view=label\n  x\n  ```\n- last\n');
      await helper.caretAt('```js', 0);
      for (const word of ['解', '法']) {
        await client.send('Input.imeSetComposition', { text: word, selectionStart: 1, selectionEnd: 1 });
        await client.send('Input.insertText', { text: word });
      }
      await helper.wait(300);
      expect((await helper.text()) === '- 解法\n  ```js view=label\n  x\n  ```\n- last\n', `the text: ${JSON.stringify(await helper.text())}`);
    },
  },
];
