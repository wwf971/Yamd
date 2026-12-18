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
| `propDefineList` | its properties, declared: their names, types and defaults ([below](#properties)) |

A component is given the three props of every component here:

```text
data     { compName, form, props, children, raw, lang }
           form: 'jsx' | 'comment' | 'markdown'. props: of the tag or the marker. children:
           what stands between the tags, as text. raw, lang: the marked block, or the text its
           Markdown form holds
data.parsed   what its Markdown form read of the syntax tree to draw it (never written back)
config   { mode, format, isReadOnly, isInline, isEditing, editMode, editModeList, view, viewList,
           propDefineList, isNew, place, label, ChildrenRender, ChildrenEdit, liveConfig, assetUrlGet }
           the document it is drawn in. isInline: it is drawn in a line. isEditing: an edit of its
           own is open, editMode its name ('' when none); view: the name of the view this instance
           is displayed in ('' for a component that declares none); isNew: it is not in the text yet.
           ChildrenRender { text, className }: Markdown drawn the way the document draws it.
           ChildrenEdit { text, className, extensionList, onEvent }: Markdown edited the way the
           document edits it, an editor of its config and format (a field of the component: the
           cell of a table). liveConfig: for a component holding an editor of its own.
           assetUrlGet: where what the document names lies, as the host says
           (comp-package.md#addresses)
onEvent  what it asks of the document
           ('propsChange', { props })        its props, merged a key at a time (a value undefined
                                             takes a prop away)
           ('viewSet', { view })             the view of this instance, written into its source
           ('rawChange', { raw })            the text of its marked block, or of its form
           ('childrenChange', { children })  what stands between its tags
           ('sourceReveal')                  its source opened, in the room it took
           ('remove')                        its source taken out of the text
           ('editOpen', { mode? })           an edit opened: its default one (a press on it),
                                             or the mode named ('source': its source)
           ('editEnd', { raw? })             its own edit ended: with raw, that data written
                                             (an empty one takes it away); without, nothing changes
```

**A component keeps no copy of its data.** A press on the counter asks for `propsChange`; the editor writes the tag anew (`<Counter count={4} />`), the tree is read again, and the component is drawn from the text with its new count. So undo, saving and a second view of the text all see one truth, and what the user types in the source reaches the component the same way.

**It keeps its state while its data changes.** The widget of a component whose source changed takes over the element of the one before, so React updates the component instead of making a new one: a tab chosen or a field with the focus stays.

**Its children are Markdown.** `<ChildrenRender text={data.children} />` draws them with the config of the document, read only. While the source of the element is open, its children are the Markdown they are, lines of the document edited in place.

**A document in a document.** A component may hold an editor of its own and write what is typed in it back as `rawChange`: the test component `DocEmbed` is a whole MDX document as the block of a list item, edited in place, its text living in the fenced block of the outer document.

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
- **The bar of the component offers its views** as one switch; choosing one writes it (`viewSet`). Where the document is only read, a reader sees the view the author chose.

A view is part of what the document says, so choosing one changes the text and may change the height of the component. That is the document changing. An edit mode (below) is different: opening one moves nothing.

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

Its source is never shown, and it has no bar of the editor's (no Source, no Remove): it is taken away by deleting it, or by leaving it empty.

**A new one is not written before it has data.** The slash menu puts it at the caret with its edit open (`slashEffect.compEdit(compName)`): it is drawn where it will stand (`config.isNew`), nothing is in the text, and it is written when its edit ends with data, in the line for an inline one, on lines of its own for a block one (in a list item, at its text column). Ended with nothing, it leaves nothing behind.

**The field below** (`SourceField { data: { text }, config: { anchorRef, placeholder, label }, onEvent }`) is the editor's, for any component that edits itself: it floats under the element it is given and follows it every frame, in the face of the page (a source typed in a field is a value, not code), and answers `textChange`, `commit` (Enter, or the field left) and `cancel` (Escape).

The built-in components are written this way: [the formula](../src/builtin/math/math.md), and [the table](../src/builtin/table/table.md) with two modes of its own. [The code block](../src/builtin/code/code.md) is the document's own lines, and has a slash action of its own.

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
- **Its tools go in the bar.** `useCompBarSlot()` (`comp/CompFrame.jsx`) answers the element of the bar where the open mode draws its tools (with `createPortal`): they float with the bar and take no room. The grid mode of the table puts its rows, columns and alignment there.
- **What it writes keeps the edit open.** A request of a component is written as the smallest change (what the old and the new text share is left as it is), so the edit stays on the component while it writes.
- **It ends** by **View**, by the component asking `editEnd` (Escape), and when the caret is put somewhere in the text (a press, a key): the author has gone on elsewhere.
- **Opening it moves nothing** ([Nothing moves when an edit opens](README.md#nothing-moves-when-an-edit-opens)): what the edit draws takes the room the component took, or floats. The host checks it each time the mode changes.

### A field of one line

A field of a component in which Markdown is typed (the cell of a table) is an editor of the document's own, of one line: `config.ChildrenEdit` with the extension `liveOneLineExtension` (`core/one-line.js`) in its `extensionList`, and the component's own keys after it (Enter, Tab: the cell below, the next one).

- **Its text never takes a line break**: one typed or pasted is written as a space, so whatever is done in it, it stays one line.
- **It draws and edits like the document**: styles by their keys and the style bar, a formula, a component of the inline layout, each drawn as it is typed.
- **Its slash menu offers what stands in a line**: the actions that say `isInLine` ([Slash](slash.md#an-action)): the components of the inline layout, `/math` (in the line only). A callout, a code block, a table are not offered.
- **Its keys come after the editor's own**: an open slash menu keeps Enter, Tab and Escape; then the component's keys of the field act.

## How a component is drawn

| state | drawn |
| --- | --- |
| read, or edited and not opened | the component in place of its source, as one unit, as its [layout](#layout) says: a selection dragged across it and the arrow keys leave it drawn |
| the pointer over it, in an edited document | a small bar: its label, the switch of its [views](#views) when it has more than one, the switch of its own [edit modes](#edit-modes) when it has any, **Properties** when it declares some, **Source** when it offers it, **Remove** |
| an edit of its own open | drawn by the component for that mode, in the room it took; the bar stays, with the tools of the mode |
| its source opened (**Source**) | its source, **in the room the component took**: tags as tags, what stands between them as the Markdown it is, the marked block as code. Nothing around it moves ([The source of a unit](kind.md#the-source-of-a-unit)) |
| a tag naming no component of the config | its source, as a tag |
| it throws while it draws | a line saying so, in its place |

Where it stands follows the rules of every block: on lines of its own it takes those lines, as deep as its place in lists; written right after a list marker it stands beside the bullet ([Lists](list.md#how-an-item-is-drawn)).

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
