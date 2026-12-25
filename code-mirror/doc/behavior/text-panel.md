# Text panels

A text panel is a title and a short text, written as an element of MDX in a line: `<TextPanel title="Notes">first **point**<br />a second line</TextPanel>`. It is shown as a label in the line (its title) or expanded (a title line, its text under it). How the editor does it: [Text panels and links](../../src/builtin/label/label.md), [A field of one line](../mdx.md#a-field-of-one-line). The rules hold where an MDX document is edited (the mode edit), unless a rule says otherwise.

## Drawn

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| text-panel-1 | a text panel in a line of text | | its title in a small frame, in the line among the words around it; its tags never shown. With no title: *Untitled* | node, browser |
| text-panel-2 | a text panel with `view="expanded"` | | a frame in the line: its title on a line of its own, its text under it, its line breaks drawn | browser |
| text-panel-3 | a text panel written by hand on lines of its own, its text on lines | | read as a text panel, its lines kept as lines of its text | browser |

## Typing its text

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| text-panel-4 | a label | presses it | its text opens in a panel under the label, under its title line, the caret at its end; nothing on the page moves | browser |
| text-panel-5 | its text open | types | written between its tags as it is typed | browser |
| text-panel-6 | its text open | presses Enter | a line break: `<br />` written, the text going on in the next line; its text stays one line | node, browser |
| text-panel-7 | its text open | types `/` | the slash menu offers only what stands in a line (`/url`, `/panel`, `/math`, …), never a block (`/code`, `/table`, `/callout`) | browser |
| text-panel-8 | its text open in the panel | presses Escape | the panel closes, the caret after the text panel | browser |
| text-panel-9 | an expanded text panel | presses it | a field over its text, as large as it and where it stands; nothing on the page moves; what is typed is written as it is typed | browser |

## Views, the document read, adding one

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| text-panel-10 | the pointer over a text panel | chooses Expanded in Display of its bar (then Label) | `view="expanded"` written into its tag; Label takes the prop away | browser |
| text-panel-11 | the document only read (the mode view) | presses a label | its text opens in the panel, shown, never typed | browser |
| text-panel-12 | an MDX document | types `/panel` and Enter | a text panel at the caret, in the line; a Markdown document does not offer it | node, browser |
| text-panel-13 | a label (a text panel's, a link's, a file's, a picture's) | presses it | its panel reaches from the label to the right edge of the text (its lines without their side room); a label near that edge: the panel starts further left, at least 280 px wide | browser |

## Where they came from

- text-panel-1, text-panel-2, text-panel-4: "i want to have this kind of component, which is a text panel. we should support displaying it as a label-like thing, and the content will be shown as popup when opening it", "it should have a title. if in label display mode, the title will be shown. if in expanded mode, then the title will be shown in a title line", and, asked where the label stands, "Inside a line of text".
- text-panel-5, text-panel-7: "let us support slash autocomplete, and allow inserting components whose source do not have line breaks".
- text-panel-6: "let us use mdx element, but require that inline ones to have content written in one line. we should support using things like \n (i am not sure, decide a good and widely-used grammar) to represent line breaks". `<br />` was chosen: it is how a line is broken in the cell of a table.
- text-panel-3: not asked for: a choice made with text-panel-6 ("require that inline ones" to be one line: one written on lines of its own keeps them).
- text-panel-8, text-panel-9, text-panel-11: not asked for: choices made with text-panel-4, as the icon view of a code block opens and closes ("it's actually similar to code block"), and as an edit opens in place ([Nothing moves when an edit opens](../README.md#nothing-moves-when-an-edit-opens)).
- text-panel-10, text-panel-12: not asked for: how every component with views and a slash name is offered.
- text-panel-13: "i think the dropdown of a label is displayed as being too narrow … let us make extend until near the end of the right edge of main content area." The panels of every label (a link, a file, a picture, the code of a block) took it too.
