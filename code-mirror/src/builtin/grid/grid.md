# The grid

Cells in rows and columns, near square: for pictures side by side, with a line of text where one is wanted, a link that is the whole cell, a document that opens from its cell. A picture is drawn as large as fits its cell, whole.

```mdx
<Grid columns={5} rows={6}><li>![a field](asset:curl)</li><li></li><li>words, a **link**, a file</li></Grid>
```

It is written in **one line**, as the [folder](../folder/folder.md) and the [key-value table](../key-value/key-value.md) are, so it stands anywhere a word does, as wide as its cells. Each `<li>` is a cell, one line of Markdown, row by row; an empty one between others is written, those at the end are not. The names are those of a list in HTML: a renderer that knows no Grid still shows what is in it. More things than cells, written by hand, make more rows.

| prop | what it says |
| --- | --- |
| `columns`, `rows` | how many (12 and 60 at most). Set in its bar, not among its properties: a column more or fewer writes the cells anew, so that everything stays in its row and its column |
| `width` | how wide the whole grid is. Not written: **Fit**, as wide as its cells. `"full"`: **Full**, as wide as the text it stands in (it then takes the row, `isWideGet`). A number: **Fixed**, in px. Full and Fixed: its columns share it. Never wider than its row |
| `height` | how high the whole grid is. Not written: **Fit**. A number: **Fixed**, in px, its rows sharing it; what is written in a cell may need more, and is never cut off |
| `cellWidth` | how wide a cell is, in px; 120 unless set. Greyed while the width of the grid decides it |
| `ratio` | the height of a cell for a width of 1 (*Height to width*); 1.1 unless set: a little taller than wide. Greyed while the height of the grid decides it |

`/grid` puts one of three columns and two rows, its first cell open; `/grid 5x6` (Tab or a space after the name) five columns and six rows.

## What a cell holds

| it holds | drawn | pressed |
| --- | --- | --- |
| one picture and nothing else | as large as fits the cell, whole (the size written in its alt text is not used here); a double press opens it large | chosen: a frame around it, the keys act on it |
| one component shown as its icon: a file, unless its label was chosen | its tile fills the cell; in a small one its size gives way first, then its mark | opened: what it is, and Open. A file the host keeps is shown by the host instead where it says so ([Files the host keeps](../../../doc/comp-package.md#files-the-host-keeps): `boxOpen`) |
| **one link and nothing else** (`[words](address)`) | its tile fills the cell: a mark, **the words of the link**, where it leads under them ([A link cell](#a-link-cell)) | followed: the host is told where it leads |
| **one MDX block**, written in one line (`<MdxBlock … />`) | its tile fills the cell: its title, how many lines it holds ([A block cell](#a-block-cell)) | its document opens in a panel floating over the page, typed there |
| **one component that is worked where it stands** (`isLiveInBox`), a host's own included | drawn by the component itself, in the cell: the grid knows nothing of what it is | what the component does |
| anything else that stands in a line | as the document draws it, no wider than the cell (a label ends its name with "…"); more lines than fit make its row taller | typed in, a field over it ([a field of one line](../../../doc/mdx.md#a-field-of-one-line)) |
| nothing, or a picture with no image and no name | a dashed place | typed in; an image pasted goes into the cell |
| a picture with a name and no image: on its way ([in the text at once](../../../doc/file-take.md#in-the-text-at-once)), or one that never came | its preview under a spinning circle; its name, "(no image)" | chosen; an image pasted takes its place |

While the pointer is on a cell its buttons float at its top right: first **what the cell is, in a word**, with the list of what a cell may hold ([The modes of a cell](#the-modes-of-a-cell)); then open large, type in it (one whose thing takes every press), how its thing is shown, the buttons the features of the host offer on its thing ([A button of a feature in a box](../../../doc/mdx.md#a-button-of-a-feature-in-a-box)), the host's menu of a file it keeps ([Files the host keeps](../../../doc/comp-package.md#files-the-host-keeps)), empty the cell.

**A cell is one line of text and holds no blocks**: `- a` typed is a dash and a letter, as it is once the cell is left ([A field of one line](../../../doc/mdx.md#a-field-of-one-line)). What a cell is follows from what it holds, and from nothing else: there is no mode of a cell to set, so a cell is never one thing while it holds another.

<a id="the-modes-of-a-cell"></a>
## The modes of a cell

**A cell says what it is**, in a word at its top right while the pointer is on it: *Empty*, *Text*, *Picture*, *File*, *Folder*, *Link*, *Document*, or the name of the component it holds. A press on the word opens **the list of what a cell may hold**, each by its name with a line on it (`grid-cell-mode.js`):

| mode | an empty cell made one |
| --- | --- |
| **Text** | the cell is typed in |
| **Picture**, **File** | files are chosen in the dialog of the browser (images, for a picture), where the host takes files |
| **Folder** | a folder of the computer is chosen, where the host takes one whole ([Files](#files)) |
| **Link** | the cell is typed in, with what opens the links of the config already typed (the trigger of its slash action `link`, `[[` for one); none: the marks of a link, `[words](https://)` |
| **Document** | an [MDX block](#a-block-cell) is written, in an MDX document that has it |
| what the features of a host add | `featureDefine({ boxModeList: [{ name, label, description, pick?, typeText?, text?, compName?, isOffered? }] })`: a thing only the host has. `typeText` is typed for the person in the cell opened, letter by letter, so a list of the host opens (a slash action of its own); `compName`: a cell that holds that component alone is of this mode. One of a name the list has takes its place, what the editor does for it kept |

- **The mode is read from what the cell holds, never kept beside it**: a cell is never one thing while it holds another.
- **An empty cell is made one of them by choosing it.** A filled cell has its own marked; the others are greyed and say why (*The cell holds a file: empty it first*); **Empty**, the last entry, takes out what it holds.
- A press on an empty cell still types in it, and a picture is pasted into it or dropped on it: choosing a mode is one more way, the one that says what there is.

<a id="a-link-cell"></a>
## A link cell

A cell that holds one link and nothing else is that link: a tile that fills it, as a file's icon does.

```mdx
<Grid columns={3} rows={1}><li>[React docs](https://react.dev)</li><li>[the law](note:w7q3k1x9d2a)</li></Grid>
```

- **It shows the words of the link**: what its author called it there. A host that draws its own links says what stands there ([below](#a-link-of-a-host)): the name of the thing it leads to, or, where this link has words of its own (an alias), those.
- **A press goes there**, in a document that is read and in one that is edited alike: the host is told (`linkOpen`), and an address of the web nobody takes is opened by the browser. Ctrl or Cmd + press: in a new tab.
- **Typed in by its button** (*Type in the cell*, at its top right): the link is words in a line again, typed and given another address as anywhere. With other words beside it, it is a link in a line of text.
- **Made** by typing a link in an empty cell, or by what the host offers there (a search, a slash action of its own).
- **What a host lets a person choose of it** (what a press does, for one) stands among the buttons of the cell: a button of a feature that is a choice among a few ([A button of a feature in a box](../../../doc/mdx.md#a-button-of-a-feature-in-a-box)). The cell says what stands after the address of its link (`link.title`), for the kind that reads it.

**Who draws it is the kind of the link**, not the grid: where a text is read, a link that is alone in a box of its own is drawn as a tile (`core/text-place.js` `boxAloneIs`; the editor's own link: `kind/LinkTile.js`). The grid only knows that the cell is one link (`grid-cell-view.js` `cellLinkGet`) and gives it the whole cell.

<a id="a-link-of-a-host"></a>**A link of a host** (an address the host resolves: a note, a page of its own) is drawn by the kind the host gave the editor, which asks the same question (`boxAloneIs`, exported) and draws its tile with `CompactIcon`: its own mark, and the name it knows.

<a id="a-block-cell"></a>
## A block cell

A cell that holds one [MDX block](../mdx-doc/mdx-doc.md) is a document of its own: headings, lists, code, components, as long as it needs to be.

```mdx
<Grid columns={3} rows={1}><li><MdxBlock title="Meeting 12/19" text={"## Decisions\n\n- ship the **editor**"} /></li></Grid>
```

- **Its tile** fills the cell: its mark, its title, how many lines it holds.
- **A press opens its document in a panel** floating over the page, under the cell; nothing of the grid moves. It is typed there as any document is, and what is typed is written into the cell as it is typed. Its title is typed at the top of the panel. Escape in the document, or a press elsewhere, closes the panel.
- **Only read**: the same tile, the same panel, nothing typed.
- **Made** by `/mdx` typed in an empty cell: the block is there, its panel open, the caret in it. Escape closes the panel, Escape again leaves the cell: what was typed in the document stays (it is no typing of the cell, which Escape takes back).
- Shown as its **label** instead where that is chosen at its top right, as a file.

<a id="a-block-in-a-cell-that-is-one-line"></a>**A grid is one line of text, and a document is many: how both hold.** A fenced block cannot stand in a cell, since the grid is written in one line so that it stands anywhere a word does. So the block is written **as a tag whose text is one prop** ([Written in one line](../mdx-doc/mdx-doc.md#written-in-one-line)): a string of JSON, its line breaks `\n`. The line stays one line whatever the document holds, and whatever is typed in the document stays in that string, as it stays inside a fence: a closing tag, a brace, back ticks are letters of it. The other way, a grid written over many lines with fenced blocks between its tags, was not taken: every rule that keeps a grid whole in its line (its frame, its caret, its drag, the grammar of one line) would have a second form to hold, and a closing tag typed in a cell's document would end the grid.

**The grid draws it itself**, as the component it is, and writes what it changes (`GridComp.jsx` `GridLive`): the other things of a cell are drawn as the text of the cell is, read, and a document typed in its panel would have nowhere to be written. A component says so in its definition (`compDefine({ isLiveInBox })`); the MDX block is the one that does.

<a id="how-a-cell-shows-its-thing"></a>**How its thing is shown** is offered when a cell holds one thing and nothing else (`grid-cell-view.js`): a picture as **Picture** or **File** ([A picture as a file](../file/file.md#a-picture-as-a-file)); a component by its label or its icon, and as what it may be written instead.

| key | typed in | a picture chosen |
| --- | --- | --- |
| Tab, Enter; Shift + Tab | the next cell; the one before | the same; Enter opens it large |
| the arrow keys | in the text, then on to the next cell ([From cell to cell](../../../doc/mdx.md#from-cell-to-cell)) | the next cell that way |
| Backspace, Delete | as in any text | the cell is emptied |
| copy, cut, paste | as in any text; files fill the cell | the Markdown of the picture; pasted: in its place |
| Escape | as it was, the edit left | left |

## Files

An image pasted into a cell, dropped on it or chosen for it is taken as [files given to a document](../../../doc/file-take.md) are: there at once, then written when the host has taken it. Several fill the empty cells after it; where none is left, a row more. What goes where is one function (`grid-options.js` `gridHold.put`), for files and for things dragged.

**A folder of the computer** is given to an empty cell by its mode *Folder*, or dropped on it, where the host takes a folder whole ([A folder given whole](../../../doc/file-take.md#a-folder-given-whole)): it is on its way in the cell at once, and what the host writes for it is the cell, one thing. The grid knows nothing of what a host makes of it.

**A grid is made by itself** for several pictures given to the text at once ([Several pictures at once](../../../doc/file-take.md#several-pictures-at-once)): as many cells as pictures (`grid-model.js` `gridSizeOfCount`).

| file | what it holds |
| --- | --- |
| `grid-model.js` | the cells read, changed, written (pure) |
| `grid-options.js` | its definition without React, `/grid`, what becomes of it when things are dragged |
| `grid-cell-view.js` | what the one thing of a cell is (a picture, a link, a component), and how it may be shown (pure) |
| `grid-cell-mode.js` | the modes of a cell: what an empty one is offered, what a cell is now (pure) |
| `GridComp.jsx`, `grid.css` | the component |

What must hold, rule by rule: [Grids](../../../doc/behavior/grid.md).
