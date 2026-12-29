# Tables

A table is a GFM table: a header (which it may do without: table-33), the line of its alignments, its rows. It is drawn as a table and edited as a table, by its cells and its tools, never as its text, so it stays a table whatever is typed. How the editor does it: [The table](../../src/builtin/table/table.md), [Editing beside a unit](../kind.md#editing-beside-a-unit), [Edit modes](../mdx.md#edit-modes), [Nothing moves when an edit opens](../README.md#nothing-moves-when-an-edit-opens). The rules hold where the document is edited (the mode edit), with the table as a component (the config of a page, `live-config-full.js`).

## Drawn

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| table-1 | a table is in the text | | it is drawn as a table on a row of its own, never as its pipes and dashes, also with the caret beside it | node, browser |
| table-32 | a table no wider than the text it stands in, of any width, in an item too | edits it, reads it, moves the pointer over it | no scrollbar shows on it. Only columns that need more room than there is scroll, in the table | browser |
| table-33 | a table | presses **Header** in its bar (marked while the first row is the header) | the table has no header: its first row is a row like the others, and nothing written is lost; a header nobody wrote in (empty, or *Column 1*, *Column 2* as a new table has it) goes. Pressed again: its first row is the header. An edit that is open stays open, on the same cell; one step of undo. Written as `header=none` in the comment over the table. `/table` offers a table without one too (`/table 3x4 no header`) | node, browser |

## The caret

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| table-2 | the caret on the right of a table (on its left), also in a list item | | the caret is drawn beside the table and as tall as it, never on the line under it or in the next item | browser |
| table-3 | | presses in the room right of a table (left of it) | the caret on its right (its left) | browser |
| table-4 | the caret at the start of the line under a table (at the end of the line above it) | presses Up (Down) | the caret on the left of the table; again: the line above it (the line under it) | browser |

## Typing beside it

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| table-5 | the caret on the right of a table, also where the table is all the document holds | types text | the text on a new line right under the table, never a cell or a row of it; the source gets an empty line between, which the page does not show | node, browser |
| table-6 | the caret on the left of a table | types text | the text on a line of its own above the table | node |
| table-7 | the caret on the right of a table that ends a list item | presses Enter | a new empty item right under the table, with its bullet or its number only, the numbers after counted again; a table that does not end an item gets a new line under it | node, browser |
| table-8 | the caret on the left of a table | presses Enter | a new line above it; a table beside the bullet of an item gets a new empty item above it | node |
| table-9 | the caret on the left of a table, on a line of its own | types `-` and a space | the table is the text of a new item, beside its bullet | node, browser |

## Deleting and selecting

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| table-10 | the caret on the right of a table | presses Backspace | the table goes, whole, with its lines | node, browser |
| table-11 | the caret on the left of a table right under a list | presses Backspace | the table becomes an element of the item above, at the item's text column, right under its text (no empty line between), the caret still on its left | node, browser |
| table-12 | the caret on the left of a table with no list above it | presses Backspace | nothing is deleted, nothing joins the table: the caret goes above it | browser |
| table-13 | the caret on the left of a table (on its right) | presses Shift + Right (Shift + Left) | the table is selected whole, shown framed, the caret drawn on its other side; Backspace or Delete then takes it away with its lines, leaving no two empty lines in a row | node, browser |
| table-14 | | deletes the line break right before or right after a table | the line break stays: the table never joins the text beside it. A selection over the whole table takes it away | node |

## Always a table

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| table-15 | | points at a table | its bar, above it, offers View, Cells, Grid, Remove, Width and Header, and no Source: its text is never edited as text. Each answers a press: Cells and Grid open those edits, Remove takes the table away | browser |
| table-16 | in the field of a cell | types a pipe, or a line break (typed or pasted) | the pipe stays in the cell (written `\|`), the line break is a space: the table keeps its rows and its columns | node, browser |
| table-17 | in the grid | would take away its only row, or its last column | the tool is greyed and says why; pressed, it does nothing | node, browser |

## Edit modes

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| table-18 | | presses a cell (the mode Cells) | a field opens over the cell, as large as it, its text selected; what is typed is the cell's. Tab and Shift + Tab: the next cell and the one before, Tab at the last cell makes a new row; Enter: the cell below; the arrow keys: table-27; Escape: the cell back as it was when its field opened, and the edit left | browser |
| table-19 | in the mode Grid, chosen in the bar | presses a cell | the cell is chosen, its row and its column marked; the tools of the bar put rows above and below, columns left and right, take them away, and align the column left, center or right | node, browser |
| table-20 | | opens Cells or Grid, goes from cell to cell, changes the mode | nothing moves: the table and everything under it stay where they were | browser |
| table-21 | an edit of a table open, also on a cell of its header | presses View, presses Escape in a field, or presses beside the table | the edit ends, the caret on the right of the table: what is typed then goes on a line of its own under it | browser |

## Cells

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| table-22 | a cell holds Markdown of one line: styles, a formula in the line, a component of the inline layout | | it is drawn as the document draws it, never its marks; so is what is typed in its field, as it is typed | node, browser |
| table-23 | in the field of a cell | types `/` | the slash menu offers only what stands in a line (a formula in the line, components of the inline layout), never a block (a table, a code block, a callout) | node, browser |

## Adding and moving

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| table-24 | | types `/table` and Enter (`/table 3x4`, `/table 3 4`, `/table 3 × 4`) | a table of two columns, Column 1 and Column 2, and two empty rows (of three columns and four rows), its first cell open to be typed | node, browser |
| table-25 | the caret in a list item | puts a table by `/table` | the table is an element of the item: beside the bullet of an empty item, else at the item's text column | browser |
| table-26 | | drags a table by its grip | into a list it is an item of it; between blocks it stays a block | node |
| table-27 | in the field of a cell, the caret where it can go no further | presses an arrow key | Left, Right: the cell before, its end, and the cell after, its start, in reading order; Up, Down: the cell over it and under it, at the column of the caret. Past the first and the last cell the edit is left, the caret beside the table; no row is added | browser |

## Arranging it

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| table-28 | the pointer on a cell: a small handle on the top edge of its column, one on the left edge of its row, taking no room | drags one | the column (the row) is marked, a line shows where it would go, its name beside the pointer; let go, it stands there, the alignment and the width of a column with it. At its own place no line shows and nothing changes; Escape gives it up; one step of undo. A row let go above the header becomes the header, and that is said | node, browser |
| table-29 | the pointer on the right edge of a column | drags it (presses it twice) | the edge follows the pointer, the width beside it, in a table as wide as its columns and in one as wide as the text; let go, it stays exactly there (twice: as wide as its text again). The right edge of a table with a width of its own sets the width of the table | browser |
| table-30 | a table with widths | | they stand in a comment over it, part of the table: never seen, taken away, dragged and joined with it. A table with none set has no comment | node |
| table-31 | | presses the handle of a column (of a row), or Width in the bar | a panel: the column Auto, Fixed, Up to or Stretch, its alignment, Move, Add, Remove; the table Fit, Full or Fixed. Each answers at once, what cannot be done is greyed and says why, the panel keeps its height, and an edit that is open stays open. Where the document is only read, there is none of it | node, browser |

## Where they came from

The author's words when the rules were made (2026-12-16 to 2026-12-18):

- table-32: "for a table, i see horizontal scrollbar appear. it should not appear", with a picture of a table of two columns in an item (2026-12-29). What a column is sized with stood 1 px past the right edge of every table that was edited, and the table scrolled by it; a Mac hides such a scrollbar until it is used, so it was not seen.
- table-33: "i want to support a table not having column header row. please make this congifurable" (2026-12-29). That a header nobody wrote in goes with it was not asked for: a choice made with it.
- table-5: "the ui behavior around a table is also strange. if i type only 4, it get parsed as a table cell", then "under a table, i should be able to type out things normally, instead of having every letter i type out absorbed into the table. you might do something in source editor (such as adding one additional line break). but the live editor behavior must be natural."
- table-2, table-3, table-7, table-10: "i should be able to put the caret at right of table, and at this location press delete it should delete the entire table before the caret. if the table is in a list item, and is at end, press enter should create a new empty list element with only bullet (or with only the number in case of ordered list)", then "i still cannot place my caret next to a table, with almost same height as it. as shown in image, the caret appear in next row's list element".
- table-3, table-11: "when clicking left area of a block-level component, the caret can also appear to its left", and, of a callout to be made an item, "i should be able to do it by putting the caret to its left, and click backspace. similar for other block-level components."
- table-7: "when caret is on the right of a callout, pressing enter does not create a new empty list bullet below. check if similar problem exists for other components too."
- table-28 to table-31: "for table, i want to able to alter column and row order by dragging. please design properly the ui components and ui behavior. i also want to be able to set width of each column. we should support several modes, like 'fix', or 'stretch' or others. please design properly. i also want to be able to use dragging to alter column width. there should also be a table-level width setting, like stretch to width of the note, or only be as wide as columns need, etc." The four widths of a column, the three of a table, the comment, the panels and a row becoming the header are the design made for it.
- table-27: the author on key-value tables: "for key values, i want to be able to use arrow key to navigate to other cells, if in current cell the caret cannot be moved further top/down/left/right anymore. similar for other tables-like components."
- table-25: "be careful how to deal with content written inside a list element. we need to ensure it get parsed as a content inside a list element."
- table-14 to table-16, table-18 to table-20, table-24: "i should be able to create a basic table component using slash", "entering source code mode of a table causes jittering in height again. please somehow emphasize that its important to keep height stability when entering edit mode to avoid code degradation", "make the table component edit behavior also "not that free". such that it always remain a table. … once identified as a component, it can only be edited while still being this component, or removed as a whole. thus editing source code of a table to a state where the source is broken and make it no longer a table is not acceptable", and "make components able to declare multiple edit modes (including a default one)? and the live editor allows choosing edit mode? let us test it on the table component, with one relatively preliminary, one requiring more ui interaction like clicking in button group."
- table-22: "for table cell, we support styles and components that can be written in one line without line breaks."
- table-23: "i want to have slash autocomplete inside cell too. it's just that we limit the options. for example, we only allow things like inline latex math which does not have line break."
- table-9, table-26, said of a code block and of blocks: "i cannot put my caret to the left of a code block, and then type a '-' and a space to make it become a list element", and "similar to other block-level things that are not list element, they should also be dragged into a list, and as a new list element."
- table-4, table-13, said of a divider: "you can do similar design for other components", and "the caret should be at right/left of divider, not somewhere else".
- table-1: not asked for: where the editor started, a table drawn as one.
- table-6, table-8, table-12: not asked for: choices made with table-5, table-7 and table-11, for the other side of a table and where no list is above it.
- table-17: not asked for: a choice made with table-16 (a table without its header or a column is no table).
- table-21: not asked for: a choice made with table-18 and table-19, how an edit is left.
