# The key-value table

A table of two columns, a key and its value, for facts that belong together: the status of a thing, its owner, where it is.

```mdx
<KeyValue><dt>Status</dt><dd>in **progress**</dd><dt>Owner</dt><dd>Tim</dd></KeyValue>
```

It is written in **one line**, so it stands anywhere a word does. `dt` and `dd` are HTML's own names for a term and what is said of it, so another renderer shows its words too. A key and a value are each one line of Markdown. The slash puts one in an MDX document: `/key-value` or `/kv`, its first key typed at once.

It has no header and never another column: that is [the table](../table/table.md).

## Typing in it

A press on a cell opens a field over it ([a field of one line](../../../doc/mdx.md#a-field-of-one-line)); nothing moves, and what is typed is written as it is typed.

| key | |
| --- | --- |
| Enter, Tab | on: from a key to its value, from a value to the next key, at the end to a new row. Enter on an empty last row leaves the table |
| Shift + Tab | back |
| the arrow keys | in the cell as in any text; where the caret can go no further, on to the next cell: Left, Right to the cell before, after; Up, Down to the one over it, under it, at the same column. Past the ends the table is left, the caret beside it ([From cell to cell](../../../doc/mdx.md#from-cell-to-cell)) |
| Ctrl or Cmd + Enter | a new row under this one |
| Backspace in an empty cell | the cell before it; an empty row goes |
| Escape | the cell as it was, the table left |

- **Lines pasted** that are rows become rows: cells of a spreadsheet, or `key: value` on every line.
- **The pointer over a row** shows the dots that drag it and the × that takes it away; on the lower edge, **+** adds one. None of them takes room.
- A row left empty goes when the edit ends; the last one stays.

## Dragging

A row is moved by its dots, in its table or into another ([Dragging things](../../../doc/drag.md)). Dropped in the text or in a folder it is `key: value`. A label, a link or a list item dropped on the table is the value of a new row, its key left to be typed. The whole table is dragged by its name in its bar.

## Files

| file | what it holds |
| --- | --- |
| `key-value-model.js` | its rows read, changed, written; lines pasted as rows (pure) |
| `key-value-options.js` | its definition without React |
| `KeyValueComp.jsx`, `key-value.css` | the component |

What must hold, rule by rule: [Key-value tables](../../../doc/behavior/key-value.md).
