# CodeMirror version: a live editor of Markdown and MDX text

This version keeps a document as **plain text** and draws it while it is edited, on CodeMirror 6. Bold text is bold, a list is a list, a component is the component, and the thing the caret is on shows its source. Nothing is converted and edited as something else: the text is the only thing a document keeps, so saving is writing the text back.

It is meant to become an alternative editor of the `.md` and `.mdx` documents of a documentation framework, so almost everything is decided by a **config** the host hands in: what is parsed as what, how each parsed thing is drawn, in which modes, with which components.

> **It is a live editor of text, and nothing else.** It holds no meaning of an application: what a host keeps, owns or names is the host's, and lives in the host's code. The editor gives a host general places that mean nothing by themselves, and the host puts its part there. Before adding anything a host asked for, read [What belongs in the editor, and what does not](boundary.md).

```text
text ──► syntaxes ──► syntax tree ──► kinds ──► things ──► parts ──► decorations
         (parse)                      (read)               (draw)    of CodeMirror
            ▲                           ▲                    ▲
            │                           │                    │
          format                   components              mode, selection
        (md | mdx)                 of the config         (what shows its source)
```

- **A syntax** reads text into nodes of the syntax tree (bold, a table, a JSX tag).
- **A kind** takes nodes and says what each is (a *thing*) and how it is drawn.
- **A part** is one piece of a drawing: a class on text, text hidden, a widget in place of text, a class on a line.
- **A mode** is how the document is shown as a whole: edited, read, or as its source.

## Nothing moves when an edit opens

**The first rule of this editor, and the one most easily broken by a change that looks harmless.** Opening anything to edit it moves nothing on the page: not the thing, not a line under it, not by a pixel. That holds for the source of a component, an edit mode of a table, the field of a formula or of a cell, and the caret put on bold text, a link or a task box. Only what is typed may change the size of a thing, because then the document has changed.

The author points at the thing they want to change. If the page jumps when it opens, the next press lands somewhere else, and the editor feels broken ("jittering") however small the jump. Each kind of edit keeps to the room the thing took:

| edit | how it takes no other room |
| --- | --- |
| the source of a unit (its **Source**; a cell of a table drawn without its component) | the geometry lock: its lines take exactly the room the unit took, all of them (the blank line a table owns is part of its source) ([The source of a unit](kind.md#the-source-of-a-unit)) |
| an edit mode of a component (the table's **Cells** and **Grid**) | it draws in the room the component took: marks that take no room (an outline is an inset shadow, a tint is a background), fields floating over it (the field of a cell is the cell's box, in its face), tools in the bar of the component, which floats ([Edit modes](mdx.md#edit-modes)) |
| a component that edits itself (a formula) | its field floats below it (`comp/SourceField.jsx`) |
| the properties of a component, the code a tile opens (a code block in its icon view), what a component opens itself (a picture behind its icon, the size of a picture in detail) | a panel floating beside it (`comp/FloatPanel.js`): it takes no room, and follows what it belongs to |
| the caret on a style, a link, a task box, a heading | no mark is ever shown ([The caret among hidden text](kind.md#the-caret-among-hidden-text)) |

**It is checked as the editor runs.** Two checks say so in the console (`console.error`, `[live-editor] …`) when it does not hold:

- the geometry lock, once a source has opened and before anything is typed, checks that what follows the source stands where it stood (`core/source.js`, `followCheck`);
- the host of the components checks that a component is as tall with an edit open as without it, its data unchanged (`LiveEditor.jsx`, `useEditRoomCheck`).

A change that makes either of them speak is not done. After a change of drawing, of the stylesheet or of an edit, open every edit of the test page with the console open: the Playground, Blocks, Components, Components in lists.

Ways it was broken before, not to be repeated: a source leaving out a line its unit drew (the blank line a table owns); a field with a `min-width`; a bar or a group of tools put in the flow instead of floating; a border added on focus instead of an inset shadow; an edit that shows the Markdown of a cell in place of its drawing.

<a id="below-the-last-line"></a>
## Below the last line

A press in the empty room under the text puts the caret on the last line, at the place over the press, as if that line reached down to it; moved on with the button held, it selects from there (`core/press-below.js`). A host with empty room of its own under the editor hands its presses over: `caretBelowPut(view, event)`.

## The document

A document is its text and two properties, kept together in the state of the editor (`core/doc-prop.js`):

| | values | decides |
| --- | --- | --- |
| `text` | any text | everything else is worked out of it |
| `format` | `md`, `mdx` | which syntaxes read the text |
| `mode` | `edit`, `view`, `source`, a mode of the host | how it is shown, and whether it is changed |

The mode is a property **of the document**, not of the page: two documents on one page have a mode each. A host that has one mode for everything hands the same value to every document.

| mode | shows | changes |
| --- | --- | --- |
| `edit` | everything drawn, no mark ever shown (a style is given in the bar above the text); a unit (a table, a component) shows its source when it is opened | yes |
| `view` | everything drawn; nothing shows its source; a click follows a link | no |
| `source` | the text as written, colored | yes |

A host adds modes with `modeDefine` (a read-only review, a presentation), and every kind and every component may draw differently in each ([Kinds](kind.md#drawing-by-mode)).

## Using it

```jsx
import { LiveEditor, liveConfigBuild, compDefine } from '…/code-mirror/src/index.js';

const liveConfig = liveConfigBuild({
  compByName: { Callout: compDefine(Callout, { slashName: 'callout', … }) },
});

<LiveEditor
  data={{ text, format: 'mdx', mode: 'edit' }}
  config={{ liveConfig }}
  onEvent={(eventType, eventData) => {
    if (eventType === 'textChange') textSet(eventData.text);
  }}
/>
```

The component follows the usual contract: `data` is the document, `config` how it is treated (`liveConfig`, `className`, `extensionList`: CodeMirror extensions of the host after the editor's own, taken when the editor is made, and `fileTake`: what becomes of a file pasted or dropped, [Files given to a document](file-take.md)), `onEvent` what the editor reports.

| event | data | when |
| --- | --- | --- |
| `textChange` | `{ text }` | the text was changed in the editor (a text the host gives is not told back) |
| `selectionChange` | `{ anchor, head }` | the caret moved |
| `linkOpen` | `{ href, linkKind, isNewTab }` | a link was followed; a host that answers nothing gets the browser's own opening of a url |
| `viewReady` | `{ view }` | the CodeMirror view, for a host that drives it |

**The text is the host's.** The editor reports a change and shows the text it is given, so two editors given one text show each other's typing (the test page shows a document and its source side by side this way). A text given back unchanged is not written into the editor again, and a different one is written as the smallest change, so the caret stays. A host draws a moment later, so it may give back a text the editor has gone past already: one the editor reported itself is known as such and not written back.

`LiveView` is the same component with the mode fixed to `view`: Markdown drawn where no editing is wanted (the children of a component).

## The config

`liveConfigBuild(options)` adds the defaults of this version to what the host gives:

| option | meaning | default |
| --- | --- | --- |
| `syntaxList` | syntaxes beside the default ones ([A syntax](kind.md#a-syntax)): `syntaxWikiLink`, `syntaxFrontmatter`, a host's own | GFM, `==highlight==`, `<u>underline</u>`, math, MDX (in `.mdx` only) |
| `kindList` | kinds beside the default ones; a kind of the name of a default one replaces it ([Kinds](kind.md)) | every thing of the default syntaxes |
| `modeList` | the document modes | `edit`, `view`, `source` |
| `compByName` | the components of documents, by name ([Components](mdx.md#components)) | the built-in ones (the formula, in a page) |
| `slashActionList` | slash actions beside the default ones and those of the components ([Slash](slash.md)) | `/code`, `/table` (`isSlashActionDefaultIncluded: false` leaves them out) |
| `slashTriggerList` | texts that open the items of one action at once: `[{ text: '[[', action: 'link', endList: [']'] }]` ([Slash](slash.md#the-grammar)) | none |
| `isBuiltinCompIncluded` | the built-in components and their actions: the formula and `/math` (`live-config-full.js` only) | `true` |
| `isSlashEnabled`, `slashFormatList` | whether, and in which formats, `/` opens the menu | on, every format |
| `assetUrlGet(src)` | the address of a picture or a file a document names; it may answer a Promise ([Addresses](comp-package.md#addresses)) | the name itself |
| `pictureRemoveConfirm({ src, alt })` | asked before a picture is taken away by its bar, answers a Promise of true or false: the host's own dialog ([the picture](../src/builtin/picture/picture.md#the-bar)) | the editor asks in a small panel of its own |
| `hostFile` | the files the host keeps: their name as it says it and its own menu, in the panel of a label or an icon and in the bar of a picture ([Files the host keeps](comp-package.md#files-the-host-keeps)) | the words of the document, typed in the panel |
| `featureList` | the features of the host: parts of the editor that are not of its core, each added whole ([Features](#features)) | none |
| `codeView`, `codeLineNumbers` | how a code block is displayed where its info says nothing: `card`, `plain` or `icon`; its lines numbered or not ([the code block](../src/builtin/code/code.md#its-views)) | `card`, `true` |
| `frontmatterView` | how frontmatter is shown where the document is only read: `block` or `hidden` ([Frontmatter](kind.md#frontmatter)) | `block` |
| `listIndentMode` | how Tab moves a list item a level in: `item`, the item alone (the items it holds stay where they were), or `subtree`, with all it holds ([Lists](list.md#editing)) | `item` |
| `pictureManyMode` | where several pictures given at once go: `grid`, into a grid made for them at the caret, or `line`, one after another ([Files](file-take.md#several-pictures-at-once)) | `grid` |
| `fileManyTake` | `fileManyTake(fileList, { isPasted })`: several files given at once to the text may be taken together by the host, asked first ([Files](file-take.md#several-files-taken-together)) | none: each is taken by itself |
| `folderTake` | `folderTake({ name, itemList })`: a folder of the computer given whole (chosen for an empty cell of a grid, dropped) is taken by the host as one thing, which it writes ([Files](file-take.md#a-folder-given-whole)) | none: no folder is offered |
| `isSyntaxDefaultIncluded`, `isKindDefaultIncluded` | `false`: only what the host gives | `true` |

A config is built once and handed over; a new config makes a new editor, which goes on from the one before it: its text, its selection, what may be undone, the focus and the place on the page ([display-8](behavior/display.md)). Still hand over a new one only when something in it changed. Everything that parses or draws reads the config from the state of the editor (`liveConfigGet(state)`), never from a module-level variable, so two editors with two configs live on one page.

Components come from the host's own code, or from **packages**: `compPackageListMerge(packageList, options)` puts the components of linked or loaded packages into these options ([Components and their packages](comp-package.md)).

<a id="what-a-thing-of-the-config-adds-to-the-editor"></a>
### What a thing of the config adds to the editor

The editor is put together from its config alone (`core/extension.js`): the core imports no built-in thing and no feature (`core/feature.test.js` checks it). What a thing needs of the editor beside being read and drawn, it brings itself, as `editorExtension` (CodeMirror extensions, or a function answering them):

| Thing | What it brings, for example |
| --- | --- |
| a syntax (`syntaxDefine`) | a key of its own |
| a kind (`kindDefine`) | the keys and the state of a code block; a picture on its way |
| a component (`compDefine`) | the entry of the right-click menu of a list element that turns it into an MDX panel, and back |
| a feature (`featureDefine`, below) | its state, its switch in the bar of a block |

So a thing left out of a config leaves nothing of itself in the editor.

<a id="features"></a>
### Features

A **feature** is a part of the editor that is neither of its core nor one of its built-in components: something a host wants and another host does not. It is added whole by the config, and **nothing of the editor names one**: no file of the core, of the components or of the built-in things imports a feature or says its name (`core/feature.test.js` checks it). A config without a feature is an editor that has nothing of it.

```js
liveConfigBuild({ featureList: [aFeatureBuild({ … })] })     // a feature of the host's own
```

A feature (`featureDefine`, `core/feature.js`) brings what it needs through the places every feature has:

| It brings | Where it goes |
| --- | --- |
| `compByName` | components of documents, beside the host's (one the host gives under the same name replaces one) |
| `slashActionList` | slash actions, after the built-in ones and before the host's own |
| `editorExtension` | CodeMirror extensions: its state, and its **switch in the bar of a block** (`compToolFacet`: [A switch of a feature](mdx.md#a-switch-of-a-feature)) |
| `boxToolList` | its **button on a thing alone in a box**, a cell of a grid ([A button of a feature in a box](mdx.md#a-button-of-a-feature-in-a-box)) |
| `boxModeList` | what it adds to **the things an empty box is offered to hold**, each by a name ([What a box is offered to hold](mdx.md#what-a-box-is-offered-to-hold)) |
| `data` | what it keeps for itself, what its host gave it; read by its own code (`featureDataGet(liveConfig, name)`) |

What the editor offers a feature beyond these is general too: a component says that it reads as a block of its own though it is written in a line (`isBlockLike`), and a document can be held to one thing ([A document that is one thing](one-unit.md)).

**The editor brings no feature and names none** ([What belongs in the editor, and what does not](boundary.md)). What a feature is about (what it keeps, what its words mean) is the host's: it lives in the host's code, built with what `index.js` exports (in a test in node: `index-base.js`, which loads without a page), and it is checked there, with the runner of the editor's browser checks on a bench of the host's own (`src/test-kit.js`, [Expected behavior](behavior/README.md)). The editor's own checks try the places with a feature of the test page that means nothing ([What a feature of a host offers](behavior/feature.md)).

There are two builders of the same name. `live-config.js` is the base: it loads without React, KaTeX or the languages of code blocks, for tests and for anything that only reads a syntax tree. `live-config-full.js` (what `index.js` exports) adds the languages of code blocks, colors the JavaScript inside MDX, and brings the built-in components.

## Drafts

The text of a document is the host's: the editor reports a change and shows what it is given. A host that saves on a button, not on every keystroke, has text between two saves that lives nowhere but in the page. The **draft keeper** is a small place for it, in the browser, so that what was typed is still there after a reload or a closed tab (`src/draft/draft-keeper.js`).

```js
const keeper = draftKeeperCreate({ name: 'my-notes' });

await keeper.set('vault-1/note-9', { text, base: 12 });   // as it is typed; the host decides how often
const draft = await keeper.get('vault-1/note-9');         // when the note is opened: { text, base, timeMs, extra } or null
await keeper.remove('vault-1/note-9');                    // once it is saved, or given up
const draftList = await keeper.list('vault-1/');          // what is not saved yet, the last kept first
```

| | |
| --- | --- |
| `key` | any text. A host names its documents with it (`{vault}/{note}`), so `list('vault-1/')` answers the drafts of one vault |
| `text` | the text not saved yet |
| `base` | what the text was typed over: the version, the hash or the time of the saved document. When the document is opened again and what is saved has changed since, the draft and the document differ in two ways, and the host asks the person |
| `timeMs` | when the draft was last kept |
| `extra` | anything else the host keeps with it, as JSON: a name not saved yet |

- **Where it keeps them**: IndexedDB. Where that is not there or refuses (some private windows), localStorage; where that refuses too, the memory of the page. `keeper.storageKindGet()` says which, so a host can tell the person when drafts are lost with the page.
- **Two hosts of one origin** with two names never see each other's drafts.
- A host may hand a storage of its own: `draftKeeperCreate({ name, storage })`, with `get`, `set`, `remove`, `keyList`, all async.
- The keeper knows nothing of the editor and nothing of saving. The test **Drafts** of the test page shows a note with a Save button built on it.

## As a package of a documentation framework

`doc-package.yaml` at the root of this folder lets a documentation framework find the editor by a name, `yamd-code-mirror`, so that a page built with it imports the editor without a path to where this folder lies. The editor itself knows nothing of any framework: what a host imports is `src/index.js`.

## What is where

```text
code-mirror/src/
├── index.js                 what a host imports
├── index-base.js            the part of it that loads without a page: what a host builds a feature of its
│                            own with, and tests in node
├── test-kit.js              the bench of the test page, for a host that checks a part of its own in a page
├── LiveEditor.jsx, .css     the component, and the look (a few CSS variables on .lv-root)
├── live-config.js           the base config: default syntaxes and kinds
├── live-config-full.js      … with the languages of code blocks
├── core/
│   ├── doc-prop.js          format and mode in the state; modeDefine
│   ├── config.js            syntaxDefine; the config in the state
│   ├── feature.js           featureDefine: a part of the editor a host adds whole by its config
│   ├── kind.js              kindDefine; the parts of a drawing
│   ├── draw.js              things read from the tree, parts turned into decorations
│   ├── source.js            the open source of a unit, kept to the room the unit took
│   ├── caret.js             where the caret stands among hidden text
│   ├── frame.js             the frame of a thing (its hidden marks), kept whole
│   ├── unit.js              what is typed and deleted beside a unit (a table, a component)
│   ├── lazy-line.js         a line typed under a quote or an item stays apart from it
│   ├── blank-keep.js, blank-hold.js   no empty line shows or vanishes by what is typed beside it
│   ├── widget-stay.js       a component typed in stays on the page while its line is drawn again
│   ├── widget-edge.js       whether a component in a line shows an edge: text and caret stand apart from it
│   ├── one-line.js          a document of one line: the field of a component (a cell)
│   ├── one-unit.js          a document that is one thing: what a component holding an editor of its
│   │                        own shows of a thing it keeps
│   ├── text-place.js        where a text stands when it is a line in a component: read without blocks
│   ├── text-lang.js, text-lang-draw.js   the runs of Chinese, Japanese and Korean, each in the
│   │                        fonts of its language
│   ├── widget.js            widgets as data; React widgets through one host
│   └── extension.js         the extensions put together: language, keys, drawing, and what the
│                            kinds, components and features of the config add
├── syntax/                  text to nodes: Markdown extras, frontmatter, MDX, the marker comment of a component
├── kind/                    nodes to drawings: in a line, blocks, frontmatter, lists, math, components;
│                            the columns of an indentation, a tab up to four (column.js)
├── list/                    lists edited as text: levels, numbers, a block put into an item; "[]" typed;
│                            items and blocks moved by dragging
├── style/                   styles given and taken away, links, heading levels; the style bar
├── drag/                    things dragged: what is carried, the components that take it, the text
│                            as a place, the press and the drop
├── file-take/               files pasted, dropped, handed over by the host
├── menu/                    the right-click menu: what a feature offers for a thing, where the browser's stays; that of text
├── slash/                   the slash menu: grammar (with direct triggers), state (with lists
│                            that arrive later), menu, the actions of components
├── comp/                    compDefine (views, edit modes, properties); the bar of a component
│                            and its properties panel; a switch a feature offers in the bar of a
│                            block (comp-tool.js), a button it offers on a thing alone in a box
│                            (box-tool.js); its tags kept whole; the component that
│                            edits itself, and the field below it; a panel floating beside an
│                            element; the address of what a document names; the compact views
│                            every thing shares, a label and an icon (compact-view.js, CompactView.js);
│                            a number dragged, typed or stepped, never a browser number field (NumField.js);
│                            the rows, choices and buttons of a small panel (PropRow.js); a handle pressed
│                            and moved (press-drag.js);
│                            a field of one line over an element (LineField.jsx), the arrow keys
│                            going on from it to the next cell (caret-edge.js); what a component
│                            written in one line keeps between its tags (line-element.js)
├── comp-package/            packages of components: the one module a component imports, the
│                            host bridge, the manifest, the loader
├── draft/                   the draft keeper: text typed and not saved yet
├── builtin/                 what the editor brings, each with its document: the code block
│                            (its kind, its views, /code), the formula (its components, forms,
│                            /math), the table (its component, edit modes, /table), the picture
│                            (its kind, its bar, its display options, a picture or a file on its
│                            way), the text panel and the URL (a label in the line or expanded,
│                            /panel, /url), the file (a label or an icon), the key-value table
│                            (/key-value), the folder (/folder), the grid (/grid), the MDX block (/mdx),
│                            the single line (/line)
└── test/                    the tests of the test page: documents, components, the bench

code-mirror/mdx-comp-packages/   packages of components (callout, media), and the script that
                                 builds them into what a page loads
```

The documents: [What belongs in the editor, and what does not](boundary.md) (read first, before adding what a host asked for), [Kinds](kind.md) (syntaxes, kinds, parts, modes, the caret, frames, frontmatter, how a document is drawn), [Styles](style.md) (the style bar), [Lists](list.md) (anything as an element of an item, editing, tasks), [MDX and components](mdx.md) (layout, forms, views, properties, components that edit themselves), [Components and their packages](comp-package.md) (the contract of a component, packages, building, loading), [Slash](slash.md) (actions, direct triggers, lists that arrive later), [Dragging things](drag.md) (the contract of a component that holds things), [Files given to a document](file-take.md), [The fonts of Chinese, Japanese and Korean](text-lang.md). What must hold, rule by rule, with the checks that hold it: [Expected behavior](behavior/README.md). The built-in things have theirs beside their code: [the code block](../src/builtin/code/code.md), [the formula](../src/builtin/math/math.md), [the table](../src/builtin/table/table.md), [the picture](../src/builtin/picture/picture.md), [the text panel and the URL](../src/builtin/label/label.md), [the file](../src/builtin/file/file.md), [the key-value table](../src/builtin/key-value/key-value.md), [the folder](../src/builtin/folder/folder.md), [the grid](../src/builtin/grid/grid.md), [the MDX block](../src/builtin/mdx-doc/mdx-doc.md). A document held to one thing: [one-unit.md](one-unit.md). The menu of a right click: [context-menu.md](context-menu.md). The views every thing shares, a label and an icon: [The compact views](mdx.md#compact-views).

## Tests

The pure parts are tested with node (`pnpm test`): the grammar of MDX, components read from the tree, the open source of a unit, frames, styles toggled, tasks typed, list editing, the slash grammar and its state (triggers, lists that arrive later), frontmatter, the views of a code block, the definition of a component, the packages (their manifest, their build, their loading), the draft keeper, the built-in components. What the author does and sees is held by the rules of [Expected behavior](behavior/README.md): node tests by rule (`code-mirror/test/behavior/`) and browser checks on the test page (`pnpm check:ui`, `code-mirror/test/ui/`). The rest is tried by hand on the test page, the portal **CodeMirror** of the doc page of Yamd (`launch-dev yamd`): each test is one document on a bench with what to check written above it, its source or its syntax tree beside it.
