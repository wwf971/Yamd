# Fonts of Chinese, Japanese and Korean

Each run of such characters is set in the fonts of its own language. How the editor does it: [The fonts of Chinese, Japanese and Korean](../text-lang.md). The rules hold where an MDX document is edited (the mode edit), unless a rule says otherwise.

| id | what holds | checked by |
| --- | --- | --- |
| text-lang-1 | a Japanese word explained in Chinese: each run marked with its language and drawn in one font | node, browser |
| text-lang-2 | kanji alone: the ones only Japan writes (円 図 込) are Japanese, the ones only China writes (电 你 们) Chinese; the ones both write say nothing | node |
| text-lang-3 | a word that says no language takes the one of its line, else of the nearest line that says one (under a heading: what follows it first), else of the document; typed on, the marks follow | node, browser |
| text-lang-4 | a run that holds both kana and characters of China is set in the Chinese fonts, which have both | node |
| text-lang-5 | what an input method composes is not taken from it: composed letter by letter, the text is what was chosen | browser |
| text-lang-6 | names and cells drawn by components too: a label, a table, a key-value table, a folder | browser |
| text-lang-7 | a word composed by an input method is in its font as soon as it is there, with no other key pressed | browser |
| text-lang-8 | words only Chinese writes with characters Japanese has too (可以, 没有, 如果) are Chinese, also in a document that is mostly Japanese | node |
| text-lang-9 | Chinese and Japanese side by side are as heavy as each other, in plain text and in bold: the same characters take as much ink in the font of either, within 12 in 100 | browser |

## Where they came from

- text-lang-1: "i think the font display for mandarin characters is strange, some are bolder", with a picture of `ガジェット 指代小型电子设备`, its 电设备 in a heavier font than the rest.
- text-lang-3 (the nearest line), text-lang-7, text-lang-8: "i still see madarin characeters display to be very unsatisfying. some font appear bolder, while others appear not that bold … this is not the first time i notice this problem", with a picture of two items, `的可见特定列的名单怎么给` and under it `可以加特定` in a thinner font. (The second says no language by its characters and took that of the document as a whole.)
- text-lang-9: "i still find font boldness difference. i mean difference in boldness of stokes. i guess this is a chinese/japanese font collision", with a picture of three items: `备选`, under it `本栖湖(もとすこ) 竜ヶ岳` in thinner strokes, under it `登山路线` (2026-12-23). Each line was in the font of its own language, as text-lang-1 says; the fonts were not of one weight ([One weight](../text-lang.md#one-weight)).
- text-lang-2 to text-lang-6: not asked for: what follows from it.
