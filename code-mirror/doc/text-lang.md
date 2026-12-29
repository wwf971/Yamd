# The fonts of Chinese, Japanese and Korean

The three languages share most of their characters, each writing them its own way, and a font of one lacks characters of the others. A browser that is not told the language takes a font for each character by itself. In a page whose first such font is Japanese, 指代小型电子设备 gets 指代小型子 from that font and 电设备, which Japanese does not have, from another, heavier one: the word looks half bold.

So each **run** of such characters is marked with its language (`lang`, the class `lv-lang`) and set in the fonts of that language (`core/text-lang.js`, `core/text-lang-draw.js`). Not the document: one line may hold both, `ガジェット 指代小型电子设备`.

| a run that holds | is |
| --- | --- |
| characters only simplified Chinese has (电 设 备 你) | `zh-Hans` |
| characters only traditional Chinese has (裡 嗎 說) | `zh-Hant` |
| kana, or kanji only Japan writes (円 図 込) | `ja` |
| Hangul | `ko` |
| words of Chinese that Japanese never writes (可以, 没有, 如果), all their characters shared | Chinese |
| both kana and characters of China | Chinese: its fonts have kana, the Japanese ones lack the rest |
| nothing that says it (小型) | as the run nearest to it in its line; else as the nearest line that says it (`lineLangNearGet`: up and down, the one above first, under a heading the one below); else what most of the document is; else the language the reader's browser names |

**Why the nearest line, not the document**: a note is often Japanese in one part and Chinese in another. An item `可以加特定` under `…的名单怎么给` is Chinese, whatever the rest of the note is.

The characters a language has alone are worked out from the character sets of the languages (GB 2312, Big5, JIS), which every browser can read: no list is kept.

- **The fonts** are in `LiveEditor.css`, macOS first, then Windows, then Noto, and **as heavy as each other** ([below](#one-weight)). A host gives others on its root element: `--lv-font-ja`, `--lv-font-zh-hans`, `--lv-font-zh-hant`, `--lv-font-ko`. Latin letters are in no run: they keep the host's font.
- **While an input method composes**, the marks stay as they are and only go along with the text: a mark put around what is being composed would take it from the input method. They are read again a moment after it is done (an update of its own: the editor may make none).
- **What a component draws itself** (a name, a plain cell) goes through `langTextOf(text, config.langNear)` (`comp/LangText.js`). A part used by many components (a label, a panel, a field for a name) asks `useLangNear()`. A name is typed in an editor of plain words that marks the same runs (`comp/words-view.js`): a field of the browser has one font for all of them. Both are the language of the place the component stands at (`langNearGet`).
- **A host** sets names of its own in one language with `textLangOf(name)`.

<a id="one-weight"></a>
## One weight

A note holds two of the languages side by side: a line of Chinese, under it a Japanese name. Their fonts are two families, and **two families asked for by their names are not as heavy as each other**: the line of one looks bold beside the other. Two causes, both measured:

- **A family has the weights it has.** Bold text asks for 650. Hiragino Sans has a face for every hundred and answers with W7; PingFang SC ends at Semibold and answers with that. One is a quarter heavier.
- **Regular is not one weight.** Of the fonts of Windows, Microsoft YaHei UI is heavy; Meiryo UI is lighter, its horizontal strokes thin, its kana narrow; Yu Gothic UI is lighter again.

So the Japanese font is **put together face by face** (`@font-face` rules of the family `lv-ja`, each naming fonts of the machine with `local()`), each face the one as heavy as the Chinese font of the same machine at that weight:

| weight asked | macOS, beside PingFang SC | Windows, beside Microsoft YaHei UI |
| --- | --- | --- |
| under 450 (text) | Hiragino Sans W4 | BIZ UDGothic |
| 450 to 549 | Hiragino Sans W5 | BIZ UDGothic (YaHei has no Medium either) |
| 550 and up (bold, headings) | Hiragino Sans W6 | Meiryo Bold |

How thick the strokes of 本山登路湖岳日中文字 are, in thousandths of the size of the letters (the ink over half its outline, drawn 200 px high), and how much of their square the letters fill:

| macOS | regular | bold |
| --- | --- | --- |
| PingFang SC | 73 (27%) | Semibold 105 (37%) |
| Hiragino Sans, taken | W4 77 (29%) | W6 109 (39%) |
| Hiragino Sans, by its name | W4, the same | W7 129 (45%) |

| Windows | regular | bold |
| --- | --- | --- |
| Microsoft YaHei UI | 73 (29%) | 131 (48%) |
| BIZ UDGothic | **73 (28%)** | 100 (37%) |
| Meiryo, Meiryo UI | 67 (25%) | **123 (43%)** |
| Yu Gothic UI | 58 (21%) | 98 (34%) |
| Microsoft JhengHei UI | 53 (19%) | 87 (31%) |
| Malgun Gothic (Hangul) | 69 (21%) | 110 (33%) |

- Where no font of a machine answers a face (Linux, Android: the Noto fonts are named in each face, and are one design in every language), the names after `lv-ja` in the list are taken, as before.
- **Not matched**: traditional Chinese and Korean on Windows. Microsoft JhengHei UI is much lighter than YaHei and has no heavier regular; Malgun Gothic has two weights. Each is right in a note of its own language; beside simplified Chinese they look lighter.
- **To measure again** (a new system font, another machine): draw the same characters large on a canvas in each face (`new FontFace(name, 'local("…")')`), count the ink and its outline. A face is changed only with its numbers.

What must hold, rule by rule: [Fonts](behavior/text-lang.md).
