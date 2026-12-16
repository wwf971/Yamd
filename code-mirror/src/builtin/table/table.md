# The table

A GFM table, drawn as a table and **edited as a table, never as its text**: whatever is typed, it stays a table. It is a component written in its Markdown form (`Table`, `table-comp.js`), in the full config of a page (`live-config-full.js`); a config without it draws tables with the plain kind `table`, whose source opens on a press on a cell.

## Written as

```markdown
| Kind | Layer | Reveal |
| :--- | :---: | ---: |
| heading | block | line |
| **bold** | inline | caret |
```

GFM's table: a header, the line of alignments, the rows of the body. In a list item its lines stand at the item's text column, like every block of an item.

## Its data

| | |
| --- | --- |
| `raw` | the text of the table, from its first pipe to the end of its last row |
| `parsed` | what the form read of the syntax tree: whether each cell is plain text (`rowList[row][column]`: `{ isPlain }`, `null` for an empty cell); a column is counted by the pipes before its cell, so an empty cell keeps its place |

**A cell holds one line of Markdown**: text, styles (`**bold**`, `*italic*`, `<u>`, `~~struck~~`, `==marked==`, `` `code` ``, links), a formula in the line (`$a^2$`), a component of the inline layout (`<Badge text="new" />`, a counter, a key). A cell of plain text is drawn as it is; one that holds Markdown is drawn the way the document draws it (`config.ChildrenRender`: a small document of the cell, read only), components included.

The form (`table-form.js`, `tableForm`) reads the node `Table` and writes `raw` back as it is: the component asks for the text of the whole table, written by the model.

**The model** (`table-model.js`) is the only writer of a table: `tableModelRead(raw)` gives `{ alignList, rowList }` (the header first), the changes (`tableCellSet`, `tableRowInsert`, `tableRowRemove`, `tableColInsert`, `tableColRemove`, `tableAlignSet`) answer a new model, and `tableModelWrite(model)` writes it: a row per line between pipes, the line of alignments under the header, every row as wide as the header. A pipe typed in a cell is written `\|`, a line break as a space: a cell is one line. A table keeps its header and one column; the tools that would take them away are not offered (they say why).

**It owns the blank line under it** (`form.isLineAfterTaken`): Markdown reads the line right under a table as a row of it, so the blank line that ends it is drawn as part of the table, and what is typed after the table goes after that line ([Editing beside a unit](../../../doc/kind.md#editing-beside-a-unit)).

## Edit modes

Two of its own ([Edit modes](../../../doc/mdx.md#edit-modes)), chosen in the bar of the table (**View | Cells | Grid**); it offers no source.

| mode | a press on a cell | keys | written |
| --- | --- | --- | --- |
| **Cells** (default: a press on a cell of the table opens it) | the field of that cell opens: over the cell, as large as it, in its face, its text selected. The field is an editor of the document's own, of one line (`config.ChildrenEdit`, [a field of one line](../../../doc/mdx.md#a-field-of-one-line)): what is typed is drawn as it is typed; styles by their keys (Ctrl or Cmd + B, I, U, E, …) and the style bar; the slash menu offers what stands in a line (`/math`, `/badge`, …), never a block | Tab and Shift + Tab: the next cell and the one before (Tab at the last cell makes a new row); Enter and Down: the cell below (Enter on the last row closes the field); Up: the cell above; Escape: the cell as it was when its field opened, and the edit left. An open slash menu keeps its own keys | as it is typed: the table follows the field, the field follows the cell |
| **Grid** | the cell is chosen: outlined, its row and column tinted | | by the tools in the bar: **Row** Add above, Add below, Remove; **Column** Add left, Add right, Remove; **Align** Left, Center, Right (of the column) |

**Opening an edit moves nothing** ([Nothing moves when an edit opens](../../../doc/README.md#nothing-moves-when-an-edit-opens)): the field floats over the cell it edits, the marks of the grid take no room (an inset shadow, a tint), the tools are in the bar, which floats above the table. The table changes size only by what is written into it.

The edit ends by **View**, by Escape in a field, and when the caret is put in the text (a press beside the table puts the caret after it).

## Adding one

```text
/table           Enter: a table of two columns (Column 1, Column 2) and two empty rows,
                 its first cell open to be typed (the cells mode)
/table ␣3x4      Tab (or a space after the name): three columns and four rows; "3 4"
                 and "3 × 4" are read the same
```

On lines of its own; in a list item at its text column, or beside the bullet of an empty item. `/table` is in every config (`slashActionListDefault`): where the table is no component, it writes the table and the caret goes after it.

## Limits

- A cell holds one line: a line break typed or pasted is a space, and nothing that takes lines of its own (a callout, a code block, a table) is offered there.
- The rows of the body follow the header: a row wider than the header loses the cells beyond it when the table is written again.
