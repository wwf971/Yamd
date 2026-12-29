# MDX blocks

An MDX block is a document of its own inside the document, a fenced block whose info says `doc`: ```` ```mdx doc ````. How the editor does it: [The MDX block](../../src/builtin/mdx-doc/mdx-doc.md). The rules hold where the document is edited (the mode edit), unless a rule says otherwise.

| id | what holds | checked by |
| --- | --- | --- |
| mdx-doc-1 | drawn as a document in a frame: its heading, its list, its title; no fence shown | node, browser |
| mdx-doc-2 | typed where it stands, as any document: Enter makes the next item, styles and the slash menu work; written into the block as it is typed | browser |
| mdx-doc-3 | whatever is typed in it stays in it: a code block, half a tag, its own fence | node, browser |
| mdx-doc-4 | the keys that leave it: Escape and Down past its end go after it, Up past its start before it | browser |
| mdx-doc-5 | /mdx puts one at the caret, the caret in it, in Markdown documents too; in an item it is the item's | browser |
| mdx-doc-6 | in one step it goes whole; a code block of mdx without the word "doc" stays a code block | node, browser |
| mdx-doc-7 | shown as a label: its title in a panel, typed there, the document in it; only read: nothing typed | browser |
| mdx-doc-8 | a file dropped on it goes into it; a label in it is dragged in it | browser |
| mdx-doc-9 | its title is typed where it stands: Enter or leaving it gives it, Escape drops it, nothing moves; only read: no field | browser |
| mdx-doc-10 | beside a bullet it is typed in as anywhere: the caret stays in it at every letter, and a word composed by an input method arrives whole | browser |
| mdx-doc-11 | its title stands on a line of its own with a rule under it from edge to edge; title and text start at the same small distance from the left edge (at most 16 px), no room kept for the grips; the grip of a line stands over the left edge, reached without being lost; a bullet beside the block stands at its first line | browser |
| mdx-doc-12 | shown as an icon: a tile with its mark, its title and how many lines it holds; a press opens the document in the panel of the label, typed there | browser |
| mdx-doc-13 | the caret in it is always seen, one and only one, wherever it is pressed and whatever key it got there by, also after the block was left (Escape, an arrow, a press beside it) and gone into again; the same in a block inside a block | browser |
| mdx-doc-14 | Up and Down in it go from row to row as in any document, the caret seen on each: from before or after a picture to the empty item over it, and back | browser |
| mdx-doc-15 | a press on its title row beside the words of the title: the caret at the start of its text, typed there; also while the caret was in the text around it | browser |

| mdx-doc-16 | written in one line, as a tag (`<MdxBlock title text={"…"} />`): its text is one prop, a string of JSON, read back as it was whatever stands in it (quotes, line breaks, a code block, a closing tag, a brace). Shown as a label in the line, as an icon where it has a box to itself; a press opens its document in a panel, typed there and written into the prop, its line staying one line. `/mdx` in a field of one line makes one; in a document `/mdx` is the fenced block | node, browser |
| mdx-doc-17 | Escape in the document of a panel (a label, an icon; fenced or written in one line) closes the panel | browser |
| mdx-doc-18 | with a title line or without one, by the switch **Title** of its bar. On: a line over its text, typed at once, there also while it is empty. Off: no such line, its words kept (they name it as a label), and there again when it is on. A new one has none; only read, an empty one shows nothing | node, browser |
| mdx-doc-19 | its title pressed: not one letter moves, or changes its font, its width or its row, whatever languages it holds, on one row or on several; the caret stands where it was pressed. The same of every name typed where it stands | browser |

## Where they came from

- mdx-doc-1 to mdx-doc-8: "do we support something like mdx block? which is a inline mdx doc inside the current mdx document note. please ensure this." How it is typed, left and shown is a design made for that: it is the same editor, so everything holds in it that holds around it.
- mdx-doc-13: "i often cannot see the caret after clicking some places in a mdx block … i cannot see caret at all after clicking between some characters in the mdx panel. i can type things out though. sometimes refreshing the page makes things normal at begining, but the problem will soon appear after doing some operaiton on the page." (The editor around a block hides the browser's caret while its own caret stands beside the block, and the rule reached into the block.)
- mdx-doc-14: "if the caret is before an image in a list element in an mdx panel, pressing up arrow does not bring the caret to the empty list element above." (It did, unseen: the same fault.)
- mdx-doc-15: not asked for: found looking for unseen carets. The browser put its selection into the words of the title: no caret was drawn, and what was typed went nowhere.
- mdx-doc-12: "i want that mdx block, can have label / icon display mode too." (The label was there.)
- mdx-doc-16: "i want another mode [of a cell of a grid], which contians one mdx block, when clicking the cell the mdx block will be shown as popup … mdx blocks usually require multiple lines in source code, where as cell grid typically accepts only source code that contain no line breaks. you can do some refactor/redesign if needed" (2026-12-24). The tag is the redesign; that it stands in any line, not only in a cell, follows from it.
- mdx-doc-17: not asked for: with a document in a cell, Escape left the panel open over the grid with the caret gone from it.
- mdx-doc-9: not asked for: made with [context-menu-2](context-menu.md), where the text of a list element becomes the title: it is still typed where it stands.
- mdx-doc-10: not asked for: found with context-menu-2: in a panel beside a bullet, typing stopped after one letter.
- mdx-doc-11: "the mdx block looks bad. first there should be a separate title line, with a solid line below the title. and the left padding is too much, for both title and content. the drag icon can overlap with left edge of the mdx panel or be to the left of it. you don't need to reserve place for showing drag icon." The bullet at its first line is not asked for: seen with it.
- mdx-doc-18: "for mdx panel, i want to support a no title mode. and i want that for timeline component, when creating a mdx panel item, it is by default in no title mode. user can toggle on title if needed" (2026-12-31). That the words are kept while the line is not shown is not asked for: a switch pressed twice changes nothing.
- mdx-doc-19: "i want to avoid jittering for mdx panel title when entering edit mode. i see the characters jitters a little bit", with two pictures of `202612 カジュアル面談`, its kana narrower and its digits wider in the field (2026-12-31). The field was one of the browser, in one font for all.
