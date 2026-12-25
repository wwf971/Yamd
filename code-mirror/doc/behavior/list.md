# Lists

A list is items written with a marker (`-`, `*`, `+`, or a number `1.`), an item holding anything at any depth. How the editor does it: [Lists](../list.md), [Editing beside a unit](../kind.md#editing-beside-a-unit), [A line typed under a quote or an item](../kind.md#a-line-typed-under-a-quote-or-an-item). The rules hold where the document is edited (the mode edit). A block here is anything drawn as one thing on lines of its own: a code block, a table, a component (a callout), a formula on a row.

## Drawn

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| list-1 | an item holds text, a code block, a table, a component, a quote, another list, at any depth | | each is drawn as an element of the item: its left edge where the text of the item starts | node, browser |
| list-2 | a component drawn in a line (a counter) stands in an item | puts the caret on its right | the component is as wide as it draws, not the whole item: the caret stands right after it, never at the end of the row | browser |
| list-3 | items inside items | | each level steps in by the room of a bullet and its gap: 0.96 of the size of the text (60% of the 1.6 it was) | node, browser |
| list-4 | | | the bullet is a round dot, 0.4 of the size of the text, with a small gap (0.32) before the text; it is as large before a code block as before text | node, browser |
| list-5 | a numbered list | | the text of all its items starts at one column, as far as its longest number needs (`9.` and `10.` alike) | node, browser |
| list-6 | an item is a task | | its bullet or its number stays, the box after it | node, browser |

## Tasks

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| list-7 | the caret at the start of the text of an item, or of a line of no list | types `[]` (or `[ ]`, `[x]`) | a box at once (`- [ ] `), the caret after it; anywhere else, and in code, the brackets stay text | node, browser |
| list-8 | the caret right after a box | presses Backspace | the box goes whole, with its space: a plain item again. A box never goes back to brackets: no single bracket of it is deleted | node, browser |
| list-30 | the caret at the start of the text of a task | presses Left (then Right) | the caret before the box, between it and the bullet (and back after it); Delete there takes the box away whole | browser |
| list-31 | the caret right after a box, text after it | presses Enter | the item cut there: the box alone in it (`- [ ]`), the text in the next item, a task of its own, the caret at its start | node, browser |
| list-32 | the caret right before a box | presses Enter (Backspace) | an empty item above, the task where it was, the caret still before its box; numbers counted again (Backspace: the bullet goes, as at the start of any item: at the top, the line is a line of the top, its box still a box, list-34) | node, browser |
| list-33 | the caret in the middle of the text of an item or a quote | presses Enter | the part after the caret on the next line, right after its marker: no space left before it | node, browser |
| list-36 | the caret in an item of a list whose items stand apart (empty lines between them), at the end of its text or after a label (a picture's, a file's) | presses Enter | the new item right under the item, as in any list: no empty line before it (the empty lines already there stay) | node, browser |
| list-34 | a line outside a list starting with `[ ]` or `[x]` (Backspace right before the box of an item of the top makes one) | | drawn as a box, as in a list: a press toggles it, it goes whole. Other renderers show the brackets there: Markdown reads a box only in a list item | node, browser |

## Beside a block in a list

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| list-9 | the caret right after a block that ends its item (a table, a callout or another component, the end of the last line of a code block) | presses Enter | a new empty item under the block: a bullet alone, or the next number, the numbers after it counted again | node, browser |
| list-10 | the caret right after a block with more of its item after it | presses Enter | a line of the item under the block, at the text of the item | node |
| list-11 | the caret right before a block that is the text of an item (beside its bullet) | presses Enter | an empty item above it; the block keeps its own item (numbered: the new item takes the number, the block's item the next) | node |
| list-12 | the caret right before a block right under a list | presses Backspace | the block goes into the item above it, drawn at the text of the item, right under its text: the empty lines between them go (no empty line shows in the item); an item with nothing but its bullet takes the block beside its bullet | node, browser |
| list-13 | the caret right before a block (on its left) of no list | types `-` and a space | the block is the text of a new item, beside its bullet | node, browser |

## Typing under a list

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| list-45 | a list indented by spaces, by tabs, or by both, by two columns or by four | presses Tab (Shift + Tab) on an item, or on several | it goes one level in (out), drawn so, at the first press, and back by the other key; its siblings and what they hold stay as deep as they were. In a list indented with tabs it is written with tabs | node, browser |
| list-25 | the caret in the text of an item, at any depth (at the end of a list too) | presses Shift + Enter | a new line of the same item: the caret drawn at the text column of that item (a nested item: its own), what stood after the caret moved there; the new line shows even while it holds nothing yet | node, browser |
| list-39 | the caret in an item that holds a list of its own, an item above it | presses Tab | a level in, under the item above. As the config says (`listIndentMode`): `item` (the default) moves the item alone, its own items staying where they were, beside it now (in a numbered list it starts their list, the numbers counted on); `subtree` moves it with all it holds. Shift + Tab always moves it with all it holds | node, browser |
| list-40 | a selection over several items (from one into another, at any depth) | presses Tab (Shift + Tab) | every item it reaches goes a level in (out), the selection on them still: one under another stays under it, whatever listIndentMode says. When the first of them cannot go (no item above it to go under, or the top already), none goes | node, browser |
| list-14 | the caret on an empty line right under the text of an item, at the left edge | types text | the text is a paragraph of its own, never more of the item, and stays on the row where it was typed (the source gets an empty line before it). Typed at the text of the item, it is more of the item; `-`, `*`, `+` or a digit make the next item | node, browser |
| list-15 | the empty line that ends a list after its text (the source needs it), also while its last item is still empty | | is no line on the page: what follows stands right under the list, before the first letter of the last item and after it. It shows before another list (two lists stay two) and as the last line of the text | node, browser |
| list-16 | the caret on an empty item, at any place in a list, at any depth | presses Enter | another empty item under it, of the same list: a bullet, the next number (the numbers after it counted again), an empty box for a task. Leaving the list is Backspace's (list-35) | node, browser |
| list-35 | the caret on an empty item (right after its marker) | presses Backspace | the way out of a list: at the top the item goes and the list ends (an empty line before the caret's line only after text, where it is needed, and then no line on the page, also when more items of the list follow; never one after an item with nothing in it, or a code block), the caret on a line of the top right under the list, at its left edge (in the middle of a list, the list cut there); inside another item, a level out; in a quote, a line of the quote. Never a line of the item above | node, browser |
| list-37 | the caret at the start of the line right under a list or a quote (the empty line between them no line on the page) | presses Backspace | the line joins the end of the last line of the list, as it looks: an empty one goes, the caret right at the end of the item's text, where Enter then makes the next item, with its bullet; a line with text joins that text. The caret never stays on the hidden line | node, browser |
| list-38 | the caret right after the bullet of an item of the top with something in it (its text, its box, a block beside the bullet), at any place in the list | presses Backspace | what it holds becomes the top's, where it stood: its bullet gone, its lines out of the item, the caret before it (the list cut there; a numbered list after it keeps its numbers). An item inside another: a level out | node, browser |
| list-46 | the caret on an empty item of the top that only holds a list, however far in that list is written, an item above it | presses Backspace | the bullet goes, its row stays as the one empty line, the caret on it: no row more. What it held is a list of the top | node, browser |
| list-47 | an empty item at any depth (`- `, `1. `), an empty heading (`# `), an empty line of a quote (`> `): nothing but marks drawn in place of its text; an empty field showing what may be typed (a cell of a grid) | puts the caret at its end, in any browser | the caret right where the text of the line starts, as tall as the line: one caret, never above the line | browser |
| list-26 | the caret at the start of the text of an item (no task), at any depth | presses Enter | an empty item above it, drawn with its bullet (or the number, the numbers after counted again), never a bare `-`; the text keeps its own item, the caret before it | node, browser |
| list-22 | the caret at the end of a paragraph right above a list whose first item is an empty `-` (the empty line between them, written so that the `-` makes no heading, is no line on the page) | presses Enter | one new empty line shows between them, the caret on it; the hidden empty line stays hidden | node, browser |

## Dragging

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| list-17 | the pointer over an item or a block | | a grip of six dots (two columns of three) shows left of its bullet, or left of the block: its own, wherever on its rows the pointer is, all the way to the grip | node, browser |
| list-24 | the pointer over a paragraph, a heading or a quote of the top of the text | | a grip shows left of its first line; dragged into a list, it becomes an item there (a heading stays a heading, beside the bullet); between blocks it stays what it is. In an item or a quote, what is dragged is the item or the quote | node, browser |
| list-23 | the grip shown beside an item | changes the text so that the item moves (Enter on the line above pushes it down) | the grip moves with it, left of its bullet; it never stays where the item was | browser |
| list-18 | | drags an item by its grip | a line shows where it would go; let go, the item stands there with all it holds; one step of undo takes it back | node, browser |
| list-19 | an item dragged | moves the pointer right or left | right: a child of the item above the place; left: an item of a list further out, and further left out of every list (list-41) | node, browser |
| list-20 | an item dropped | | in another list it takes that list's marker (a bullet, or the next number) and the numbers are counted again; between blocks it is a list of its own, or, dragged left, no item any more (list-41); a numbered list it leaves keeps its first number | node |
| list-21 | a block dragged (a code block, a table, a component) | | dropped in a list, it is an item of it, the block beside its bullet; dropped between blocks, it stays a block | node |
| list-41 | a thing dragged, whatever stands beside the place: a title, an empty line, a list, the edge of the text | | every edge between two rows is a place, with a line there at every depth the thing can have at it. At the left edge what was an item is an item no more: its text, its folder, its table a block of the top, what it held a list under it. It comes to stand where the line was. In the middle of a list the list is cut there; a paragraph or a block let go between two items is an item (list-21, list-24) | node, browser |
| list-42 | a thing dragged | lets it go where it stands, or beside it where the text would come out the same | nothing changes: no letter of the text, no row. No line is shown there, and *stays where it is* beside the pointer. A line shown always means a change | node, browser |
| list-43 | a thing dragged, with all it holds | lets it go anywhere | it goes whole, to the depth the line showed, and nothing else changes: every other thing keeps its words, what it is and what it is under | node |
| list-44 | a thing dragged | lets it go anywhere | no empty line comes of it, above or under it, where it was or where it goes, but one between two texts that would run together without it. The author's empty lines stay | node |

## Where they came from

The author's words when the rules were made (2026-12-16 to 2026-12-18):

- list-1: "be careful how to deal with content written inside a list element. we need to ensure it get parsed as a content inside a list element."
- list-2: "after creating a counter in a list element, i find that when the caret is to its right, it is at rightmost of the row. the counter seems to be occupying one list element", and "i want that components similar to counter, when in a list element, do not occupy entire list element."
- list-3: "i want the bullet list indent to be smaller. about 60% of current value."
- list-4: "i want the default list bullet to be larger. and the space between the list bullet, and the text to its right to be small", and "somehow the bullet before a code block is smaller."
- list-5: not asked for: a choice made with list-3 (a number needs more room than a bullet, so a numbered list steps in by its longest number).
- list-6: "a checkbox should not make the bullet to its left disappear."
- list-7, list-8: "i think for [], unless typed in `[]`, it should always be displayed as a checkbox, ever since [] gets typed out. from the moment its typed out, it can only be removed as a whole. no longer able to go back to single bracket state."
- list-9: "if the table is in a list item, and is at end, press enter should create a new empty list element with only bullet (or with only the number in case of ordered list)", "if caret is at last line of a code block, Enter (not shift+enter) should make the caret go outside the code block. and if this is a list element, and codeblock is at end of list element, we should create a new list element below", and "when caret is on the right of a callout, pressing enter does not create a new empty list bullet below. check if similar problem exists for other components too."
- list-10, list-11: not asked for: choices made with list-9 (Enter beside a block that does not end its item, or before it).
- list-12: "i have no way to make the Callout to become a list bullet. i think i should be able to do it by putting the caret to its left, and click backspace. similar for other block-level components."
- list-13: "i cannot put my caret to the left of a code block, and then type a '-' and a space to make it become a list element."
- list-14: not asked for items: asked for a quote ([quote-3](quote.md)); an item's text is read by Markdown the same way, so it was made the same.
- list-15: not asked for lists: asked for a quote ([quote-2](quote.md)), made the same for a list.
- list-16: "in this situation, when typing Enter, i should see another empty list element created below. but what i see is two empty lines. even the previous list element get deleted." (It was: the list ended, a choice not asked for.)
- list-26: "if i press Enter, i see the third image. the visual style of previous list bullet is lost." (Enter at the start of an item's text wrote the item above as a bare `-`, which is drawn as text.)
- list-30, list-32: "i should be able to put the caret to the left of the checkbox. and there, if the list element is at root level, pressing backspace should be able to turn the content into a root level thing." Enter there (an empty item above) is not asked for: as at the start of any item.
- list-31: "i find that i cannot use Enter to trigger splitting when caret is at this position. we should also [allow] checkbox to be followed by nothing. a checkbox is just a checkbox. we don't add any special rule."
- list-12 (its empty line): "if you press backspace again to make the code block to belong to (at end of) the previous list item, i find one additional line get added. this line should not exist."
- list-45: "i cannot use shift+tab to outdent the list element, or the three selected list element. i think … the correct ui behavior is to outdent the list element, as well as its subtree(regardless of which indent/ouitdent mode we are in)". (Indentation was counted in characters, a tab as one: an item indented with a tab under one indented with spaces moved by the wrong number of columns, or by none, and Tab wrote spaces before a tab, which changes nothing. The siblings staying as deep: not asked for, found with it in lists indented by four.)
- list-47: "i think now the caret appears at strange position, for example when i delete the last char of a list element to make it empty", then "i used firefox. i can easily reproduce in web-note public link, by typing a dash, a then a space in an empty line." Firefox stands its caret above a line that has no text left to stand it beside: the editor draws that caret itself.
- list-46: "if i press backspace, it becomes the sitaution in second pasteed image. this is a little bit strange, one empty line is added."
- list-38: "i want that in this situation shown in first image, pressing backspace also makes the list element content become root-level", and "in this situation, pressing backspace does not make code block become root-level, but rather makes the caret go to beginning position inside the code block". An item inside another going a level out is not asked for: as list-35.
- list-37: "if i press backspace again, caret will go to end of 'aaaaa', which is correct. but if typing 'Enter' again, the correct behavior is to create new empty list element with list bullet again. but what i see is the caret go to the position shown in image again." (The caret stood on the hidden empty line that ends the list.)
- list-35 (the list going on below): "i see degradation again: when caret is at beginning of an empty list element, pressing backspace inserts another line. i think this don't always happen, but happen under certain conditions." (The condition: more items of the same list after it.)
- list-35 (no empty line after an empty item): "when caret is here, if i press backspace, an additional empty line will be created, and the caret goes to wrong place." (Two empty items, Backspace on the second.)
- list-35: "in this situation, pressing backspace will delete the empty list element, which is good. but i want that it will make the caret go to root level, not creating a new second line of the previous list element."
- list-34: asked whether a line without a bullet that starts with `[ ]` should still show as a checkbox in this editor (other renderers show brackets), the author: "yes".
- list-33: not asked for: found with list-31 (the part after the caret started with a space).
- list-36: "when caret is here (at end of image label at end of a list element), if i press enter, i will get one additional empty line." The list's items stood apart, and the editor's Markdown Enter keeps such a list loose with an empty line before each new item.
- list-40: "in this situation, if pressing tab, i want 'dd' and 'ee' list element to be both indented. currently only 'dd' get indented" (a selection from dd into ee, its item). None going when the first cannot: not asked for, so they keep their shape.
- list-39: "i want that when indenting a list element, there are two modes: its entire subtree also get indented. only itself get indented. this should be fully configurable, and i want to default to latter." Shift + Tab keeping one way: not asked for (the item alone a level out would leave its items two levels under it).
- list-25: "when using shift+enter inside list element, the next line's caret position is not very correct. it's a little bit left to ideal position." In a nested item the new line went to the outer item, and at the end of a list it did not show: found with it.
- list-22: "if the caret is at the position shown in second image, after pressing Enter, i find that one additional empty line will be created" (the end of a paragraph right above a list whose first item was an empty `-`).
- list-23: "the drag icon do not always follow the list bullet. sometimes i can make them stagger vertically, by moving caret above using keyboard, and press enter to push the list bullet down."
- list-24: "i want there be drag handle for title and paragraphs too. dragging inside a list element will create a list element there." Quotes were given one too: not asked for, a block of text like a paragraph.
- list-41: "in this situation, i need to be able to drag the folder component to be under the title (no longer as a list element, but as a root-level block). but i cannot do that. i don't see a indicator line around there when dragging. i think this reflects some systematic bugs in the dragging system." (Places were made between items and between blocks only, and an item could be nothing but an item; so every edge of a row is a place now.)
- list-42, list-44: "in this dragging situation, i expect nothing to change if i release mouse here. but the strange thing is that after releasing mouse, i see another new two empty line created. one below, and one above."
- list-17 (its own, all the way): not asked for: found with list-41. Over the indentation of an item inside another, the grip went to the item around it, so on the way to a grip another thing was taken.
- list-43: not asked for: found with list-41, and what a move must hold anyway. The check drops every thing of fifteen texts at every place and depth.
- list-17 to list-21: "i want to support dragging components around. for example, a list element should be able to dragged to alter location, within the list, into another list, or as a new independent list's root element. similar to other block-level things that are not list element, they should also be dragged into a list, and as a new list element", and "the drag icon only needs to have 6 dots, not 8." How deep an item goes by the pointer's move (list-19), the undo (list-18) and the first number kept (list-20) were not asked for: choices made with the dragging.
