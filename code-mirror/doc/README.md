# CodeMirror version: a live editor of Markdown and MDX text

This version keeps a document as **plain text** and draws it while it is edited, on CodeMirror 6. Bold text is bold, a list is a list, a component is the component, and the thing the caret is on shows its source. Nothing is converted and edited as something else: the text is the only thing a document keeps, so saving is writing the text back.

It is meant to become an alternative editor of the `.md` and `.mdx` documents of a documentation framework, so almost everything is decided by a **config** the host hands in: what is parsed as what, how each parsed thing is drawn, in which modes, with which components.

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
| the caret on a style, a link, a task box, a heading | no mark is ever shown ([The caret among hidden text](kind.md#the-caret-among-hidden-text)) |

**It is checked as the editor runs.** Two checks say so in the console (`console.error`, `[live-editor] …`) when it does not hold:

- the geometry lock, once a source has opened and before anything is typed, checks that what follows the source stands where it stood (`core/source.js`, `followCheck`);
- the host of the components checks that a component is as tall with an edit open as without it, its data unchanged (`LiveEditor.jsx`, `useEditRoomCheck`).

A change that makes either of them speak is not done. After a change of drawing, of the stylesheet or of an edit, open every edit of the test page with the console open: the Playground, Blocks, Components, Components in lists.

Ways it was broken before, not to be repeated: a source leaving out a line its unit drew (the blank line a table owns); a field with a `min-width`; a bar or a group of tools put in the flow instead of floating; a border added on focus instead of an inset shadow; an edit that shows the Markdown of a cell in place of its drawing.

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

The component follows the usual contract: `data` is the document, `config` how it is treated (`liveConfig`, `className`, and `extensionList`: CodeMirror extensions of the host after the editor's own, taken when the editor is made), `onEvent` what the editor reports.

| event | data | when |
| --- | --- | --- |
| `textChange` | `{ text }` | the text was changed in the editor |
| `selectionChange` | `{ anchor, head }` | the caret moved |
| `linkOpen` | `{ href, linkKind, isNewTab }` | a link was followed; a host that answers nothing gets the browser's own opening of a url |
| `viewReady` | `{ view }` | the CodeMirror view, for a host that drives it |

**The text is the host's.** The editor reports a change and shows the text it is given, so two editors given one text show each other's typing (the test page shows a document and its source side by side this way). A text given back unchanged is not written into the editor again, and a different one is written as the smallest change, so the caret stays.

`LiveView` is the same component with the mode fixed to `view`: Markdown drawn where no editing is wanted (the children of a component).

## The config

`liveConfigBuild(options)` adds the defaults of this version to what the host gives:

| option | meaning | default |
| --- | --- | --- |
| `syntaxList` | syntaxes beside the default ones ([A syntax](kind.md#a-syntax)) | GFM, `==highlight==`, `<u>underline</u>`, math, MDX (in `.mdx` only) |
| `kindList` | kinds beside the default ones; a kind of the name of a default one replaces it ([Kinds](kind.md)) | every thing of the default syntaxes |
| `modeList` | the document modes | `edit`, `view`, `source` |
| `compByName` | the components of documents, by name ([Components](mdx.md#components)) | the built-in ones (the formula, in a page) |
| `slashActionList` | slash actions beside the default ones and those of the components ([Slash](slash.md)) | `/code` (`isSlashActionDefaultIncluded: false` leaves it out) |
| `isBuiltinCompIncluded` | the built-in components and their actions: the formula and `/math` (`live-config-full.js` only) | `true` |
| `isSlashEnabled`, `slashFormatList` | whether, and in which formats, `/` opens the menu | on, every format |
| `assetUrlGet(src)` | the address of a picture a document names | the name itself |
| `isSyntaxDefaultIncluded`, `isKindDefaultIncluded` | `false`: only what the host gives | `true` |

A config is built once and handed over; a new config makes a new editor. Everything that parses or draws reads the config from the state of the editor (`liveConfigGet(state)`), never from a module-level variable, so two editors with two configs live on one page.

There are two builders of the same name. `live-config.js` is the base: it loads without React, KaTeX or the languages of code blocks, for tests and for anything that only reads a syntax tree. `live-config-full.js` (what `index.js` exports) adds the languages of code blocks, colors the JavaScript inside MDX, and brings the built-in components.

## What is where

```text
code-mirror/src/
├── index.js                 what a host imports
├── LiveEditor.jsx, .css     the component, and the look (a few CSS variables on .lv-root)
├── live-config.js           the base config: default syntaxes and kinds
├── live-config-full.js      … with the languages of code blocks
├── core/
│   ├── doc-prop.js          format and mode in the state; modeDefine
│   ├── config.js            syntaxDefine; the config in the state
│   ├── kind.js              kindDefine; the parts of a drawing
│   ├── draw.js              things read from the tree, parts turned into decorations
│   ├── source.js            the open source of a unit, kept to the room the unit took
│   ├── caret.js             where the caret stands among hidden text
│   ├── frame.js             the frame of a thing (its hidden marks), kept whole
│   ├── unit.js              what is typed and deleted beside a unit (a table, a component)
│   ├── lazy-line.js         a line typed under a quote or an item stays apart from it
│   ├── one-line.js          a document of one line: the field of a component (a cell)
│   ├── widget.js            widgets as data; React widgets through one host
│   └── extension.js         the extensions put together: language, keys, drawing
├── syntax/                  text to nodes: Markdown extras, MDX, the marker comment of a component
├── kind/                    nodes to drawings: in a line, blocks, lists, math, components
├── list/                    lists edited as text: levels, numbers, a block put into an item; "[]" typed
├── style/                   styles given and taken away, links, heading levels; the style bar
├── slash/                   the slash menu: grammar, state, menu, the actions of components
├── comp/                    compDefine; the bar of a component; its tags kept whole; the
│                            component that edits itself, and the field below it
├── builtin/                 what the editor brings, each with its document: the code block
│                            (its kind, /code), the formula (its components, forms, /math),
│                            the table (its component, edit modes, /table)
└── test/                    the tests of the test page: documents, components, the bench
```

The documents: [Kinds](kind.md) (syntaxes, kinds, parts, modes, the caret, frames, how a document is drawn), [Styles](style.md) (the style bar), [Lists](list.md) (anything as an element of an item, editing, tasks), [MDX and components](mdx.md) (layout, forms, components that edit themselves), [Slash](slash.md). The built-in things have theirs beside their code: [the code block](../src/builtin/code/code.md), [the formula](../src/builtin/math/math.md), [the table](../src/builtin/table/table.md).

## Tests

The pure parts are tested with node (`pnpm test`): the grammar of MDX, components read from the tree, the open source of a unit, frames, styles toggled, tasks typed, list editing, the slash grammar, the built-in components. The rest is tried by hand on the test page, the portal **CodeMirror** of the doc page of Yamd (`launch-dev yamd`): each test is one document on a bench with what to check written above it, its source or its syntax tree beside it.
