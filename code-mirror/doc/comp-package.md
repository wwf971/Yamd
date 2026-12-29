# Components and their packages

A **component** is something a document names and the editor draws in place of its source: a callout, a picture, a table. This document is the contract of a component in one place, and then explains how components are gathered into **packages** that a page links in or loads from somewhere else.

How a component is written in a document (a tag, a marker comment, a Markdown form of its own) and how the editor treats its source are in [MDX and components](mdx.md). This document does not repeat them.

```text
 a package of components                 a page
┌────────────────────────────┐   linked: imported as source, built with the page
│ comp-package.yaml          │──────────────────────────────────────────────────┐
│ index.js   { compByName }  │                                                  ▼
│ Callout.jsx, callout.css   │   published: built into one module    the editor of the page
│ doc/README.md              │──► dist/{name}/                  ──►  compPackageLoad
└────────────────────────────┘      index.js  index.css  manifest.json   (checked, then imported)
```

## The contract of a component

A component is a React component with a definition around it:

```js
import { compDefine, compPropRead } from '…/src/comp-package/comp-api.js';

function Callout({ data, config, onEvent }) { … }

export const calloutDefine = compDefine(Callout, {
  label: 'Callout',
  description: 'a framed note that stands out of the text; its text is Markdown',
  layout: 'block',
  viewList: [
    { name: 'full', label: 'Full', description: 'a frame with its title above its text' },
    { name: 'compact', label: 'Compact', description: 'one tight block' },
  ],
  propDefineList: [
    { name: 'kind', type: 'choice', label: 'Kind', default: 'info', choiceList: ['info', 'success', 'warning', 'error'] },
    { name: 'title', type: 'text', label: 'Title', default: '' },
  ],
  slashName: 'callout',
  sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: '<Callout kind="info">\nWrite the note here.\n</Callout>' } : undefined),
});
```

### What it is given

| prop | what it is |
| --- | --- |
| `data` | what its source says: `{ compName, form, props, children, raw, lang }`. It is read from the text every time the text changes |
| `config` | the document it is drawn in, and what the editor offers it (below) |
| `onEvent` | how it asks the document to change (below) |

**A component keeps no copy of its data.** When it wants something changed, it asks with `onEvent`; the editor writes the text, reads it again, and draws the component from the new text. Undo, saving and a second view of the same text therefore all see one truth.

It may keep **state of the page**: whether a folded callout is open, whether a tile has its panel open. That is what the reader did, not what the document says, and it is lost when the page is closed.

`config` holds:

| key | what it says |
| --- | --- |
| `mode`, `format`, `isReadOnly` | the document: its mode (`edit`, `view`, …), its format (`md`, `mdx`), and whether it can be changed |
| `isInline`, `place` | whether it is drawn in a line, and how deep in lists and quotes it stands |
| `view`, `viewList` | the name of the view this instance is displayed in, and the views of the component ([Views](#views)) |
| `isEditing`, `editMode`, `editModeList` | whether one of its own edits is open, its name, and its edit modes ([Edit modes](#edit-modes)) |
| `propDefineList` | the properties it declared ([Properties](#properties)) |
| `ChildrenRender`, `ChildrenEdit` | components that draw, or edit, Markdown the way the document does: `<ChildrenRender text={data.children} />` |
| `assetUrlGet`, `liveConfig` | where what the document names lies ([Addresses](#addresses)), and the config of the editor |

`onEvent(eventType, eventData)` asks for:

| event | data | does |
| --- | --- | --- |
| `propsChange` | `{ props }` | its props, merged a key at a time; a value `undefined` takes a prop away |
| `viewSet` | `{ view }` | the view of this instance, written into its source |
| `childrenChange` | `{ children }` | what stands between its tags |
| `rawChange` | `{ raw, props? }` | the text of its marked block, or of its Markdown form (`props`: those of the form changed with it, in one change) |
| `editOpen`, `editEnd` | `{ mode }`, `{ raw }` | one of its edits opened, or ended |
| `sourceReveal`, `remove` | | its source opened; the component taken out of the text |
| `linkOpen` | `{ href }` | an address it leads to, followed: the host is told (`linkOpen` of the editor), and a host that answers nothing gets a new tab of the browser for an address of the web or of mail. Also where the document is only read |

### Views

A **view** is one way a component is displayed to whoever reads the document: a callout in full or as one tight block; a picture, or an icon that opens it. A component declares its views in `viewList`, the first one being its default. A component with only one way of being displayed declares none.

- **The view of an instance is kept in its source**, because it is part of what the document says: the prop `view` of its tag (`<Picture src="…" view="icon" />`), `view=` of its marker (`<!--renderComp=Picture,view=icon-->`), or a `props.view` that its Markdown form reads and writes. The default view is written by leaving the prop out.
- **The component is told which view it is in** (`config.view`) and draws accordingly. `compViewGet(comp, props)` answers the same name outside a component.
- **The editor offers the views in the bar of the component**, as one button, **Display**, whose list holds them (`comp/ViewMenu.js`). Choosing one writes it (`viewSet`). Where the document is only read there is no bar: a reader sees the view the author chose.

- **Another default in a box**: `viewInBox: 'icon'` names the view an instance is in where it has a box to itself (a cell of a grid) and says none: a file is its icon there. Its other views are then written out (`view="label"`).
- **Worked where it stands in a box**: `isLiveInBox: true` says that, alone in such a box, the component is drawn by what holds the box as the component itself, and what it changes of itself there (`propsChange`) is written into the box. Without it a component in a box is drawn as the text of the box is, read. For a component whose press opens something typed in (the MDX block written in one line: its document in a panel).
- **What it may be written as instead**: `formListGet(props, { format, compByName })` answers `[{ name, label, description, text }]`, offered in the same list after its views; one chosen takes the place of the component in the text. A file that is a picture offers *Picture*, a picture offers *File* ([A picture as a file](../src/builtin/file/file.md#a-picture-as-a-file)).

A view is not an edit mode. A view changes the document (one prop), so the page may change its height. An edit mode opens a way of changing the component and must move nothing.

### Edit modes

An **edit mode** is one way a component is changed: its source typed as text (`source`, the editor's own), or a way the component draws itself (the cells of a table typed in place). They are declared in `editModeList` and described in [Edit modes](mdx.md#edit-modes). The first rule of the editor holds for every one of them: opening an edit moves nothing on the page ([Nothing moves when an edit opens](README.md#nothing-moves-when-an-edit-opens)).

### Properties

A component **declares its properties** in `propDefineList`, so that something other than its own code knows them: the editor offers them in a panel, a list of components shows them, and a published package says them in its manifest.

```js
{ name: 'kind', type: 'choice', label: 'Kind', description: '…', default: 'info', choiceList: [{ value: 'info', label: 'Info' }, …] }
```

| `type` | a value is | set in the panel with |
| --- | --- | --- |
| `text` | a text | a field |
| `number` | a number, or a word of its `wordList` | a number dragged sideways, typed or stepped ([below](#numbers)); the words as a switch over it |
| `boolean` | true or false | a checkbox |
| `choice` | one of `choiceList` (plain values, or `{ value, label }`) | a switch of its choices |
| `address` | where something lies: a url, or a name the host resolves ([Addresses](#addresses)) | a field |

- **`compPropRead(comp, props)`** answers the properties of an instance by their declarations: a property that is not written has its default, and a written one has its type (`"3"` of a marker is the number 3, `"false"` is false). A component reads its props through it instead of guessing: `const { kind, title } = compPropRead({ propDefineList }, data.props)`.
- **The editor offers them under Properties**, a button of the bar. The panel floats under the bar, so nothing moves when it opens. What is set is written into the source at once (`propsChange`); a property set to its default is written by leaving it out.
- `view` is not declared as a property: it is the view.
- `group` puts a title over a property and those after it of the same group.
- A prop that is not declared is still in `data.props`, and is kept when the tag is written anew.

#### Numbers

A number is set as in any good editor of properties: dragged sideways, the component drawn at it all the while (`propsPreview`: only drawn), and written once when it is let go; or typed; or stepped (`comp/NumField.js`, [what must hold](behavior/properties.md)). A declaration may say more of it:

```js
{ name: 'width', type: 'number', min: 40, max: 4000, step: 10, unit: 'px',
  wordList: [{ value: undefined, label: 'Fit', description: '…' }, { value: 'full', label: 'Full', description: '…' }],
  shownGet: (el) => el.querySelector('.lv-grid').offsetWidth,
  noteGet: (value, el) => '', whyDisabledGet: (valueByName) => '' }
```

| field | says |
| --- | --- |
| `min`, `max`, `step`, `unit` | its bounds; what 8 px of a drag, − and + change (`0.05`: decimals); a word after it |
| `wordList` | words it may be instead of a number: one switch, its words and then *Fixed* (the number). The first, of `value` undefined, is what it is when it is not written |
| `shownGet(el)` | what it is now on the page, while it is not written: shown dimmed, and a drag goes on from there. `el` is the element the component is drawn in |
| `emptyLabel` | what it then follows, in words |
| `whyDisabledGet(valueByName)` | why it does nothing now, when another property decides it: the row is greyed and says so |
| `noteGet(value, el)` | a line under it, when what is drawn differs from what is set |

The functions are the editor's alone: a manifest says the rest.

### How it stands in the text

`layout` says how a component stands among the text: `block` (across the width of its place, on a row of its own) or `inline` (as wide as it draws, in a line). It is one layout for every place the component is written ([Layout](mdx.md#layout)). The layout is the same in every view: a view changes what the component draws, not where it stands.

### In the slash menu

`slashName` (and `slashAliasList`) puts the component into the slash menu, and `sourceDefaultCreate({ compName, docFormat })` answers the source of a new one ([Components in the menu](slash.md#components-in-the-menu)). A component that only exists as a tag answers a source for `.mdx` documents alone.

### What a component may use

A component imports the editor through **one module**, `src/comp-package/comp-api.js`, and nothing else of it:

| name | what it is |
| --- | --- |
| `compDefine`, `compViewGet`, `compPropRead` | the definition, and reading the view and the properties of an instance |
| `slashActionDefine`, `slashEffect`, `slashItemMatchList` | slash actions of its own ([Slash](slash.md)) |
| `useCompBarSlot` | the place in its bar where an open edit draws its tools |
| `SourceField` | a field floating below an element, for a component that edits itself |
| `FloatPanel` | a panel floating beside an element: what a component opens without taking room |
| `useAssetUrl`, `assetUrlResolve` | the address of something the document names ([Addresses](#addresses)) |
| `CompactLabel`, `CompactIcon`, `CompactPanel`, `CompactButton`, `FileMark`, `COMPACT_MARK`, `VIEW_DEF`, `compactViewIs`, `fileKindOf`, `fileSizeText`, `fileNameOf` | the compact views every thing shares, a label and an icon, and what a press on them opens ([The compact views](mdx.md#compact-views)). Since version 2 of the host bridge |
| `LineField`, `useHoldZone`, `lineElementListRead`, `lineElementWrite`, `lineTextSafe`, `lineTextPlainIs`, `lineTextWordsGet`, `langTextOf` | a component that holds things written in one line: the field one is typed in ([A field of one line](mdx.md#a-field-of-one-line)), the element that takes things dragged ([Dragging things](drag.md)), its elements read and written ([below](mdx.md#a-component-holding-things-in-one-line)), its words in the fonts of their language ([Fonts](text-lang.md)). Since version 3, with `hold` and `isNewEdited` of `compDefine` |

These names are a contract (`COMP_API_NAME_LIST` of `comp-api-name.js`). A name is added there, never changed or taken away, and each addition raises `COMP_HOST_API_VERSION`.

`FloatPanel { config: { anchorRef, className, widthMin, widthMax, isToTextEnd, isPlaceHeld, label }, onEvent, children }` follows its anchor every frame, stands above it where the window has more room there (`isPlaceHeld`: settled as it opens, for a menu, which then never changes its side while the page scrolls), and reports `close` on Escape or a press outside it. `isToTextEnd`: as wide as from its anchor to the right edge of the text it stands in (the panel a label opens: a text panel's text, a link, a file, a picture, the code of a block), started further left where the anchor stands near that edge. It is how the icon view of a picture shows the picture, and how the icon view of a code block shows its code. A panel opened from within another (the list of a bar that stands in a panel) is a part of that one, which stays open at a press in it; the other way round it is not: a press in the panel it was opened from is a press outside, and closes it (`comp/float-part.js`).

### Addresses

A document names a file as its host does: `asset:w7q3k2b6c5n`, `img/curl.png`, or a plain url. The host says where it lies with the `assetUrlGet(src)` of its config. The answer is the address, **or a Promise of it**, for a host that has to ask for one (a signed address that lasts a few minutes).

```js
function Picture({ data, config }) {
  const address = useAssetUrl(data.props.src, config);   // { url, isLoading, message }
  if (!address.url) return <span>{address.isLoading ? 'Looking for it…' : address.message}</span>;
  return <img src={address.url} alt={data.props.alt} />;
}
```

`useAssetUrl` asks the host once for a name, says that it is waiting, and says why when the host refuses. A component never builds an address itself, so the same package works on every host.

**What is drawn for an address carries it**: the frame of a picture and the label or icon of a file (`CompactLabel`, `CompactIcon` given `src`) have `data-src` (the address as written) and `data-name` (the name shown) on their element. A host marks there what it knows of the thing and the editor does not, by rules of its own: web-note dims a picture whose file is in the trash and strikes its name through (`[data-src="asset:…"] .lv-compact-name { text-decoration: line-through }`). A component drawing something for an address does the same.

### Files the host keeps

A host that keeps files itself (`asset:…`) knows more of one than the document says: the name the file has of its own, beside the words this document shows it by, and what can be done with it. It says so with `hostFile` of `liveConfigBuild` (`src/comp/host-file.js`):

| | |
| --- | --- |
| `isOf(src)` | whether an address names a file the host keeps |
| `NameComp { src, name, isReadOnly }` | drawn in the head of the panel of its label or icon, in the place of its name. The editor then offers no field for the name there: two names behind one field, and nobody knows which is typed |
| `MenuComp { src, name, isReadOnly, place, onOpenChange, onClose }` | the host's button: at the end of that head (`place: 'panel'`), and in the bar of a picture shown full (`'bar'`). `onOpenChange(isOpen)` keeps the bar while its menu is open; `onClose()` closes the panel |
| `isOpenInMenu(src)` | that menu opens the file: the editor then offers no **Open** of its own for a picture, in its panel or its bar, so there is one way to it. Absent: it does |
| `boxOpen(src, { name })` | a file drawn alone in a box (a cell of a grid) was pressed: the host shows it its own way (a dialog of its own: what the file is, what can be done with it), and the editor opens no panel under the box. Answering `false`, or absent: the panel, as anywhere. Never asked for a file in a line of text |
| `isShown(src, { name, type })`, `ShowComp { src, name, type, size }` | the host shows what a file of this kind holds (a page, a table), in the panel of its label or icon, under the facts of the file. The panel is then at least 560 px wide, stands above the label where there is more room, and gives `ShowComp` what height there is (up to 460 px): it fills that and scrolls inside. Answering `false`, or absent: the facts alone |

What the host draws over the page from there (its menu) carries the attribute `data-lv-float-part`: a press in it is then no press outside of the panel, which stays. Without `hostFile`, the name in the head of the panel is the words of the document, typed there.

### Things the host keeps

A host may keep more than files, a thing of a document itself for instance. That is no part of the editor: the host adds it as a feature of its own ([Features](README.md#features)), and what it means is the host's.

## A package

A package is a folder of `mdx-comp-packages/`:

```text
mdx-comp-packages/callout/
├── comp-package.yaml      what the package is
├── index.js               its entry: the components by the names documents write
├── Callout.jsx            a component and its definition
├── callout.css            its look
└── doc/README.md          its document: each component, its props, its views
```

```yaml
# comp-package.yaml
name: callout            # lower-case letters, digits and "-"; the name of its folder
version: 1.0.0           # three numbers; a published version never changes
label: Callout
says: "A framed note that stands out of the text. Its text is Markdown."
entry: ./index.js        # optional; ./index.js when left out
```

```js
// index.js
import { calloutDefine } from './Callout.jsx';

export default {
  name: 'callout',
  compByName: { Callout: calloutDefine },
  slashActionList: [],     // optional: slash actions of the package beside those of its components
};
```

What a package must keep to:

- **It imports React, react-dom and `comp-api.js`, and its own files.** Anything else it needs (a library that draws charts) it brings itself: the build bundles it into the package.
- **Its classes start with a prefix of its own** (`lvp-callout…`: `lvp` for a package of the live editor), and its stylesheet styles nothing else. A panel it opens is drawn at the top of the page, outside the editor, so its styles do not lean on the variables of the editor.
- **A component follows the contract above.** In particular it keeps no copy of its data, and opening anything in it moves nothing.
- **Its document** (`doc/README.md`) says, for each component: how it is written, its props, its views, and what it asks of the host.

The packages that come with the editor: [callout](../mdx-comp-packages/callout/doc/README.md) and [media](../mdx-comp-packages/media/doc/README.md).

## Using a package

A package reaches an editor in one of two ways. Both end in the same thing: definitions by name, merged into the options of `liveConfigBuild`.

### Linked

A page that is built together with the package imports it as source:

```js
import calloutPackage from '…/mdx-comp-packages/callout/index.js';
import { compPackageLinkedGet, compPackageListMerge, liveConfigBuild } from '…/src/index.js';

const liveConfig = liveConfigBuild(compPackageListMerge([compPackageLinkedGet(calloutPackage)], { compByName: ownCompByName }));
```

Its stylesheet is imported by its own code. Nothing is checked or loaded at run time.

### Published

A published package is **built into one module** that a page loads by address, without ever having seen its code. This is how a page takes components from a registry.

<a id="building"></a>

**Building** writes one folder a package:

```sh
node code-mirror/mdx-comp-packages/script/package-build.mjs            # all packages
node code-mirror/mdx-comp-packages/script/package-build.mjs callout    # one
```

```text
mdx-comp-packages/dist/callout/
├── index.js          one ES module: the code of the package and what it brings of its own
├── index.css         its stylesheet, when it has one
└── manifest.json     what it is, and its files with their sizes and sha256
```

`dist/` is not kept in git: a package is built when it is published.

<a id="a-published-package"></a>

**The module carries neither React nor the editor.** A page has one React, and a component drawn with a second one would break (hooks belong to the React that draws). So the build replaces the imports of `react`, `react/jsx-runtime`, `react-dom` and `comp-api.js` by small modules that read them from the **host bridge**: an object the page puts at one known place before it loads any package.

```text
globalThis[Symbol.for('live-editor.comp-host')] = {
  apiVersion,     COMP_HOST_API_VERSION of the page
  React, ReactDOM, jsxRuntime,
  api,            what comp-api.js exports
}
```

`compHostInstall()` puts it there. So a callout loaded from a registry is drawn by the React of the page, its Markdown text by the editor of the page, and its bar and its properties panel by the same code as those of a built-in component.

<a id="the-manifest"></a>

**The manifest** is what a registry keeps of one version, and all a page reads before it loads it:

```text
manifest.json
  formatVersion    1
  name, version    callout, 1.0.0
  label, says      how a list shows the package
  hostApiVersion   the version of the host bridge it was built against
  compList         [{ name, label, says, layout, viewList, editModeList, propDefineList, slashName }]
  fileList         [{ name, role: module | style, size, hash }]      hash: sha256 of the file, in hex
```

`compList` is not written by hand: the build loads the module it built and writes down how each component defines itself. So the manifest cannot disagree with the code.

<a id="loading"></a>

**Loading**:

```js
import { compHostInstall, compPackageLoad, compPackageStyleApply, compPackageListMerge, liveConfigBuild } from '…/src/index.js';

compHostInstall();                                           // once a page
const loaded = await compPackageLoad({ manifest, fileGet }); // fileGet(name) -> Promise<text | bytes>
compPackageStyleApply(loaded);                               // its stylesheet into the page
const liveConfig = liveConfigBuild(compPackageListMerge([loaded], { compByName: ownCompByName }));
```

```text
compPackageLoad { manifest, fileGet }
  -> the manifest checked            its format, its names, one module; built against a bridge
                                     this page offers (hostApiVersion not newer than the page's)
  -> each file asked of the host     fileGet(name): the host knows where the files lie
  -> its sha256 compared             a file that is not the one published is refused: nothing of it runs
  -> the module imported             from a blob of its text
  -> { name, version, manifest, compByName, slashActionList, styleText }
       only the components the manifest lists are taken
```

A package that cannot be loaded throws, saying why in one sentence. The host decides what to do then; a tag whose component is not in the config is shown as its source, so a document never breaks.

**Who wins when two components have one name** (`compPackageListMerge`): a component of the host's own options, then the package later in the list. The built-in components of the editor (the formula, the table) are replaced by a package's component of the same name.

**A component of a published package is code that runs in the page.** The hash makes sure the page runs the file that was published; it says nothing about who published it. A host loads packages only from where it trusts whoever may publish.

### What a registry is, for the editor

The editor knows nothing of a registry. It asks one thing of whoever keeps published packages: the manifest of a version, and each of its files by name. `fileGet(name)` is the whole interface, and it answers a text or bytes, from wherever the host keeps them.

## What is where

```text
code-mirror/
├── src/comp/
│   ├── comp-define.js       compDefine, compViewGet, compPropRead
│   ├── CompFrame.jsx        the bar of a component: its views, its edit modes, Properties, Source, Remove
│   ├── CompPropPanel.jsx    the panel of its properties
│   ├── FloatPanel.js        a panel floating beside an element
│   └── asset-url.js         useAssetUrl, assetUrlResolve
├── src/comp-package/
│   ├── comp-api.js          the one module a component imports
│   ├── comp-api-name.js     the names and versions a package and a page agree on
│   ├── comp-host.js         compHostInstall: the host bridge
│   ├── comp-manifest.js     the manifest: built, checked
│   └── comp-package-load.js compPackageLoad, compPackageLinkedGet, compPackageListMerge, compPackageStyleApply
└── mdx-comp-packages/
    ├── script/package-build.mjs   the build
    ├── callout/  media/           packages
    └── dist/                      what the build wrote
```

The tests **Packages of components** of the test page show the same document with the packages linked, and with the packages loaded from `dist/` as a registry would hand them over.
