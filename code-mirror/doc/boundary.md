# What belongs in the editor, and what does not

**The editor is a live editor of text, and nothing else.** It reads Markdown and MDX, draws what it reads, and takes what is typed. It holds no meaning of an application: nothing in it knows what a note, a vault, an account, a project or a thing "kept somewhere" is. Read this before adding anything a host asked for.

## The rule

> A concept that belongs to an application lives in that application. The editor gets, at most, a **general place** that means nothing by itself, and the application puts its part there.

This holds for the whole of `code-mirror/`: its core, its components, its built-in things, its documents, its tests, its test page, the names it exports, and the messages of its commits. Keeping a host's concept in a folder of its own inside this package, switched on by the config, is **not** keeping it out: the package would still ship the concept, its words and its tests.

## Is it the editor's, or a host's?

Ask these of what is to be added. One "yes" is enough: it is a host's.

| Ask | A host's, for example |
| --- | --- |
| Does it need to know where something is **kept**, who **owns** it, how long it **lives**, or who may **see** it? | a thing kept under an id, a file of a store, a draft of an account |
| Would its words be strange to someone who only edits a text file? | a word for a state of the host's data, shown on a button or in a message |
| Does it only make sense with a **service**, a **store** or an **id** of the host? | asking a backend, resolving an address to an object |
| Would a second host want it to behave **differently**, or not want it at all? | what a press on a link does, what is offered for a block |
| Is its name the name of a thing of the host's **domain**, not of a text? | anything not sayable as text, line, block, list, table, component, caret, mark |

What is the editor's: what a text is read as, how it is drawn, where the caret goes, what a key does to the text, and how a component of a document is framed, opened and edited. If it can be said without naming anything outside the text and its drawing, it may be the editor's.

## What to do instead

1. **Find the general place it needs**, and name it for what it *is*, never for what the host does with it. The editor already has these, each meaning nothing by itself:

   | The host needs | The general place | Where |
   | --- | --- | --- |
   | to add a part whole: its components, slash actions, editor extensions | a **feature** of the config | [Features](README.md#features), `core/feature.js` |
   | a state of a block that is pressed to change | a **switch in the bar of a block** | [A switch of a feature](mdx.md#a-switch-of-a-feature), `comp/comp-tool.js` |
   | an action on a thing that stands alone in a cell | a **button on a thing in a box** | [A button of a feature in a box](mdx.md#a-button-of-a-feature-in-a-box), `comp/box-tool.js` |
   | to show a thing in an editor of its own that stays that thing | **a document that is one thing** | [one-unit.md](one-unit.md), `core/one-unit.js` |
   | keys, state or a menu entry that come with a kind or a component | **`editorExtension`** of the kind or the component | [What a thing of the config adds](README.md#what-a-thing-of-the-config-adds-to-the-editor) |
   | the files it keeps named and offered its own way | **`hostFile`** of the config | [Files the host keeps](comp-package.md#files-the-host-keeps) |
   | to make one thing of several files given at once, or to ask first | **`fileManyTake`** of the config | [Several files taken together](file-take.md#several-files-taken-together) |
   | a part of a component that takes the files dropped on it itself | the mark **`data-file-own`** on its element | [A part that takes files itself](file-take.md#a-part-that-takes-files-itself) |
   | to be told, and to decide | **events** (`onEvent`) and functions of the config | [Using it](README.md#using-it) |

2. **If no place fits, add one**: a new general place, in the editor, described and tested with a part that means nothing (the test page has a component that holds a thing, `Held`, and a feature that only marks things: `src/test/test-feature.js`). Then the host's part goes into the host.
3. **Put the host's part in the host's code.** It imports the editor through `src/index.js` (in a page) or `src/index-base.js` (where no page is there: its tests in node), never a file inside the package. Its design, its rules, its tests and its browser checks live with it; the checks run with the editor's runner on a bench of the host's own (`src/test-kit.js`, `YAMD_UI_DIR`, `YAMD_UI_URL`: [Expected behavior](behavior/README.md)).

## Signs that the line was crossed

Stop and move it out when a change to this package:

- adds a word of a host's domain to a file name, an identifier, a class, a label, a message, a document or a test;
- makes the core, a component or a built-in thing **import** something that exists for one host, or ask the config for a feature **by its name**;
- adds a key to the config for one host's concept, where a feature of that host would do;
- adds a component, a slash action or a test document whose point is a host's data;
- adds an option to a general place that only one host would ever set;
- needs the sentence "where the host has …" to explain a built-in thing.

A general place is allowed an **example** in its document; the example is made up (a stamp, a mark), never a host's real concept.

## Why this is written down

It was crossed once. A host asked for a way to keep a block of a document as a thing of its own and show it wherever it is named (2026-12). It was first built into the editor: the core imported it, a general option of components carried its name, and a built-in component reached into it. Asked why a live editor knew such a thing, it was moved into a folder of its own inside this package, added by the config; the package still shipped the concept, and its commit message still named it. Asked again ("i don't like semantic contamination": that concept is "application layer semantics"), it was taken out of this repository whole, into the host that has the concept. What stayed are the general places of the table above, which came out of that work.

The cost of doing it the wrong way first was two rounds of moving code, tests and documents. Asking "is this the editor's?" before the first line costs nothing.

## Held by checks

A meaning cannot be checked by a machine, so most of this is held by reading. What can be checked is:

| Check | What it holds |
| --- | --- |
| `core/feature.test.js`: the core imports no built-in thing | the editor is put together from its config, never by naming what it is given |
| `core/feature.test.js`: nothing of the editor asks for a feature by its name | a feature is only ever taken as "the features of the config" |
| the neutral bench of the test page (*What a host adds*), [one-unit](behavior/one-unit.md) and [feature](behavior/feature.md) rules | the general places work with a part that means nothing |

When one of these fails, do not make it pass by widening it: the change it caught belongs in a host.
