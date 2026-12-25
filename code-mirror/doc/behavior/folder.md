# Folders

A folder is a tree of things written in one line of MDX, `<Folder title="Papers"><li>…</li></Folder>`. How the editor does it: [The folder](../../src/builtin/folder/folder.md); what is dragged: [Dragging](drag.md). The rules hold where an MDX document is edited (the mode edit), unless a rule says otherwise.

| id | what holds | checked by |
| --- | --- | --- |
| folder-1 | drawn as a tree: its name, each thing a row, the things of a folder in it a step in; no tag shown | browser |
| folder-2 | a press on a folder folds it and opens it again; the text is not changed | browser |
| folder-3 | a press on a thing types it where it stands, nothing moves, its text clear of the edge of its field, no drag icon in it; a press on a label opens the label | browser |
| folder-4 | Enter: the next thing, typed at once; on an empty one: the edit is left, the empty one gone | browser |
| folder-5 | Tab: into the folder right above it; Shift + Tab: out of its folder; typing goes on | browser |
| folder-6 | a name is typed where it stands: a double press, or from its menu; Enter gives it, Escape keeps the old one | browser |
| folder-7 | the pointer over a row: a button that adds a thing to a folder, one (⋯) that lists what can be done with it, as a right click does; nothing moves | browser |
| folder-8 | /folder: in the line, with no line break; its name typed at once, then its first thing | browser |
| folder-9 | shown as a label: its name and how much it holds in the line; a press opens the tree in a panel, where it is typed | browser |
| folder-10 | the document only read: folders fold and open, nothing is typed, dragged or offered; "Folded at first" holds | browser |
| folder-11 | whatever is typed in a thing stays in it: a closing tag, half a tag, a lone back tick | browser |
| folder-12 | the icon of a thing is pressed and another chosen, found by its words; of a folder from its menu; the one of its kind comes back; it goes along with the thing | node, browser |
| folder-13 | drawn as a file tree: rows of 28 px, an arrow as narrow as it can be, an icon before every name, names right after their icons and under each other at one level; as wide as the row, as a block, beside its bullet | browser |

| folder-14 | several folders side by side in one: added from the menu (**Add a folder beside it**), each folded, named, dragged and taken away on its own; a folder is dragged out beside another, a thing only into one; the last one left is the folder it was | node, browser |
| folder-15 | a press while a thing is typed ends that: on a folder, which folds too, no field left over the text; on another thing, which is not typed by the same press, but by the next | browser |
| folder-16 | a thing that is words alone is turned into a folder of that name, its icon kept; one that holds more says why not; undone in one step | node, browser |
| folder-17 | an arrow key that can take the caret no further in a thing, or in a name being typed, goes on to the row over it or under it, a thing or a name, at the column of the caret (Left: its end; Right: its start); what a folded folder holds is stepped over; past the first and the last row the edit is left, the caret beside the folder | browser |
| folder-18 | shown as icons (Display: Tree, Icons, Label; `view="icons"`): the things of one folder side by side, each an icon with its name under it, a picture its own picture, small; a press on a folder opens it in its place, the way down to it stands over the icons and a press on a folder of it goes back; the arrow before the way folds the icons away; as wide as the row; the text is not changed. The document only read: folders are opened, nothing is typed or offered | node, browser |
| folder-19 | in the icons a press on a thing types it in a field over its name, no tile and nothing under the folder moves; Enter: the next thing, typed at once. A thing that is one label or one picture is opened by a press on its tile. The pointer over a tile, or a right click: the menu of the tree. The folder shown takes a thing by the + of the way, and its name by a double press on it there | browser |
| folder-20 | dragged in the icons: a tile between two others, an upright line between them; onto the middle of a folder, into it; onto a folder of the way, into that one; never a folder into itself; a thing of the text into the folder shown. One step of undo each | node, browser |
| folder-21 | several files given to a folder at once stand in it in the order they were given, on their way and once taken, in the tree and in the icons | node, browser |

## Where they came from

- folder-18: "i think currently there's a folder component. does it support icon view? i want to support it" (2026-12-23). It had the tree and the label. That it shows one folder at a time, with the way down to it over the icons, is a design made for that: what a file manager calls its icon view.
- folder-19, folder-20: not asked for: what the tree does, in the icons. A label and a picture are opened by a press on their tile, since the tile is all there is to press.
- folder-21: found with the icons: two files dropped together stood in the folder the other way round, in the tree too.
- folder-14, folder-13 (the arrow): "i want to support having multiple root folders. and the chevron for expanding/collapsing folder should occupy less horizontal space."
- folder-15: "things look strange if collapsing an item when it is still in edit mode", with two pictures: the field of a thing over the line under the folded folder.
- folder-13 (the width): "i don't know how the width of folder component is decided. i think it should be consistent with other components that occupy the entire horizontal space." It was a fixed width of its own.
- folder-17: asked for key-value tables ("similar for other tables-like components", [key-value-10](key-value.md)), made the same for the rows of a folder.
- folder-16: "i want to be able to turn file item with pure text content into a folder."

- folder-12, folder-13, folder-7 as it is: "the folder items also look ugly. why displaying leaf-items using list bullets? it should be an icon-like thing … the list bullet distance between the item text after it is also too large. please refine the appearance and ui behavior. make look like the compact folder tree in react-comp-misc/mui. and i want to be able to set icons for each item. there should be some default set of icons. we might find ways to support custom icons in the future." The measures, the icons and the menu are those of that tree (its `TreeView`).
- folder-3, the field: seen in the picture with it: the text touched the edge of the field, a drag icon stood over the row.
- folder-1 to folder-11: "i want to support a local folder-like component, which gather things under a folder-tree like thing. it's a pure local component, for organizing resources/things. please design reasonably and beautifully." How it is typed, folded and shown is a design made for that, not asked for word by word: the keys are those of a list (Enter, Tab, Backspace), the buttons stand over the row so that nothing moves.
- folder-8: "let us support slash autocomplete mechanism, allowing inserting components that do not need have line breaks at source code."
- folder-11: not asked for: what is typed in one thing must never change the things beside it.
