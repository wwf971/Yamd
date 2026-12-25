// The rules of the values to copy (code-mirror/doc/behavior/copy-value.md):
// what a new one is, what its bar offers. What is drawn and typed:
// test/ui/copy-value.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { compDefine } from '../../src/comp/comp-define.js';
import { lineTextWordsGet } from '../../src/comp/line-element.js';
import { jsxPropsRead, jsxTagScan, jsxTagWrite } from '../../src/syntax/jsx-scan.js';
import { slashActionListOfCompGet } from '../../src/slash/slash-comp.js';
import { COPY_TEXT, PASSWORD, copyTextOptions, passwordOptions, valueTextGet } from '../../src/builtin/copy-value/copy-value-options.js';

test('copy-value-6: a password offers neither its properties nor its source, and is named without it', () => {
  assert.deepEqual(passwordOptions.editModeList.map((mode) => mode.name), ['value']);
  assert.equal(passwordOptions.propDefineList, undefined);
  assert.equal(lineTextWordsGet('<Password value="correct horse" />'), 'Password');
  assert.equal(lineTextWordsGet('<CopyText text="npm install" />'), 'npm install');
});

test('copy-value-7: /copy and /password put one in the line in MDX, its edit open; not in Markdown', () => {
  const actionList = slashActionListOfCompGet({ [COPY_TEXT]: compDefine(() => null, copyTextOptions), [PASSWORD]: compDefine(() => null, passwordOptions) });
  assert.deepEqual(actionList.map((action) => action.name), ['copy', 'password']);
  for (const [index, name] of [COPY_TEXT, PASSWORD].entries()) {
    assert.ok(actionList[index].isInLine);
    assert.equal(actionList[index].run({ format: 'mdx' }).compEdited, name);
    assert.equal(actionList[index].isOffered({ format: 'md' }), false);
  }
});

test('copy-value-5: whatever is typed is written so that it is read again as it was', () => {
  for (const value of ['plain', 'say "hi"', "it's", 'a\\b\\', '{x} <b> > &amp; $1', '日本語 ', '"\\"']) {
    const text = jsxTagWrite(PASSWORD, { value });
    const tag = jsxTagScan(text, 0);
    assert.equal(tag.to, text.length, text);
    assert.equal(valueTextGet(jsxPropsRead(tag.propList), 'value'), value, text);
  }
  assert.equal(valueTextGet({ value: 123 }, 'value'), '123');
  assert.equal(valueTextGet({}, 'value'), '');
});
