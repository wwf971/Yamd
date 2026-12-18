# Lists: anything as an element of an item

An item of a list may hold anything, at any depth, in ordered and unordered lists: text, a code block, a table, a formula, a quote, a component, a whole document, another list. This document says how that is drawn and how a list is edited.

## How Markdown decides what belongs to an item

By columns. The **text column** of an item is where its text starts after the marker (2 for `- `, 3 for `1. `, 4 for `10. `), and a line belongs to the item when it is indented to at least that column.

```text
- parent item
  - text of a nested item<!--renderComp=Image-->
    ```yaml
    src: dog.png
    ```
    the text of the item goes on.
^ ^ ^
| | └ text column of the nested item: every line of what it holds starts here
| └ text column of the parent item
└ marker
```

So a block is an element of an item by standing at its text column, and nothing else is needed in the text. The parser (CommonMark, the same rule in every common renderer) already reads it that way: a code block in an item is a child of that item in the syntax tree, with the item's indentation taken off its lines.

## How an item is drawn

**By depth, not by columns** (`kind/kind-list.js`). The indentation and the marker are in the text and hidden; every line of an item stands at a left edge worked out of how deep the item is.

```text
the text                         drawn
- fruit                          • fruit
  ```js                            ┌──────────────┐   a line of depth 1, its two
  const a = 1;                     │ const a = 1; │   spaces hidden, standing at
  ```                              └──────────────┘   the text of the item
  - apple                          • apple            depth 2: four spaces hidden
```

- The kind of a list item reads the lines of its item (without the lines of the lists inside it, which draw their own), tells each line its depth, hides the indentation up to the text column, and puts a marker widget in place of `- ` or `1. `. What a line has beyond the text column (the indentation inside a code block) stays.
- **Every other kind knows nothing of lists.** A code block marks its lines as code; the lines are also lines of the item, so they stand at the item's edge and the ground of the code starts there. A block widget (a table, a component) is told how deep its place is and moves right by as much.
- **A block right after the marker stands beside the bullet.** `- <Counter />`, `- ```text`, `- <!--renderComp=FileTree-->` with its block: the block is the text of the item, so it is drawn on the row of the bullet. A block after text on the same line (a marker comment ending a line of text) is drawn under that text. Both are one rule: a block that does not start its line is drawn in the line, taking a row of it.
- **Text after a block is still the item's**: it is a line at the text column like any other.
- A numbered marker is drawn as written (`10.`); the box of a task stands where the text starts, after its bullet or number: a task is still an item of its list.
- **The bullet is a dot drawn, not a character**, so its size is the same in every face: `--lv-li-dot-size` (0.4em), and the space between a bullet or a number and the text is `--lv-li-mark-gap` (0.32em), variables of `.lv-root` a host sets.
- **How far a level steps in depends on its list.** An item of a bullet list (or a task) takes `--lv-li-step` (0.96em): its bullet and the gap. An item of an ordered list takes the room of the longest number of its list, so `9.` and `10.` start their text at one column: its digits × `--lv-li-digit` (0.6em) and `--lv-li-num-pad` (0.62em, the dot and the gap). A line is told the levels it is in (`--lv-li-indent`, `kind/kind-util.js` `placeStyleGet`), and the first line of an item the room of its own marker (`--lv-li-own`). The steps are registered lengths (`@property`), worked out where they are set, so a code line, in a smaller face, steps as far as the text above it.

## Writing styles

What the default syntaxes read as an element of an item, and what they do not:

| written | read as |
| --- | --- |
| a block at the item's text column | an element of the item |
| a block at a smaller column | the block leaves the item |
| the marker comment of a component at the start of the item, at the end of a line of text, or on its own line | the mark of the block on the next lines |
| inline code right after a marker comment | a component in the line |
| JSX at the text column, in `.mdx` | a component; one that opens a line ends the paragraph above it, so no blank line is needed |
| text right after a closing fence (`` ```and more ``) | not a closing fence: the code block goes on |

Blank lines are optional. A blank line between the things of an item makes the list loose in Markdown; here it is an empty line of the item.

## Editing

A list is edited as the text it is, by the rules of the text (`list/list-command.js`).

| key | on | does |
| --- | --- | --- |
| Enter | the end of an item | the next item, with the next number |
| Enter | an item with no text, inside another item | the item goes a level out |
| Enter | an item with no text, at the top | the list ends: the caret on a line of its own after a blank line |
| Tab | an item | a level in: under the item above it |
| Shift + Tab | an item | a level out: beside the item holding it |
| Backspace | the start of an item's text | its marker goes; its text becomes text of the item above |
| Backspace | right after the box of a task | the box goes whole: the item is a plain item again |

- **An item moves with everything it holds.** A level in puts the marker at the text column of the item above; a level out, at the marker column of the item holding it. Every line of the item moves by the same number of columns, so the block under it stays its block and the items under it stay its items.
- **A marker that changes its width moves its lines.** `9.` becoming `10.` shifts everything under it one column right.
- **An item is written like the list it joins**: the marker of its new neighbours, and a numbered list is counted again from its first number. A list numbered all the same (`1.` `1.` `1.`) stays so, and a list an item starts by going a level in starts at 1.
- **Why Enter at the top leaves a blank line.** A line right under a list would be read as text of its last item (Markdown lets a paragraph go on without indentation), so the end of a list is a blank line. On the page that blank line is no line: the caret stands right under the list ([A line typed under a quote or an item](kind.md#a-line-typed-under-a-quote-or-an-item)).

**A block put into an item** (by the slash menu, [Slash](slash.md)) is written at the item's text column, every line of it, with no blank line; the text before the caret stays the text of the item and the text after it goes on under the block. Outside a list a block gets a blank line before and after it.

## Writing inside an item

What is typed in an item must be read as the item's, by Markdown's own rules ([above](#how-markdown-decides-what-belongs-to-an-item)): a line is the item's when it stands at its text column, a fenced block ends only at its closing fence, and a table (or a quote) takes the line right under it. The editor writes so (`list/list-content.js`), as react-doc writes the items it edits:

| written | how it stays the item's |
| --- | --- |
| a line of code in a block of an item (Shift + Enter, or Enter on a line but the last) | the new line at the item's text column, or at the indentation of the line when it is deeper: never left of the column, where the line would leave the item and close the fence |
| Enter at the end of the last line of a code block that ends its item | the block is left: the next item ([the code block](../src/builtin/code/code.md#edited)) |
| text typed after a code block (a press beside it, or Right at the end of its last line) | a line of its own under it, at the item's text column: more of the item |
| Backspace right before a block (a table, a component, a code block) right under a list | the block goes into the item right above it: its lines at the item's text column (`listUnitJoinGet`); an item with nothing but its marker takes it as its text, beside the bullet. So a block written under a list is made an element of it |
| `- ` (or `1. `) typed right before a block (the caret on its left) | the `-` goes to a line of its own above the block, then the space makes the block the text of that new item, beside its bullet (`core/unit.js`) |
| Enter right after a table that ends its item | the table ends: the next item (`4.` after `3.`, the numbers after it counted again) |
| Enter right after any other block that ends its item (a component, a formula, a picture, a block marked by a comment) | the next item, under the block (`listUnitEnterGet`); with more of the item after the block, a line of its own under it at the text column |
| Enter right before a block that is the text of an item (beside its bullet) | an empty item above it, the block's item after it (`listUnitEnterBeforeGet`) |
| Enter right after a table with more of its item after it, or of no item | a blank line, then the new line: a line right under a table is a row of it |
| text typed right after a table | right under it on the page; in the source after the blank line the table owns, at the item's text column ([Editing beside a unit](kind.md#editing-beside-a-unit)) |
| Backspace right after a table | the table goes whole |
| text pasted into an item | its lines after the first at the text column, the indentation it brings taken off first, its own relative indentation kept |
| Backspace at the start of a line of an item but its first | the line joined to the one above, the indentation with it; taking the indentation alone would take the line out of the item |
| ` ``` ` typed | a closed block at once ([the code block](../src/builtin/code/code.md#adding-one)): a fence is never left open to swallow the rest of the item |
| a block put by the slash | every line at the text column ([above](#editing)) |

A change the editor makes itself (a level, a block put, a code block's fences) moves whole lines and is written as it is meant (`filter: false`); the frames of things keep what the author types from breaking a block ([The frame of a thing](kind.md#the-frame-of-a-thing)).

## Moving by dragging

A list item, with all it holds, and a block on lines of its own (a code block, a table, a component, a formula on a row) are moved by dragging (`list/block-drag.js`):

- **The grip** shows beside the thing the pointer is over: left of the bullet of an item, left of a block. Pressed and moved, it drags the thing; what is dragged is shaded where it stands, and a line shows where it would go. Escape leaves it where it was.
- **Where it goes** is the place nearest the pointer: between the items of a list, before or after a list, between blocks outside lists (never inside a block drawn as one). **How deep** follows the pointer going right or left: dragged right, it is a child of the item above; left, an item of a list further out. The line starts where its marker would stand.
- **What it becomes**: an item stays an item, of the list it is dropped in (its marker that list's own: a bullet, or the next number, the numbers counted again), or of a new list of its own between blocks. A block dropped in a list becomes an item of it, the block beside the bullet; dropped between blocks outside lists, it stays a block.
- **One change of the text**, one step of undo: the thing taken out (a blank line it would leave double goes with it; a numbered list it leaves keeps its first number), written where it is dropped at the indentation of its place (what it holds keeps its own indentation within it), blank lines put where Markdown needs them, none between items.

## A task

A task is an item whose text starts with a box: `- [ ] buy milk`, `- [x] done`. The box is a box **from the moment it is written**, and never two brackets again (`list/task-input.js`, the kind `taskMarker`):

| typed | becomes |
| --- | --- |
| `[]` (or `[ ]`, `[x]`) at the start of an item's text | `- [ ] ` : the item is a task, the caret after the box |
| `[]` at the start of a line of no list | `- [ ] ` : a task item |
| `[]` anywhere else (`arr[]`), or in code (`` `[]` ``) | text: the backquote before the bracket is not the start of a line's text |

- **A box with no text yet is a task already.** GFM reads `[ ]` as a box only when something follows it; the editor's own task syntax also reads it at the end of its line, so the box is there before its first letter.
- **The caret is never before the box or inside it**: it leads the text of its item. A click toggles it; Backspace right after it takes it away whole, with its space; nothing deletes one bracket of it.
- **A space typed right after the box** is not typed: the box has its space already.
- Enter at the end of a task makes the next task, and Enter on a task with no text leaves the list, as for any item.

## Limits

- A list indented with tabs is drawn by its nodes like any other, but its columns then depend on the tab stops; levels are moved by spaces.
- Tab and Shift + Tab move the item of the caret; a selection over several items moves the item its end is in.
