# Files given to a document

A picture pasted, a file dropped on the text or into a folder, files picked with a button of the host: the editor shows each at its place at once, a spinning circle on it, and writes it there when the host has taken it (`src/file-take/`). Where the bytes go is the host's alone.

```jsx
<LiveEditor
  config={{
    liveConfig,
    fileTake: async (file) => {
      const asset = await fileKeep(file);            // the host's own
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

- <a id="in-the-text-at-once"></a>**A picture stands in the text at once**, as a picture with no address yet: `![name]()`, drawn from its preview under a spinning circle. So it is a picture from the first moment, and anything is done with it as with any other: how it is shown, its size, its name, moved, cut, taken away. The editor follows its place through every change of the text (`file-take/picture-place.js`: by where it was and what it is called; of several of one name, a place that comes back is of the one that left last), and writes the address there when the host has answered (`file-take/picture-arrive.js`).
  - **The address is no step of undo**: undo takes back the paste, whole, and doing it again brings the picture back with its address.
  - **Display: File**, chosen meanwhile, is kept in mind and written once it is there. **Empty** gives it up: its place stays.
  - **Refused**, it says why in its place a few seconds, then the place goes from the text.
  - **The editor it was given to may be gone by then**: its place is looked for in the editors that are there and in those that come, by the text around it. A host whose text is in no editor any more puts the address in itself: `pictureAddressPut(text, name, src)`.
  - **A text saved meanwhile holds the place**, a picture with no image, and nothing that is broken: opened later, it says which picture was to be there and takes another. The change that writes the address says so (`textChange` `{ text, isFileArrived: true }`), so that a host may save it by itself, and keep it where the text is only read by then.
  - In a cell of a grid the same. Into a picture that stands there already (with no image, or one not found): the same, and that is a step of undo.
- **A paste** goes to the caret; beside a picture with no image, into it ([a picture with no image](../src/builtin/picture/picture.md#a-picture-with-no-image)). Text copied with a picture of itself (cells of a spreadsheet) is pasted as text.
- <a id="the-name-of-a-picture-pasted"></a>**The name of a picture pasted**: a clipboard has no place for one, and the browser calls every picture it takes from there `image.png`. A program that copies a picture can keep its name in it, as the *Title* of the PNG (the keyword the PNG specification has for it): the browser hands over the very bytes, and the picture is given to the host under that name (`src/file-take/picture-title.js`). Without a title, or where a file has a name of its own (a file copied as a file), it keeps the name it comes with. Firefox writes the picture anew and the title is lost there.
- **A drop** goes where the pointer is, not where the caret was; over a component that holds things ([Dragging things](drag.md)), into it: the component draws it on its way (`config.waitList`: `[{ id, place, name, type, message }]`), then it is put as a thing dragged there is. (A picture given to a cell of a grid stands in the cell at once, and the grid is told of it by `config.pictureWaitList`.)
- **Any other file** is a box of its label at the caret until it is written: no text yet.
- **Several files** are asked for one after another, in their order, each shown from the start.
- <a id="several-pictures-at-once"></a>**Several pictures at once** (two or more, pasted, dropped on the text or handed over) go into a [grid](../src/builtin/grid/grid.md) made for them at the caret: one row up to four pictures; more, near a square (five or six: three by two; ten: four by three), six columns at most. The grid is there at once, each picture on its way in its cell, and the caret after it; other files given with them take a cell too. Where none is taken, the grid goes again once each has said why. It is the config's `pictureManyMode`: `grid` (the default), or `line`: one after another at the caret, as one picture is. A grid is made only where one can stand: an MDX document whose config has the grid, and not in a field of one line (a cell of a table, a thing of a folder), where they stand one after another.
- <a id="several-files-taken-together"></a>**Several files taken together by the host.** A host may make one thing of several files given at once (a gallery, an archive, a set it keeps in its own way), or ask the person first. Where its config says `fileManyTake(fileList, { isPasted })`, it is asked before anything is drawn, for two files or more given to the text (pasted, dropped on it, handed over), under the names they have. It answers a Promise of `{ text }`: what is written for all of them at the caret, and nothing else is; of `{ isDropped: true }`: nothing is written; of nothing (or it throws): each is taken by itself through `fileTake`, pictures into their grid, as without it. One file is never asked about, nor are files dropped into a component that holds things, or given to a picture.
- <a id="a-folder-given-whole"></a>**A folder of the computer given whole.** A folder is no file: a browser hands it over as its files, each saying where it lay. A host may make one thing of it (something it keeps under the name of the folder, with the folders inside it). Where its config says `folderTake(folder)`, a folder is taken as one thing: chosen by the button of a component that holds things (*Choose a folder for it*, in an empty cell of a grid), or dropped on such a component or on the text. `folder` is `{ name, itemList: [{ file, path }] }`: its name, and every file under it with the way to it below the folder (`inside/a.txt`). The host answers a Promise of `{ text }`: what is written for the whole folder where it was given, one thing; refused (it throws), why is said there a moment and nothing is written. The folder is on its way at its place from the moment it is given, as a file is. Files dropped beside a folder are taken after it, as files are. Without `folderTake` no button offers a folder, and what a drop of one carries is taken as the browser hands it over. How a folder is read from a picker and from a drop: `file-take/folder-read.js`.
- <a id="where-a-file-was-given"></a>**Where a file was given.** Every one of these functions of the host is handed, beside the files, `{ el }`: the element of the editor they were given to (`fileTake(file, { el })`, `fileManyTake(fileList, { isPasted, el })`, `folderTake(folder, { el })`). A document may stand inside another (a component that holds an editor of its own), and a host that keeps the files of such a document elsewhere than those of the document around it finds out which one it is by that element (what it marked on an element around it). The editor reads nothing of it.
- <a id="a-part-that-takes-files-itself"></a>**A part of the page that takes files itself.** An element marked `data-file-own` (and everything in it) keeps what is dragged over it and dropped on it: the editor shows no mark of where it would go, takes nothing, and the element hears the drop as any element does. A component of a host that keeps files of its own marks its element so (the same idea as `data-press-own`, which leaves a press to its element).
- **A button of the host**: `filesTake(view, fileList)`, at the caret.
- **The fields of components** (a cell, a thing of a folder) take files the same way.

What is drawn meanwhile, and how a preview becomes the picture without a jump: [A picture on its way](../src/builtin/picture/picture.md#a-picture-on-its-way).

**The test page** takes files in every test (`src/test/test-asset.js`, `testFileTake`), so that nothing else is needed to try them: pasted, dropped, or with **Add a file…**. They are kept in the memory of the page: nothing is sent or written to a disk, and a reload forgets them. A file whose name starts with `refuse` is refused.

What must hold, rule by rule: [Files](behavior/file-take.md).
