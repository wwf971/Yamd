import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { lineLangNearGet, textLangExtension } from './text-lang-draw.js';
import { langOfCount, langOfReader, textLangCountGet, textLangOf, textLangRunListGet } from './text-lang.js';

const runs = (text, near) => textLangRunListGet(text, near).map((run) => [text.slice(run.from, run.to), run.lang]);

test('text-lang-1: a Japanese word explained in Chinese: each run whole, in its own language', () => {
  assert.deepEqual(runs('ガジェット 指代小型电子设备'), [['ガジェット', 'ja'], ['指代小型电子设备', 'zh-Hans']]);
  assert.deepEqual(runs('see 電子機器の設定 and 电子设备，小型的。'), [['電子機器の設定', 'ja'], ['电子设备，小型的。', 'zh-Hans']]);
  assert.deepEqual(runs('這裡沒有電腦嗎 한국어 텍스트'), [['這裡沒有電腦嗎', 'zh-Hant'], ['한국어', 'ko'], ['텍스트', 'ko']]);
  assert.deepEqual(runs('no such characters, “quotes” — dashes…'), []);
});

test('text-lang-2: kanji alone: the ones of Japan say Japanese, the ones of China say Chinese', () => {
  for (const word of ['円', '図書館', '込', '働', '気', '桜']) assert.equal(textLangOf(word), 'ja', word);
  for (const word of ['电', '图书馆', '你', '们', '设备', '这', '吗']) assert.equal(textLangOf(word), 'zh-Hans', word);
  for (const word of ['小型', '電話', '大学']) assert.equal(textLangOf(word), '', word);
});

test('text-lang-3: a run that says nothing takes the language nearest to it in its line, else the one around', () => {
  assert.deepEqual(runs('小型 (电子) 中文'), [['小型', 'zh-Hans'], ['电子', 'zh-Hans'], ['中文', 'zh-Hans']]);
  assert.deepEqual(runs('大学 の 電話'), [['大学', 'ja'], ['の', 'ja'], ['電話', 'ja']]);
  assert.deepEqual(runs('电 大学 です 電話'), [['电', 'zh-Hans'], ['大学', 'zh-Hans'], ['です', 'ja'], ['電話', 'ja']]);
  assert.deepEqual(runs('小型'), []);
  assert.deepEqual(runs('小型', 'ja'), [['小型', 'ja']]);
});

test('text-lang-4: a run of both: the fonts that have all of it', () => {
  assert.deepEqual(runs('的の意思是表示所属关系'), [['的の意思是表示所属关系', 'zh-Hans']]);
});

test('what most of a text says; the language of the reader', () => {
  assert.deepEqual(textLangCountGet('ガジェット 指代小型电子设备 小型'), { ja: 5, 'zh-Hans': 8 });
  assert.equal(langOfCount({ ja: 5, 'zh-Hans': 8 }), 'zh-Hans');
  assert.equal(langOfCount({}, 'ja'), 'ja');
  assert.equal(langOfReader(['en-US', 'ja-JP', 'zh-CN']), 'ja');
  assert.equal(langOfReader(['zh-TW']), 'zh-Hant');
  assert.equal(langOfReader(['en']), '');
});

const nearOf = (text, number) => {
  const state = EditorState.create({ doc: text, extensions: textLangExtension });
  return lineLangNearGet(state, number);
};

test('text-lang-3: a line that says nothing takes the language of the nearest line that says it', () => {
  const japanese = '設定の確認をします\n会議のメモです\n資料を送る\n\n';
  assert.equal(nearOf(`${japanese}- 名单怎么给\n- 小型`, 6), 'zh-Hans');
  assert.equal(nearOf('这个设备\n\n会議のメモです\n- 小型', 4), 'ja');
  // as near above and below: the one above, under a heading the one below
  assert.equal(nearOf('这个设备\n小型\n会議のメモです', 2), 'zh-Hans');
  assert.equal(nearOf('这个设备\n## 小型\n会議のメモです', 2), 'ja');
  assert.equal(nearOf('a\nb\n小型', 3), langOfReader());
});

test('text-lang-8: words only Chinese writes, their characters shared by all three', () => {
  for (const word of ['可以加特定', '没有', '如果']) {
    assert.deepEqual(runs(word, 'ja'), [[word, 'zh-Hans']], word);
    assert.deepEqual(runs(word, 'zh-Hant'), [[word, 'zh-Hant']], word);
  }
  assert.deepEqual(runs('具体的な人 知的人間 京都是正 不能', 'ja').map(([, lang]) => lang), ['ja', 'ja', 'ja', 'ja']);
});
