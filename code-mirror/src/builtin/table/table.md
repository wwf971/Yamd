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

**The model** (`table-model.js`) is the only writer of a table: `tableModelRead(raw, { width, cols })` gives `{ alignList, rowList, widthList, width, isHeader }` (the header first, where there is one), the changes (`tableCellSet`, `tableRowInsert`, `tableRowRemove`, `tableRowMove`, `tableColInsert`, `tableColRemove`, `tableColMove`, `tableAlignSet`, `tableColWidthSet`, `tableWidthSet`, `tableHeaderSet`) answer a new model, and `tableModelWrite(model)` writes it: a row per line between pipes, the line of alignments under the header, every row as wide as the header; `tablePropsGet(model)` gives its widths, and that it has no header, as the props of its comment. A pipe typed in a cell is written `\|`, a line break as a space: a cell is one line. A table keeps one row (its header, where it has one) and one column; the tools that would take them away are not offered (they say why).

**It owns the blank line under it** (`form.isLineAfterTaken`): Markdown reads the line right under a table as a row of it, so the blank line that ends it is drawn as part of the table, and what is typed after the table goes after that line ([Editing beside a unit](../../../doc/kind.md#editing-beside-a-unit)).

## Widths

GFM has no place for a width, so the widths of a table stand in **a marker comment right over it** ([the marker form](../../../doc/mdx.md)), only where they say something: a table as wide as its text has none, and a renderer that knows nothing of it shows the table.

```markdown
<!--renderComp=Table,width=full,cols=120 auto max240 2fr-->
| Kind | Layer | Says | Why |
```

| how wide a column is | written | |
| --- | --- | --- |
| **Auto** (the default) | `auto` | as wide as its text |
| **Fixed** | `120` | that many px, whatever its text: longer text goes on in the next line |
| **Up to** | `max240` | as wide as its text, that many px at most |
| **Stretch** | `2fr` | the room the other columns leave, shared among the columns that stretch: 2 shares are twice as wide as 1 |

| how wide the table is | `width=` | |
| --- | --- | --- |
| **Fit** (the default) | | as wide as its columns need, no wider than the text it stands in |
| **Full** | `full` | as wide as the text it stands in. Its Auto columns share the room no column stretches into; with Fixed and Up to columns alone, the room stays empty |
| **Fixed** | `640` | that many px, no wider than the text it stands in |

- A column that stretches needs room to take: set in a table that fits, the table becomes full in the same change.
- Columns that need more than there is scroll in the table; the page never does. What scrolls reaches a few px past the table on every side (`.lv-table-scroll`), so that nothing drawn on its edges, and no part of a px, makes a table scroll that has the room.
- **It is drawn as a CSS grid** whose tracks are these widths one for one (`tableTemplateGet`), the cells of every row the cells of the grid. One line is drawn between two cells.
- `cols` names the columns in their order. What is missing, or cannot be read, is Auto; a column moved, put or taken away takes its width along.
- The comment and the table are one thing: selected, dragged, taken away together. It is read only right over its table.

<a id="without-a-header"></a>
## Without a header

**Header** in the bar of the table says whether its first row is a header, marked while it is. GFM has no table without a header, so one without is written with **its first row where GFM has the header**, and the comment over it says so:

```markdown
<!--renderComp=Table,header=none-->
| preorder | root, left, right |
| --- | --- |
| inorder | left, root, right |
```

- A renderer that knows nothing of the comment draws the first row as a header: every word is there.
- Switched off, the header is a row like the others: nothing written is lost. A header nobody wrote in (empty, or *Column 1*, *Column 2* as `/table` writes it) goes, unless it is all the table has. Switched on, the first row is the header.
- A row dragged first, or added above the first, is simply the first row then.

## Arranging it

By the pointer, in every mode of the document's editing (with a cell open, in the grid, or only looked at). Nothing of it takes room, and nothing of it is there where the document is only read (`TableHandles.jsx`).

| on the table | pressed and moved | pressed |
| --- | --- | --- |
| **the handle of a column**: a small bar on its top edge, shown for the column under the pointer (or of the cell typed in) | the column goes where the line shows, its alignment and its width with it | its panel: the width, the alignment, Move, Add, Remove |
| **the handle of a row**: on its left edge | the row goes where the line shows. Where the first row is the header, a row let go above it *becomes the header*, and that is said beside the pointer | its panel: Move, Add, Remove |
| **the right edge of a column** | the column as wide as the pointer says, the width beside it. Auto, Fixed and Stretch become Fixed; Up to keeps its kind, its limit moved | twice: Auto again |
| **the right edge of a table** that is Full or Fixed | the table as wide; let go at the edge of the text, Full | twice: Fit again |

- A line means a change: at its own place none is shown (*stays where it is*). Escape gives a move up. Each is one step of undo.
- **The edge stays under the pointer** also where the other columns share the room: they give way or grow as the column changes, which moves the edge too, so what the column is given is worked out from how far the edge goes.
- **Width** in the bar of the table sets how wide the table is, and sets every column back to Auto.
- The bar stands above the table, open or not: on it, it would cover the handles.

## Edit modes

Two of its own ([Edit modes](../../../doc/mdx.md#edit-modes)), chosen in the bar of the table (**View | Cells | Grid**); it offers no source.

| mode | a press on a cell | keys | written |
| --- | --- | --- | --- |
| **Cells** (default: a press on a cell of the table opens it) | the field of that cell opens: over the cell, as large as it, in its face, its text selected. The field is an editor of the document's own, of one line (`config.ChildrenEdit`, [a field of one line](../../../doc/mdx.md#a-field-of-one-line)): what is typed is drawn as it is typed; styles by their keys (Ctrl or Cmd + B, I, U, E, …) and the style bar; the slash menu offers what stands in a line (`/math`, `/badge`, …), never a block | Tab and Shift + Tab: the next cell and the one before (Tab at the last cell makes a new row); Enter: the cell below (on the last row it closes the field); the arrow keys: in the cell as in any text, and on to the next cell where the caret can go no further ([From cell to cell](../../../doc/mdx.md#from-cell-to-cell)), past the ends out of the table; Escape: the cell as it was when its field opened, and the edit left. An open slash menu keeps its own keys | as it is typed: the table follows the field, the field follows the cell |
| **Grid** | the cell is chosen: outlined, its row and column tinted | | by the tools in the bar: **Row** Add above, Add below, Remove; **Column** Add left, Add right, Remove; **Align** Left, Center, Right (of the column) |

**Opening an edit moves nothing** ([Nothing moves when an edit opens](../../../doc/README.md#nothing-moves-when-an-edit-opens)): the field floats over the cell it edits, the marks of the grid take no room (an inset shadow, a tint), the tools are in the bar, which floats above the table. The table changes size only by what is written into it.

The edit ends by **View**, by Escape in a field, and when the caret is put in the text (a press beside the table puts the caret after it).

## Adding one

```text
/table           Enter: a table of two columns (Column 1, Column 2) and two empty rows,
                 its first cell open to be typed (the cells mode)
/table ␣3x4      Tab (or a space after the name): three columns and four rows; "3 4"
                 and "3 × 4" are read the same. Each also without a header (3x4 no header)
```

On lines of its own; in a list item at its text column, or beside the bullet of an empty item. `/table` is in every config (`slashActionListDefault`): where the table is no component, it writes the table and the caret goes after it.

## Limits

- A cell holds one line: a line break typed or pasted is a space, and nothing that takes lines of its own (a callout, a code block, a table) is offered there.
- The rows of the body follow the header: a row wider than the header loses the cells beyond it when the table is written again.
