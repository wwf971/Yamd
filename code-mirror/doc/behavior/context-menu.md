# The right-click menu

A right click on a thing of the text (a line, a paragraph, a list element) opens a menu of what may be done with it. How the editor does it: [The right-click menu](../context-menu.md), [A list element as a panel](../../src/builtin/mdx-doc/mdx-doc.md#a-list-element-as-a-panel). The rules hold where the document is edited (the mode edit).

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| context-menu-1 | a list element, at any depth | right-clicks its text, its bullet or its grip | a menu at the pointer; the element with all it holds is shaded; the caret stays where it was, no word gets selected, nothing moves | browser |
| context-menu-2 | `- aaa` with `- bbb` under it | chooses **Turn into an MDX panel** | in its place an MDX panel titled "aaa" holding the list "bbb", the bullet beside it, the other elements as they were; one step of undo brings the list back | node, browser |
| context-menu-3 | an element whose text is more than words (a link, a picture, a formula), or that holds more than a list | the same | nothing is lost: what a title cannot show is the first line of the panel, the rest stands in it as it was | node |
| context-menu-4 | an element with nothing under it | the same | an empty panel with its title, the caret in it | node, browser |
| context-menu-5 | a task | the same | the box and the text stay, the box can still be ticked; what was under it is in a panel under them | node, browser |
| context-menu-6 | an element that is such a panel | right-clicks its bullet or its title, chooses **Turn back into a list element** | the list it was | node, browser |
| context-menu-7 | the menu open | presses Down and Enter; Escape; another place; types; scrolls | the entry is chosen; else the menu closes, the text as it was | browser |
| context-menu-8 | selected text, a picture, a code block or another block with a bar of its own, the document only read, its source; Shift held | right-clicks | the browser's own menu | browser |
| context-menu-9 | a list in an MDX panel | right-clicks an element of it | the menu is that element's, the panel it makes stands in the panel | browser |
| context-menu-10 | a list in a quote | right-clicks an element | the entry is there, not to be chosen, and says why | node |
| context-menu-11 | an empty line, the first of the text too; a paragraph; a heading; a quote; a list element | right-clicks it, chooses **Delete …** | it goes with its lines (a list element with what is under it, the numbers counted again), nothing else with it, no empty line left double; of a paragraph of several lines, the line pressed or all of it; one step of undo | node, browser |
| context-menu-12 | any of these | chooses **Paste** | what the clipboard holds, text or a picture, is put where the menu was opened; where the browser does not allow it, the menu says so and names the keys | browser |
| context-menu-13 | a link, read or edited | right-clicks it | first what is about the link: Go to this link, Copy its address; edited: Change its address…, Remove the link (its words stay); then, after a line, what is offered for the line it stands in | browser |
| context-menu-14 | a menu longer than the room under the pointer | right-clicks near the foot of the window | it is moved up: every entry is in sight | browser |
| context-menu-15 | a menu of a thing open: of a row of a folder (its button, a right click), of an element of a host, the slash menu, **Display** in a bar | the page scrolls | it goes along with its thing, as if it were a part of it, and never changes its side, near the edge of the window too. The menu of a line of text closes (context-menu-7) | browser |

## Where they came from

- context-menu-1 to context-menu-4, context-menu-9: "i want that for a list element, we support right-click menu, and make there be a panel item turning it into an inline mdx panel, with the panel content being its subtree (so the subtree will instead be in the mdx panel). for example, doing this action for list item 'aaa' will make there be a panel with title aaa and tree 'bbb'".
- context-menu-5, context-menu-10: not asked for: a box in a title could not be ticked; a panel in a quote would hold the marks of the quote.
- context-menu-6: not asked for: the way back, when undo is no longer at hand.
- context-menu-7, context-menu-8: not asked for: how menus work; the browser's menu has what a page cannot give. A paragraph had that menu until context-menu-11 was asked for.
- context-menu-11: "in web-note, i find that in this situation, i have no way to directly remove the first empty line. let us make there be a right click menu to delete this line (paragraph)", with a picture of an empty first line above a list. The other things of text have the same entry.
- context-menu-12: not asked for: pasting by the mouse was the browser's menu's, which text no longer opens by a plain right click.
- context-menu-13: "i want that if right click on the link, there are also some menu items related to the link, such as go to that link(very useful in edit mode)" (2026-12-22). A link had the menu of the browser until then (context-menu-8).
- context-menu-14: not asked for: found with context-menu-13, whose menu is long.
- context-menu-15: "the menu of persistent component does not stay relative to the persistent component icon when scrolling. please fix it. and check if other menus have similar problems" (2026-12-31). Those of a folder and the slash menu had it too. Found with it: a menu that went along changed its side where the other had more room, and jumped.
