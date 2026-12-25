# Line breaks in a line

`<br />` (also `<br>`, `<br/>`) in a line is a line break that keeps the text one line: how a line is broken in the cell of a table, or in the text of a [text panel](text-panel.md). How the editor does it: [A line break in a line](../style.md#a-line-break-in-a-line). The rules hold where the document is edited (the mode edit), in Markdown and MDX.

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| line-break-1 | `<br />`, `<br>` or `<br/>` in a line of text | | drawn as a line break: the text after it starts the next line of the screen; the tag never shown | node, browser |
| line-break-2 | the caret right after a line break | presses Left (then Right) | the caret right before it in one press (and back) | browser |
| line-break-3 | the caret right after a line break (right before it) | presses Backspace (Delete) | the line break goes, whole | browser |
| line-break-4 | `<br />` inside code in a line (`` `a<br />b` ``) | | text, shown as it is | node, browser |
| line-break-5 | a field of one line that keeps line breaks (the text of a text panel) | presses Enter, or pastes text with line breaks | `<br />` written for each; the text stays one line, the caret after what was written | node |
| line-break-6 | a field of one line that keeps none (the cell of a table) | pastes text with line breaks | each written as a space | node |

## Where they came from

- line-break-1, line-break-5: asked with the text panel: "we should support using things like \n (i am not sure, decide a good and widely-used grammar) to represent line breaks". `<br />` was chosen as the grammar: it is how GitHub breaks a line in the cell of a table.
- line-break-2, line-break-3: not asked for: as any mark, the tag is never shown and goes whole ([Styles](style.md)).
- line-break-4: not asked for: in code, everything is text.
- line-break-6: the cell of a table as it was: "a pipe or line break typed in a cell keeps the table's shape" (table-16).
