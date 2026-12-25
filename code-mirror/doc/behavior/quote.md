# Quotes

A quote is lines written after `>`, drawn with a bar at its left. How the editor does it: [A line typed under a quote or an item](../kind.md#a-line-typed-under-a-quote-or-an-item), [The caret among hidden text](../kind.md#the-caret-among-hidden-text). The rules hold where the document is edited (the mode edit); in its source (the mode source) the text is written as it is typed.

## Drawn

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| quote-1 | a quote | puts the caret in it | it is drawn with a bar at its left, never its `>` marks, also with the caret in it: nothing moves when the caret comes | browser |
| quote-2 | the empty line that ends a quote after its text (the source needs it), also while its last line is still empty | | is no line on the page: what follows stands right under the quote. It shows between two quotes (they stay two) and as the last line of the text | node, browser |

## Typing under a quote

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| quote-3 | the caret on an empty line right under the text of a quote | types text | the text is a paragraph of its own after the quote, never more of it, and stays on the row where it was typed (the source gets an empty line before it) | node, browser |
| quote-4 | the caret on an empty line right under the text of a quote | types `>` | more of the quote | node |
| quote-5 | the caret on the last line of a quote that holds only its mark (`> `, as Enter at the end of a quote leaves it) | presses Enter | the quote ends: the caret on a line of its own right under the quote; what is typed there is not the quote's | node, browser |
| quote-6 | the caret on a line of a quote right under its text | types dashes (`-`, `---`) | a divider in the quote, never a heading underlined by them: the source gets an empty line of the quote (`>`) before the dashes, no line on the page | node |

## Where they came from

The author's words when the rules were made (2026-12-16):

- quote-3, quote-4: "i find a bug. as shown in first/second image, if i type q, it becomes like second image. this is not natural behavior." (A `q` typed on the empty line under a quote became more of the quote, and took the line after it with it.)
- quote-2: "i think the empty line should not visually appear in live editor, although it is necessary at source code level."
- quote-1: not asked for quotes: asked for styles ("i also want to avoid jittering for [], **xxx** when clicking onto them … instead of showing the four asterisks (which causes jittering). similar for other styles", [Styles](style.md)), made the same for the marks of a quote.
- quote-5: not asked for: made with quote-3, so that Enter, Enter and typing at the end of a quote leaves it.
- quote-6: not asked for: made with [divider-2](divider.md) for a quote.
