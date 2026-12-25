# Empty lines

Some empty lines are needed in the text and are no line on the page: the one that ends a list or a quote, the one before a `-` right under a paragraph; in a quote such a line is its mark alone (`>`). Typing beside one must not show it, nor hide one the author sees. How the editor does it: [An empty line that is no line on the page](../kind.md#an-empty-line-that-is-no-line-on-the-page). The rules hold where the document is edited (the mode edit).

**A limit**: a quote that stands in a list item. Leaving it (Enter on its empty last line, Backspace there) may still move what is under the list down by a row.

| id | what holds | checked by |
| --- | --- | --- |
| blank-line-1 | an empty bullet under a paragraph typed in, emptied and taken away: the caret and what follows stay on their rows, the text is what it was | node, browser |
| blank-line-2 | the same under an empty line of the author's: it stays; undo takes back what was typed with what was written beside it, redo brings both | node, browser |
| blank-line-3 | whatever is typed, with Enter, Shift + Enter and Backspace, between whatever lines (a paragraph, a list, a task, a quote, a list in a quote, code, a table, a heading, empty lines): every row but the one typed on stays where it was (Enter adds the one row it makes), and the caret never stands on a line that is no line on the page | node |
| blank-line-4 | the first word of a bullet composed by an input method: it arrives whole, and no row moves while it is composed | browser |
| blank-line-5 | in a quote, right under its text: a bullet typed, a second one, both taken away: every row stays, what is typed stays in the quote, the text is what it was | browser |
| blank-line-6 | an empty line goes by its key: the first of the text by Backspace, any by Delete, above a list, a heading, a table, a code block too; its row goes and no other. Backspace held down does not go on to what stands under it | node, browser |
| blank-line-7 | a component made by the slash menu on an empty line (under a title, between paragraphs, right over a list, first or last in the text, in an empty item, in a quote) takes that line: no empty row under it or over it that was not there, the rows around it as they were. A component that stands on lines of its own cannot stand in a quote: it stands between the two quotes the line leaves | node, browser |

## Where they came from

- blank-line-1: "you make one empty line added when deleting an empty list bullet, or adding typing something in it", with three pictures: an empty bullet right under a paragraph; the same with "aaa" typed, an empty line above it; the bullet deleted, an empty line above the caret.
- blank-line-2, blank-line-3: not asked for: the same jump, found while blank-line-1 was mended: an empty line of the author's went when a `-` was typed under it, and what stands under a list jumped up at the first letter of its last item.
- blank-line-6: "i have no way to directly remove the first empty line" (its menu: [context-menu-11](context-menu.md)). Backspace did nothing there, and Delete nothing above a table or a code block.
- blank-line-7: "when creating a folder in one empty line, the empty line is still there below the folder component … it should be more like the folder component is created on that empty line. similar for other components." (The folder wrote a space after it, which took a row of its own under it; a block was written with an empty line after it.)
- blank-line-5: not asked for: the jump of blank-line-1 was there in a quote too, and Backspace on an empty bullet cut the quote in two.
- blank-line-4: not asked for: a word composed by an input method must arrive whole.
