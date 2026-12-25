# Files

Files pasted into a document, dropped on it, or handed over by the host. How the editor does it: [Files given to a document](../file-take.md). The test page keeps them in its memory. The rules hold where an MDX document is edited (the mode edit), unless a rule says otherwise.

| id | what holds | checked by |
| --- | --- | --- |
| file-take-1 | a picture pasted: a box with a spinning circle at once, then the picture, in its place though text was typed meanwhile | browser |
| file-take-2 | other files: their labels at once, then the files, in the order they were given; in Markdown a link | browser |
| file-take-3 | a file dropped on the text goes where the pointer is, not where the caret was | browser |
| file-take-4 | a file dropped on a folder: on its way at its place in the tree, then a thing of it | browser |
| file-take-5 | a file refused says why where it would stand, and nothing is written | browser |
| file-take-6 | text copied with a picture of itself is pasted as text | browser |
| file-take-7 | Add a file… of the test page: the file picked, at the caret; nothing leaves the page | browser |
| file-take-8 | a picture pasted that keeps its name in itself (the Title of its PNG) is given and written under that name, not as `image.png`; a file with a name of its own keeps it | node, browser |
| file-take-9 | files a host hands over while the caret stands before the marks that begin a line (an editor never pressed keeps it at the start of the text, before the bullet of an item): put where the text of the line starts, the item kept whole | browser |
| file-take-10 | several pictures given at once (pasted, dropped on the text, handed over): a grid made for them at the caret, there at once, each on its way in a cell, then the pictures in their order, the caret after the grid; one row up to four, then near a square. None taken: the grid goes again. One picture, a Markdown document, a field of one line, or the config saying `pictureManyMode: 'line'`: one after another at the caret | node, browser |

## Where they came from

- file-take-1, file-take-2, file-take-7: "i want support pasting an image / uploading a file in test server, so i don't need to test in web-note. this makes testing and iterating faster. pasted image/file will never get actually saved to disk."
- file-take-4: not asked for: made with the folder ("drag things into it"): a file is one of the things.
- file-take-3, file-take-5, file-take-6: not asked for: choices made with them.
- file-take-9: found in web-note (2026-12-21): a file added by its button to a note opened by a link, never pressed, stood before the bullet of the first item, and the item was an item no more.
- file-take-10: "when pasting multiple images, i want the default behavior is to create a grid, and putthem into the grid. this multiple image pasting behavior should be a config item, default to creating new grid to accomodate them" (2026-12-23). The size of the grid, and that it goes again when nothing was taken, are choices made with it.
- file-take-8: "i find that when copying the image from a screen capture tool's tab and pasting it to web-note mdx document, i find the image file name is always only image.png, rather than the name in the tab(usually something like 20261219_210900000+09)."
