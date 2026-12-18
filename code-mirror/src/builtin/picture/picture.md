# The picture

Markdown's own picture, `![alt](src)`, drawn as **one unit**: the picture in place of its text, in its line or on a row of its own. A press on it never shows its text: the caret goes beside it, and what is done to it is done from a bar over it. Its kind is the editor's (`picture-kind.js`, named `image`: a host's kind of that name replaces it), and it is drawn by a component of the editor (`PictureWidget.js`).

## Written as

```markdown
see ![a vector field](asset:curl) in a line
![a vector field|center|480](asset:curl)
```

| part | what it is |
| --- | --- |
| `alt` | what the picture shows, in words; after it, after `\|`, how it is displayed ([below](#display-options)) |
| `src` | where it lies: a name the host looks up (`assetUrlGet` of the config, which may answer later: [Addresses](../../../doc/comp-package.md#addresses)), or an address |

## Display options

How a picture is displayed is kept in its own Markdown, so a document stays plain text: in its alt text, after `|`, as Obsidian writes a width there. A renderer that knows none of it shows the picture as it is.

| written | displayed |
| --- | --- |
| `![a field](x.png)` | in its line, as large as it is, never wider than its line |
| `![a field\|300](x.png)` | 300 px wide (`300x200`: 300 wide, 200 high) |
| `![a field\|center\|480](x.png)` | on a row of its own, in the middle, 480 px wide |

The words after the first `|`, in any order: an **alignment** (`inline`, `left`, `center`, `right`) and a **size** (a width, or `WIDTHxHEIGHT`). A word that is neither is part of the alt text and is kept where it stands. `pictureAltRead(alt) -> { alt, align, width, height }` and `pictureAltWrite({ alt, align, width, height })` read and write them (`picture-alt.js`); inline and no size write nothing more.

- **Inline** (the default): in the flow of its line, among the text.
- **Left, center, right**: on a row of its own. Chosen in the bar while text stands before or after it on its line, the editor writes a line break before it and after it; in a list item at the item's text column, in a quote with its mark, so it stays the content of the item or the quote. Text typed right after such a picture goes to a line of its own under it, typed right before it to a line of its own above it. Choosing **Inline** again changes its alt text only: the line breaks written before stay, and the picture stands alone on its line, in the flow.
- **A picture that leads its line** (alone on it, or right after a list marker) has its top on the first row: right after a bullet, the bullet stands beside its top, never on an empty row above it.

## Edited

| where | what | does |
| --- | --- | --- |
| on the left half of it | a press | the caret right before it, drawn as tall as the picture |
| on the right half of it | a press | the caret right after it, as tall as the picture |
| beside it | Left, Right | step over it as one |
| right after it | Backspace | it goes, whole (Ctrl+Z brings it back) |
| right before it | Delete | it goes, whole |
| on it | a double press | Open |

The caret beside a picture is drawn by the editor (`core/unit.js`, a unit in a line: the widget says `isUnitInline`, its element `data-unit-inline`, the box of what it draws `data-unit-box`), as the caret beside a table: the browser's own caret would be as tall as the text.

### The bar

While the pointer is on it, a bar floats over its top left corner. It takes no room: nothing moves when it shows.

| button | in | does |
| --- | --- | --- |
| **Open** | every mode | the picture large, in a window over the page; Escape, a press outside it, or its × closes it |
| **Inline · Left · Center · Right** | edit | its alignment: one switch, the one it has marked |
| **S · M · L · Original** | edit | its size: 240, 480, 720 px wide, or as large as it is. Another size written in its text (`\|300`) marks none of them |
| **Source** | edit | its Markdown, in the room the picture took ([The source of a unit](../../../doc/kind.md#the-source-of-a-unit)); Escape, or the caret leaving it, draws it again |
| **×** | edit | its text taken away, after a question: by default a small panel of the editor's (Remove, or Keep it; Escape keeps it). A host that asks in its own dialog gives `pictureRemoveConfirm({ src, alt }) -> Promise<boolean>` in the config; true takes it away |

Taken away by its bar, a picture alone on a line that is no list item takes its line with it; one between two spaces takes one of them; one in a list item leaves the item.

## A picture on its way

A host that uploads a pasted or dropped file shows the picture at once, before it knows what to write. Nothing is written to the text meanwhile: a box stands at a position of the editor, mapped through every change, and the text of the picture is written there when the upload ends (`picture-upload.js`).

```js
import { pictureUploadBegin, pictureUploadEnd, pictureUploadFail } from '…/code-mirror/src/index.js';

async function filePaste(view, file) {
  const previewUrl = URL.createObjectURL(file);
  // at the caret (a selection replaced, as typing would): a box as large as the picture will be,
  // a spinning circle over the preview
  const id = pictureUploadBegin(view, { previewUrl, name: file.name });
  try {
    const asset = await upload(file);                            // the host's own
    pictureUploadEnd(view, id, `![${file.name}](asset:${asset.id})`);
  } catch (error) {
    pictureUploadFail(view, id, `Not uploaded: ${error.message}`); // says so a few seconds, then goes
  } finally {
    setTimeout(() => URL.revokeObjectURL(previewUrl), 10000);
  }
}
```

| function | does |
| --- | --- |
| `pictureUploadBegin(view, { previewUrl?, width?, height?, name? }) -> id` | the box at the caret. With `previewUrl` it shows the preview, dimmed, at the size the picture will have (its own size, no wider than its line), so nothing jumps when the picture comes; without it a box of `width` x `height` (240 x 160 when not given) |
| `pictureUploadEnd(view, id, text)` | `text` written where the box stands, in one change (`input.paste`: undone as a paste), the box gone. The caret right after the box goes after the picture |
| `pictureUploadFail(view, id, message)` | the box says `message` a few seconds, then goes |

- **What is typed meanwhile** goes after the box: the box stands before its position, and the picture is written before what was typed.
- **Several at once** are as many boxes, each ended on its own.
- A box is no text: saving the text while a picture is on its way saves no trace of it.

## Limits

- A picture inside a link (`[![a](x)](y)`) is given no line breaks by Left, Center and Right: they would break the link.
- The bar of a small picture is wider than the picture and reaches out over what stands at its right.
