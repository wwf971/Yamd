# Single lines

One line of text as a thing of its own, `<SingleLine>buy **milk**</SingleLine>`. How the editor does it: [The single line](../../src/builtin/single-line/single-line.md). The rules hold where an MDX document is edited (the mode edit), unless a rule says otherwise.

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| single-line-1 | one in a document, at the top or beside a bullet | reads it | its text on a row of its own, its Markdown drawn, no tag shown; a mark of a block (`- a`, `# a`) is the words written | node, browser |
| single-line-2 | one | types in it, pastes several lines into it | it is written as it is typed, between its tags; the lines pasted are one line, a space between them: its source never has a line break | node, browser |
| single-line-3 | one | types what is not closed: `<b`, a lone back tick, a brace, its own closing tag | it stays in the line, as typed; nothing after it is taken into it, and it is read back as it was | node, browser |
| single-line-4 | one | types `/` | what is as small as a word is offered (a formula, a label); a grid, a folder, a document of its own, an image, another line are not | node, browser |
| single-line-5 | the caret in one | presses Enter, Escape, Down, Up | out of it: after it, before it (Up). In a line drawn in several rows, Down and Up go through them first | browser |
| single-line-6 | | types `/line`, Enter | one stands there, the caret in it: what is typed next is its text | browser |

## Where they came from

- single-line-1 to single-line-6: "i want to support another kind of item, which is anything whose source is just one line without line breaks. maybe we can create a new component SingleLine, with limited components that can be created inside it using slash autocomplete" (2026-12-31), said of the things of a timeline of a host. The component is the editor's; what a host holds of it is the host's.
