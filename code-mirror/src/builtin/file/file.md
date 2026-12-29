# The file

A file of any kind in a document (a PDF, a document, a spreadsheet, a deck, an archive), standing **in a line of text** as its **label** or its **icon**: the compact views every thing shares ([The compact views](../../../doc/mdx.md#compact-views)). It is built in (`file-comp.js`), an element of MDX.

## Written as

```mdx
The report: <FileLink title="Report 2026.pdf" src="asset:w7q3k2b6c5n" type="application/pdf" size={52310} />.

<FileLink title="Budget.xlsx" src="https://example.org/budget.xlsx" view="icon" />
```

| prop | what it says |
| --- | --- |
| `title` | how it is called: its label and the name of its icon. Left empty, the name of the file in its address |
| `src` | where the file lies: a url, or a name the host resolves (`asset:…`) |
| `type` | what kind of file it is (`application/pdf`): its mark follows it, and the end of its name before it |
| `size` | how large it is, in bytes: said on its icon and in its panel |
| `view` | `icon`; the label is the default, written by leaving the prop out. In a cell of a [grid](../grid/grid.md) the icon is the default, and `label` is written |

Its name, type and size are written in its tag, so it is drawn without asking anyone: a document read anywhere shows what each file is. Its props are set in **Properties** of the bar of the component, its view in the switch of the bar (Label, Icon); its edit mode is **Source**.

A host that is given a file (pasted, dropped, picked) and keeps it writes its text with `fileLinkTextBuild({ title, src, type, size, view? })` (`file-options.js`), after its file was on its way ([A picture on its way](../picture/picture.md#a-picture-on-its-way): `filePendingBegin`). The host keeps it as it keeps a picture: what `src` names is the host's.

## The views

| view | drawn |
| --- | --- |
| label (default) | its mark (a page in the color of its kind) and its name, in a small frame in the line |
| icon | a tile near square: its mark large with its kind written on it (PDF, DOCX, XLSX), its name under it, its size under that (its kind, where no size is known) |

<a id="a-picture-as-a-file"></a>
## A picture as a file

A picture may be treated as a file like any other: its mark and its name, nothing of the picture read or drawn. The two are the same thing written two ways, and each is offered under **Display** of the other (`file-form.js`):

| written | under Display |
| --- | --- |
| `![a field](asset:curl)` | **File** |
| `<FileLink title="a field" src="asset:curl" type="image/png" />` | **Picture**, when its type or its name says it is one |

Its name goes along (the alt text is the title). How a picture was displayed (its size, its alignment) does not. In plain Markdown there is no file, so nothing is offered.

## A press

| on | a press | Ctrl or Cmd + press |
| --- | --- | --- |
| its label or its icon | opens a panel under it: its mark and its name (typed there where the document is edited: its `title`, the file itself keeps its name), **Open**, its kind and its size, the name of its file where it differs, its address where it is one of the web; under that what the file holds, where the host keeps it and shows its kind ([`isShown`](../../../doc/comp-package.md#files-the-host-keeps)) | opens it at once |
| **Open** | opens it | |

**Opening is asked of the document** (`onEvent('linkOpen', { href: src })`): the editor tells the host (`linkOpen` of the editor, `linkKind: 'url'`), which knows where its files lie (a name like `asset:…` is the host's: it opens the file, or downloads it). A host that answers nothing gets a new tab of the browser for an address of the web. A file with no address says *No file yet*, and **Open** says to set one in its properties.

## Files

| file | what it holds |
| --- | --- |
| `file-options.js` | its name, views, properties; its name from its props; its text, as a host writes it (no React, so it loads in node) |
| `file-form.js` | a picture written as a file, and back (pure) |
| `FileLink.jsx` | the component: its label or its icon, the panel a press opens |
| `file-comp.js` | its definition (`compDefine`), as `live-config-full.js` takes it |

Its look is the look of the compact views (`comp/compact-view.css`): it has none of its own.
