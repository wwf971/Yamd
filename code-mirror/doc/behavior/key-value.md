# Key-value tables

A key-value table is rows of a key and its value written in one line of MDX, `<KeyValue><dt>Status</dt><dd>done</dd></KeyValue>`. How the editor does it: [The key-value table](../../src/builtin/key-value/key-value.md). The rules hold where an MDX document is edited (the mode edit), unless a rule says otherwise.

| id | what holds | checked by |
| --- | --- | --- |
| key-value-1 | drawn as rows of two cells, the keys in one column; Markdown drawn, no tag shown | browser |
| key-value-2 | a press on a cell: a field over it, its text selected; nothing moves; written as it is typed | browser |
| key-value-3 | Enter and Tab go on: key, value, the next key, at the end a new row; Enter on the empty last row leaves | browser |
| key-value-4 | Shift + Tab, Up and Down go between cells; Backspace in an empty one goes back, an empty row goes | browser |
| key-value-5 | the pointer over the table: a row added under the last, a row taken away; nothing moves by pointing | browser |
| key-value-6 | lines pasted into a cell that are rows become rows; one line stays in the cell | browser |
| key-value-7 | /key-value and /kv: in the line, with no line break, the first key open; a Markdown document does not offer it | browser |
| key-value-8 | a cell draws what stands in a line: a label in it opens by a press, the cell is not typed by that | browser |
| key-value-9 | the document only read: the table as it is, nothing offered, nothing typed | browser |
| key-value-10 | an arrow key that can take the caret no further in a cell goes on: Left and Right to the end of the cell before and the start of the one after (key, value, the next key), Up and Down to the cell over it and under it, at the column of the caret; a cell of several rows is gone through row by row first. Past the first and the last cell: out of the table, the caret beside it. With text selected the first press is the selection's. No row is added by an arrow key | browser |

## Where they came from

- key-value-1 to key-value-9: "i would like this kind of special table, called key-value, which can have only two columns. you can design a good default style and smooth and reasonable ui behavior." How it is typed is a design made for that: Enter goes on as one fills in a form, and Enter on an empty last row leaves, as a list is left.
- key-value-10: "for key values, i want to be able to use arrow key to navigate to other cells, if in current cell the caret cannot be moved further top/down/left/right anymore. similar for other tables-like components." The column kept, and leaving the table past its ends, are not asked for: as the caret does in a text.
- key-value-7: "let us support slash autocomplete mechanism, allowing inserting components that do not need have line breaks at source code."
