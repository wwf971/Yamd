# Pictures

Rules of a picture, `![alt](src)` drawn as one unit ([the picture](../../src/builtin/picture/picture.md)). The format: [Expected behavior](README.md).

## Its source

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| picture-1 | a picture in the text (in a line, in an item, on a row of its own) | presses **Source** in its bar | its Markdown shows in a field floating under it, the caret in the field; the picture stays where it was, as large as it was, and nothing else moves. Its text never takes the picture's place | node, browser |
| picture-2 | its Markdown open in that field | types | the picture is drawn from what is typed as it is typed (its size, its alignment, its view); while what is typed is no picture (a parenthesis on its way) the last picture it was stays drawn; the text of the document is not changed yet | node, browser |
| picture-3 | its Markdown typed in that field | presses Enter (or leaves the field) / presses Escape | Enter: the text of the picture is what was typed, once; Escape: the text as it was, the picture as it was | node, browser |

## Its bar

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| picture-4 | a picture narrower than its bar | puts the pointer on it | the bar floats above it, on one row, covering none of the picture; over a wider picture it stands over its top left corner | browser |

## On its row

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| picture-5 | a picture as wide as its line, pasted (a space is written after it) | | no empty row under it: its line is as tall as the picture, in a block too. What is typed next stands after it, apart from it by the space | browser |

## With no image

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| picture-6 | the caret in a line | types `/image` and Enter, then pastes an image | a place for an image in the line (a dashed box that says so), the caret after it; the image goes into that place, under its own name, shown there at once; what is typed next goes on after it | browser |
| picture-7 | a place for an image, with a size, an alignment, an alt text | chooses an image with its button, or drops one on it | the image in it, displayed as it said; a file that is no image is refused there, saying why | node, browser |
| picture-8 | a picture | presses **Empty** in its bar | the image is taken out; its place stays, as large and where it was, for another one | node, browser |
| picture-9 | the image of a picture is not found (deleted by whoever kept it) | | its place stays, with its name, and takes another image. Where the document is only read it says so and offers nothing | browser |

## Where they came from

- picture-1 to picture-3: "i want that for image, even if clicking this Source, we should not replace the image with a source url. we should display in a better way that does not cause abrupt change in concept. the image should still be there." Drawing what is typed as it is typed, and Enter/Escape, are those of the field a formula has (not asked for: the same field, the same keys).
- picture-5: not asked for: found with [mdx-doc-14](mdx-doc.md), under a screenshot pasted into a block.
- picture-4: not asked for: found with picture-1, a bar wrapped into rows of its own covered most of a small picture.
- picture-6 to picture-9: "why there is no image component? i want there be an image holder component, that allows image to be empty, or image it holds to be deleted." (`/image` named nothing: a picture could only be pasted.) The holder is the picture itself, `![alt]()`, not a second component: what is said of its size and its place holds with and without an image, and any renderer reads it.
