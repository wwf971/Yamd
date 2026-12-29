# Styles

A style is bold, italic, underline, strikethrough, highlight, code or a link in a line of text, written with marks around the text (`**…**`, `*…*`, `<u>…</u>`, `~~…~~`, `==…==`, `` `…` ``, `[…](address)`); a heading is written with `#` before its line. How the editor does it: [Styles: the bar above the text](../style.md), [The caret among hidden text](../kind.md#the-caret-among-hidden-text). The rules hold where the document is edited (the mode edit); its source shows the marks as written. The keys are Ctrl on Windows and Linux, Cmd on the Mac.

## Drawn

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| style-1 | text is styled or a link | | it is drawn with its style, never with its marks or a link's address; also with the caret beside the marks or inside them, and with a selection over them | browser |
| style-2 | | clicks into styled text, moves the caret through it with the arrow keys, or out of it | nothing moves: not the words, not the lines; the bar that comes and goes takes no room | browser |
| style-3 | a heading | puts the caret on it; types `## ` at the start of a line; types `#` or `#tag` there; presses Backspace at the start of its text | its `#` is never shown; `## ` makes a heading at once, the line where it is; a `#` with nothing after it, not even a space, is not drawn as a heading, so the line does not change size; Backspace makes it a paragraph (with an empty line right above it, style-22) | node, browser |

## The bar

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| style-4 | the caret in styled text, in a link, on a heading, or a style pending; a selection of text | | a bar floats above the text with the styles, its buttons pressed by what the text has (at the end of bold text: Bold); in a link its address, on a heading its level. No bar in plain text with nothing selected | node, browser |
| style-5 | the bar shown | presses a button of a style | the style is given, or taken away; the focus stays in the text | browser |
| style-6 | the caret in a link | changes the address in the field of the bar and presses Enter; empties it and presses Enter; presses Remove | the address written; the link taken away, its text kept; the same | browser |
| style-25 | the caret in a link, or its words selected | looks at the bar; presses Ctrl + B, I, U | the bar has the address and no styles; nothing is styled. A selection from before a link to after it is styled as any | node, browser |
| style-26 | an empty room under the last line | presses in it | the caret on the last line, at the place over the press; past its end, at its end | browser |
| style-7 | the caret on a heading | presses H1, H2, H3 or ¶ on the bar | the heading gets that level; ¶ makes it a paragraph | browser |

## Giving and taking styles

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| style-8 | text selected | presses Ctrl + B (bold), I (italic), U (underline), E (code), Shift + X (strikethrough), Shift + H (highlight) | the selection gets the style; when all of it has it already, the style is taken away | node, browser |
| style-9 | text selected | gives it several styles, then presses the key of one again | the styles stack: each is given and taken away on its own, the others stay, the selection stays on the words | node, browser |
| style-10 | the caret in a word, nothing selected | presses the key of a style | the whole word gets the style, or loses it | browser |
| style-11 | the caret elsewhere (after a space, at the end of a line) | presses the key of a style, then types | what is typed has the style (the bar shows it pressed before); at the end of bold text, Ctrl + B and typing go on plain | browser |
| style-12 | text selected | presses the Link button of the bar, or Ctrl + K | an empty field for the address; nothing is written before Enter; Enter makes the selection a link to it | browser |
| style-13 | a style given or taken away | | the marks written read back as the styles shown: the spaces at the ends of a selection stay outside the marks, a run cut in two gets marks both halves can close, marks nest, a selection over several blocks is styled block by block | node |

## Typing at the edges

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| style-14 | the caret at the end of styled text (at the start of it) | types | what is typed has the style (has not): it is like what is left of it | browser |
| style-15 | the caret at the end of bold text (italic, struck, highlighted) | types a space | no mark shows; the style stays pending (Bold pressed), and the next letter goes on the bold text; the caret moved away instead, the space stays a plain space after it | node, browser |
| style-16 | the caret right after the closing marks of styled text that ends in a sign, as `**2/**` | types `2` | it goes inside: `**2/2**`, all of it bold, no mark shown. Where the marks hold (`**bold**`), typed where it is, plain. A mark that closes the style, typed (the second `*` of `**two**`): the caret after it. The backquote that closes code whose words read as styled text until then (`` `__init__` ``, `` `**kwargs**` ``): where it is typed, all of it code | node, browser |
| style-17 | the caret at the end of bold text | types `/` | the slash menu opens, as it does after plain text | browser |

## The caret and deleting

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| style-18 | a line with styled text | presses Left or Right | the caret moves one letter on the screen each press, over hidden marks in one step, never standing still (at each end of code, one press more: style-27, style-28) | browser |
| style-27 | the caret at the end of code in a line, also where the line ends | presses Right; types; presses Left | the caret right after the code, seen past its edge, with no bar; what is typed there is plain. Left: at its end again, seen inside the edge, where what is typed is code. Up, Down and End put it at the end of the code, inside; Shift + Right selects the next letter | browser |
| style-28 | code in a line, also where the line or the item starts with it | presses Left at its first letter, or Right right before it; presses the mouse inside its edge, or beside it, at either end; types | the start has two places as the end has: inside the edge, before the first letter, where what is typed is code, and before the code, where it is plain; each seen where it is. A press inside the edge lands inside, one beside it outside, at both ends. Up, Down and Home put the caret before the code | browser |
| style-19 | the caret beside the marks of styled text, or a selection taking part of them | presses Backspace or Delete | a letter goes, never a mark on its own: the marks left always close the style | node, browser |
| style-20 | one letter of styled text left | deletes it | its marks go with it: no empty `****` left | node, browser |

## Code

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| style-21 | text in code (`` `…` `` or a code block) | selects it, presses the key of a style, types a space at its end | none of the rules above: marks in code are text and shown, no other style is given there, a space is typed as it is; no bar in a code block | node, browser |
| style-22 | the caret at the start of the text of a heading, an empty line on the page right above it | presses Backspace | the empty line goes, the heading moves up and stays a heading of its level; Backspace again (no empty line above) makes it a paragraph. An empty line that is no line on the page (the one that ends a list) is not one of these | node, browser |
| style-23 | the caret at the start of the text of a heading (not an empty one) | presses Enter | an empty line above it, the heading moved down as it is, still a heading of its level, the caret still at the start of its text. Enter in its text cuts it in two, the part after the caret a paragraph; at its end, a line under it | node, browser |
| style-24 | the caret in styled text or in a link, in an item, a quote or a paragraph | presses Enter | at its end, the new line is plain, the marks closed before it; in the middle, both parts are styled as it was; at its start, it goes down whole. No mark ever shows | node, browser |

## Where they came from

The author's words when the rules were made (2026-12-16):

- style-1, style-2, style-4, style-5: "i also want to avoid jittering for [], **xxx** when clicking onto them. actually, let us support this: let us display a tooltip above or below for toggling of bold style, instead of showing the four asterisks(which causes jittering). similar for other styles."
- style-8, style-9: "if i select some text, i want to be able to use keyboard shortcuts to add/remove styles(yes, i think styles should be able to be stacked right?) for example. ctrl+b would be the default to toggle bold state for selected content, ctrl+u for underline etc."
- style-15: "i set the char bold, and i then typed space, i see the asterisks being shown. this is not correct ui behaivor".
- style-16: "in this situation, if i type 2 again, i go into the second image's malformed state" (bold `2/` in a cell of a table, then `2`: the text was `**2/**2`, its marks shown).
- style-16, the backquote: found with style-27, typing its example by hand: `` `__repr`__ `` was written.
- style-17: found with style-16, when the author asked "i want to have slash autocomplete inside cell too": the menu had not opened at the end of bold text.
- style-22: "if the caret is at beginning of a title as shown in pasted image, pressing [Backspace], which removes previous empty line, will also make the title lose its style" (the author wrote Esc; Backspace is the key that removes a line).
- style-23: "when the caret is at beginning of a title, pressing Enter makes it lose style. avoid this. only when caret is in the middle, should we break it into two parts, with the latter parts lose style (already implemented)".
- style-3, style-7, and links in style-1 and style-6: not asked for: a choice made with style-1 (the `#` of a heading and the address of a link moved the words the same way), told to the author then.
- style-10, style-11, style-12, style-14: not asked for: how a style is given without a selection, chosen with style-4 the way a word processor does it, told to the author then. Typing at the start of bold text gives plain text; a selection and Bold make it bold.
- style-13, style-18 to style-21: not asked for: what keeps the marks hidden and whole (style-1) while the text stays plain Markdown; style-18 to style-20 told to the author then.
- style-24: not asked for: found with the MDX block: Enter at the end of bold text in an item left `- **two` and `- **`, the stars shown.
- style-25: "i don't want a link to be able to have text styles", with a picture of a link half in italics (2026-12-22).
- style-26: "when clicking in area below the last line, i should be able to have caret put onto the last line, based on click position" (2026-12-22). It was put at the end of the text.
- style-27: "when caret is at rightmost of an inline code, i cannot make the caret go outside the inline code by pressing right arrow. it always stay inside the inline code", with a picture of an item that is code alone (2026-12-29). Code alone has the place after it, among the styles: it is drawn with an edge, so inside it and after it are seen apart; bold text is left by its key (style-11). A browser draws both places at the edge, so the editor draws the caret there.
- style-28: "the caret cannot be put at a position that is at beginning of a inline code, but still within the inline code. everything i try to place my caret there, and type something at beginning f the inline code(still inside the inline code) that text gets typed outside the inline code" (2026-12-29). A press at either end goes by the edge: a choice made with it (before, a press right of code at the end of a line landed inside).
