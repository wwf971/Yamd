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
| `rawChange` | `{ raw }` | the text of its marked block, or of its Markdown form |
| `editOpen`, `editEnd` | `{ mode }`, `{ raw }` | one of its edits opened, or ended |
| `sourceReveal`, `remove` | | its source opened; the component taken out of the text |

### Views

A **view** is one way a component is displayed to whoever reads the document: a callout in full or as one tight block; a picture, or an icon that opens it. A component declares its views in `viewList`, the first one being its default. A component with only one way of being displayed declares none.

- **The view of an instance is kept in its source**, because it is part of what the document says: the prop `view` of its tag (`<Picture src="…" view="icon" />`), `view=` of its marker (`<!--renderComp=Picture,view=icon-->`), or a `props.view` that its Markdown form reads and writes. The default view is written by leaving the prop out.
- **The component is told which view it is in** (`config.view`) and draws accordingly. `compViewGet(comp, props)` answers the same name outside a component.
- **The editor offers the views in the bar of the component**, as one switch. Choosing one writes it (`viewSet`). Where the document is only read there is no bar: a reader sees the view the author chose.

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
| `number` | a number | a field of numbers |
| `boolean` | true or false | a checkbox |
| `choice` | one of `choiceList` (plain values, or `{ value, label }`) | a switch of its choices |
| `address` | where something lies: a url, or a name the host resolves ([Addresses](#addresses)) | a field |

- **`compPropRead(comp, props)`** answers the properties of an instance by their declarations: a property that is not written has its default, and a written one has its type (`"3"` of a marker is the number 3, `"false"` is false). A component reads its props through it instead of guessing: `const { kind, title } = compPropRead({ propDefineList }, data.props)`.
- **The editor offers them under Properties**, a button of the bar. The panel floats under the bar, so nothing moves when it opens. What is set is written into the source at once (`propsChange`); a property set to its default is written by leaving it out.
- `view` is not declared as a property: it is the view.
- A prop that is not declared is still in `data.props`, and is kept when the tag is written anew.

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

These names are a contract (`COMP_API_NAME_LIST` of `comp-api-name.js`). A name is added there, never changed or taken away, and each addition raises `COMP_HOST_API_VERSION`.

`FloatPanel { config: { anchorRef, className, widthMin, widthMax, label }, onEvent, children }` follows its anchor every frame, stands above it where the window has more room there, and reports `close` on Escape or a press outside it. It is how the icon view of a picture shows the picture, and how the icon view of a code block shows its code.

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
