# Dragging

Things dragged into a component that holds things, out of it and inside it. How the editor does it: [Dragging things](../drag.md). A list item or a block dragged between lines is in [Lists](list.md#dragging). The rules hold where an MDX document is edited (the mode edit), unless a rule says otherwise.

| id | what holds | checked by |
| --- | --- | --- |
| drag-1 | a thing of a folder dragged between two others: a line shows where; dropped, it stands there, in one step of undo | node, browser |
| drag-2 | over the middle of a folder: framed, and it goes into it; a folded one opens under a pointer that waits | browser |
| drag-3 | under the last thing of a folder the pointer chooses, by going right or left: in the folder, or after it | browser |
| drag-4 | a folder never goes into itself: said beside the pointer; Escape gives a drag up, nothing changes | node, browser |
| drag-5 | a label of the text dragged into a folder: it goes there, out of its line; its panel does not open | node, browser |
| drag-6 | a thing of a folder dragged into a line of text: a caret shows where; it stands there, apart from the words | node, browser |
| drag-7 | a folder of a folder dragged into the text: a folder of its own; under the last line, on a line of its own | browser |
| drag-8 | a list item dragged by its grip into a folder: a thing of it, with items under it a folder; the list closes up, its numbers counted again | node, browser |
| drag-9 | what takes lines of its own is refused by a folder, the pointer says why; beside the folder it still moves as before | node, browser |
| drag-10 | a row of a key-value table moved by its dots, into another table too; a label dropped on a table is the value of a new row | node, browser |
| drag-11 | a label, a picture moved in the text; a press that does not move still opens a label | node, browser |

## Where they came from

- drag-1 to drag-11: "i want to be able to drag to reorder items, and drag things into it and outside it … please make the mechanism general-purposed, as we might be displaying more components that supports dragging into/outside of it, or dragging inside it." Where a thing goes by the height and the side of the pointer is as in a file tree and as in the lists of this editor.
- drag-9: not asked for: a folder is written in one line, so what takes lines of its own has no place in it; a thing that cannot be done says why.
