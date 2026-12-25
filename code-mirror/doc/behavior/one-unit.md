# A document that is one thing

A component may hold a thing (a table, a code block, a block of a component) as a text of its own, and type it in an editor of its own that is held to that one thing. How the editor does it: [A document that is one thing](../one-unit.md). The rules hold in such an editor; the checks run on a component of the test page that holds a thing in its tag (`Held`).

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| one-unit-1 | the editor a component draws its one thing in | does what would make it more than that thing, or none (types beside it, deletes all of it) | it is not made; what is typed in the thing is taken | node |
| one-unit-2 | a held thing | presses beside it, then types | the caret is the one of the document around it, after it; what is typed is of that document, never of what is held | browser |
| one-unit-3 | a held code block of several lines | presses End on its last line, Home on its first, or clicks right of the text of its last line; presses Down on its last line, Up on its first | End, Home and the click stay in its code: the end, the start of that line, and what is typed is of the code. Down and Up leave it: the caret of the document after it, before it (in a line with one under it, over it: that line) | browser |
| one-unit-4 | a held code block | presses Enter at the end of its code | Enter leaves it: the caret of the document after it | browser |

## Where they came from

- one-unit-1, one-unit-2: not asked for as such. A host asked for a thing of a document that is kept elsewhere and shown where it is named (2026-12-24); a held table that took what is typed beside it would no longer be a table, so the editor a holder draws its thing in is held to that thing, and the caret beside it is the document's.
- one-unit-3: not asked for; found walking such a holder (2026-12-25): End on the last line of a held code block threw the caret out of the block, and what was typed next was written into the document. The end of a row is taken by where it is drawn, the closing fence is drawn in the last row, and the place after it counted as beside the thing before the caret was put back to the end of the code ([code-block-7](code-block.md)). Down and Up at its ends leave it as they leave any line of a text: there is no row to go to in what is held.
- one-unit-4: Enter at the end of the last line of code leaves a code block ([code-block-11](code-block.md)); in a document that is nothing but that block, the place it leaves to is the document around it.
