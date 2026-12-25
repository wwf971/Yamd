# A block in the line

A code block or an MDX block shown as a label or an icon is as small as a word, so it stands in the line of the text it is written against; shown in full (a card, plain lines, the whole document) it takes its row. How the editor does it: [A block in the line](../kind.md#a-block-in-the-line). The rules hold where the document is edited (the mode edit); in-line-1 where it is only read too.

"Beside it": right before it or right after it, in its line. A row is a line of the page.

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| in-line-1 | a label or an icon of a code block or an MDX block right against text in the source, no empty line between | | text, label and text are one line, also in an item at any depth, two labels side by side too; with a label the row is as high as one of text. An empty line between in the source: it stands on a row of its own right under the text, the empty line no line on the page. Against a heading, a list, a quote, a table it has a row of its own | node, browser |
| in-line-2 | the caret beside it | types, or composes a word | the text stands in its line, where the caret was; no other row moves. Beside a bullet too | node, browser |
| in-line-3 | the caret right after it | types what would start a block at the start of a line (`- `, `1. `, `# `, `>`, `---`, ` ``` `) | it is text in the line. Right before it, at the start of its row, `- ` makes the row an item, label and all | node, browser |
| in-line-4 | text beside it | takes it away letter by letter | the label stays where it is on the row, beside its bullet in an item; what is typed then stands there again | node |
| in-line-5 | the caret beside it, or in the text after it | presses Enter (Shift + Enter) | what follows goes to a row of its own; on the first row of an item, to the next item, with its number, or an empty box after a task (Shift + Enter: a row of the same item). The arrow keys go past it in one step; the caret beside it is as tall as it | node, browser |
| in-line-6 | the caret at the start of its row, or of the row under it | presses Backspace | the two rows are one; an empty row above goes first; under a list it goes into the item above. Delete at the end of the row above, or of its own, the same | node, browser |
| in-line-7 | the caret right after it (right before it) | presses Backspace (Delete), or the cross of its bar | it goes whole, and what stood beside it is one line | node, browser |
| in-line-8 | an empty row under it or above it | types, or composes a word, there | the row stays a row | node, browser |
| in-line-9 | a block shown in full between two lines of text | chooses Label or Icon from Display | it stays on its row. One that was in a line, shown in full and as a label again, comes back to its line | node, browser |
| in-line-10 | | presses it and moves the pointer | it goes into the line it is let go in, at the caret shown there; on an empty row it has that row. By the grip the whole row goes, the label in it | node, browser |
| in-line-12 | a label selected, or a fenced block from anywhere | copies it and pastes it, anywhere in a line | its lines go where a fence needs them, the text before it and after it stays: a label stands in that line, a block shown in full on rows of its own between | node, browser |
| in-line-13 | the caret right before it, beside a bullet | makes a component of a line there by the slash (`/math`), types it, ends it | the component stands in its line, the block right after it, whole | browser |
| in-line-11 | the panel its label or icon opens, of a code block | | no grip beside the code: it is all the panel holds, and has nowhere to go | browser |

## Where they came from

- in-line-1: "when in label or icon display mode, i think a code block or mdx block should be able to share a line with other content. only in full display mode they occupy the entire line. currently at least for code, i still see it occupies one entire row even if it is in label display mode."
- in-line-11: "in label display mode, we don't need the drag icon to appear in dropdown panel", with a picture of the grip beside the code. An MDX block keeps the grips in its panel: there they move the lines of its document.
- in-line-13: "the code block(label display format) still get broken sometimes if i type and delete some characters before it in the same list element, especially if involves slash or i created another component like inline latex math before it". The formula was written right before the fence, on its line.
- in-line-12: not asked for: found with it. A block pasted into text broke its own fence, and its lines ran on as text.
- in-line-2 to in-line-10: choices made with in-line-1, so that a label is edited as a picture in a line is, and the text stays what Markdown asks for (a fence on lines of its own). In-line-9: nothing around a block moves when only its display is chosen.
