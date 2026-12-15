# TableSeg: Row-Exclusive Markdown Table

`TableSeg` renders one markdown table as the only segment of its Row. The persistent content is the markdown source (`data.text`); the grid is derived on render and re-serialized after every cell or structure edit.

Files:

- `TableSeg.tsx`: the segment component and its trait registration
- `TableSeg.model.ts`: parse / serialize, grid edits, clipboard text, paste line-group parser
- `TableSeg.uiState.ts`: which cell is active (operational ui state, not document data)
- `TableSeg.keyboard.ts`: key behavior inside one cell
- `TableSeg.editResults.ts`: document-level selection delete / clipboard query results
- `TableSeg.history.ts`: text-splice diff handler
- `TableSeg.toolbar.tsx`: row / column / align controls while a cell is active
- `TableSeg.css`

## Data contract

```yaml
seg-example:
  compName: TableSeg
  data:
    text: |-
      | name | amount |
      | :--- | -----: |
      | tea  |     12 |
      | milk |      3 |
  config:
    isEditable: true
```

`data.text` is the only persistent content. It is a GFM-style markdown table: header row, separator row (`---`, `:---`, `---:`, `:---:`), then body rows. `|` at the line edges are structural; `\|` is a pipe inside a cell. An empty source (a table just created via `/table`) renders as a 2-column empty skeleton; the first edit writes the real markdown.

Cell typing and structure operations both go through `updateCompDataByPatch` on `data.text`, so they group into one history node like other text segments. Undo / redo replace `data.text` and the grid re-parses from it.

## Two modes

The table is atomic at document level: logical text length is 1, offset 0 is before the table, offset 1 is after it. Cell editing is component-internal.

- **Cell mode**: one grid cell is active. That cell is `contentEditable`; the caret and any selection live only inside it. The table subtree is marked `data-mobx-seg-selection-internal`, so document selection tracking ignores the cell caret.
- **Root mode**: no cell is active. The table is selected as a whole. Tab indents the row, Backspace deletes the table, shift+arrows extend the document selection across it.

Which cell is active lives in a module-level observable (`TableSeg.uiState.ts`), keyed per doc and comp. It never enters document data or history. Losing logical focus clears it.

## UI behavior

### Entering and leaving cell mode

- click a cell, or arrow / `/table` create focus into the table: enter that cell (first cell from the left or after create; last cell from the right; the column under the caret x from above / below)
- Escape: back to root mode
- ArrowLeft at the first cell start / ArrowRight at the last cell end / ArrowUp on the header / ArrowDown on the last row: leave the table (`segNavigate`)
- Enter on the last row: leave the table downward
- a range selection that covers the table keeps it in root mode (no cell editor)

### Keyboard inside a cell

A cell is a single-line editor. Newlines flatten to spaces. Typing stays native (`onInput` syncs to the store); keys that cross a boundary move the active cell or leave the table.

- Tab / Shift+Tab: next / previous cell in reading order. Tab on the last cell appends a body row. Row indent / outdent stays on Tab in root mode.
- Enter: the cell below; on the last row, leave downward
- Mod+Enter: insert a body row below the current grid row
- Escape: root mode
- ArrowLeft / ArrowRight at the cell edge: previous / next cell, or leave the table
- ArrowUp / ArrowDown: the cell above / below at the same caret x, or leave the table
- shift+arrows: internal cell selection only; they never escape the cell
- Backspace / Delete: store splice of the cell text. On a fully empty table they delete the table (`childDeleteAttempt`)
- Ctrl/Cmd+A: select the cell text
- paste inside a cell inserts plain text (newlines become spaces); it does not go through document paste parsing

### Keyboard in root mode

- arrows: inter-segment navigation
- shift+ArrowLeft / Right: extend the document selection across the table as a whole
- Tab / Shift+Tab: row indent / outdent
- Enter (editable): enter the first cell
- Backspace / Delete (editable): delete the whole table

### Structure toolbar

While a cell is active, a toolbar above the table acts on that cell's row or column: insert row above / below, delete row, insert column left / right, delete column, cycle column alignment (`auto` / left → center → right). The header row cannot be deleted or have a row inserted above it. The last body row and the last column cannot be deleted. Toolbar mousedown is swallowed, so a press never moves the cell caret.

### Structure queries

- `selfSplitQuery`: rejected; a table does not split
- `selfMergeQuery`: rejected in both directions
- `selfDeleteQuery`: accepted when editable (`deleteSelf`)
- `selfIsEmptyQuery`: empty when every cell is blank (including the empty skeleton)

### Copy and paste

- Copy of a covered table is the markdown source (`createClipboardText` / `selfClipboardTextQuery`). A table row serializes as an empty list item plus the table lines one list level deeper (`isCopyAsBlockLines`), without fences.
- Paste: `parsePasteBlockLines` recognizes a line group that starts with `|`, whose second line is a separator, and that continues over following `|` lines. Document paste then creates a `TableSeg` row, the same way a fenced block becomes a `TextBlockSeg` row. See `mobx/doc/comp_delete_copy_cut.md`.

### Exclusive row

The table is row-exclusive (`isRowExclusive`). Create via `/table` is only accepted on an otherwise empty row. Merge, drop, and cross-row selection-delete follow `mobx/doc/comp_seg_exclusive.md`.

### Bullet and drag

The segment reports a bullet position near the top of the table box. The root carries `data-mobx-drag-item-id="segment:<compId>"` and uses the shared drag hook; dropping another segment onto the table row is denied.
