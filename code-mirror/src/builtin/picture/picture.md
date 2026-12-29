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
| `![a field\|label](x.png)` | its label in the line: its mark and its name (its alt text); a press opens the picture |
| `![a field\|icon](x.png)` | its icon: a tile near square with the picture small, its name under it; a press opens the picture |

The words after the first `|`, in any order: an **alignment** (`inline`, `left`, `center`, `right`), a **size** (a width, or `WIDTHxHEIGHT`) and a **view** (`full`, the default; `label`, `icon`). A word that is none of them is part of the alt text and is kept where it stands. `pictureAltRead(alt) -> { alt, align, width, height, view }` and `pictureAltWrite({ alt, align, width, height, view })` read and write them (`picture-alt.js`); inline, no size and full write nothing more.

- **Label and icon** are the compact views every thing shares ([The compact views](../../../doc/mdx.md#compact-views)): a press opens the picture in a panel floating under it, with **Open**; its bar floats above it. The size it has when full is kept in its text for when it is full again; an alignment holds for them too (an icon on a row of its own, in the middle).

- **File**, the last under Display in MDX, is no view: the picture is written as a file and treated as one ([A picture as a file](../file/file.md#a-picture-as-a-file)).
- **Inline** (the default): in the flow of its line, among the text.
- **Left, center, right**: on a row of its own. Chosen in the bar while text stands before or after it on its line, the editor writes a line break before it and after it; in a list item at the item's text column, in a quote with its mark, so it stays the content of the item or the quote. Text typed right after such a picture goes to a line of its own under it, typed right before it to a line of its own above it. Choosing **Inline** again changes its alt text only: the line breaks written before stay, and the picture stands alone on its line, in the flow.
- **A picture that leads its line** (alone on it, or right after a list marker) has its top on the first row: right after a bullet, the bullet stands beside its top, never on an empty row above it.

<a id="a-picture-with-no-image"></a>
## A picture with no image

`![a field|center|480]()` is a picture whose parentheses hold nothing: **a place for an image**, drawn as a dashed box as large as the picture will be (240 px wide and two thirds as high where no size is written), with **Choose an image…**. An image is put into it by a paste with the caret right beside it, by a drop on it, or by that button; how it is displayed stays, its alt text too (where it had none, the name of the file). `/image` (`/picture`, `/img`, `/photo`) writes an empty one, the caret right after it, so an image pasted next goes into it (`picture-slash.js`, `file-take.js` `pictureFill`).

- **Empty**, in the bar of a picture, takes the image out and leaves its place. **×** takes the picture away, place and all.
- **An image that is not found** leaves the same place, with its name; another is put into it the same way.
- Where the document is only read, or the host takes no files, the place says *No image* and offers nothing. Shown as a label or an icon it is called by its alt text, and its panel holds the place.
- `pictureRead` answers `src: ''` for it; `pictureSrcSpecGet(state, picture, src, name)` writes another image, or none.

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

While the pointer is on it, a bar floats over its top left corner; above it, on one row, where the picture is narrower than the bar (660 px) and for a label or an icon, so that it covers none of it. It takes no room: nothing moves when it shows.

| button | in | does |
| --- | --- | --- |
| **Open** | every mode | the picture large, in a window over the page; Escape, a press outside it, or its × closes it. Not where the host's menu opens the file (`hostFile.isOpenInMenu`): one way to it |
| **Display** | edit | its view, in a list under it: Full, Label, Icon, the one it has marked (`comp/ViewMenu.js`) |
| **Inline · Left · Center · Right** | edit | its alignment: one switch, the one it has marked |
| **S · M · L · Original · ▾** | edit, full | its size: 240, 480, 720 px wide, or as large as it is. **▾** opens [its size in detail](#its-size); another size written in its text (`\|300`, `\|300x200`) is shown and marked there, in place of ▾ (`300 px ▾`) |
| **Source** | edit | its Markdown in a field floating under it (`comp/SourceField.js`); **the picture stays where it is**, drawn from what is typed as it is typed (while the text is no picture, the last picture it was). Enter, leaving the field, Source again or another button of the bar writes it; Escape drops it. Nothing moves ([behavior: picture-1](../../../doc/behavior/picture.md)) |
| **Empty** | edit, with an image | the image is taken out, its place stays ([a picture with no image](#a-picture-with-no-image)) |
| **×** | edit | its text taken away, after a question: by default a small panel of the editor's (Remove, or Keep it; Escape keeps it). A host that asks in its own dialog gives `pictureRemoveConfirm({ src, alt }) -> Promise<boolean>` in the config; true takes it away |

Taken away by its bar, a picture alone on a line that is no list item takes its line with it; one between two spaces takes one of them; one in a list item leaves the item.

### Its size

**▾**, the last item of its size in the bar, opens a panel under the bar (`PictureSizePanel.js`; what it holds: `picture-size.js`):

| row | what |
| --- | --- |
| head | its own size (the image's), once it has loaded |
| **Width**, **Height** | in px, 16 to 6000: dragged sideways (10 px a step of 8 px; Escape while dragging puts it back), a press types it (all selected; Enter or leaving takes it, Escape drops it), − and + step 10 px. Never a browser number field |
| **Proportions** | **Kept** (the default): its height follows its width, as in the image, and only the width is written (`\|480`). **Free**: both are written (`\|480x300`); the picture is drawn in that box without being stretched. A height written that its proportions would not give opens it as Free |
| **Own size** | 25 % · 50 % · 75 % · 100 % of the image's own size; the one it is marked. Greyed, saying why, until the image has loaded |
| foot | *Not applied* or *No changes*, **Cancel**, **Apply** (greyed while nothing differs) |

What is set is a **draft**: the picture is drawn at it while the panel is open, its text is not changed. **Apply**, Enter (⌘Enter where the focus is in the text) or a press outside the panel writes it, once; **Cancel**, Escape or ▾ again drop it and the picture is drawn as it was. Another button of the bar drops it too, then does what it does. The panel opens with the size the picture is drawn at (as large as it is: the width it takes on the page), so opening it and applying nothing changes nothing.

## Its name in the document

What the panel of its label or its icon calls it is its alt text: the name it has in this document, not the name of its file. A host that keeps the file says both names there itself, with its own menu ([Files the host keeps](../../../doc/comp-package.md#files-the-host-keeps)). Where the document is edited it is typed there, at the top of the panel ([behavior: display-6](../../../doc/behavior/display.md)); a file's title the same ([the file](../file/file.md)).

## A picture on its way

A host gives the editor `fileTake(file)`, and the editor does the rest: a picture pasted or dropped stands in the text at once, with everything offered for it that is for any picture, and gets its address when the host has taken it ([In the text at once](../../../doc/file-take.md#in-the-text-at-once)). The functions below are for a host that does the whole of it itself, with a box that is no text. Nothing is written to the text meanwhile: a box stands at a position of the editor, mapped through every change, and the text of the picture is written there when the host answers (`picture-pending.js`).

```js
import { picturePendingBegin, picturePendingEnd, picturePendingFail } from '…/code-mirror/src/index.js';

async function filePaste(view, file) {
  const previewUrl = URL.createObjectURL(file);
  // at the caret (a selection replaced, as typing would): a box as large as the picture will be,
  // a spinning circle over the preview
  const id = picturePendingBegin(view, { previewUrl, name: file.name });
  try {
    const asset = await fileKeep(file);                            // the host's own
    picturePendingEnd(view, id, `![${file.name}](asset:${asset.id})`);
  } catch (error) {
    picturePendingFail(view, id, `Not taken: ${error.message}`); // says so a few seconds, then goes
  } finally {
    setTimeout(() => URL.revokeObjectURL(previewUrl), 10000);
  }
}
```

| function | does |
| --- | --- |
| `picturePendingBegin(view, { previewUrl?, width?, height?, name? }) -> id` | the box at the caret. With `previewUrl` it shows the preview, dimmed, at the size the picture will have (its own size, no wider than its line), so nothing jumps when the picture comes; without it a box of `width` x `height` (240 x 160 when not given) |
| `picturePendingEnd(view, id, text)` | `text` written where the box stands, in one change (`input.paste`: undone as a paste), the box gone. The caret right after the box goes after the picture |
| `picturePendingFail(view, id, message)` | the box says `message` a few seconds, then goes |

- **The box hands its preview over to the picture written in its place**, so the box turns into the picture without a jump: the picture is drawn at once from the preview, at the same size, while the host is asked where its own image lies; its own image is loaded and decoded aside, then takes the preview's place (the same pixels). The dimness of the preview and its spinning circle fade out (0.35 s). A host keeps its preview address a minute after it answered (it may take it back then).
- **A file of any kind** (a document, a spreadsheet, an archive) is on its way the same way: `filePendingBegin(view, { name, type?, size?, display? })` draws its label (or its icon, `display: 'icon'`) as the file will be drawn, a spinning circle in place of its mark, and `filePendingEnd(view, id, text)` writes its text there, usually a file (`fileLinkTextBuild`, [the file](../file/file.md)): nothing moves when it comes. `filePendingFail` as for a picture.
- **What is typed meanwhile** goes after the box: the box stands before its position, and the picture is written before what was typed.
- **Several at once** are as many boxes, each ended on its own. (Several pictures the editor takes itself, pasted or dropped, go into a grid made for them instead: [Several pictures at once](../../../doc/file-take.md#several-pictures-at-once).)
- A box is no text: saving the text while a picture is on its way saves no trace of it.

## Limits

- A picture inside a link (`[![a](x)](y)`) is given no line breaks by Left, Center and Right: they would break the link.
- The bar of a small picture is wider than the picture and reaches out over what stands at its right.
