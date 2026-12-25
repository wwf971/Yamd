# Files given to a document

A picture pasted, a file dropped on the text or into a folder, files picked with a button of the host: the editor shows each at its place at once, a spinning circle on it, and writes it there when the host has taken it (`src/file-take/`). Where the bytes go is the host's alone.

```jsx
<LiveEditor
  config={{
    liveConfig,
    fileTake: async (file) => {
      const asset = await upload(file);            // the host's own
      return { src: `asset:${asset.id}` };         // or { text }: what is written for it
    },                                             // throw new Error(why): said in its place
  }}
/>
```

| `fileTake(file)` answers | written |
| --- | --- |
| `{ src, name?, type?, size? }` | a picture: `![name](src)`. Any other file: `<FileLink … />` in MDX, `[name](src)` in Markdown. What is not said is the file's own |
| `{ text }` | as it is |
| an error | nothing: its words show where the file would stand, a few seconds |
| (no `fileTake`) | files are not taken: a paste or a drop is the browser's |

- **A paste** goes to the caret; beside a picture with no image, into it ([a picture with no image](../src/builtin/picture/picture.md#a-picture-with-no-image)). Text copied with a picture of itself (cells of a spreadsheet) is pasted as text.
- <a id="the-name-of-a-picture-pasted"></a>**The name of a picture pasted**: a clipboard has no place for one, and the browser calls every picture it takes from there `image.png`. A program that copies a picture can keep its name in it, as the *Title* of the PNG (the keyword the PNG specification has for it): the browser hands over the very bytes, and the picture is given to the host under that name (`src/file-take/picture-title.js`). Without a title, or where a file has a name of its own (a file copied as a file), it keeps the name it comes with. Firefox writes the picture anew and the title is lost there.
- **A drop** goes where the pointer is, not where the caret was; over a component that holds things ([Dragging things](drag.md)), into it: the component draws it on its way (`config.waitList`: `[{ id, place, name, type, message }]`), then it is put as a thing dragged there is.
- **Several files** are asked for one after another, in their order, each shown from the start.
- <a id="several-pictures-at-once"></a>**Several pictures at once** (two or more, pasted, dropped on the text or handed over) go into a [grid](../src/builtin/grid/grid.md) made for them at the caret: one row up to four pictures; more, near a square (five or six: three by two; ten: four by three), six columns at most. The grid is there at once, each picture on its way in its cell, and the caret after it; other files given with them take a cell too. Where none is taken, the grid goes again once each has said why. It is the config's `pictureManyMode`: `grid` (the default), or `line`: one after another at the caret, as one picture is. A grid is made only where one can stand: an MDX document whose config has the grid, and not in a field of one line (a cell of a table, a thing of a folder), where they stand one after another.
- **A button of the host**: `filesTake(view, fileList)`, at the caret.
- **The fields of components** (a cell, a thing of a folder) take files the same way.

What is drawn meanwhile, and how a preview becomes the picture without a jump: [A picture on its way](../src/builtin/picture/picture.md#a-picture-on-its-way).

**The test page** takes files in every test (`src/test/test-asset.js`, `testFileTake`), so that nothing else is needed to try them: pasted, dropped, or with **Add a file…**. They are kept in the memory of the page: nothing is sent or written to a disk, and a reload forgets them. A file whose name starts with `refuse` is refused.

What must hold, rule by rule: [Files](behavior/file-take.md).
