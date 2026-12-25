# The folder

Things gathered as a tree: links, files, pictures, words, and folders again. It is the document's own (no folder of a disk), to keep what belongs together in one place, and things are dragged into it, out of it and inside it.

```mdx
<Folder title="Papers"><li><UrlLink title="Maxwell" url="https://…" /></li><li>read **chapter 5**</li><Folder title="Old"><li>…</li></Folder></Folder>
```

It is written in **one line**, so it stands anywhere a word does: a paragraph, a list item, the cell of a table. Each `<li>` is a thing, one line of Markdown, with the icon it was given (`<li icon="star">`, [below](#icons)); a `<Folder>` in it is a folder of its own, the same when it is taken out. What is put between its tags by hand and is neither is read as a thing, so nothing is lost. The slash puts one in an MDX document: `/folder`, its name typed at once.

**Several folders side by side** stand in one component whose tag has no name:

```mdx
<Folder><Folder title="Papers"><li>…</li></Folder><Folder title="Notes"><li>…</li></Folder></Folder>
```

**Add a folder beside it**, in the menu of a folder, makes a second one; a folder dragged to the upper edge of one at the top, or under the last thing and to the left, goes beside it. When one is left, its name and its icon are the tag's again: what is drawn is the same either way, and the simpler source is written (`folderTopRead`, `folderTopWrite`). Beside the folders of the top stand folders only; a thing dragged there goes into the one under the pointer. (Things written loose at the top by hand stay there, and then others may stand beside them.) Several, shown as a label, are called by their names.

| prop | what it says |
| --- | --- |
| `title` | its name; none: what is in it stands at the top |
| `icon` | the icon it was given ([below](#icons)); also of a folder in it |
| `fold` | it shows its name alone until it is opened (*Folded at first*) |
| `view` | `icons`, `label`; the tree is the default |

## Its views

| view | drawn |
| --- | --- |
| tree (default) | a file tree in a thin frame, in the look of the compact tree of the Material UI kit (`react-comp-misc/mui`, `TreeView`): rows of 28 px, the arrow of a folder (in a place as narrow as the arrow, narrower than the kit's), an outlined icon of 16 px, the name right after it, a level 16 px further in, no lines. It is as wide as the row it stands in, as a block is; after words, on a row of its own. First its own name with how many things it holds. A label in a row reads as a row: its name, the icon of its kind, no frame |
| icons | the things of **one folder at a time**, side by side as a file manager shows them: an icon of 34 px with its name under it, two lines of it at most, in tiles 88 px wide; a picture is its own picture, small. As wide as the row it stands in, as the tree is ([below](#as-icons)) |
| label | its name and its count in the line; a press opens the tree in a panel |

**What is folded** is how the page looks at it, not what the document says: folding writes nothing. It is kept as long as the page is, by the names of the folders, so it stays while things move. So is **the folder shown** by the icons.

<a id="as-icons"></a>
## As icons

```mdx
<Folder title="Papers" view="icons"><li>…</li><Folder title="Old">…</Folder></Folder>
```

The document says the same as for the tree; only `view` differs, chosen under **Display**. What is drawn:

```text
 ⌄ 🗀 Papers › Old › Deep   3                    the way down to the folder shown
 ┌────────┐ ┌────────┐ ┌────────┐
 │   🗋   │ │   🗀   │ │  ▦▦▦   │                its things: an icon, the name under it
 │ a note │ │ Older  │ │ a field│
 └────────┘ └────────┘ └────────┘
```

| pressed | |
| --- | --- |
| a folder | it is opened **in its place**: its things are the ones shown, its name joins the way over them |
| a folder of the way | back to it. The last one is the folder shown: a double press types its name; the pointer over the way shows **+** (a thing in the folder shown) and **⋯** (its menu) |
| the arrow before the way | the icons fold away, and come back; *Folded at first* starts so |
| a thing | typed, in a field over its name, which grows as it is typed; Enter: the next thing, typed at once |
| a thing that is one label (a file, a link, a text panel) or one picture | **opened**, as a press on the label does, the picture large. It is typed from its menu (**Edit**) |
| the pointer over a tile, a right click | **⋯**, the menu of the tree: its icon, type or rename, a thing or a folder in it, a folder beside it, take away |

Where several folders stand side by side at the top ([above](#the-folder)), the way starts at a folder with no name, which shows them all.

**What is typed is shown**: a thing moved a level in or out with Tab, a thing added to a folder from its menu, takes the view along to the folder it stands in.

**Dragged**, a tile goes between two others (an upright line shows where), onto the middle of a folder into it, at its end, onto a folder of the way into that one: the way out of the folder shown. Things of the text and files go into the folder shown the same way.

## Icons

Every thing has an icon: the one it was given, else **the one of its kind**, told by its line (`folder-icon.js`): a link, a picture, a file by what it is (a PDF, a spreadsheet, a film), code, a formula, a page for words; a folder, open or closed.

A press on the icon of a thing opens the set (`comp/IconPicker.jsx`): some sixty icons, found by their words; **The icon of its kind** takes the given one away. A folder is folded by a press on its icon, so its icon is chosen from its menu: **Choose its icon…**. The icon goes along when the thing is moved, also into another folder.

A document keeps the **name** of the icon (`icon="star"`), never a drawing: the names are those of `comp/icon-set.js`. A name nobody knows is kept and drawn as the icon of its kind. That is where icons of one's own will come in: another kind of value in the same place, read by `iconShownGet`.

## Typing in it

A press on a folder folds it or opens it; on a thing, types it, in a field over it ([a field of one line](../../../doc/mdx.md#a-field-of-one-line)); on what a thing shows (a label, a link), opens that.

| key, in a thing | |
| --- | --- |
| Enter | the next thing, typed at once; on an empty one, the edit is left |
| Tab, Shift + Tab | into the folder right above it; out of its folder, after it |
| the arrow keys | in the thing as in any text; where the caret can go no further, on to the row over it, under it, a thing or a name ([From cell to cell](../../../doc/mdx.md#from-cell-to-cell)); past the last one, the edit is left |
| Backspace in an empty one | it goes, the one above is typed |
| Escape | as it was, the edit left |
| a press anywhere else | given, the edit left ([the same for every component](../../../doc/mdx.md#edit-modes)), and nothing else: another thing is typed by the next press. On a folder: it folds too; on a button: what it says |

A name is typed by a double press, or from the menu of its row. The pointer over a row shows, at its end, **+** (a folder: a thing in it) and **⋯**, the menu of what can be done with it: its icon, type or rename, a thing or a folder in it, a folder beside it, take away.

**A thing turned into a folder**: a thing that is words alone becomes a folder of that name, with nothing in it yet, from its menu. One that says more (a link, a style, code) cannot: a name is plain; the menu says so.

 A right click anywhere on the row opens the same menu. A thing left empty goes when the edit ends.

## Dragging

A row pressed and moved is dragged ([Dragging things](../../../doc/drag.md)). Between two rows a line shows; over the middle of a folder, a frame: into it, at its end; a folded one opens after 0.65 s. Under the last thing of a folder the pointer chooses by going right or left: in the folder, or after it.

| dragged into it | becomes |
| --- | --- |
| a label, a picture, a link of a line | a thing |
| a list item, a paragraph, a heading, by its grip | a thing of its text |
| a list item with items under it | a folder of its name, the items in it (a text that is more than words is kept as its first thing) |
| another folder | a folder in it |
| a file of the computer | a file, once the host has taken it ([Files](../../../doc/file-take.md)); several at once stand in the order they were given (`placeAfter`) |
| a code block, a table, a quote | refused, saying why: each takes lines of its own |

Dragged into the text, a thing is what it is written as; a folder is a folder of its own.

## Files

| file | what it holds |
| --- | --- |
| `folder-model.js` | the tree read, changed, written; where a point of the rows, or of the icons, is; the folder the icons show and the way down to it (pure) |
| `folder-icon.js` | the icon of a thing: given, or of its kind (pure) |
| `folder-options.js` | its definition without React: views, properties, what becomes of it when things are dragged |
| `FolderComp.jsx`, `folder.css` | the component |

What must hold, rule by rule: [Folders](../../../doc/behavior/folder.md).
