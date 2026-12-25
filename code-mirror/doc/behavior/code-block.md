# Code blocks

A code block is Markdown's fenced block: a line of three backquotes (or tildes) and its language, the lines of code, and a closing line of backquotes. It is drawn as its lines of code on a ground of their own, its language on a label at the top right. How the editor does it: [The code block](../../src/builtin/code/code.md), [Editing beside a unit](../kind.md#editing-beside-a-unit), [Lists](../list.md#writing-inside-an-item). The rules hold where the document is edited (the mode edit); in its source the text is shown and typed as written. Shown as a label or an icon it stands in the line of the text beside it: [A block in the line](in-line.md).

## Drawn

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| code-block-1 | a closed block with lines | | it is drawn as its lines of code and a label with its language, never its fences, also with the caret in it or beside it | node, browser |
| code-block-2 | a block is the text of a list item, or under it | | it stands beside the bullet (its first line on the bullet's row), as an element of the item; the bullet is as big as the others and where they are; the block starts where the text of the item starts, at any depth | node, browser |

## Made

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| code-block-3 | the caret at the start of an empty line, or of an item's text | types ` ``` ` | a closed block at once, its language field open: what is typed next is its language, Enter goes into its code; the lines after it stay out of it. ` ``` ` typed after text, or in code, is text | node, browser |
| code-block-4 | | types `/code` and Enter (`/code python`: with its language) | a code block at the caret, the caret on its empty line | node, browser |

## The caret

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| code-block-5 | | clicks on the right of a block | the caret stands right after the block, drawn on its right as tall as the block | browser |
| code-block-6 | | clicks on the left of a block | the caret stands right before the block, drawn on its left as tall as the block; beside a bullet, between the bullet and the block | browser |
| code-block-7 | the caret at the end of the last line of code | presses Right | the caret after the block (code-block-5); Left goes back to the end of the code | browser |
| code-block-8 | the caret at the start of the code | presses Left | the caret before the block (code-block-6); Right goes back to the start of the code. Right from the end of the line above: before the block too | browser |
| code-block-9 | the caret above or under a block | presses Up, Down | the caret goes through the lines of code as through lines of text, never onto a fence and never beside the block | browser |
| code-block-25 | | clicks in a line of code, right of its text, and types | the caret is at the end of that line of code, and what is typed is code: on the last line too, where the place after the hidden closing fence is the same place on the screen. A selection that holds only hidden text is a caret ([the caret among hidden text](../kind.md#the-caret-among-hidden-text)) | node, browser |

## Typing

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| code-block-10 | the caret in the code, not at the end of the last line | presses Enter | a new line of code; in a list item at the item's text column (deeper when the line is deeper) | node, browser |
| code-block-11 | the caret at the end of the last line of code | presses Enter | the caret leaves the block: when the block ends its item, a new item under it (numbered next), else an empty line right under the block | node, browser |
| code-block-12 | the caret at the end of the last line of code | presses Shift + Enter | a new line of code | browser |
| code-block-13 | the caret after a block | types text, or presses Enter | the text on a line of its own under the block, still in its item, where the item's text starts; Enter as at the end of the last line (code-block-11) | node, browser |
| code-block-23 | the caret after a block, or before it | pastes text, a picture, a file | it is pasted where a letter typed there would stand | node |
| code-block-24 | a block shown as a label or an icon, its code open in the panel under it | uses the label over the code: Display, its language and title, the cross; presses beside the code, presses an arrow key or Enter at its ends | the label is that of the block of the document: Display shows the view it is in and changes it (as a label or an icon the panel stays open; in full the block takes its lines again), the cross takes the block away. The caret never stands before or after the block in the panel, only in its code; Enter at the end of the code is a new line of code | browser |
| code-block-14 | the caret before a block | types text | the text on a line of its own above the block (beside a bullet: the item's text, the block under it in the item) | node, browser |

## Deleting and selecting

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| code-block-15 | | deletes or types over a fence, presses Backspace at the start of the code or Delete at its end | the fences stay: never typed in, never deleted alone, no line joins them; a selection from the text above into the code takes what it covers and leaves the fence; all the code deleted, the block stays with one empty line | node, browser |
| code-block-16 | the caret after a block | presses Backspace, or clicks the cross on its label | the block goes, whole, with its lines (beside a bullet the item's marker stays) | node, browser |
| code-block-17 | the caret before a block (after it) | presses Shift + Right (Shift + Left) | the block is selected whole, shown framed, the caret drawn on its other side; Backspace or Delete then takes it away with its lines, leaving no two empty lines in a row | node, browser |

## Lists, dragging

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| code-block-18 | the caret before a block | types `-` and a space | the block becomes the text of a new item, beside its bullet | node, browser |
| code-block-19 | a block right under a list, the caret before it | presses Backspace | the block goes into the item above, where the item's text starts, right under its text (no empty line between); into an empty item: beside its bullet | node, browser |
| code-block-20 | | drags a block by its grip | it goes into a list as an item, out of a list, or between blocks; never into its own lines | node |
| code-block-21 | a code block that is an element of an item, however it got there (typed, `/code`, Backspace before it, dragged, made a block of the top and given back) | types in its code, on any line, an empty one too | every line of its code stays at the item's text column, so what is typed is in the code and the block stays whole, in its item | node, browser |
| code-block-22 | a block with empty lines in its code, under the text of an item | takes the text of the item away, then types (or composes) it again | the block is whole all the while: what is drawn is what the same text shows when it is opened anew | node, browser |

## Where they came from

- code-block-25: not asked for; found walking a code block held by a component of a host (2026-12-25). After a press right of the text of the last line of code, about one letter in four typed next was lost. A press reads its place more than once; the end of the code and the place after the hidden closing fence are one place on the screen, the readings sometimes differed, and the selection made of the two held the fence alone: the letter was typed over the fence, which stays.
- code-block-24: "for code in label format, i don't want caret to be able to be in this state in dropdown", with a picture of the caret after the empty block in the panel; and "for a code block using icon view, i cannot manage to turn it to other view. for example, turning it to label view gives this strange thing": Display in the panel was that of the copy of the block the panel edits, which became a label in the panel; the bar of the tile stood under the panel.
- code-block-23: not asked for: found with the labels in a line. A paste right after a code block did nothing.
- code-block-22: "are you sure you deployed?", with a picture of such a block drawn half as text after a word was composed over it. (The parser ended an item with an empty first line at the first empty line in its code, and kept that once the word was there: `syntax/syntax-item.js`.)
- code-block-21: "but i find that the old problem comes back again: in previous situation, if i start typing something inside the code block, the indent is not kept, and hence the rendering is broken. this is definitely a degradation of ui behavior. i remember clearly i tuned this ui behavior before." (The empty line of the code lost its indentation when the block was made a block of the top and given back.)

The author's words when the rules were made (2026-12-16 to 2026-12-18):

- code-block-1, code-block-15, code-block-16: "for the code block, similarly, once it is parsed as a code block, can only be removed by a whole. the three backticks at top and at bottom to be not editable." The fences hidden and the language set on a label: a choice made with it, as for styles: "display a tooltip above or below for toggling of bold style, instead of showing the four asterisks(which causes jittering). similar for other styles."
- code-block-2: "somehow the bullet before a code block is smaller", and "be careful how to deal with content written inside a list element. we need to ensure it get parsed as a content inside a list element."
- code-block-3: not asked for: a choice made with code-block-15 (a fence typed one mark at a time would be an open block for a moment, taking every line after it).
- code-block-4: "i want there be a code block component and inline latex math component, i should be able to create them using slash autocomplete."
- code-block-5, code-block-13: "i want that the caret can be put after a code block, so i can keep typing things on the same list element." The caret as tall as the block, as asked for a table: "i still cannot place my caret next to a table, with almost same height as it". Enter after it: "when caret is on the right of a callout, pressing enter does not create a new empty list bullet below. check if similar problem exists for other components too."
- code-block-6: "i want that when clicking left area of a block-level component, the caret can also appear to its left."
- code-block-7, code-block-8: "i am able to put caret to the left/right of code block now, but i should also be able to go to that state by pressing left arrow when caret is at beginning of code block or by pressing right arrow when caret is at end of code block."
- code-block-9: not asked for: a code block is lines typed where they stand, so Up and Down go through them as through text; the stop beside a thing asked for dividers is for what is drawn in place of its lines.
- code-block-10: "be careful how to deal with content written inside a list element. we need to ensure it get parsed as a content inside a list element."
- code-block-11, code-block-12: "if caret is at last line of a code block, Enter(not shift+enter) should make the caret go outside the code block. and if this is a list element, and codeblock is at end of list element, we should create a new list element below."
- code-block-14: not asked for: a choice made with code-block-13 (what is typed beside a block never goes into its lines).
- code-block-17: asked for dividers, "if pressing shift+right when caret is left of a divider, or pressing shift+left when caret is right of a divider, i should be able to select the divider. you can do similar design for other components."
- code-block-18: "i find that i cannot put my caret to the left of a code block, and then type a '-' and a space to make it become a list element."
- code-block-19: "i have no way to make the Callout to become a list bullet. i think i should be able to do it by putting the caret to its left, and click backspace. similar for other block-level components."
- code-block-20: "i want to support dragging components around … similar to other block-level things that are not list element, they should also be dragged into a list, and as a new list element."
