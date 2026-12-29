# MDX and components

In an `.mdx` document the default syntaxes also read JSX, `{expressions}` and import / export lines (`syntax/syntax-mdx.js`), and a tag that names a **component** of the config is drawn as that component. A Markdown document names components by a **marker comment** instead, and a component may also be named by a **Markdown form of its own** (`$a^2$` names a formula). All three forms reach a component the same way.

This document is about how a component is written in a document and how the editor treats its source. The contract of a component in one place (what it is given, its views, its properties) and how components are gathered into packages are in [Components and their packages](comp-package.md).

## What is read

```text
<Callout type="info">        JsxBlock            an element on lines of its own. what stands
some **text**                  JsxOpenTag         between its tags is Markdown: paragraphs,
</Callout>                     Paragraph …         lists, other elements
                             JsxCloseTag

<Counter count={3} />        JsxBlock > JsxSelfTag
press <Kbd>Ctrl</Kbd>        Paragraph: … JsxOpenTag … JsxCloseTag …
a <Badge text="new" />       Paragraph: … JsxSelfTag …
{1 + 2}  {/* comment */}     MdxExpression in a line, MdxFlowExpression on lines of its own
import X from './x'          MdxEsm, at the top level, to the next blank line
```

- **An element with children is a block that holds blocks**, like a quote or a list item, in the same pass of the same parser. So its children are Markdown wherever the element stands, an element nests in a list item like anything else, and an item's indentation is taken off its lines once, by the item.
- **A tag may spread over lines** (a prop per line); the element starts where its `>` is.
- **A component tag that opens a line ends the paragraph above it**, so a block of a component follows a line of text with no blank line, which is how it is written in a list item. (MDX itself reads such a tag as part of the paragraph; drawn, the two are the same.)
- **A tag with text after it on its line belongs to a paragraph.** A paragraph that is one element and nothing else (`<Note>a short text</Note>`) is drawn as a block of that component.
- **A style never crosses a tag**: what stands between the tags of an element in a line is its own, as MDX reads it. A lone `*` in it closes nothing outside it, and takes neither its closing tag nor a neighbour into an emphasis.
- **A tag that never ends** is a block of its lines all the same, so a half-typed tag does not turn the rest of the document into something else.

The tags and expressions are read without a JavaScript parser (`syntax/jsx-scan.js`): enough to know where a tag ends, its name and its props. A prop is a string as written, `true` for a bare name, a plain value for a plain expression (`{3}`, `{true}`, `{"a"}`, JSON), and `{ expression: '…' }` for anything else, which is written back as it was.

## The marker form

````markdown
<!--renderComp=StockTable,layout=compact-->
```yaml
- { name: Apple, price: 182.5 }
```
````

A comment naming a component, directly before a fenced block or a table, marks that block as the data of the component: `data.raw` is the text of the block (the indentation of its place taken off), `data.lang` its language, `data.props` what the comment says after the name. Directly before inline code it marks a component in a line. A renderer that knows no components shows the block as it is, which is the reason for this form.

It is read in every format, and only for a component of the config: a comment naming anything else is a comment, and its block a code block.

## Components

```js
compDefine(Callout, {
  label: 'Callout',
  description: 'a framed note; its children are Markdown',
  layout: 'block',                       // how it stands among the text (below)
  CompByMode: { review: CalloutReview }, // another component in a document mode
  slashName: 'callout',                  // /callout puts one at the caret (slash.md)
  slashAliasList: ['note'],
  sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx'
    ? { text: '<Callout type="info">\nWrite the note here.\n</Callout>' }
    : undefined),                        // none in a Markdown document
  form,                                  // optional: a Markdown form of its own (below)
  isEditOwn: false,                      // it edits its data itself (below)
  editModeList,                          // the ways it is edited (below)
  viewList,                              // the ways it is displayed (below)
  propDefineList,                        // its properties, declared (below)
  isNewEdited: false,                    // a new one has its default edit open at once (slash.md)
  hold,                                  // things are dragged into it, out of it, inside it (drag.md)
});
```

| option | what it says |
| --- | --- |
| `label`, `description`, `icon` | how menus show it |
| `layout` | `block` or `inline`: how it stands among the text ([below](#layout)) |
| `CompByMode` | another React component for a document mode ([Drawing by mode](kind.md#drawing-by-mode)) |
| `slashName`, `slashAliasList` | it is in the slash menu under these names ([Slash](slash.md#components-in-the-menu)) |
| `sourceDefaultCreate(env)` | the source of a new one: `{ text }` as written, `{ lang, raw, props }` for the marker form, `undefined` for none in this document (`env = { compName, docFormat }`) |
| `form` | a Markdown form of its own instead of a tag ([below](#a-markdown-form-of-its-own)) |
| `isEditOwn` | it changes its data itself, where it stands ([below](#a-component-that-edits-itself)) |
| `editModeList` | the ways it is edited, the first its default ([below](#edit-modes)) |
| `viewList` | the ways it is displayed, the first its default ([below](#views)) |
| `wideViewList` | of the layout `inline`: the names of its views that take the whole row ([below](#a-component-in-a-line-that-takes-the-row)); or `isWideGet(props, state)`, asked of one instance (a grid set to the full width; a component whose thing is kept elsewhere, by what it shows now: it tells the editor to draw again when that changes, `liveDrawDependFacet`) |
| `propDefineList` | its properties, declared: their names, types and defaults ([below](#properties)) |
| `isNewEdited` | a new one, put by the slash menu, has its default edit open at once |
| `hold` | it holds things: what becomes of its data when one is taken out, put in or moved ([Dragging things](drag.md#a-component-that-holds-things)) |
| `isBlockLike` | written in a line, it reads as a block of its own (a folder, a grid, a document written in one line): what is about the blocks of a document, a feature of a host, takes it as one |
| `editorExtension` | what the component adds to the editor beside how it is drawn: an entry of the right-click menu that is about it, a key (CodeMirror extensions, or a function answering them). In the editor where the component is in its config ([What a thing of the config adds to the editor](README.md#what-a-thing-of-the-config-adds-to-the-editor)) |

A component is given the three props of every component here:

```text
data     { compName, form, props, children, raw, lang }
           form: 'jsx' | 'comment' | 'markdown'. props: of the tag or the marker. children:
           what stands between the tags, as text. raw, lang: the marked block, or the text its
           Markdown form holds
data.parsed   what its Markdown form read of the syntax tree to draw it (never written back)
config   { mode, format, isReadOnly, isInline, isEditing, editMode, editModeList, view, viewList,
           propDefineList, isNew, place, label, hold, waitList, langNear, ChildrenRender, ChildrenEdit,
           liveConfig, assetUrlGet }
           the document it is drawn in. isInline: it is drawn in a line. isEditing: an edit of its
           own is open, editMode its name ('' when none); view: the name of the view this instance
           is displayed in ('' for a component that declares none); isNew: it is not in the text yet.
           ChildrenRender { text, className }: Markdown drawn the way the document draws it.
           ChildrenEdit { text, className, extensionList, barSide, onEvent }: Markdown edited the
           way the document edits it, an editor of its config and format (a field of the
           component: the cell of a table, the text of a text panel). liveConfig: for a component holding an editor of its own.
           hold, waitList: for a component that holds things (drag.md, file-take.md). langNear: the
           language around it, for the fonts of its words (text-lang.md).
           assetUrlGet: where what the document names lies, as the host says
           (comp-package.md#addresses)
onEvent  what it asks of the document
           ('propsChange', { props })        its props, merged a key at a time (a value undefined
                                             takes a prop away)
           ('viewSet', { view })             the view of this instance, written into its source
           ('rawChange', { raw, props? })    the text of its marked block, or of its form
                                             (props: of the form, changed with it)
           ('childrenChange', { children })  what stands between its tags
           ('sourceReveal')                  its source opened, in the room it took
           ('remove')                        its source taken out of the text
           ('sourceSet', { text })           another text in the place of its source, whole (what it
                                             is written as instead): one of several lines on lines of
                                             its own, at its place in a list
           ('editOpen', { mode? })           an edit opened: its default one (a press on it),
                                             or the mode named ('source': its source)
           ('editEnd', { raw?, side?, isFocusKept? })   its own edit ended: with raw, that data written
                                             (an empty one takes it away); without, nothing changes.
                                             the caret goes after it, with side 'before' before it;
                                             isFocusKept: the focus stays in the component
           ('linkOpen', { href })            an address it leads to, followed: the host is told
                                             (linkOpen), else a new tab for an address of the web
                                             or of mail; also where the document is only read
```

**A component keeps no copy of its data.** A press on the counter asks for `propsChange`; the editor writes the tag anew (`<Counter count={4} />`), the tree is read again, and the component is drawn from the text with its new count. So undo, saving and a second view of the text all see one truth, and what the user types in the source reaches the component the same way.

**It keeps its state while its data changes.** The widget of a component whose source changed takes over the element of the one before, so React updates the component instead of making a new one: a tab chosen or a field with the focus stays.

**Its children are Markdown.** `<ChildrenRender text={data.children} />` draws them with the config of the document, read only. While the source of the element is open, its children are the Markdown they are, lines of the document edited in place.

**A document in a document.** A component may hold an editor of its own and write what is typed in it back as `rawChange`: the built-in [MDX block](../src/builtin/mdx-doc/mdx-doc.md) is a whole MDX document, edited in place, its text living in a fenced block of the outer document. `config.ChildrenEdit` and `ChildrenRender` take a `format` for a document of another format than the one around it.

### Layout

How a component stands among the text is its own, not the document's: one layout for every place it is written.

| `layout` | drawn | a new one (slash) |
| --- | --- | --- |
| `block` (default) | across the width of its place, on a row of its own: a callout, a table, a tree of files | on lines of its own; in a list item, at its text column |
| `inline` | as wide as it draws, in a line of text: a counter, a badge, a key, a formula | at the caret, in the line |

**An inline component written alone on a line is still inline.** `- <Counter count={1} />` is an item whose text is a counter: the counter is as wide as it draws, the caret after it stands right after it, and text typed there goes on in its line (`- <Counter count={1} /> clicks`), as MDX reads it. It never takes the row of its item.

### Views

A component may be displayed in more than one way: a callout in full or as one tight block, a picture or an icon that opens it. It declares the ways, the first one its default:

```js
compDefine(Picture, {
  viewList: [
    { name: 'full', label: 'Full', description: 'shown where it stands' },
    { name: 'icon', label: 'Icon', description: 'a tile that opens it' },
  ],
});
```

- **The view of one instance is kept in its source**: the prop `view` of its tag (`<Picture src="…" view="icon" />`), `view=` of its marker, or a `props.view` its Markdown form reads and writes. The default view is written by leaving the prop out.
- **The component is told** (`config.view`) and draws that way.
- **The bar of the component offers its views** as one button, **Display** with a chevron: a press opens the list of its views under it, each by its name with a few words on it, the one it is in marked; choosing one writes it (`viewSet`). Every thing with views is switched so, the code block and the picture too (`comp/ViewMenu.js`). A thing shown as a label or an icon has its bar above it, from its left. Where the document is only read, a reader sees the view the author chose.

A view is part of what the document says, so choosing one changes the text and may change the height of the component. That is the document changing. An edit mode (below) is different: opening one moves nothing.

<a id="compact-views"></a>
### The compact views: label and icon

Two views are **the same for everything that offers them**, built-in or of a package, components or Markdown forms: a picture, a file, a code block, a text panel, a link. What they are is said once (`comp/compact-view.js`), and they are drawn by the same pieces (`comp/CompactView.js`), so a label, and an icon, look and behave alike wherever they stand.

| view | drawn | a press |
| --- | --- | --- |
| `label` | its mark and its name in a small frame in the line, as tall as its text, standing as a word does | opens what it is in a panel floating under it |
| `icon` | a tile near square, larger than a label (112 × 124 px): a large mark, or the picture itself small; its name under it (two lines at most); a line of facts under that (its size, its lines). As large whatever it shows: nothing moves when a picture comes | the same |

- **A thing offers them among its views**: `viewList: [..., VIEW_DEF.label, VIEW_DEF.icon]` (`VIEW_DEF` names and says them alike), and draws them with `CompactLabel` and `CompactIcon`. What a press opens is its own (the picture large, the facts of a file and **Open**, the text of a text panel, the code of a block), in a `CompactPanel` (a `FloatPanel` with its mark and name at the top, as wide as from the label to the right edge of the text) or a panel of its own; nothing on the page moves.
- **They stand in the line**, also of a thing that has lines of its own in the text (a code block, an MDX block): [A block in the line](kind.md#a-block-in-the-line).
- **Where the view is written** is the thing's: the prop `view` of a component (`<FileLink … view="icon" />`), a word of the alt text of a picture (`![a field|icon](x.png)`), an option of the info of a code block (```` ```py view=label ````).
- **A file's mark** says what it is (`FileMark`, `fileKindOf`): a page in the color of its kind (a PDF red, a document blue, a spreadsheet green, a deck orange, an archive, a picture, a sound, a film, code, text), its kind written on it in an icon (PDF, DOCX). `fileSizeText`, `fileNameOf` say its size and its name.
<a id="a-button-in-a-label"></a>
- **Small buttons may stand at the end of a label** (`CompactLabel tail`, `comp/CopyButton.js`): copying the address of a URL, showing a password. A press on one is its own: it does not open the label.
- **Packages use them too**: they are part of what a component may use ([Components and their packages](comp-package.md#what-a-component-may-use)).

| thing | its views | written |
| --- | --- | --- |
| a picture (Markdown) | full (the default), label, icon | `![a field\|label](x.png)` ([the picture](../src/builtin/picture/picture.md#display-options)) |
| a file (`FileLink`) | label (the default), icon | `<FileLink … view="icon" />` ([the file](../src/builtin/file/file.md)) |
| a code block | card, plain, label, icon | ```` ```js view=label ```` ([the code block](../src/builtin/code/code.md#its-views)) |
| a text panel, a link | label (the default), expanded | `<TextPanel … view="expanded">` ([text panels and links](../src/builtin/label/label.md)) |
| a text to copy, a password | a label, always | `<CopyText text="…" />`, `<Password value="…" />` ([values to copy](../src/builtin/copy-value/copy-value.md)) |

### Properties

A component declares its properties, so that the editor can offer them and a list of components can show them:

```js
compDefine(Callout, {
  propDefineList: [
    { name: 'kind', type: 'choice', label: 'Kind', default: 'info', choiceList: ['info', 'success', 'warning', 'error'] },
    { name: 'title', type: 'text', label: 'Title', default: '' },
  ],
});
```

A type is `text`, `number`, `boolean`, `choice` or `address`. The bar of the component has a button **Properties**: a small panel floats under the bar, one field a property, and what is set there is written into the source (a property set to its default is left out). A component reads its props by its declarations with `compPropRead(comp, props)`, which answers each property with its type and its default. The details are in [Properties](comp-package.md#properties).

### A Markdown form of its own

A component may be named by a form of Markdown's own instead of a tag, so that a renderer that knows nothing of it still shows its text: `$a^2$` is a formula everywhere. The component declares its form:

```js
compDefine(MathFormula, {
  layout: 'inline',
  form: {
    nodeList: ['InlineMath'],               // the nodes of the syntax tree it is for
    read(node, context) {                   // its data, from a node; undefined: not one of it
      return { raw: …, props: { mark: '$' } };
    },
    write: ({ raw, props }) => `$${raw}$`,  // the text of the form for its data
  },
  isEditOwn: true,
});
```

- **Each such component gets a kind of its own** (`comp:{name}`, `compFormKindListBuild`), made by the config builder and put after every other kind, so it is asked first for its nodes: a config with the formula components draws `$…$` with them, one without draws it with the plain kind of math.
- **Its layout decides its layer**: an inline one is read where the document is on screen, a block one over the whole document.
- **It is named by its form only**: `<MathInline />` or a marker naming it is not that component.
- **Its data is `raw`** (and the `props` its `read` answers); `rawChange` writes `form.write({ raw, props })` in place of it, its lines after the first at the column it starts at, so that in a list item it stays the item's.

### A component that edits itself

A component may change its data itself, where it stands (`isEditOwn`): a formula with a field below it. The editor keeps which one is edited (`comp/comp-edit.js`), one at a time:

1. A press on it asks `editOpen`; the editor answers by drawing it with `config.isEditing`.
2. It shows what is typed as it is typed (its own draft), in a way that moves nothing: a field floating below it (`comp/SourceField.jsx`, below).
3. It asks `editEnd`: with `raw`, the data is written in one change (an empty one takes the component away); without, nothing changes. The caret goes after it, the focus back to the text.

Its source is never shown, and it has no bar of the editor's (no Source, no Remove): it is taken away by deleting it, or by leaving it empty. Shown as a label or an icon ([the compact views](#compact-views)) it draws its name alone, so it has the bar of any label, above it: **Display**, the way back, and Remove; no edit, as it is worked in what it opens. (Alone in a cell of a grid the cell decides how it is shown, and there is no bar.)

**A new one is not written before it has data.** The slash menu puts it at the caret with its edit open (`slashEffect.compEdit(compName)`): it is drawn where it will stand (`config.isNew`), nothing is in the text, and it is written when its edit ends with data, in the line for an inline one, on lines of its own for a block one (in a list item, at its text column). Ended with nothing, it leaves nothing behind.

**The field below** (`SourceField { data: { text }, config: { anchorRef, placeholder, label }, onEvent }`) is the editor's, for any component that edits itself: it floats under the element it is given and follows it every frame, in the face of the page (a source typed in a field is a value, not code), and answers `textChange`, `commit` (Enter, or the field left) and `cancel` (Escape).

The built-in components are written this way: [the formula](../src/builtin/math/math.md), [the table](../src/builtin/table/table.md) with two modes of its own, [the text panel and the URL](../src/builtin/label/label.md), shown as a label in the line or expanded, [the text to copy and the password](../src/builtin/copy-value/copy-value.md), [the key-value table](../src/builtin/key-value/key-value.md), [the folder](../src/builtin/folder/folder.md) and [the MDX block](../src/builtin/mdx-doc/mdx-doc.md). [The code block](../src/builtin/code/code.md) is the document's own lines, and has a slash action of its own.

### Edit modes

A component may be edited in more than one way: a table has its cells typed in place, or its rows and columns put and taken away with tools. It declares the ways, the first one its default:

```js
compDefine(TableComp, {
  form: tableForm,
  editModeList: [
    { name: 'cells', label: 'Cells', description: 'type in the cells, in place' },
    { name: 'grid', label: 'Grid', description: 'rows and columns put and taken away' },
  ],
});
```

| mode | what the editor does |
| --- | --- |
| `source` (the editor's own) | its source opened in the room the component took, typed as text ([How a component is drawn](#how-a-component-is-drawn)) |
| any other name (the component's own) | keeps it open (`comp/comp-edit.js`, one at a time) and draws the component with `config.editMode`. The component draws the edit itself and writes what is done by asking for it (`rawChange`, `propsChange`), so that it is written whole and right |

- **The default**: `[{ name: 'source' }]`, or `[{ name: 'edit' }]` for a component that edits itself (`isEditOwn`). A component that must stay what it is whatever is typed does not offer `source`: a table edited as text may stop being a table, so the table has only its own modes ([the table](../src/builtin/table/table.md)).
- **Chosen in the bar of the component**: its own modes are one switch of states, **View** (no edit open) and then each mode, the one it is in marked; `source` is the button **Source**. While an edit is open the bar stays, above the component, from its left, so it covers nothing of what is edited.
- **A press on the component opens its default mode**: the component asks `editOpen` (a press on a cell of a table opens **Cells**, the field on that cell).
- **One that says `isInBar: false`** is not in the switch: the component or the slash menu opens it (an MDX block, always typed in place: the edit that puts the caret into a new one).
- **Its tools go in the bar.** `useCompBarSlot()` (`comp/CompFrame.jsx`) answers the element of the bar where the open mode draws its tools (with `createPortal`): they float with the bar and take no room. The grid mode of the table puts its rows, columns and alignment there.
- **What it writes keeps the edit open.** A request of a component is written as the smallest change (what the old and the new text share is left as it is), so the edit stays on the component while it writes.
- **It ends** by **View**, by the component asking `editEnd` (Escape), and when the caret is put somewhere in the text (a press, a key): the author has gone on elsewhere.
- **Opening it moves nothing** ([Nothing moves when an edit opens](README.md#nothing-moves-when-an-edit-opens)): what the edit draws takes the room the component took, or floats. The host checks it each time the mode changes.

**An edit ends by a press outside of it**, wherever that is: in the text, on the page around the editor, on the frame of the component. What is typed in a field is given first. `comp/comp-edit.js` sees to it for every component, so none has to; what a component draws over the page (a panel, a field, a menu: `comp/float-part.js`) is part of it. Inside the component, its field is told of a press beside it (`LineField`: `leave`), once what was pressed has answered: another cell opens its own field; where nothing did, the component ends the edit.

### A field of one line

A field of a component in which Markdown is typed (the cell of a table) is an editor of the document's own, of one line: `LineField` (`comp/LineField.jsx`), shared by the cells of a table, the keys and values of a key-value table and the things of a folder. It stands over the element it is given, as large as it and in its face, and tells the component the keys that are the component's (`keyEventByKey`: Enter, Tab; `edgeKeyByKey`: [the arrow keys](#from-cell-to-cell)). Inside it is `config.ChildrenEdit` with the extension `liveOneLineExtension` (`core/one-line.js`). Its style bar stands above the text; a field right under the component's own bar asks for it below (`barSide: 'below'`, the cells of a table's first row), so it never covers that bar. A field whose text keeps its line breaks (the text of a [text panel](../src/builtin/label/label.md)) takes `liveOneLineBreakExtension` instead: a line break is written `<br />` there, and Enter writes one ([A line break in a line](style.md#a-line-break-in-a-line)).

- **Its text never takes a line break**: one typed or pasted is written as a space (or as `<br />`, with `liveOneLineBreakExtension`), so whatever is done in it, it stays one line.
- **It holds no blocks, and is read so** (`core/text-place.js`, `textPlace` of `ChildrenRender`, `ChildrenEdit` and `LiveEditor`): `- a`, `1. a`, `# a`, `> a` are the words typed, never a list, a heading or a quote, neither while they are typed nor once they are drawn. `'line'` is any such line; `'box'` one that has a box to itself (a cell of a [grid](../src/builtin/grid/grid.md)), where a component may have another default view (`viewInBox`), a component worked where it stands is drawn live (`isLiveInBox`), and a link alone is its tile ([A link alone in a box](kind.md#a-link-alone-in-a-box)).
- **A document in it is written in one line**: the [MDX block as a tag](../src/builtin/mdx-doc/mdx-doc.md#written-in-one-line), its text a string of JSON; `/mdx` there makes one.
- **It draws and edits like the document**: styles by their keys and the style bar, a formula, a component of the inline layout, each drawn as it is typed.
- **Its slash menu offers what stands in a line**: the actions that say `isInLine` ([Slash](slash.md#an-action)): the components of the inline layout, `/math` (in the line only). A callout, a code block, a table are not offered.
- **Its keys come after the editor's own**: an open slash menu keeps Enter, Tab and Escape; then the component's keys of the field act.

#### From cell to cell

In a component of cells an arrow key moves the caret in the field, and goes on to the next cell once the caret can go no further that way (`comp/caret-edge.js`): Left at the start of the text, Right at its end, Up on its first row, Down on its last. It is the same for the table, the key-value table and the folder:

- **The field** gets `edgeKeyByKey: ARROW_NAME_BY_KEY` and says `('key', { name: 'left' | 'right' | 'up' | 'down', x })`, `x` where the caret was on the screen. Which cell is next is the component's: it knows its rows.
- **The next field** gets `caretAt: caretAtOf(name, x)`: from the left the caret comes in at the start, from the right at the end, from above and below at the place nearest `x`, on the row it comes to first.
- **Past the last cell** (the first) the component ends its edit on that side: `onEvent('editEnd', { side: 'after' | 'before' })`, the caret beside the component.
- Places of the text that are one on the screen (beside the hidden marks of bold words) count as one. With text selected, Left and Right end the selection first. A plain input (the name of a folder) has the same: `inputCaretEdgeIs`, `inputCaretXGet`, `inputCaretPlaceGet`.

### A component holding things in one line

A component of the inline layout may hold several things and still be written without a line break: each is an element between its tags, with one line of Markdown in it (`comp/line-element.js`).

```mdx
<KeyValue><dt>Status</dt><dd>in **progress**</dd></KeyValue>
<Folder title="Papers"><li>a line</li><Folder title="Old"><li>…</li></Folder></Folder>
```

- **The names are HTML's** where it has them (`li`, `dt`, `dd`), so a renderer that does not know the component still shows its words.
- **`lineElementListRead(children)`** answers the elements and the text between them; **`lineElementWrite(name, props, { inner })`** writes one.
- **What is typed in one stays in it** (`lineTextSafe`, applied by `lineElementWrite`): half a tag, a lone back tick or brace is escaped when it is written, so it never takes the elements after it.
- Such a component offers no **Source**: it stays what it is whatever is typed.

## How a component is drawn

| state | drawn |
| --- | --- |
| read, or edited and not opened | the component in place of its source, as one unit, as its [layout](#layout) says: a selection dragged across it and the arrow keys leave it drawn |
| the pointer over it, in an edited document | a small bar: its label, **Display** (its [views](#views)) when it has more than one, the switch of its own [edit modes](#edit-modes) when it has any, **Properties** when it declares some, **Source** when it offers it, the switches the features of the editor offer for it ([below](#a-switch-of-a-feature)), **Remove** |
| an edit of its own open | drawn by the component for that mode, in the room it took; the bar stays, with the tools of the mode |
| its source opened (**Source**) | its source, **in the room the component took**: tags as tags, what stands between them as the Markdown it is, the marked block as code. Nothing around it moves ([The source of a unit](kind.md#the-source-of-a-unit)) |
| a tag naming no component of the config | its source, as a tag |
| it throws while it draws | a line saying so, in its place |

Where it stands follows the rules of every block: on lines of its own it takes those lines, as deep as its place in lists; written right after a list marker it stands beside the bullet ([Lists](list.md#how-an-item-is-drawn)).

<a id="a-switch-of-a-feature"></a>
### A switch of a feature, in the bar

A block drawn as one has no right-click menu of the editor's, so a feature that is about such blocks offers what it does **in the bar of the block**, as one switch: a state of the thing, on or off, pressed to change it (`comp/comp-tool.js`).

```js
compToolFacet.of({
  name,                                                                    // a word for the switch
  get(state, thing) -> { label, description, isOn, whyDisabled } | null,   // null: not offered for this thing
  run(view, thing),                                                        // pressed
});
```

`thing` is `{ from, to, type, comp }`: where it stands, and the name of its component (`code` for a fenced code block, whose label shows the switches as the bar of a component does). `get` is asked while the thing is drawn, so it works with the text and the config alone. A feature says it in what it adds to the editor (`editorExtension` of `featureDefine`: [Features](README.md#features)); nothing of the editor knows which features there are.

<a id="a-button-of-a-feature-in-a-box"></a>
### A button of a feature in a box

A thing that stands alone in a box (a cell of a grid) is no block of the document: it is the text of the box, written by what holds the box. So a feature offers it a **button** there instead, among the buttons of the box (`comp/box-tool.js`):

```js
featureDefine({ boxToolList: [{
  name,
  get(liveConfig, thing) -> { label, icon, whyDisabled, pendingClassName, pendingWords, busyWords, choiceList, choice } | null,
  run({ liveConfig, thing, text, textNowGet, choice }) -> Promise of { code, message, data: { text } },
}] })
```

`thing` is what the box holds: one component and nothing else (`{ comp, compName, name }`), or one link and nothing else (`{ compName: '', link: { href, words, title } }`). What holds the box asks the config for the buttons of its thing (`boxToolListGet(liveConfig, thing)`), draws them, and writes `data.text` into the box in the place of the thing: it knows nothing of what a feature does. A button may ask a host and take a while: the box has the class `pendingClassName` meanwhile, its button says `pendingWords` and those of the other boxes `busyWords`, and `textNowGet()` answers the text of the box as it is when the answer has come (`null`: the thing is no longer the one in the box, and nothing is written).

**A button that is a choice among a few**: `get` answers `choiceList` (`[{ name, label, description, whyDisabled }]`) and `choice`, the one the thing is at now, read from its text. A press opens the list under the button, the one it is at marked; one with `whyDisabled` is greyed and says why. The one chosen is handed to `run` (`choice`), which answers what the box holds then.

<a id="what-a-box-is-offered-to-hold"></a>
### What a box is offered to hold

A box that holds one thing (a cell of a grid) names what it holds and lists what it may hold ([The modes of a cell](../src/builtin/grid/grid.md#the-modes-of-a-cell)). A feature adds to that list the things only its host has (`featureDefine({ boxModeList })`): each a name, a label, a line on it, and how an empty box is made one: files chosen (`pick`), a text typed for the person in the box opened (`typeText`: a slash action of the feature, so its own list opens there), or what the box holds at once (`text`). `compName` says which component, alone in a box, is of the mode. What holds the box draws the list and starts the mode: it knows nothing of what the mode means.

### A component in a line that takes the row

A component written in a line (`layout: 'inline'`) is as wide as what it draws. One that is read as a block (a folder) names the views in which it takes the row: `wideViewList: ['tree']` in its options. It is then drawn from edge to edge as a block, beside a bullet, and after words on a row of its own. Nothing stands after it in its row: the slash menu writes no space after it, and spaces written after it in the text are no row under it on the page.

### Beside a component in a line

Text and the caret stand a little apart from a component that **shows an edge**: a border, a ground, a picture. Whether it does is asked of the page once it has drawn (`core/widget-edge.js`), so it holds for every component, those a page or a package brings too, and no component says anything for it. The caret beside it is drawn by the editor, 2 px from the edge, as tall as the component (`core/unit.js`, as beside a picture). Beside a component that is text itself (a formula) nothing is added, and the caret is the one of the text.

### A component typed in, in a line

A block beside a bullet, or a component in a line, may hold a field or a whole document that is typed in. What is typed is written into the text, so its line is drawn again at every letter. The element of the component is kept for that; it also **never leaves the page**, not even for a moment: an element taken off the page loses the focus, and the word an input method is composing in it. CodeMirror would lift it out to put the spacers of the line in their order, so they are set aside first (`core/widget-stay.js`, around every update of `LiveEditor.jsx`).

## A component is added and removed as a whole

The tags of an element are its **frame**. Of an element whose source is open, two things are typed: its props, and what stands between its tags. The frame is not (`comp/comp-protect.js`):

```text
<Callout type="info" title="A component">     frame: "<Callout " and ">"
Its children are Markdown.                    typed: the props, the children
</Callout>                                    frame: the closing tag
```

- **The frame is drawn as fixed** (dimmed), and the caret steps over each part of it as one.
- **A change that would touch the frame is made without that part.** Backspace at the start of the children does nothing; a selection from the middle of the children to beyond the element, deleted, takes the children it covers and leaves the closing tag. So no key leaves half a tag behind.
- **A change that takes the whole element is free.** Selecting it and deleting, its **Remove** button, Backspace right after a component in a line: the component goes with its tags. It comes in whole too, by the slash menu or by pasting.
- **Its tags stay on lines of their own**: for an element on lines of its own, the line break after its opening tag and the one before its closing tag are part of the frame. Enter at the end of the opening tag makes the first line of its children.
- **A tag with no props takes them after a space**: right after the name, only a space can be typed.
- **What the editor writes itself is not held back**: a component asking for its props anew (`propsChange` writes the whole tag), the text of the host, undo.

The marker form has no frame of this kind: its comment and its fences are source like any other while it is open.

## Expressions, import and export

`{an expression}` and `import` / `export` lines are code: drawn as code where the document is edited (colored as JavaScript). `{/* a comment */}` is a comment: dimmed where the document is edited. Where the document is only read, comments and import / export lines are not there. Nothing is evaluated: this version draws a document, it does not run it.

## Limits

- A line that is the closing tag of an open element ends that element even inside a fenced code block of its children.
- Props given by a spread (`{...props}`) are not known from the text and are left out of `data.props`.
